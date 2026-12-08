// Batch: reference image -> ASCII shader GIF -> WebM for every procedural theme.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const REFS = path.join(ROOT, 'refs')
const OUT = path.join(ROOT, 'assets', 'rasters')
fs.mkdirSync(REFS, { recursive: true })
fs.mkdirSync(OUT, { recursive: true })

const FFMPEG = execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], {
  encoding: 'utf8',
}).trim()

const THEMES = [
  ['clouds', 'cumulus clouds blue sky'],
  ['aurora', 'aurora borealis'],
  ['lagoon', 'Bora Bora lagoon aerial'],
  ['koi', 'koi pond'],
  ['jelly', 'jellyfish underwater'],
  ['boats', 'paper boat floating water'],
  ['sakura', 'cherry blossom'],
  ['fireflies', 'firefly night forest'],
  ['moon', 'full moon night'],
  ['dunes', 'sand dunes desert'],
  ['rain', 'rain droplets glass'],
  ['snow', 'snowfall forest'],
  ['lanterns', 'sky lantern festival'],
  ['meadow', 'wildflower meadow'],
  ['galaxy', 'spiral galaxy'],
  ['bamboo', 'bamboo forest'],
  ['code', 'programming code monitor'],
  ['tide', 'ocean waves beach'],
  ['autumn', 'autumn leaves forest'],
  ['alpine', 'Alpine mountain landscape sunrise'],
  ['retro', 'sunset palm trees'],
  ['lava', 'lava lamp'],
  ['catnap', 'sleeping cat'],
  ['supercell', 'supercell thunderstorm'],
  ['vents', 'black smoker chimney'],
  ['candles', 'candle flame dark'],
  ['neon', 'neon signs night'],
  ['blackhole', 'black hole'],
  ['volcano', 'volcano eruption'],
  ['starry', 'starry night sky'],
  ['radar', 'radar screen'],
  ['saturn', 'saturn planet'],
  ['kelp', 'kelp forest'],
  ['glitch', 'glitch art'],
  ['peacock', 'peacock feather'],
  ['blueprint', 'architectural blueprint'],
  ['stainedglass', 'stained glass window'],
  ['inkwash', 'ink wash painting'],
  ['glacier', 'ice cave'],
  ['balloons', 'hot air balloon'],
  ['reef', 'coral reef'],
  ['popart', 'pop art'],
  ['cranes', 'origami crane'],
  ['tea', 'matcha tea'],
  ['oasis', 'desert oasis'],
  ['lavender', 'lavender field'],
  ['windmills', 'windmill'],
  ['island', 'tropical island beach'],
  ['opart', 'op art'],
  ['zen', 'zen garden'],
  ['winter', 'snowy cabin'],
  ['christmas', 'Christmas tree lights decoration'],
  ['santa', 'Santa Claus illustration vintage'],
]

const log = (message) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`)
const manifest = []

for (const [id, query] of THEMES) {
  const webm = path.join(OUT, `${id}.webm`)
  if (fs.existsSync(webm)) {
    log(`skip ${id} (exists)`)
    continue
  }
  const ref = path.join(REFS, `${id}.jpg`)
  const prepped = path.join(REFS, `${id}-prep.jpg`)
  const gif = path.join(REFS, `${id}.gif`)
  try {
    if (!fs.existsSync(ref)) {
      const fetched = execFileSync('node', [path.join(ROOT, 'tools', 'fetch-ref.mjs'), query, ref], { encoding: 'utf8' })
      log(`ref ${id}: ${fetched.trim()}`)
    }
    execFileSync('python', [path.join(ROOT, 'tools', 'prep.py'), ref, prepped], { encoding: 'utf8' })
    execFileSync(
      'python',
      [
        path.join(ROOT, 'tools', 'convert_to_ascii_shader.py'),
        prepped,
        gif,
        '--cols', '110',
        '--scale', '1.0',
        '--frames', '16',
        '--duration', '90',
        '--no-rain',
        '--edge-thresh', '0.13',
        '--bloom', '0.85',
        '--cell-shade', '0.42',
        '--gamma', '0.75',
        '--vignette', '0.28',
      ],
      { encoding: 'utf8' },
    )
    execFileSync(
      FFMPEG,
      ['-y', '-loglevel', 'error', '-i', gif, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '34', '-pix_fmt', 'yuv420p', '-an', '-row-mt', '1', '-cpu-used', '2', webm],
      { encoding: 'utf8' },
    )
    const bytes = fs.statSync(webm).size
    manifest.push({ id, file: `${id}.webm`, bytes })
    log(`done ${id} ${Math.round(bytes / 1024)} KB`)
    fs.rmSync(gif, { force: true })
  } catch (error) {
    log(`FAIL ${id}: ${String(error.message).split('\n')[0]}`)
  }
}

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2))
log(`finished ${manifest.length} new rasters`)
