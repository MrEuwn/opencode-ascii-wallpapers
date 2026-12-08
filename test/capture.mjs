// Captures the main renderer of a running Electron app over the DevTools protocol.
import fs from 'node:fs'

const port = process.argv[2] || '9333'
const out = process.argv[3] || 'capture.png'

const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
const page = targets.find((t) => t.type === 'page' && /index\.html/.test(t.url)) || targets.find((t) => t.type === 'page')
if (!page) throw new Error('no page target: ' + JSON.stringify(targets.map((t) => [t.type, t.url])))

const socket = new WebSocket(page.webSocketDebuggerUrl)
let next = 0
const pending = new Map()
const events = []
socket.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message)
    pending.delete(message.id)
  } else events.push(message)
}
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++next
    pending.set(id, resolve)
    socket.send(JSON.stringify({ id, method, params }))
  })

await new Promise((resolve, reject) => {
  socket.onopen = resolve
  socket.onerror = reject
})

await send('Runtime.enable')
await send('Page.enable')
await new Promise((r) => setTimeout(r, 1800))
const shot = await send('Page.captureScreenshot', { format: 'png' })
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'))

const state = await send('Runtime.evaluate', {
  expression: `JSON.stringify({
    canvas: !!document.getElementById('oc-ascii-wallpaper'),
    canvasSize: (() => { const c = document.getElementById('oc-ascii-wallpaper'); return c ? [c.width, c.height] : null })(),
    ui: !!document.getElementById('oc-ascii-ui'),
    scheme: document.documentElement.dataset.colorScheme,
    rootBg: getComputedStyle(document.getElementById('root') || document.body).backgroundColor,
    htmlBg: getComputedStyle(document.documentElement).backgroundColor
  })`,
  returnByValue: true,
})
console.log('page:', page.title, page.url)
console.log('state:', state.result?.result?.value)
const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown')
if (errors.length) console.log('exceptions:', JSON.stringify(errors.map((e) => e.params?.exceptionDetails?.text)))
console.log('saved', out)
socket.close()
