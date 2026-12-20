import { PALETTE_PRESETS, TYPEFACE_CLAUDE, TYPEFACE_HOST, TYPEFACE_SYSTEM } from '@dsh-claude-style/contracts/prefs'
import { parsePaletteScheme } from '@dsh-claude-style/contracts/palette-schemes'
import type { PaletteScheme } from '@dsh-claude-style/contracts/palette-schemes'
import { linkFromAccent, presetCard, schemeColours } from '../../client/src/shared/palette-colours'
import { palette, typeface } from '../../client/src/theme/tokens.json'

export type Appearance = 'light' | 'dark'
export type Typeface = typeof TYPEFACE_CLAUDE | typeof TYPEFACE_SYSTEM | typeof TYPEFACE_HOST

export function preset(id: string) {
  return parsePaletteScheme(JSON.stringify({ id }), PALETTE_PRESETS)
}

function family(token: string, style: Exclude<Typeface, 'host'>) {
  const stack = typeface.find(row => row.token === token)?.[style]
  if (!stack) throw new Error('Missing typeface token ' + token)
  // DSH declares the prefixed faces itself. Desktop can resolve only installed families.
  return stack.replace("'Claude Style Inter'", "'Inter'")
    .replace("'Claude Style Noto Serif'", "'Noto Serif',Georgia")
    .replace("'Claude Style Symbols',", '')
}

export function fonts(style: Typeface) {
  if (style === TYPEFACE_HOST) return { ui: null, content: null, code: null }
  return {
    ui: family('--dsw-font-family', style),
    content: family('--dsh-claude-font-prose', style),
    code: family('--dsh-claude-font-code', style),
  }
}

function literal(token: string, mode: Appearance) {
  const value = palette.tokens.find(row => row.token === token)?.literal?.[mode]
  if (!value) throw new Error('Missing palette token ' + token)
  return value
}

export function resolveScheme(scheme: PaletteScheme, mode: Appearance, original: boolean) {
  const colours = schemeColours(scheme, original)
  const card = presetCard(scheme.base)
  return {
    accent: colours.accent,
    surface: colours.background[mode],
    ink: colours.text[mode],
    link: colours.link[mode] ?? linkFromAccent(colours.accent, mode),
    code: colours.code[mode],
    edges: scheme.edges ?? card.edges,
  }
}

export interface Options {
  typeface: Typeface
  contrast?: number
  solid: boolean
  syntax: string
}

export const defaults: Options = { typeface: TYPEFACE_CLAUDE, solid: true, syntax: 'codex' }

// D43, D97. Codex owns syntax and contours. Its skill chips use the scheme's
// link colour. Diff highlights take the green and red of the shared data scale.
export function desktopTheme(scheme: PaletteScheme, mode: Appearance, original: boolean, options: Options) {
  const { accent, surface, ink, link } = resolveScheme(scheme, mode, original)
  const contrast = options.contrast ?? (mode === 'dark' ? 60 : 45)
  if (!Number.isInteger(contrast) || contrast < 0 || contrast > 100) throw new Error('Invalid contrast')
  return {
    codeThemeId: options.syntax,
    variant: mode,
    theme: {
      accent, accentSource: 'custom', surface, ink, contrast,
      fonts: fonts(options.typeface),
      opaqueWindows: options.solid,
      semanticColors: {
        diffAdded: literal('--dsh-claude-data-2', mode),
        diffRemoved: literal('--dsh-claude-data-7', mode),
        skill: link,
      },
    },
  }
}

export function share(scheme: PaletteScheme, mode: Appearance, original: boolean, options: Options) {
  return 'codex-theme-v1:' + JSON.stringify(desktopTheme(scheme, mode, original, options))
}
