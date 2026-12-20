import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { PALETTE_PRESETS, TYPEFACES } from '@dsh-claude-style/contracts/prefs'
import { parsePaletteScheme } from '@dsh-claude-style/contracts/palette-schemes'
import { defaults, preset, share } from './theme'
import type { Typeface } from './theme'

const usage = `node dsh.cjs <preset> light|dark [--accent '#rrggbb'] [--typeface claude|system|host] [--glass]
node dsh.cjs --scheme <path or -> light|dark
node dsh.cjs --list`

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean' }, list: { type: 'boolean' }, glass: { type: 'boolean' },
      scheme: { type: 'string' }, accent: { type: 'string' }, typeface: { type: 'string' },
    },
  })
  if (values.help) return console.log(usage)
  if (values.list) return console.log(PALETTE_PRESETS.join('\n'))
  const name = values.scheme === undefined ? positionals.shift() : null
  const [mode] = positionals
  if ((mode !== 'light' && mode !== 'dark') || positionals.length !== 1) throw new Error(usage)
  const typeface = TYPEFACES.find(face => face === (values.typeface ?? defaults.typeface))
  if (!typeface) throw new Error('Choose a typeface from ' + TYPEFACES.join(', '))
  const input = values.scheme === undefined ? preset(name!) :
    parsePaletteScheme(readFileSync(values.scheme === '-' ? 0 : values.scheme, 'utf8').trim(), PALETTE_PRESETS)
  const record = values.accent === undefined ? input :
    parsePaletteScheme(JSON.stringify({ ...input, accent: values.accent }), PALETTE_PRESETS)
  const original = name !== null && values.accent === undefined
  console.log(share(record, mode, original, { ...defaults, typeface: typeface as Typeface, solid: !values.glass }))
}

// The CLI reserves stdout for a single pasteable theme.
try { main() } catch (problem) {
  console.error(problem instanceof Error ? problem.message : String(problem))
  process.exitCode = 1
}
