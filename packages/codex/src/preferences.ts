import { clampPrefs } from '@dsh-claude-style/contracts/prefs'
import type { Prefs } from '@dsh-claude-style/contracts/prefs'

const key = 'dsh-claude-style.codex.v1'
const listeners = new Set<() => void>()
let problem = ''
let prefs = load()

function load() {
  try {
    const stored = localStorage.getItem(key)
    return clampPrefs(stored === null ? {} : JSON.parse(stored))
  } catch (error) {
    // A corrupt record or a browser denying file storage must not disable export.
    problem = String(error)
    return clampPrefs({})
  }
}

export function storageError() { return problem }
export function readPrefs() { return prefs }

export function subscribePrefs(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// D73. Keep DSH's preference contract and persist only this page's appearance fields.
export function savePrefs(patch: Partial<Prefs>) {
  prefs = clampPrefs({ ...prefs, ...patch })
  const { brand, paletteColors, paletteSchemes, typeface } = prefs
  if (!problem) {
    try {
      localStorage.setItem(key, JSON.stringify({ brand, paletteColors, paletteSchemes, typeface }))
    } catch (error) {
      // Session edits still work when the browser runs out of storage.
      problem = String(error)
    }
  }
  for (const listener of listeners) listener()
}
