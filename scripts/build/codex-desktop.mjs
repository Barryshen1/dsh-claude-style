/** Build this fork's local macOS client. No existing app bundle is edited. */
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import esbuild from 'esbuild'
import { ROOT } from '../shared/ts-module.mjs'
import { loadTokens } from './theme-tokens.mjs'

if (process.platform !== 'darwin') throw new Error('Codex DSH requires macOS and the Xcode command line tools.')
const client = path.join(ROOT, 'packages/client/src')
const desktop = path.join(ROOT, 'packages/codex/desktop')
const app = path.join(ROOT, 'lib/codex-desktop/Codex DSH.app')
const contents = path.join(app, 'Contents')
const resources = path.join(contents, 'Resources')
const bin = path.join(contents, 'MacOS/CodexDSH')
const cache = path.join(ROOT, '.debug/cache/swift')
const read = file => fs.readFileSync(file, 'utf8')
for (const dir of [resources, path.dirname(bin), cache]) fs.mkdirSync(dir, { recursive: true })

const deepseek = loadTokens(client).palette.cards.find(card => card.id === 'deepseek')
function tokens(mode) {
  return ['canvas', 'text', 'sidebar', 'bubble', 'link', 'code', 'accent'].map(name =>
    '--' + name + ':' + (deepseek[name][mode] ?? deepseek[name])).join(';')
}

const result = await esbuild.build({
  entryPoints: [path.join(desktop, 'app.jsx')],
  bundle: true, jsx: 'automatic', minify: true, write: false, target: 'safari16',
  outdir: resources, loader: { '.svg': 'dataurl', '.png': 'dataurl', '.woff2': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"' },
})
const source = ext => result.outputFiles.find(file => file.path.endsWith(ext)).text
const js = source('.js').replaceAll(/<\/script/gi, '<\\/script')
const sha = createHash('sha256').update(js).digest('base64')
const css = ':root{'+tokens('light')+'} :root[data-theme="dark"]{'+tokens('dark')+'}' +
  '@media(prefers-color-scheme:dark){:root:not([data-theme="light"]){'+tokens('dark')+'}}' + source('.css')
fs.writeFileSync(path.join(resources, 'desktop.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-' + sha +
  '\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; base-uri \'none\'; form-action \'none\'">' +
  '<style>' + css + '</style></head><body data-dsh-claude-style data-dsh-claude-home-layout="studio">' +
  '<div id="app"></div><script>' + js + '</script></body></html>')
fs.writeFileSync(path.join(resources, 'Notices.txt'), [
  read(path.join(ROOT, 'LICENSE')), read(path.join(ROOT, 'packages/assets/src/fonts/OFL.txt')),
  ...['react', 'react-dom', 'scheduler', 'dompurify', 'marked'].map(pkg => pkg + '\n' + read(path.join(ROOT, 'node_modules', pkg, 'LICENSE'))),
].join('\n\n'))
fs.copyFileSync(path.join(desktop, 'Info.plist'), path.join(contents, 'Info.plist'))
const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit' })
const swift = path.join(desktop, 'Main.swift')
if (!fs.existsSync(bin) || fs.statSync(swift).mtimeMs > fs.statSync(bin).mtimeMs) {
  run('swiftc', ['-swift-version', '5', '-module-cache-path', cache, '-O', swift, '-o', bin])
}
const icon = path.join(resources, 'AppIcon.icns')
if (!fs.existsSync(icon) || fs.statSync(path.join(desktop, 'Icon.swift')).mtimeMs > fs.statSync(icon).mtimeMs) {
  const dir = path.join(cache, 'CodexDSH.iconset')
  fs.mkdirSync(dir, { recursive: true })
  run('swift', ['-module-cache-path', cache, path.join(desktop, 'Icon.swift'), path.join(ROOT, 'packages/assets/src/brand/deepseek-mark.svg'), dir])
  run('iconutil', ['-c', 'icns', dir, '-o', icon])
}
run('codesign', ['--force', '--sign', '-', app])
run('codesign', ['--verify', '--strict', app])
console.log(app)
