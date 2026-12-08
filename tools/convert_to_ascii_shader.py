#!/usr/bin/env python3
"""Convert an image or animated GIF into a high-detail, shader-style ASCII GIF.

Requires:
    pip install pillow numpy

Example:
    python convert_to_ascii_shader.py input.jpg output_ascii.gif --cols 160 --scale 2.2
"""
from __future__ import annotations

import argparse
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageSequence

# Diurutkan dari tipis ke padat (gelap -> terang)
FG_RAMP = ".:-=+*#%@MW"
EDGE_CHARS = "|/-\\"
RAIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@#$%&*+"


def get_font(size: int) -> ImageFont.FreeTypeFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
        "C:/Windows/Fonts/consolab.ttf",
        "C:/Windows/Fonts/lucon.ttf",
        "C:/Windows/Fonts/courbd.ttf",
        "/System/Library/Fonts/Menlo.ttc",
        "/Library/Fonts/Courier New Bold.ttf",
        "DejaVuSansMono-Bold.ttf",
        "consolab.ttf",
    ]
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size=size)
        except OSError:
            continue
    return ImageFont.load_default()


def build_glyph_atlas(chars: str, cell_w: int, cell_h: int, font: ImageFont.FreeTypeFont) -> tuple[np.ndarray, dict[str, int]]:
    """Pre-render semua karakter ke mask float32 (N, cell_h, cell_w) agar cepat & presisi."""
    unique_chars = list(dict.fromkeys(" " + chars))
    char_to_idx = {ch: i for i, ch in enumerate(unique_chars)}
    atlas = np.zeros((len(unique_chars), cell_h, cell_w), dtype=np.float32)

    for i, ch in enumerate(unique_chars):
        if ch == " ":
            continue
        img = Image.new("L", (cell_w, cell_h), 0)
        draw = ImageDraw.Draw(img)
        bbox = draw.textbbox((0, 0), ch, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        tx = (cell_w - tw) / 2.0 - bbox[0]
        ty = (cell_h - th) / 2.0 - bbox[1]
        draw.text((tx, ty), ch, font=font, fill=255)
        atlas[i] = np.asarray(img, dtype=np.float32) / 255.0

    return atlas, char_to_idx


def load_source(path: Path) -> tuple[list[Image.Image], list[int]]:
    """Muat gambar statis atau GIF multi-frame dengan kompositing frame yang aman."""
    source = Image.open(path)
    frames: list[Image.Image] = []
    durations: list[int] = []

    for frame in ImageSequence.Iterator(source):
        rgba = frame.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
        bg.alpha_composite(rgba)
        frames.append(bg.convert("RGB"))
        dur = frame.info.get("duration", source.info.get("duration", 80))
        durations.append(max(30, int(dur or 80)))

    return frames, durations


def detect_bg_color(frame: Image.Image) -> np.ndarray:
    """Deteksi otomatis warna latar dominan dari piksel tepi gambar."""
    arr = np.asarray(frame, dtype=np.float32)
    borders = np.concatenate([arr[0, :, :], arr[-1, :, :], arr[:, 0, :], arr[:, -1, :]], axis=0)
    return np.median(borders, axis=0)


def compute_sobel_edges(lum_2x: np.ndarray, rows: int, cols: int) -> tuple[np.ndarray, np.ndarray]:
    """Hitung magnitudo & sudut Sobel di resolusi 2x lalu max-pool ke grid (rows, cols)."""
    p = np.pad(lum_2x, 1, mode="edge")
    gx = (
        -1.0 * p[:-2, :-2] + 1.0 * p[:-2, 2:]
        - 2.0 * p[1:-1, :-2] + 2.0 * p[1:-1, 2:]
        - 1.0 * p[2:, :-2] + 1.0 * p[2:, 2:]
    )
    gy = (
        -1.0 * p[:-2, :-2] - 2.0 * p[:-2, 1:-1] - 1.0 * p[:-2, 2:]
        + 1.0 * p[2:, :-2] + 2.0 * p[2:, 1:-1] + 1.0 * p[2:, 2:]
    )

    mag_2x = np.hypot(gx, gy) / 4.0
    ang_2x = np.degrees(np.arctan2(gy, gx)) % 180.0

    mag_blocks = mag_2x.reshape(rows, 2, cols, 2).transpose(0, 2, 1, 3).reshape(rows, cols, 4)
    ang_blocks = ang_2x.reshape(rows, 2, cols, 2).transpose(0, 2, 1, 3).reshape(rows, cols, 4)
    best = np.argmax(mag_blocks, axis=2)
    rr, cc = np.indices((rows, cols))

    return mag_blocks[rr, cc, best], ang_blocks[rr, cc, best]


def make_vignette(height: int, width: int, strength: float) -> np.ndarray:
    if strength <= 0.0:
        return np.ones((height, width, 1), dtype=np.float32)
    yy, xx = np.ogrid[:height, :width]
    nx = (xx - width / 2.0) / (width / 2.0)
    ny = (yy - height / 2.0) / (height / 2.0)
    r2 = np.clip(nx * nx + ny * ny, 0.0, 2.0)
    mask = np.clip(1.0 - strength * (r2 * 0.5), 0.35, 1.0)
    return mask[:, :, None].astype(np.float32)


def render_ascii_shader_frame(
    source: Image.Image,
    cols: int,
    rows: int,
    cell_w: int,
    cell_h: int,
    atlas: np.ndarray,
    char_to_idx: dict[str, int],
    bg_color: np.ndarray,
    vignette: np.ndarray,
    frame_index: int,
    phase: float,
    args: argparse.Namespace,
) -> Image.Image:
    sharpened = source.filter(ImageFilter.UnsharpMask(radius=1.4, percent=135, threshold=2))

    grid_img = sharpened.resize((cols, rows), Image.Resampling.LANCZOS)
    rgb = np.asarray(grid_img, dtype=np.float32)
    lum = (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]) / 255.0

    grid_2x = sharpened.resize((cols * 2, rows * 2), Image.Resampling.LANCZOS)
    rgb_2x = np.asarray(grid_2x, dtype=np.float32)
    lum_2x = (0.2126 * rgb_2x[..., 0] + 0.7152 * rgb_2x[..., 1] + 0.0722 * rgb_2x[..., 2]) / 255.0

    edge_mag, edge_ang = compute_sobel_edges(lum_2x, rows, cols)
    edge_mask = edge_mag >= args.edge_thresh

    bg_dist = np.linalg.norm(rgb - bg_color[None, None, :], axis=2) / 255.0
    bg_lum = float((0.2126 * bg_color[0] + 0.7152 * bg_color[1] + 0.0722 * bg_color[2]) / 255.0)
    is_bg = (bg_dist < args.bg_tol) & (edge_mag < args.edge_thresh * 0.65)

    tone = np.power(np.clip(lum, 0.0, 1.0), args.gamma)
    ramp_pos = np.clip((tone * (len(FG_RAMP) - 1)).astype(np.int32), 0, len(FG_RAMP) - 1)
    ramp_lookup = np.array([char_to_idx[c] for c in FG_RAMP], dtype=np.int32)
    char_idx = ramp_lookup[ramp_pos]

    v_idx = char_to_idx["|"]
    s_idx = char_to_idx["/"]
    h_idx = char_to_idx["-"]
    b_idx = char_to_idx["\\"]

    dir_idx = np.full((rows, cols), v_idx, dtype=np.int32)
    dir_idx[(edge_ang >= 22.5) & (edge_ang < 67.5)] = s_idx
    dir_idx[(edge_ang >= 67.5) & (edge_ang < 112.5)] = h_idx
    dir_idx[(edge_ang >= 112.5) & (edge_ang < 157.5)] = b_idx
    char_idx = np.where(edge_mask, dir_idx, char_idx)

    if args.clean_bg:
        char_idx[is_bg] = char_to_idx[" "]

    bg_rgb = rgb * args.cell_shade
    bg_rgb[is_bg] = rgb[is_bg] * 0.92

    dark_mask = lum[..., None] < 0.20
    fg_rgb = np.where(dark_mask, rgb * 1.15 + 22.0, rgb * 1.26 + 14.0)
    fg_rgb = np.clip(fg_rgb, 0.0, 255.0)

    bg_line_mask = edge_mask & (bg_dist < args.bg_tol * 2.2) & (lum < bg_lum * 0.85)
    fg_rgb[bg_line_mask] = np.clip(rgb[bg_line_mask] * 0.65, 0.0, 255.0)
    bg_rgb[bg_line_mask] = bg_color * 0.90

    if args.rain:
        rng = random.Random(4317)
        rain_cols = max(18, cols // 5)
        chosen_cols = sorted(rng.sample(range(cols), min(rain_cols, cols)))
        for col_no, gx in enumerate(chosen_cols):
            speed = 0.5 + rng.random() * 0.75
            length = 6 + rng.randrange(10)
            head = int((phase * speed * rows + col_no * 7.3) % (rows + length))
            for tail in range(length):
                gy = (head - tail) % rows
                if not is_bg[gy, gx]:
                    continue
                ch = RAIN_CHARS[(gx * 13 + gy * 7 + frame_index * 3 + col_no) % len(RAIN_CHARS)]
                char_idx[gy, gx] = char_to_idx[ch]
                if tail == 0:
                    fg_rgb[gy, gx] = np.array([255.0, 155.0, 110.0], dtype=np.float32)
                else:
                    fade = max(0.20, 0.85 - tail * 0.065)
                    fg_rgb[gy, gx] = np.clip(bg_color * (1.25 * fade) + 18.0 * fade, 0.0, 255.0)

    masks = atlas[char_idx][..., None]
    tiles = bg_rgb[:, :, None, None, :] * (1.0 - masks) + fg_rgb[:, :, None, None, :] * masks
    canvas = tiles.transpose(0, 2, 1, 3, 4).reshape(rows * cell_h, cols * cell_w, 3)

    if args.bloom > 0.0:
        c_lum = 0.2126 * canvas[..., 0] + 0.7152 * canvas[..., 1] + 0.0722 * canvas[..., 2]
        bright = np.where(c_lum[..., None] > args.bloom_thresh, canvas, 0.0).astype(np.uint8)
        bright_img = Image.fromarray(bright)

        r_tight = max(2, round(cell_w * 0.55))
        r_wide = max(6, round(cell_w * 1.75))
        blur_tight = np.asarray(bright_img.filter(ImageFilter.GaussianBlur(radius=r_tight)), dtype=np.float32)
        blur_wide = np.asarray(bright_img.filter(ImageFilter.GaussianBlur(radius=r_wide)), dtype=np.float32)

        pulse = 1.0 + 0.08 * math.sin(2.0 * math.pi * phase)
        bloom_layer = (0.55 * blur_tight + 0.45 * blur_wide) * (args.bloom * pulse)
        canvas = np.clip(canvas + bloom_layer, 0.0, 255.0)

    if args.scanlines > 0.0:
        canvas[::2, :, :] *= 1.0 - args.scanlines
    canvas = np.clip(canvas * vignette, 0.0, 255.0).astype(np.uint8)

    return Image.fromarray(canvas)


def build_shared_palette(frames: list[Image.Image], colors: int = 256) -> Image.Image:
    step = max(1, len(frames) // 8)
    samples = frames[::step][:8]
    sw, sh = samples[0].size
    thumb_w = min(sw, 480)
    thumb_h = max(1, round(sh * (thumb_w / sw)))

    montage = Image.new("RGB", (thumb_w, thumb_h * len(samples)))
    for i, img in enumerate(samples):
        montage.paste(img.resize((thumb_w, thumb_h), Image.Resampling.BILINEAR), (0, i * thumb_h))

    return montage.convert("P", palette=Image.Palette.ADAPTIVE, colors=colors)


def main() -> None:
    parser = argparse.ArgumentParser(description="High-detail Shader ASCII Art / GIF Converter")
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--cols", type=int, default=160)
    parser.add_argument("--scale", type=float, default=2.0)
    parser.add_argument("--frames", type=int, default=24)
    parser.add_argument("--duration", type=int, default=75)
    parser.add_argument("--cell-shade", type=float, default=0.48)
    parser.add_argument("--edge-thresh", type=float, default=0.14)
    parser.add_argument("--gamma", type=float, default=0.78)
    parser.add_argument("--bloom", type=float, default=0.85)
    parser.add_argument("--bloom-thresh", type=float, default=185.0)
    parser.add_argument("--scanlines", type=float, default=0.08)
    parser.add_argument("--vignette", type=float, default=0.22)
    parser.add_argument("--bg-tol", type=float, default=0.16)
    parser.add_argument("--no-rain", dest="rain", action="store_false")
    parser.add_argument("--no-clean-bg", dest="clean_bg", action="store_false")
    parser.add_argument("--no-dither", dest="dither", action="store_false")
    args = parser.parse_args()

    if not args.input.exists():
        raise SystemExit(f"File tidak ditemukan: {args.input}")

    source_frames, source_durations = load_source(args.input)
    width, height = source_frames[0].size
    bg_color = detect_bg_color(source_frames[0])

    target_w = max(320, round(width * args.scale))
    target_h = max(180, round(height * args.scale))
    cols = max(40, args.cols)
    cell_w = max(5, round(target_w / cols))
    cell_h = max(8, round(cell_w * 1.62))
    rows = max(20, round(target_h / cell_h))

    font_size = max(7, round(cell_h * 0.92))
    font = get_font(font_size)
    atlas, char_to_idx = build_glyph_atlas(FG_RAMP + EDGE_CHARS + RAIN_CHARS, cell_w, cell_h, font)
    vignette = make_vignette(rows * cell_h, cols * cell_w, args.vignette)

    if len(source_frames) == 1:
        total_frames = max(1, args.frames)
        frame_pairs = [(source_frames[0], max(30, args.duration)) for _ in range(total_frames)]
    else:
        frame_pairs = list(zip(source_frames, source_durations))

    rendered: list[Image.Image] = []
    durations: list[int] = []
    total = len(frame_pairs)

    for idx, (src_frame, dur) in enumerate(frame_pairs):
        phase = idx / max(1, total)
        out_frame = render_ascii_shader_frame(
            src_frame, cols, rows, cell_w, cell_h,
            atlas, char_to_idx, bg_color, vignette,
            idx, phase, args,
        )
        rendered.append(out_frame)
        durations.append(dur)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    if len(rendered) == 1 and args.output.suffix.lower() != ".gif":
        rendered[0].save(args.output)
    else:
        palette_ref = build_shared_palette(rendered)
        dither_mode = Image.Dither.FLOYDSTEINBERG if args.dither else Image.Dither.NONE
        quantized = [f.quantize(palette=palette_ref, dither=dither_mode) for f in rendered]
        quantized[0].save(
            args.output,
            save_all=True,
            append_images=quantized[1:],
            duration=durations,
            loop=0,
            optimize=True,
            disposal=2,
        )

    print(
        f"Selesai: {args.output} | {len(rendered)} frame | "
        f"{cols * cell_w}x{rows * cell_h}px | grid {cols}x{rows} | cell {cell_w}x{cell_h}px"
    )


if __name__ == "__main__":
    main()
