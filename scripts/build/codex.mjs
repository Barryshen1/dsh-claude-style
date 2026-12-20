/** Build the standalone Codex marketplace from the DSH palette manager (D36, D43, D97). */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import esbuild from 'esbuild'
import { ROOT, loadModule } from '../shared/ts-module.mjs'
import { motionValues } from '../shared/motion-tokens.mjs'
import { checkLinkResolution, checkPaletteCards, checkPaletteContrast } from './palette-checks.mjs'
import { loadTokens, tokenSheet } from './theme-tokens.mjs'

const client = path.join(ROOT, 'packages/client/src')
const codex = path.join(ROOT, 'packages/codex')
const target = path.join(ROOT, 'lib/codex')
const plugin = path.join(target, 'plugins/codex-style')
const skill = path.join(plugin, 'skills/codex-style')
const read = file => fs.readFileSync(file, 'utf8')
const config = path.join(codex, 'tsconfig.json')
execFileSync(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', config], { stdio: 'inherit' })

const constants = loadModule('packages/client/src/constants.ts')
const { PALETTE_EDGES } = loadModule('packages/contracts/src/palette-schemes.ts')
const doc = loadTokens(client)
checkPaletteCards(doc, { presets: constants.PALETTE_PRESETS, brands: constants.BRANDS, brandDefaults: constants.BRAND_DEFAULT_PRESETS })
checkPaletteContrast(doc)
checkLinkResolution(doc)
const gates = {
  palette: { attribute: constants.PALETTE_ATTR, claude: constants.PALETTE_CLAUDE, host: constants.PALETTE_HOST },
  paletteCard: { attribute: constants.PALETTE_CARD_ATTR },
  customEdges: { attribute: constants.CUSTOM_EDGES_ATTR, values: PALETTE_EDGES },
  brand: { attribute: constants.BRAND_ATTR, defaults: constants.BRAND_DEFAULT_PRESETS },
  typeface: { attribute: constants.TYPEFACE_ATTR, claude: constants.TYPEFACE_CLAUDE, system: constants.TYPEFACE_SYSTEM, host: constants.TYPEFACE_HOST },
}

// DSH normally gets its settings store, controls and locale from the web host.
// Keep these bindings local to the Codex target and the settings feature.
const bindings = {
  name: 'codex-appearance',
  setup(build) {
    build.onResolve({ filter: /^virtual:dsh-claude-style\/generated$/ }, () => ({ path: 'palette', namespace: 'codex' }))
    build.onLoad({ filter: /.*/, namespace: 'codex' }, () => ({
      loader: 'json', contents: JSON.stringify({ PALETTE_CARDS: doc.palette.cards, MOTION: motionValues(doc) }),
    }))
    build.onResolve({ filter: /^(@deepseek-ai\/dsh-client-ui-primitives|\.\.\/\.\.\/core\/prefs|\.\/(copy|settings-controls))$/ }, args => {
      if (args.path === '@deepseek-ai/dsh-client-ui-primitives') {
        return { path: path.join(ROOT, 'node_modules', args.path, 'src/client/useModalLayer.ts') }
      }
      if (args.resolveDir !== path.join(client, 'features/settings')) return
      const replacement = { '../../core/prefs': 'preferences.ts', './copy': 'copy.ts', './settings-controls': 'controls.tsx' }
      return { path: path.join(codex, 'src', replacement[args.path]) }
    })
  },
}

const notices = [read(path.join(ROOT, 'LICENSE')).split('\n---')[0], ...[
  'react', 'react-dom', 'scheduler', '@deepseek-ai/dsh-client-ui-primitives',
].map(name => name + '\n' + read(path.join(ROOT, 'node_modules', name, 'LICENSE')))].join('\n\n')

async function bundle(entry, platform) {
  const result = await esbuild.build({
    entryPoints: [path.join(codex, 'src', entry)], tsconfig: config,
    platform, target: 'es2022', format: platform === 'browser' ? 'iife' : 'cjs',
    bundle: true, write: false, minify: true, metafile: true, plugins: [bindings],
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const inputs = Object.keys(result.metafile.inputs)
  if (inputs.some(file => /features\/sodium|sheet-rewrite|packages\/assets/.test(file))) throw new Error('Unexpected asset or rendering engine dependency')
  if (platform === 'browser') {
    for (const component of ['palette-cards', 'palette-manager', 'palette-editor', 'scheme-modal']) {
      if (!inputs.some(file => file.endsWith('/settings/' + component + '.ts'))) throw new Error('Missing DSH component ' + component)
    }
  }
  return result.outputFiles[0].text
}

const app = await bundle('app.tsx', 'browser')
const command = await bundle('command.ts', 'node')
const sheets = [
  'shared/motion', 'shared/segment-control', 'shared/sliding-pill', 'shared/modal-host',
  'features/settings/settings', 'features/settings/settings-cards', 'features/settings/settings-brand',
  'features/settings/palette-schemes', 'features/settings/palette-editor',
].map(file => read(path.join(client, file + '.css')))
const css = esbuild.transformSync([
  tokenSheet(doc, gates, {}), ...sheets, read(path.join(codex, 'src/app.css')),
].join('\n'), { loader: 'css', minify: true, target: 'chrome120' }).code

const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>DSH Claude Style · Codex</title><link rel="icon" href="data:,">
<style>${css}</style></head>
<body data-dsh-claude-style data-dsh-claude-palette="claude"><div id="root"></div>
<script>${app}</script>
<!--
${notices}
-->
</body></html>\n`

fs.mkdirSync(path.join(target, '.agents/plugins'), { recursive: true })
fs.copyFileSync(path.join(codex, 'marketplace.json'), path.join(target, '.agents/plugins/marketplace.json'))
fs.cpSync(path.join(codex, 'plugin'), plugin, { recursive: true })
for (const directory of ['assets', 'scripts']) fs.mkdirSync(path.join(skill, directory), { recursive: true })
fs.writeFileSync(path.join(plugin, 'NOTICE.txt'), notices)
fs.writeFileSync(path.join(skill, 'assets/DSH-Claude-Style.html'), html)
fs.writeFileSync(path.join(skill, 'scripts/dsh.cjs'), '/*\n' + notices.split('\n\nreact\n')[0] + '\n*/\n' + command)
fs.copyFileSync(path.join(codex, 'README.md'), path.join(target, 'README.md'))

const themes = [
  '# DSH Claude Style for Codex', '',
  'Save your current theme. Copy one whole block into **Settings → Appearance → Import** for its matching mode.', '',
  '先备份当前主题，再将完整代码块复制到 Codex「设置 → 外观 → 导入」中的对应模式。', '',
]
const labels = JSON.parse(read(path.join(client, 'features/settings/settings.copy.json')))
for (const { id } of doc.palette.cards) {
  const name = id[0].toUpperCase() + id.slice(1)
  const label = labels['brand' + name] ?? labels['palettePreset' + name]
  themes.push('## ' + (label.en === label.zh ? label.en : label.en + ' · ' + label.zh), '')
  for (const mode of ['light', 'dark']) {
    const wire = execFileSync(process.execPath, [path.join(skill, 'scripts/dsh.cjs'), id, mode], { encoding: 'utf8' })
    themes.push(mode === 'light' ? 'Light · 浅色' : 'Dark · 深色', '', '```text', wire.trim(), '```', '')
  }
}
fs.writeFileSync(path.join(target, 'THEMES.md'), themes.join('\n'))
console.log('Built Codex marketplace in lib/codex')
