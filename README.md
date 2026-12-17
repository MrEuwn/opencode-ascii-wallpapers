# OpenCode ASCII Wallpapers

**Animated ASCII wallpapers for [OpenCode](https://opencode.ai) Desktop** — 51 ASCII-shader themes (50 photo-based, plus the Crimson Halo portrait), with a theme picker, opacity control and pause.

Works on **OpenCode Desktop 2.6+** (Rune engine, via the GUI plugin in `rune-plugin/`) and on the older **Electron builds 2.4.x – 2.5.1** (via the preload patch in `install.mjs`).

![OpenCode desktop with the Ember Dunes ASCII wallpaper animating](screenshots/hero.gif)

## Features

- **51 themes** in the Rune plugin: Aurora, Honu Lagoon, Sakura, Ember Dunes, Crimson Halo Shader, Digital Rain's cousins and more (50 photo-based ASCII-shader loops + Crimson Halo Shader).
- **55 themes** on Electron builds (adds four procedural scenes: Crimson Halo, Paper Boats, Digital Rain, Fireflies).
- **ASCII shader pipeline**: Sobel edge characters, dual-tone cell shading, bloom, scanlines and vignette.
- **Theme picker**: press `Ctrl+Alt+W` (or open the command palette → *ASCII Wallpaper: Pick theme*).
- **Opacity** (10–50 %, default 20 %) and **Pause animation** in the picker; saved locally with the app's plugin store.
- **Offline**: everything runs from local files; no network requests, no telemetry.

![OpenCode with the Honu Lagoon wallpaper](screenshots/lagoon.png)

## Requirements

- Windows 10/11.
- Node.js 18 or newer (installer only).
- OpenCode Desktop **2.6.1** (tested, Rune engine) or **2.4.x – 2.5.1** (Electron).

## Install

### OpenCode Desktop 2.6+ (Rune)

```powershell
git clone https://github.com/MrEuwn/opencode-ascii-wallpapers.git
cd opencode-ascii-wallpapers
node install.mjs install
```

This copies the plugin to `%LOCALAPPDATA%\opencode-ascii-wallpapers\rune-plugin` and adds it to the `plugins` array in your global `~/.config/opencode/opencode.json`.

Then:

1. Open (or restart) OpenCode.
2. Click **Enable** on the **"Enable plugin "ASCII Wallpaper"?"** prompt. It requests UI and read-only access only — no privileged capabilities.
3. Press `Ctrl+Alt+W` to pick a theme.

The plugin is listed under **Settings → Extensions → Plugins** (with Reload and an on/off switch), and has a row under **Settings → Plugins**.

### OpenCode Desktop 2.4.x – 2.5.1 (Electron)

```powershell
node install.mjs install --live
```

Restart OpenCode, then press `Ctrl+Alt+W`. The installer patches the preload inside `resources/app.asar` (header-only rewrite, backup in `backup/`) and does not rebuild the 255 MB archive. If OpenCode is closed, omit `--live`.

## Update, status and uninstall

```powershell
node install.mjs status      # version, engine, installed?
node install.mjs uninstall   # Rune: removes plugin + config entry; Electron: restores the original header
```

After an OpenCode update:

- **Rune (2.6+)**: re-run `node install.mjs install` if the app's data folder was reset; the plugin folder in `%LOCALAPPDATA%` normally survives updates.
- **Electron (≤2.5.1)**: `app.asar` is replaced, so run `node install.mjs install --live` again.

## How it works

### Rune plugin (2.6+)

- `rune-plugin/plugin.toml` — manifest (`id = "ascii-wallpaper"`, contract 1.21, one `prefs` store).
- `rune-plugin/init.js` — CommonJS window half:
  - `ctx.AddSlot({ at: "window.overlay", ... })` draws a full-window `ui.video({ src: "videos/<theme>.webm", fit: "cover", opacity, loop, muted })` above the window chrome. The overlay is pointer-transparent, so the app stays fully interactive.
  - `ctx.AddCommand` registers *ASCII Wallpaper: Pick theme* with the `mod+alt+w` keybind.
  - `ctx.AddDialog` + `ui.select` / `ui.switch` / `ui.button` build the picker (theme, opacity, pause).
  - `ctx.AddSetting` adds a row under Settings → Plugins.
  - Preferences persist through `Store.Value("prefs", ...)`.
- `rune-plugin/themes.js` + `rune-plugin/videos/*.webm` — 51 loops (VP9, ~200 KB each).
- `install.mjs` copies the plugin and edits the global `opencode.json`.

### Electron mod (2.4.x – 2.5.1)

- `src/wallpaper.js` — picker UI, preferences, canvas scene renderer, raster `<video>` layer, opacity.
- `vendor/wallpaper-scenes.js` — 54 procedural ASCII scenes (MIT, from [erlttt0/antigravity-ascii-wallpapers](https://github.com/erlttt0/antigravity-ascii-wallpapers)).
- `src/themes.json` — the 55 theme definitions (51 with raster videos, 4 procedural).
- `assets/rasters/*.webm` — 50 reference-based loops; `assets/crimson-halo-shader.webm` — inline Crimson Halo loop.

### Shader pipeline

```powershell
python tools/convert_to_ascii_shader.py input.jpg output.gif --cols 110 --scale 1.0 --frames 16 --no-rain --edge-thresh 0.13 --bloom 0.85 --cell-shade 0.42 --gamma 0.75 --vignette 0.28
ffmpeg -y -i output.gif -c:v libvpx-vp9 -b:v 0 -crf 34 -pix_fmt yuv420p -an output.webm
```

`tools/build-rasters.mjs` fetches reference images from Wikimedia Commons, converts, encodes and records credits.

## Notes and limitations

- On 2.6+ the wallpaper is a translucent **overlay above the UI** (default 20 % opacity), not a layer behind your chat. Lower or raise it in the picker.
- The Rune plugin ships the 51 raster themes; the four procedural-only scenes (Crimson Halo, Paper Boats, Digital Rain, Fireflies) remain available on Electron builds.
- The GUI plugin API is experimental (`gui-experimental`) and may change between OpenCode releases.
- The Crimson Halo artwork is a user-supplied reference. **The MIT license covers the code only** — see [CREDITS.md](CREDITS.md) for artwork and reference sources.

## Credits

- Procedural scene engine: [antigravity-ascii-wallpapers](https://github.com/erlttt0/antigravity-ascii-wallpapers) (MIT).
- 50 reference images: Wikimedia Commons contributors — full attribution in [CREDITS.md](CREDITS.md).
- Crimson Halo source GIF: repository author.
- ASCII shader pipeline: Python + Pillow + NumPy, encoded with ffmpeg (VP9).

## License

MIT — see [LICENSE](LICENSE). Artwork and reference images are **not** MIT-licensed; see [CREDITS.md](CREDITS.md).
