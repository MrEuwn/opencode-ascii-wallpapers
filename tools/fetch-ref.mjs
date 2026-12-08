// Fetch a reference image for a theme from Wikimedia Commons and save it.
import fs from 'node:fs'
import path from 'node:path'

const query = process.argv[2]
const out = process.argv[3]
const api =
  'https://commons.wikimedia.org/w/api.php?' +
  new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `filetype:bitmap ${query}`,
    gsrnamespace: '6',
    gsrlimit: '12',
    prop: 'imageinfo',
    iiprop: 'url|size',
    iiurlwidth: '1600',
    format: 'json',
    origin: '*',
  })

const res = await fetch(api, { headers: { 'User-Agent': 'opencode-ascii-wallpapers/1.0 (personal wallpaper)' } })
if (!res.ok) throw new Error('commons ' + res.status)
const data = await res.json()
const pages = Object.values(data.query?.pages || {})

const ranked = pages
  .map((page) => {
    const info = page.imageinfo?.[0]
    if (!info) return null
    const url = info.thumburl || info.url
    const w = info.thumbwidth || info.width
    const h = info.thumbheight || info.height
    return { url, w, h, title: page.title, page: info.descriptionurl }
  })
  .filter((x) => x && x.w >= 1100 && x.w > x.h)
  .sort((a, b) => b.w - a.w)

for (const item of ranked) {
  try {
    const img = await fetch(item.url, { headers: { 'User-Agent': 'opencode-ascii-wallpapers/1.0' } })
    if (!img.ok) continue
    const type = img.headers.get('content-type') || ''
    if (!/image\/(jpeg|png|webp)/.test(type)) continue
    const buf = Buffer.from(await img.arrayBuffer())
    if (buf.length < 40000) continue
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, buf)
    fs.appendFileSync(
      path.join(path.dirname(out), '..', 'refs', 'credits.jsonl'),
      JSON.stringify({ file: path.basename(out), title: item.title, page: item.page, bytes: buf.length }) + '\n',
    )
    console.log(JSON.stringify({ saved: out, bytes: buf.length, title: item.title, page: item.page }))
    process.exit(0)
  } catch {}
}
throw new Error('no usable image')
