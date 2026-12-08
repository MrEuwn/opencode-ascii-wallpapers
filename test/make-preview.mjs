// Builds a throwaway, self-contained page that mimics the OpenCode shell, for eyeballing the wallpaper.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const theme = process.argv[2] || 'aurora'
const themes = fs.readFileSync(path.join(root, '..', 'src', 'themes.json'), 'utf8')
const rasterFile = path.join(root, '..', 'assets', 'crimson-halo-shader.webm')
const raster = fs.existsSync(rasterFile) ? 'data:video/webm;base64,' + fs.readFileSync(rasterFile).toString('base64') : ''
const scenes = fs.readFileSync(path.join(root, '..', 'vendor', 'wallpaper-scenes.js'), 'utf8')
const wallpaper = fs.readFileSync(path.join(root, '..', 'src', 'wallpaper.js'), 'utf8')

const html = `<!doctype html>
<html lang="en" style="background-color:#080808" data-color-scheme="dark">
<head>
<meta charset="utf-8" />
<title>ASCII wallpaper preview</title>
<style>
  html { background-color: #080808 }
  html, body { margin: 0; height: 100% }
  body { color: #e7e7e7; font: 13px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif }
  #root { display: flex; height: 100vh }
  .sidebar { width: 258px; flex: 0 0 258px; padding: 14px; background: #101012; border-right: 1px solid #202024; color: #9a9aa2 }
  .brand { font-weight: 600; color: #ededf0; margin-bottom: 18px }
  .side-item { padding: 5px 8px; border-radius: 6px; font-size: 12px }
  .side-item.on { background: #1b1b20; color: #e9e9ee }
  .main { flex: 1; display: flex; flex-direction: column; min-width: 0 }
  .top { height: 40px; flex: 0 0 40px; display: flex; align-items: center; gap: 8px; padding: 0 16px; font-size: 11.5px; color: #8e8e96 }
  .chat { flex: 1; overflow: hidden; max-width: 780px; width: 100%; margin: 0 auto; padding: 24px 24px 0 }
  .bubble { background: #131316; border: 1px solid #222227; border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; max-width: 86% }
  .bubble.me { margin-left: auto; background: #1a1a1f }
  .composer { width: min(780px, calc(100% - 48px)); height: 92px; margin: 12px auto 20px; background: #131316; border: 1px solid #26262b; border-radius: 14px }
  .hintline { text-align: center; font-size: 10.5px; color: #6f6f78; margin-top: 8px }
</style>
</head>
<body>
<div id="root">
  <aside class="sidebar">
    <div class="brand">OpenCode</div>
    <div class="side-item on">New session</div>
    <div class="side-item">Sessions</div>
    <div class="side-item">Settings</div>
  </aside>
  <div class="main">
    <div class="top">~/Documents/Default Project</div>
    <div class="chat">
      <div class="bubble me">Bisa bikin wallpaper ASCII kayak antigravity?</div>
      <div class="bubble">Bisa. Scene-nya digambar per sel glyph, lalu dipasang di belakang shell app. Tekan Ctrl+Alt+W untuk pilih tema.</div>
      <div class="bubble me">Pilih yang Aurora dulu deh.</div>
    </div>
    <div class="composer"></div>
    <div class="hintline">scene preview</div>
  </div>
</div>
<script>localStorage.setItem('oc-ascii-wallpaper.v1', JSON.stringify({ theme: ${JSON.stringify(theme)}, glyphs: 'ascii', scale: 'normal', intensity: 90, paused: false }));</script>
<script>${scenes}</script>
<script>const OC_THEMES = ${themes}; const OC_BASE = '../assets/rasters/'; const OC_RASTER = ${JSON.stringify(raster)};</script>
<script>${wallpaper}</script>
</body>
</html>
`

fs.writeFileSync(path.join(root, 'preview.html'), html)
console.log('wrote', path.join(root, 'preview.html'))
