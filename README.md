# OpenCode ASCII Wallpapers

**55 animated ASCII wallpapers for the [OpenCode](https://opencode.ai) desktop app** — 50 photo-based ASCII-shader themes, a hand-built Crimson Halo portrait, and four procedural scenes. Pick a theme with `Ctrl+Alt+W`, preview it live, and tune the opacity so your chat stays readable.

![OpenCode desktop with the Ember Dunes ASCII wallpaper animating](screenshots/hero.gif)

## Features

- **55 themes**, including Crimson Halo, Crimson Halo Shader, Aurora, Honu Lagoon, Sakura, Ember Dunes, Digital Rain, Neon Alley, Spiral Galaxy and more.
- **ASCII shader pipeline** for the raster themes: Sobel edge characters, dual-tone cell shading, bloom, scanlines and vignette.
- **Theme picker** (`Ctrl+Alt+W` or the ▚ button) with live hover preview, search, light/dark grouping and shuffle.
- **Opacity slider** for every theme, persisted locally.
- **Offline**: everything runs from local assets; no network requests, no telemetry, no data leaves your machine.
- **Graceful fallback**: if a theme video cannot be loaded, the app falls back to that theme's procedural scene.

![OpenCode with the Honu Lagoon wallpaper](screenshots/lagoon.png)

## Requirements

- Windows 10/11 (the installer targets the Windows desktop build).
- Node.js 18 or newer.
- OpenCode desktop **2.4.x – 2.5.1** (Electron builds; tested on 2.4.5).

> **Not compatible with OpenCode 2.6.0+.** 2.6.0 replaced Electron with the native Rune engine (`opencode-desktop.exe` + `opencode-desktop.dll`, no `resources/app.asar`), so there is no Electron preload to patch. Running the installer on 2.6+ stops with a clear message. To keep using the wallpapers, install the last Electron build, [v2.5.1](https://github.com/anomalyco/opencode/releases/tag/v2.5.1).

## Install

1. Close OpenCode, or keep it open and restart it after installing.
2. Clone this repository and run the installer:

```powershell
git clone https://github.com/MrEuwn/opencode-ascii-wallpapers.git
cd opencode-ascii-wallpapers
node install.mjs install --live
```

3. **Restart OpenCode**, then press `Ctrl+Alt+W`.

If OpenCode is closed you can omit `--live`:

```powershell
node install.mjs install
```

The installer does not rebuild the 255 MB `app.asar`. It only rewrites the archive header, marks `out/preload/index.cjs` as unpacked, and drops the patched preload plus the theme videos next to it:

```
resources/app.asar.unpacked/
  out/preload/index.cjs          # original preload + wallpaper runtime
  opencode-ascii/rasters/*.webm # 50 theme videos
```

## Usage

| Action | How |
|---|---|
| Open the picker | `Ctrl+Alt+W` or the **▚** button (bottom right) |
| Preview | Hover a theme — the background changes live |
| Select | Click a theme (or `Enter` for the first result) |
| Cancel preview | `Esc` |
| Dim the wallpaper | Drag **Opacity** (10–100 %, default 80 %) |
| Pause the animation | **Pause** |
| Restore the stock look | **Turn off** |

Settings are stored in the renderer's `localStorage` under `oc-ascii-wallpaper.v1`.

## Update, status and uninstall

After an OpenCode update, `app.asar` is replaced and the mod disappears. Re-run:

```powershell
node install.mjs install --live
```

Other commands:

```powershell
node install.mjs status       # version + installed?
node install.mjs uninstall    # restore the original look
```

`uninstall` refuses to touch an archive that changed since the install and restores the original header from `backup/`.

## How it works

- `src/wallpaper.js` — picker UI, preferences, canvas scene renderer, raster `<video>` layer, opacity.
- `vendor/wallpaper-scenes.js` — 54 procedural ASCII scenes (MIT, from [erlttt0/antigravity-ascii-wallpapers](https://github.com/erlttt0/antigravity-ascii-wallpapers)).
- `src/themes.json` — the 55 theme definitions.
- `assets/rasters/*.webm` — 50 reference-based ASCII-shader loops (VP9, ~200 KB each).
- `assets/crimson-halo-shader.webm` — the inline Crimson Halo Shader loop.
- `tools/convert_to_ascii_shader.py` — image/GIF → sharp ASCII shader GIF.
- `tools/build-rasters.mjs` — fetches references (Wikimedia Commons), converts, encodes and records credits.
- `install.mjs` — asar header patch, asset copy, backup/restore.

The raster themes are pre-rendered from reference images with the Python pipeline:

```powershell
python tools/convert_to_ascii_shader.py input.jpg output.gif --cols 110 --scale 1.0 --frames 16 --no-rain --edge-thresh 0.13 --bloom 0.85 --cell-shade 0.42 --gamma 0.75 --vignette 0.28
ffmpeg -y -i output.gif -c:v libvpx-vp9 -b:v 0 -crf 34 -pix_fmt yuv420p -an output.webm
node install.mjs install --force --live
```

## Notes and limitations

- The installer patches the **preload** inside `app.asar`. The archive's data is left untouched and the original header is backed up.
- Wallpaper shows through transparent app surfaces; the sidebar, composer and cards keep their own backgrounds for readability.
- Raster themes load from `resources/app.asar.unpacked`. They are local files; no server or network is involved.
- The Crimson Halo artwork is a user-supplied reference. **The MIT license covers the code only** — see [CREDITS.md](CREDITS.md) for the artwork and reference sources.

## Credits

- Procedural scene engine: [antigravity-ascii-wallpapers](https://github.com/erlttt0/antigravity-ascii-wallpapers) (MIT).
- 50 reference images: Wikimedia Commons contributors — full attribution in [CREDITS.md](CREDITS.md).
- Crimson Halo source GIF: repository author.
- ASCII shader pipeline: Python + Pillow + NumPy, encoded with ffmpeg (VP9).

## License

MIT — see [LICENSE](LICENSE). Artwork and reference images are **not** MIT-licensed; see [CREDITS.md](CREDITS.md).
