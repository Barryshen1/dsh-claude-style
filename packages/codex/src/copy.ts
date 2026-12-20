import { copyIn } from '../../client/src/core/i18n'
import type { CopyParams } from '../../client/src/core/i18n'
import entries from '../../client/src/features/settings/settings.copy.json'

export const language = new URLSearchParams(location.search).get('lang') ?? (navigator.language.startsWith('zh') ? 'zh' : 'en')
export const line = (en: string, zh: string) => language === 'zh' ? zh : en

export function copy(key: keyof typeof entries, params?: CopyParams) {
  return copyIn(entries, key, language, params)
}
