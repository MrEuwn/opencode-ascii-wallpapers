"""Build a contact sheet (one frame per raster theme) for quick visual review.

Run from the repository root:
    python tools/contact.py
Output: refs/contact.png
"""
import glob
import os
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

try:
    import imageio_ffmpeg
    FF = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:
    FF = "ffmpeg"

ROOT = Path(__file__).resolve().parent.parent
TMP = ROOT / "refs" / "thumbs"
TMP.mkdir(parents=True, exist_ok=True)

files = sorted(glob.glob(str(ROOT / "assets" / "rasters" / "*.webm")))
tiles = []
for f in files:
    name = Path(f).stem
    png = TMP / f"{name}.png"
    subprocess.run([FF, "-y", "-loglevel", "error", "-i", f, "-frames:v", "1", str(png)], check=True)
    tiles.append((name, Image.open(png).convert("RGB").resize((320, 175), Image.Resampling.LANCZOS)))

cols = 7
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new("RGB", (cols * 330, rows * 205), (12, 12, 14))
draw = ImageDraw.Draw(sheet)
font = None
for candidate in ("C:/Windows/Fonts/consola.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"):
    try:
        font = ImageFont.truetype(candidate, 14)
        break
    except OSError:
        continue
if font is None:
    font = ImageFont.load_default()

for i, (name, im) in enumerate(tiles):
    x = (i % cols) * 330 + 5
    y = (i // cols) * 205 + 5
    sheet.paste(im, (x, y))
    draw.text((x + 4, y + 178), name, fill=(230, 230, 230), font=font)

out = ROOT / "refs" / "contact.png"
sheet.save(out)
print(out, sheet.size, len(tiles))
