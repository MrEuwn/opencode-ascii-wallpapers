#!/usr/bin/env node
/* OpenCode ASCII wallpapers installer.
   Marks the app's preload as asar-unpacked and drops a patched copy in app.asar.unpacked,
   so the app keeps launching from its normal shortcut after each install. */
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import crypto from 'node:crypto'
import { execSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const MARK = 'opencode-ascii-wallpapers'
const BACKUP = path.join(ROOT, 'backup')

const arg = (name) => {
  const i = process.argv.indexOf(name)
  return i > 0 ? process.argv[i + 1] : undefined
}
const command = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : 'install'

function fail(message) {
  console.error(`\n  ${message}\n`)
  process.exit(1)
}

function findApp(custom) {
  const candidates = [
    custom,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'ai.opencode.desktop'),
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'OpenCode'),
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'OpenCode'),
  ].filter(Boolean)
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'resources', 'app.asar'))) return dir
  }
  const rune = candidates.find(
    (dir) =>
      fs.existsSync(path.join(dir, 'opencode-desktop.exe')) ||
      fs.existsSync(path.join(dir, 'opencode-desktop.dll')),
  )
  if (rune) {
    fail(
      'This is OpenCode desktop 2.6+ (Rune engine).\n' +
        '  2.6.0 removed Electron, so there is no resources/app.asar to patch and this mod cannot be installed.\n' +
        '  Supported: Electron builds 2.4.x - 2.5.1 (v2.5.1 installer: github.com/anomalyco/opencode/releases/tag/v2.5.1).',
    )
  }
  fail('OpenCode desktop not found. Pass --app "C:\\path\\to\\ai.opencode.desktop".')
}

function appRunning(dir) {
  if (process.platform !== 'win32') return false
  try {
    const paths = execSync('powershell -NoProfile -Command "(Get-Process OpenCode -ErrorAction SilentlyContinue).Path"', {
      encoding: 'utf8',
    })
    return paths
      .split(/\r?\n/)
      .map((line) => line.trim().toLowerCase())
      .some((line) => line.startsWith(path.join(dir, 'opencode.exe').toLowerCase()))
  } catch {
    return false
  }
}

function appVersion(dir) {
  try {
    return fs.readFileSync(path.join(dir, 'resources', 'opencode-cli.version'), 'utf8').trim()
  } catch {
    return 'unknown'
  }
}

function readAsar(asar, mode = 'r') {
  const fd = fs.openSync(asar, mode)
  const head = Buffer.alloc(16)
  fs.readSync(fd, head, 0, 16, 0)
  if (head.readUInt32LE(0) !== 4) throw new Error('Unrecognised asar header.')
  const jsonLen = head.readUInt32LE(12)
  const json = Buffer.alloc(jsonLen)
  fs.readSync(fd, json, 0, jsonLen, 16)
  const header = JSON.parse(json.toString('utf8'))
  return { fd, jsonLen, json, header, dataBase: 8 + head.readUInt32LE(4) }
}

function preloadEntry(header) {
  const entry = header.files?.out?.files?.preload?.files?.['index.cjs']
  if (!entry || typeof entry.size !== 'number') throw new Error('Preload entry not found in app.asar.')
  return entry
}

function unpackedPath(dir) {
  return path.join(dir, 'resources', 'app.asar.unpacked', 'out', 'preload', 'index.cjs')
}

function rasterUri() {
  const file = path.join(ROOT, 'assets', 'crimson-halo-shader.webm')
  return fs.existsSync(file) ? 'data:video/webm;base64,' + fs.readFileSync(file).toString('base64') : ''
}

function rasterBase(dir) {
  const folder = path.join(dir, 'resources', 'app.asar.unpacked', 'opencode-ascii', 'rasters') + path.sep
  return pathToFileURL(folder).href
}

function syncRasters(dir) {
  const source = path.join(ROOT, 'assets', 'rasters')
  if (!fs.existsSync(source)) return
  const target = path.join(dir, 'resources', 'app.asar.unpacked', 'opencode-ascii', 'rasters')
  fs.mkdirSync(target, { recursive: true })
  fs.cpSync(source, target, { recursive: true, force: true })
}

function bundle(base, raster) {
  const themes = fs.readFileSync(path.join(ROOT, 'src', 'themes.json'), 'utf8')
  const scenes = fs.readFileSync(path.join(ROOT, 'vendor', 'wallpaper-scenes.js'), 'utf8')
  const wallpaper = fs.readFileSync(path.join(ROOT, 'src', 'wallpaper.js'), 'utf8')
  const code = `\n/* ${MARK}:start */\n;(()=>{\n'use strict';\nconst OC_THEMES=${themes};const OC_BASE=${JSON.stringify(base)};const OC_RASTER=${JSON.stringify(raster)};\n${scenes}\n${wallpaper}\n})();\n/* ${MARK}:end */\n`
  new vm.Script(code) // fail early on a syntax error instead of breaking the app
  return code
}

function install() {
  const dir = findApp(arg('--app'))
  const live = process.argv.includes('--live')
  if (appRunning(dir) && !live) fail('Close OpenCode desktop first, then run this again (or pass --live and restart it afterwards).')
  const asar = path.join(dir, 'resources', 'app.asar')
  const version = appVersion(dir)
  const { fd, jsonLen, json, header, dataBase } = readAsar(asar, 'r+')
  try {
    const entry = preloadEntry(header)
    if (entry.unpacked) {
      if (!process.argv.includes('--force')) {
        console.log('\n  Already installed for OpenCode ' + version + '. Nothing to do.\n')
        return
      }
      const original = Buffer.alloc(entry.size)
      fs.readSync(fd, original, 0, entry.size, dataBase + Number(entry.offset))
      fs.writeFileSync(unpackedPath(dir), original.toString('utf8') + bundle(rasterBase(dir), rasterUri()))
      syncRasters(dir)
      console.log('\n  Refreshed the wallpaper bundle; restart OpenCode to see it.\n')
      return
    }
    const original = Buffer.alloc(entry.size)
    fs.readSync(fd, original, 0, entry.size, dataBase + Number(entry.offset))
    if (!original.includes('exposeInMainWorld')) throw new Error('Preload does not look like the OpenCode preload.')

    const patchedHeader = Buffer.from(
      JSON.stringify(
        (() => {
          const copy = JSON.parse(json.toString('utf8'))
          const file = preloadEntry(copy)
          delete file.integrity
          file.unpacked = true
          return copy
        })(),
      ),
      'utf8',
    )
    if (patchedHeader.length > jsonLen) throw new Error('Header no longer fits the archive slot.')

    fs.mkdirSync(BACKUP, { recursive: true })
    const backupFile = path.join(BACKUP, `header-${version}-${Date.now()}.bin`)
    const head = Buffer.alloc(16 + jsonLen)
    fs.readSync(fd, head, 0, head.length, 0)
    fs.writeFileSync(backupFile, head)

    const target = unpackedPath(dir)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    if (fs.existsSync(target) && !fs.readFileSync(target, 'utf8').includes(MARK)) {
      fs.copyFileSync(target, target + '.bak')
    }
    fs.writeFileSync(target, original.toString('utf8') + bundle(rasterBase(dir), rasterUri()))
    syncRasters(dir)

    const padded = Buffer.alloc(jsonLen, 0x20)
    patchedHeader.copy(padded)
    fs.writeSync(fd, padded, 0, jsonLen, 16)

    fs.writeFileSync(
      path.join(BACKUP, 'receipt.json'),
      JSON.stringify(
        {
          mark: MARK,
          app: dir,
          version,
          jsonLen,
          headerBackup: path.basename(backupFile),
          originalSha: crypto.createHash('sha256').update(json).digest('hex'),
          patchedSha: crypto.createHash('sha256').update(padded).digest('hex'),
          installedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    )

    verify(dir)
    console.log(`\n  Installed for OpenCode ${version}.\n  Open the app normally and press Ctrl+Alt+W to pick a theme.\n`)
  } finally {
    fs.closeSync(fd)
  }
}

function verify(dir) {
  const { fd, header, jsonLen } = readAsar(path.join(dir, 'resources', 'app.asar'))
  fs.closeSync(fd)
  const entry = preloadEntry(header)
  if (!entry.unpacked) throw new Error('Patch did not stick.')
  const target = unpackedPath(dir)
  if (!fs.existsSync(target) || !fs.readFileSync(target, 'utf8').includes(MARK)) {
    throw new Error('Unpacked preload is missing.')
  }
  if (jsonLen < 16) throw new Error('Header looks wrong.')
}

function uninstall() {
  const dir = findApp(arg('--app'))
  if (appRunning(dir)) fail('Close OpenCode desktop first, then run this again.')
  const receiptFile = path.join(BACKUP, 'receipt.json')
  if (!fs.existsSync(receiptFile)) fail('No install receipt found; this mod was never installed from this folder.')
  const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'))
  const version = appVersion(dir)
  if (receipt.version !== version) {
    fail(`OpenCode is now ${version} but the mod was installed for ${receipt.version}. The update already replaced the asar, so there is nothing to restore.`)
  }
  const asar = path.join(dir, 'resources', 'app.asar')
  const fd = fs.openSync(asar, 'r+')
  try {
    const current = Buffer.alloc(receipt.jsonLen)
    fs.readSync(fd, current, 0, current.length, 16)
    if (crypto.createHash('sha256').update(current).digest('hex') !== receipt.patchedSha) {
      throw new Error('app.asar header changed since install; refusing to overwrite it.')
    }
    const backup = path.join(BACKUP, receipt.headerBackup)
    const original = fs.readFileSync(backup)
    fs.writeSync(fd, original, 0, original.length, 0)
  } finally {
    fs.closeSync(fd)
  }
  const target = unpackedPath(dir)
  if (fs.existsSync(target)) fs.rmSync(target)
  fs.rmSync(path.join(dir, 'resources', 'app.asar.unpacked', 'opencode-ascii'), { recursive: true, force: true })
  for (const folder of [path.dirname(target), path.dirname(path.dirname(target))]) {
    try {
      fs.rmdirSync(folder)
    } catch {}
  }
  fs.rmSync(receiptFile)
  console.log('\n  Restored the original OpenCode look.\n')
}

function status() {
  const dir = findApp(arg('--app'))
  const { fd, header } = readAsar(path.join(dir, 'resources', 'app.asar'))
  fs.closeSync(fd)
  const entry = preloadEntry(header)
  const target = unpackedPath(dir)
  const installed = Boolean(entry.unpacked) && fs.existsSync(target) && fs.readFileSync(target, 'utf8').includes(MARK)
  console.log(`\n  OpenCode ${appVersion(dir)} at ${dir}\n  ASCII wallpapers: ${installed ? 'installed' : 'not installed'}\n`)
}

try {
  if (command === 'install') install()
  else if (command === 'uninstall') uninstall()
  else if (command === 'status') status()
  else fail(`Unknown command "${command}". Use install, uninstall or status.`)
} catch (error) {
  fail(error.message)
}
