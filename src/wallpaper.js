/* OpenCode desktop ASCII wallpapers: canvas scene, picker panel and preferences.
   Bundled after wallpaper-scenes.js and OC_THEMES, inside the app's sandboxed preload. */
const KEY = 'oc-ascii-wallpaper.v1'
const DEFAULTS = { theme: 'halo-shader', glyphs: 'ascii', scale: 'normal', intensity: 85, opacity: 80, paused: false }
const GLYPHS = [['ascii', 'ASCII'], ['braille', 'Braille'], ['blocks', 'Blocks'], ['katakana', 'Katakana']]
const SCALES = [['fine', 'Fine'], ['normal', 'Normal'], ['chunky', 'Chunky']]

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')

function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { ...DEFAULTS, ...saved }
  } catch {
    return { ...DEFAULTS }
  }
}

const prefs = loadPrefs()
let themeId = prefs.theme === 'off' || OC_THEMES.some((t) => t.id === prefs.theme) ? prefs.theme : DEFAULTS.theme
let restoreId = themeId
let width = 0
let height = 0
let time = 0
let last = 0
let frame = 0
let resizeFrame = 0
let paintUi = () => {}
let toggleUi = () => {}
let raster = null
const rasterBroken = new Set()
const rasterSource = typeof OC_RASTER === 'string' ? OC_RASTER : ''

function rasterSrc(current) {
  if (!current || !current.raster) return ''
  if (current.inline) return rasterSource
  const name = typeof current.raster === 'string' ? current.raster : ''
  return name && typeof OC_BASE === 'string' ? OC_BASE + name : ''
}

function rasterActive() {
  if (themeId === 'off') return false
  const current = theme()
  return Boolean(rasterSrc(current)) && !rasterBroken.has(current.id)
}

const canvas = document.createElement('canvas')
canvas.id = 'oc-ascii-wallpaper'
canvas.setAttribute('aria-hidden', 'true')
Object.assign(canvas.style, {
  position: 'fixed',
  inset: '0',
  width: '100%',
  height: '100%',
  zIndex: '-1',
  pointerEvents: 'none',
})
const ctx = canvas.getContext('2d', { alpha: false })

// The app paints its base colour on <html> and on .bg-background-base shells, so the scene only
// shows through with !important.
const windowStyle = document.createElement('style')
windowStyle.textContent = `
html, body { background: transparent !important; background-color: transparent !important }
#root { background-color: transparent !important }
#root > div, #root > div > div { background-color: transparent !important }
.bg-background-base, [class*="bg-background-base"] { background-color: transparent !important }
/* The chat stage: rounded panels tinted with the base colour; popovers keep theirs. */
[class*="bg-v2-background-bg-base"][class*="rounded-[10px]"],
[class*="bg-v2-background-bg-base"][class*="self-stretch"] { background-color: transparent !important }
:root { --color-background-base: transparent !important }
`

function theme() {
  return OC_THEMES.find((t) => t.id === themeId) || OC_THEMES[0]
}

function appIsDark() {
  const scheme = document.documentElement.dataset.colorScheme
  if (scheme === 'dark') return true
  if (scheme === 'light') return false
  return matchMedia('(prefers-color-scheme: dark)').matches
}

function applyOpacity() {
  const value = String(Math.max(10, Math.min(100, prefs.opacity)) / 100)
  canvas.style.opacity = value
  if (raster) raster.style.opacity = value
}

function syncLayers() {
  const current = theme()
  const off = themeId === 'off'
  const useRaster = rasterActive()
  canvas.style.display = !off && !useRaster ? 'block' : 'none'
  if (raster) {
    raster.style.display = useRaster ? 'block' : 'none'
    if (useRaster) {
      const src = rasterSrc(current)
      if (raster.getAttribute('src') !== src) {
        raster.dataset.theme = current.id
        raster.src = src
      }
      raster.play().catch(() => {})
    } else if (!raster.paused) raster.pause()
  }
  applyOpacity()
}

let grain = null
function grainTile() {
  if (grain) return grain
  grain = document.createElement('canvas')
  grain.width = grain.height = 128
  const g = grain.getContext('2d')
  const image = g.createImageData(128, 128)
  for (let p = 0; p < image.data.length; p += 4) {
    const v = 128 + (Math.random() * 2 - 1) * 74
    image.data[p] = image.data[p + 1] = image.data[p + 2] = v
    image.data[p + 3] = 255
  }
  g.putImageData(image, 0, 0)
  return grain
}

let vignette = null
let vignetteKey = ''
function post() {
  if (!vignette) vignette = document.createElement('canvas')
  const key = `${width}x${height}`
  if (vignetteKey !== key) {
    vignette.width = Math.max(1, Math.round(width))
    vignette.height = Math.max(1, Math.round(height))
    const g = vignette.getContext('2d')
    const bloom = g.createRadialGradient(width * 0.5, height * 0.34, 0, width * 0.5, height * 0.34, Math.min(width, height) * 0.46)
    bloom.addColorStop(0, 'rgba(255,214,206,.16)')
    bloom.addColorStop(1, 'rgba(255,214,206,0)')
    g.fillStyle = bloom
    g.fillRect(0, 0, width, height)
    const dark = g.createRadialGradient(width * 0.5, height * 0.46, Math.min(width, height) * 0.2, width * 0.5, height * 0.5, Math.max(width, height) * 0.74)
    dark.addColorStop(0, 'rgba(0,0,0,0)')
    dark.addColorStop(1, 'rgba(12,0,2,.62)')
    g.fillStyle = dark
    g.fillRect(0, 0, width, height)
    vignetteKey = key
  }
  ctx.drawImage(vignette, 0, 0, width, height)
  const tile = grainTile()
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = 0.05
  const ox = (Math.random() * 128) | 0
  const oy = (Math.random() * 128) | 0
  for (let y = -oy; y < height; y += 128) for (let x = -ox; x < width; x += 128) ctx.drawImage(tile, x, y)
  ctx.restore()
}

function draw() {
  if (themeId === 'off' || !width || !height) return
  const current = theme()
  if (rasterActive()) return
  drawAsciiScene(
    ctx,
    width,
    height,
    current,
    time,
    0.35 + 0.65 * (prefs.intensity / 100),
    current.focus ? { l: 0, r: 0, t: 0 } : { l: width * 0.27, r: width * 0.73, t: 40 },
    { glyphs: prefs.glyphs, scale: prefs.scale },
  )
  // Bright scenes under a dark app (and dark scenes under a light app) would swallow the UI text.
  const dark = appIsDark()
  if (current.light === dark) {
    ctx.fillStyle = dark ? 'rgba(4,4,6,.62)' : 'rgba(255,255,255,.66)'
    ctx.fillRect(0, 0, width, height)
  }
  if (current.shader) post()
}

function resize() {
  width = window.innerWidth
  height = window.innerHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  draw()
}

function tick(now) {
  frame = 0
  if (document.hidden || themeId === 'off' || prefs.paused) return
  if (!last) last = now
  if (now - last >= 33) {
    time += Math.min((now - last) / 1000, 0.1)
    last = now
    draw()
  }
  schedule()
}

function schedule() {
  if (!frame && !document.hidden && themeId !== 'off' && !prefs.paused && !rasterActive()) frame = requestAnimationFrame(tick)
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...prefs, theme: themeId }))
  } catch {
    /* storage unavailable: the wallpaper still works for this window */
  }
}

function setTheme(id, persist) {
  themeId = id
  prefs.theme = id
  const off = id === 'off'
  windowStyle.disabled = off
  if (off) {
    cancelAnimationFrame(frame)
    frame = 0
  } else if (rasterActive()) {
    cancelAnimationFrame(frame)
    frame = 0
  } else {
    last = 0
    resize()
    schedule()
  }
  syncLayers()
  if (persist) save()
  paintUi()
}

function mount() {
  document.head.appendChild(windowStyle)
  document.body.prepend(canvas)

  raster = document.createElement('video')
  raster.id = 'oc-ascii-raster'
  raster.muted = true
  raster.loop = true
  raster.playsInline = true
  raster.setAttribute('aria-hidden', 'true')
  Object.assign(raster.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    padding: '8%',
    boxSizing: 'border-box',
    objectFit: 'contain',
    objectPosition: 'center',
    backgroundColor: '#7d1d10',
    zIndex: '-1',
    pointerEvents: 'none',
    display: 'none',
  })
  document.body.prepend(raster)
  raster.addEventListener('error', () => {
    const id = raster.dataset.theme
    if (!id) return
    rasterBroken.add(id)
    if (themeId !== id) return
    syncLayers()
    last = 0
    resize()
    schedule()
  })

  if (prefs.theme === 'off') {
    canvas.style.display = 'none'
    windowStyle.disabled = true
  } else {
    resize()
    if (reduceMotion.matches) prefs.paused = true
    schedule()
  }
  syncLayers()

  addEventListener('resize', () => {
    if (!resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0
        resize()
      })
  })

  new MutationObserver(() => draw()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-color-scheme'],
  })

  document.addEventListener('visibilitychange', () => {
    last = 0
    if (document.hidden) {
      cancelAnimationFrame(frame)
      frame = 0
    } else schedule()
  })

  addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 'w') {
        event.preventDefault()
        toggleUi()
      }
    },
    true,
  )

  buildUi()
}

function buildUi() {
  const host = document.createElement('div')
  host.id = 'oc-ascii-ui'
  Object.assign(host.style, { position: 'fixed', inset: '0', zIndex: '2147483647', pointerEvents: 'none' })
  const shadow = host.attachShadow({ mode: 'open' })
  shadow.innerHTML = `
    <style>
      :host { all: initial }
      * { box-sizing: border-box }
      .fab {
        position: fixed; right: 14px; bottom: 14px; width: 30px; height: 30px; border-radius: 50%;
        border: 1px solid rgba(255,255,255,.16); background: rgba(18,18,20,.6); color: #e2e2e2;
        font: 13px/1 ui-sans-serif, system-ui, sans-serif; cursor: pointer; opacity: .5; pointer-events: auto;
        backdrop-filter: blur(8px); transition: opacity .15s ease, transform .15s ease;
      }
      .fab:hover, .fab:focus-visible { opacity: 1; transform: scale(1.06) }
      .panel {
        position: fixed; top: 46px; right: 16px; width: 338px; max-height: calc(100vh - 62px); display: flex; flex-direction: column;
        border: 1px solid rgba(255,255,255,.12); border-radius: 14px; background: rgba(12,12,15,.55);
        color: #ececec; font: 12px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
        backdrop-filter: blur(30px) saturate(1.3); box-shadow: 0 24px 70px rgba(0,0,0,.45);
        pointer-events: auto; overflow: hidden;
      }
      .panel[hidden] { display: none }
      header { display: flex; align-items: center; gap: 8px; padding: 14px 14px 10px }
      .title { flex: 1; font-size: 12px; font-weight: 600; letter-spacing: .01em }
      .close {
        width: 26px; height: 26px; border: 0; border-radius: 7px; background: transparent; color: #9a9a9a;
        font: 13px/1 ui-sans-serif, system-ui, sans-serif; cursor: pointer;
      }
      .close:hover { background: rgba(255,255,255,.08); color: #fff }
      .search {
        margin: 0 12px 8px; height: 28px; padding: 0 9px; border-radius: 7px; color: #eee;
        border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.05); font: inherit; outline: none;
      }
      .search:focus { border-color: rgba(255,255,255,.35) }
      .list { flex: 1; overflow-y: auto; padding: 0 8px 8px; scrollbar-width: thin }
      .list::-webkit-scrollbar { width: 6px }
      .list::-webkit-scrollbar-track { background: transparent }
      .list::-webkit-scrollbar-thumb { background: rgba(255,255,255,.14); border-radius: 3px }
      .list::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,.26); background-clip: content-box }
      .group {
        position: sticky; top: 0; z-index: 1; padding: 8px 5px 4px; background: rgba(12,12,15,.72); backdrop-filter: blur(6px);
        color: #868686; font-size: 9.5px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase;
      }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2px }
      .item {
        display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 7px; overflow: hidden;
        border: 1px solid transparent; border-radius: 7px; background: transparent; color: #d8d8d8;
        font: inherit; text-align: left; cursor: pointer;
      }
      .item:hover { background: rgba(255,255,255,.07) }
      .item[aria-selected="true"] { border-color: rgba(255,255,255,.35); background: rgba(255,255,255,.1); color: #fff }
      .item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
      .dot { flex: 0 0 8px; width: 8px; height: 8px; border-radius: 50% }
      .empty { padding: 14px 6px; color: #8a8a8a; text-align: center }
      footer { border-top: 1px solid rgba(255,255,255,.08); padding: 9px 12px 11px; display: grid; gap: 8px }
      .row { display: flex; align-items: center; gap: 8px }
      .row label { display: flex; align-items: center; gap: 6px; color: #a4a4a4; font-size: 10.5px }
      .row label:first-child { flex: 1 }
      select {
        height: 24px; padding: 0 4px; border-radius: 6px; color: #e8e8e8; font: inherit;
        border: 1px solid rgba(255,255,255,.13); background: rgba(255,255,255,.06); outline: none;
      }
      input[type="range"] { flex: 1; height: 18px; background: transparent; -webkit-appearance: none; appearance: none }
      input[type="range"]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: rgba(255,255,255,.16) }
      input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; margin-top: -4px; border-radius: 50%; background: #ececec; box-shadow: 0 1px 3px rgba(0,0,0,.5) }
      .btn {
        height: 26px; padding: 0 10px; border-radius: 7px; border: 1px solid rgba(255,255,255,.14);
        background: rgba(255,255,255,.06); color: #e4e4e4; font: inherit; cursor: pointer;
      }
      .btn:hover { background: rgba(255,255,255,.12) }
      .hint { margin-left: auto; color: #7e7e7e; font-size: 10px; white-space: nowrap; max-width: 150px; overflow: hidden; text-overflow: ellipsis }
    </style>
    <button class="fab" type="button" title="ASCII wallpaper (Ctrl+Alt+W)" aria-label="ASCII wallpaper">▚</button>
    <section class="panel" role="dialog" aria-label="ASCII wallpaper" hidden>
      <header>
        <span class="title">ASCII wallpaper</span>
        <button class="close" type="button" aria-label="Close">✕</button>
      </header>
      <input class="search" type="search" placeholder="Search themes" aria-label="Search themes" />
      <div class="list" role="listbox" aria-label="Themes"></div>
      <footer>
        <div class="row scene-only">
          <label>Glyphs <select class="glyphs">${GLYPHS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
          <label>Density <select class="scale">${SCALES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        </div>
        <div class="row scene-only"><label>Intensity <input class="intensity" type="range" min="20" max="100" step="1" /></label></div>
        <div class="row"><label>Opacity <input class="opacity" type="range" min="10" max="100" step="1" /></label></div>
        <div class="row">
          <button class="btn pause" type="button" aria-pressed="false">Pause</button>
          <button class="btn off" type="button">Turn off</button>
          <span class="hint">Ctrl+Alt+W</span>
        </div>
      </footer>
    </section>`

  const q = (selector) => shadow.querySelector(selector)
  const panel = q('.panel')
  const list = q('.list')
  const search = q('.search')
  const pause = q('.pause')
  const glyphs = q('.glyphs')
  const scale = q('.scale')
  const intensity = q('.intensity')
  const opacity = q('.opacity')
  const hint = q('.hint')
  if (OC_THEMES.length <= 1) search.style.display = 'none'

  // Reports the first opaque layer above the canvas at the centre of the window.
  function coveredBy() {
    const element = document.elementFromPoint(Math.round(innerWidth / 2), Math.round(innerHeight / 2))
    const found = []
    for (let node = element; node && node !== document.documentElement && found.length < 2; node = node.parentElement) {
      const bg = getComputedStyle(node).backgroundColor
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        found.push(typeof node.className === 'string' && node.className ? node.className.split(' ').slice(0, 4).join('.') : node.tagName)
      }
    }
    return found
  }

  glyphs.value = prefs.glyphs
  scale.value = prefs.scale
  intensity.value = String(prefs.intensity)
  opacity.value = String(prefs.opacity)

  function items() {
    return [...list.querySelectorAll('.item')]
  }

  function paint() {
    for (const item of items()) item.setAttribute('aria-selected', String(item.dataset.id === themeId))
    pause.textContent = prefs.paused ? 'Play' : 'Pause'
    pause.setAttribute('aria-pressed', String(prefs.paused))
    const scene = !rasterActive()
    for (const row of shadow.querySelectorAll('.scene-only')) row.style.display = scene ? '' : 'none'
  }
  paintUi = paint

  function renderList() {
    const query = search.value.trim().toLowerCase()
    const matches = OC_THEMES.filter((t) => !query || t.name.toLowerCase().includes(query))
    const groups = [
      ['Dark', matches.filter((t) => !t.light)],
      ['Light', matches.filter((t) => t.light)],
    ]
    list.innerHTML =
      groups
        .filter(([, themes]) => themes.length)
        .map(
          ([name, themes]) => `<div class="group">${name}</div><div class="grid">${themes
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(
              (t) =>
                `<button class="item" type="button" role="option" data-id="${t.id}" aria-selected="false" title="${t.name}">` +
                `<i class="dot" style="--a:${t.sky};--b:${t.glyph};background:linear-gradient(135deg,${t.sky},${t.glyph})"></i>` +
                `<span>${t.name}</span></button>`,
            )
            .join('')}</div>`,
        )
        .join('') || '<div class="empty">No theme matches that search.</div>'
    paint()
  }

  function preview(id) {
    if (id !== themeId) setTheme(id, false)
  }

  function open() {
    restoreId = themeId
    panel.hidden = false
    search.value = ''
    renderList()
    search.focus()
    const cover = coveredBy()
    hint.textContent = cover.length ? 'tertutup: ' + cover[0].slice(0, 42) : 'Ctrl+Alt+W'
    hint.style.color = cover.length ? '#ff8a80' : ''
  }

  function close(restore) {
    if (panel.hidden) return
    panel.hidden = true
    if (restore) setTheme(restoreId, false)
    paint()
  }

  function togglePanel() {
    if (panel.hidden) open()
    else close(false)
  }
  toggleUi = togglePanel

  q('.fab').addEventListener('click', togglePanel)
  q('.close').addEventListener('click', () => close(false))

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.stopPropagation()
      close(true)
    }
  })

  list.addEventListener('mouseover', (event) => {
    const item = event.target.closest('.item')
    if (item) preview(item.dataset.id)
  })
  list.addEventListener('focusin', (event) => {
    const item = event.target.closest('.item')
    if (item) preview(item.dataset.id)
  })
  list.addEventListener('click', (event) => {
    const item = event.target.closest('.item')
    if (!item) return
    setTheme(item.dataset.id, true)
    close(false)
  })
  list.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const all = items()
    const index = all.indexOf(document.activeElement)
    if (index < 0) return
    event.preventDefault()
    all[Math.max(0, Math.min(all.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))].focus()
  })

  search.addEventListener('input', renderList)
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      const first = items()[0]
      if (first) {
        setTheme(first.dataset.id, true)
        close(false)
      }
    }
  })

  glyphs.addEventListener('change', () => {
    prefs.glyphs = glyphs.value
    save()
    draw()
  })
  scale.addEventListener('change', () => {
    prefs.scale = scale.value
    save()
    draw()
  })
  intensity.addEventListener('input', () => {
    prefs.intensity = Number(intensity.value)
    draw()
  })
  intensity.addEventListener('change', save)
  opacity.addEventListener('input', () => {
    prefs.opacity = Number(opacity.value)
    applyOpacity()
  })
  opacity.addEventListener('change', save)
  pause.addEventListener('click', () => {
    prefs.paused = !prefs.paused
    save()
    if (!prefs.paused) {
      last = 0
      schedule()
    }
    paint()
  })
  q('.off').addEventListener('click', () => {
    setTheme('off', true)
    close(false)
  })

  document.documentElement.appendChild(host)
  paint()
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true })
else mount()
