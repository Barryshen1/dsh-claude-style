import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { PALETTE_COLORING_BRAND, PALETTE_PRESETS } from '@dsh-claude-style/contracts/prefs'
import { parsePaletteScheme, serializePaletteScheme } from '@dsh-claude-style/contracts/palette-schemes'
import type { PaletteScheme } from '@dsh-claude-style/contracts/palette-schemes'
import { PaletteCards, paletteManageButton } from '../../client/src/features/settings/palette-cards'
import { schemeLabel } from '../../client/src/features/settings/palette-parts'
import { activeScheme, canAddScheme, duplicateScheme, paletteCardOf, selectSchemePatch } from '../../client/src/shared/palette-scheme'
import { accentInk } from '../../client/src/shared/contrast'
import { presetCard } from '../../client/src/shared/palette-colours'
import { BRAND_ATTR, PALETTE_CARD_ATTR, TYPEFACE_ATTR } from '../../client/src/constants'
import { copy, language, line } from './copy'
import { segment } from './controls'
import { readPrefs, savePrefs, storageError, subscribePrefs } from './preferences'
import { defaults, fonts, preset, resolveScheme, share } from './theme'
import type { Appearance, Options } from './theme'

function download(text: string, filename: string) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

interface PreviewProps {
  mode: Appearance
  scheme: PaletteScheme
  original: boolean
  options: Options
  transfer(value: string, name: string): void
}

function Preview({ mode, scheme, original, options, transfer }: PreviewProps) {
  const light = mode === 'light'
  const label = copy(light ? 'paletteLight' : 'paletteDark')
  const colours = resolveScheme(scheme, mode, original)
  const native = share(scheme, mode, original, options)
  const faces = fonts(options.typeface)
  const card = presetCard(scheme.base)
  const tuned = scheme.id === scheme.base && !scheme.background?.[mode]
  const style = {
    '--paper': colours.surface, '--ink': colours.ink, '--accent': colours.accent,
    '--on-accent': accentInk(colours.accent), '--link': colours.link, '--code': colours.code,
    '--sidebar': tuned ? card.sidebar?.[mode] : undefined,
    '--bubble': tuned ? card.bubble?.[mode] : undefined,
    '--prose': faces.content ?? 'system-ui', '--mono': faces.code ?? 'ui-monospace, monospace',
    fontFamily: faces.ui ?? 'system-ui', colorScheme: mode,
  } as CSSProperties
  return <section className="variant" aria-label={label}>
    <div className="sample" data-mode={mode} data-edges={colours.edges} style={style}>
      <aside>
        <b>Codex</b>
        <span>＋ {line('New chat', '新会话')}</span>
        <small>{line('Projects', '工作区')}</small>
        <span>demo-project</span>
        <span className="current">{line('Check build', '检查构建')}</span>
      </aside>
      <div className="chat">
        <span className="prompt">{line('Check the build.', '检查一下构建。')}</span>
        <div className="answer">{copy('paletteSampleLead')}<code>npm run build</code>{copy('paletteSampleJoin')}<u>{copy('paletteSampleLink')}</u>.</div>
        <div className="composer">{line('Ask a follow-up', '继续提问')}<b>↑</b></div>
      </div>
    </div>
    <div className="row">
      <strong>{label}</strong>
      <button className="link" onClick={() => download(native, scheme.id + '-' + mode + '.txt')}>{line('Download', '下载')}</button>
      <button className="primary" onClick={() => transfer(native, label)}>{line('Copy theme', '复制主题')}</button>
    </div>
  </section>
}

const system = matchMedia('(prefers-color-scheme: dark)')
function followSystem(update: () => void) {
  system.addEventListener('change', update)
  return () => system.removeEventListener('change', update)
}

function App() {
  const prefs = useSyncExternalStore(subscribePrefs, readPrefs)
  const dark = useSyncExternalStore(followSystem, () => system.matches)
  const [mode, setMode] = useState('system')
  const [solid, setSolid] = useState(defaults.solid)
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState('')
  const [failure, setFailure] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const id = paletteCardOf(prefs)
  const record = activeScheme(prefs)
  const scheme = record ?? preset(id)
  const options = { ...defaults, typeface: prefs.typeface, solid }
  const isDark = mode === 'system' ? dark : mode === 'dark'
  useLayoutEffect(() => {
    const body = document.body
    body.setAttribute(BRAND_ATTR, prefs.brand)
    body.setAttribute(PALETTE_CARD_ATTR, id)
    body.setAttribute(TYPEFACE_ATTR, prefs.typeface)
    body.toggleAttribute('data-ds-dark-theme', isDark)
    body.style.colorScheme = isDark ? 'dark' : 'light'
    const faces = fonts(prefs.typeface)
    body.style.setProperty('--dsw-font-family', faces.ui ?? 'system-ui')
    body.style.setProperty('--dsh-claude-font-serif', faces.content ?? 'system-ui')
    body.style.setProperty('--dsh-claude-font-prose', faces.content ?? 'system-ui')
    body.style.setProperty('--dsh-claude-font-code', faces.code ?? 'ui-monospace, monospace')
  }, [prefs, id, isDark])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 4500)
    return () => clearTimeout(timer)
  }, [message])
  const show = (text: string) => {
    setManual(text)
    setFailure('')
    dialog.current!.showModal()
    requestAnimationFrame(() => { input.current?.focus(); input.current?.select() })
  }
  const transfer = async (text: string, name: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setMessage(line(name + ' copied. Paste into Appearance → Import in Codex.', name + '主题已复制。请在 Codex 外观设置中导入。'))
    } catch {
      // Clipboard writes can be denied on file URLs. The text area supports manual copy.
      show(text)
    }
  }
  const importRecord = () => {
    try {
      const incoming = parsePaletteScheme(input.current!.value.trim(), PALETTE_PRESETS)
      if (!canAddScheme(prefs)) throw new Error(line('Delete a scheme to make room.', '请先删除一个配色方案。'))
      const next = duplicateScheme(prefs, incoming, incoming.name || schemeLabel(incoming))
      savePrefs(selectSchemePatch(prefs, next))
      dialog.current!.close()
    } catch (error) {
      // Invalid input stays visible for correction. No existing record is overwritten.
      setFailure(error instanceof Error ? error.message : String(error))
    }
  }
  const exportRecord = () => {
    // D97. Make a static preset's tuned link explicit when copying into a user record.
    const value = record ?? { ...scheme, link: presetCard(id).link }
    download(serializePaletteScheme(value), scheme.id + '.json')
  }
  return <main className="codex">
    <header className="row top">
      <span>DSH Claude Style</span><span className="platform">Codex</span>
      <a href={language === 'zh' ? '?lang=en' : '?lang=zh'}>{language === 'zh' ? 'English' : '中文'}</a>
      {segment([{ value: 'light', label: copy('paletteLight') }, { value: 'dark', label: copy('paletteDark') },
        { value: 'system', label: line('System', '跟随系统') }], mode, setMode)}
    </header>
    <h1>{line('Appearance', '外观')}</h1>
    <div className="preferences">
      <section className="row"><strong>{copy('brandTitle')}</strong>
        {segment([{ value: 'claude', label: copy('brandClaude') }, { value: 'deepseek', label: copy('brandDeepseek') }] as const,
          prefs.brand, brand => savePrefs({ brand, paletteColors: PALETTE_COLORING_BRAND }))}
      </section>
      <section className="row"><strong>{copy('typefaceTitle')}</strong>
        {segment([{ value: 'claude', label: copy('typefaceClaude') }, { value: 'system', label: copy('typefaceSystem') },
          { value: 'host', label: copy('typefaceHost') }] as const, prefs.typeface, typeface => savePrefs({ typeface }))}
      </section>
    </div>
    <div className="row section"><h2>{copy('paletteTitle')}</h2>
      <button className="link" onClick={() => show('')}>{line('Import scheme', '导入方案')}</button>
      <button className="link" onClick={exportRecord}>{line('Save JSON', '保存 JSON')}</button>
      {paletteManageButton()}
    </div>
    <PaletteCards prefs={prefs} write={savePrefs} />
    {storageError() && <p role="alert">{line('Storage unavailable. Download your scheme before closing.', '无法保存到浏览器，请在关闭前下载配色方案。')}</p>}
    <div className="row section"><h2>{schemeLabel(scheme)} · Codex</h2>
      <label><input type="checkbox" checked={!solid} onChange={event => setSolid(!event.target.checked)} />
        {line('Translucent sidebar', '半透明侧栏')}</label>
    </div>
    <div className="previews">
      {(['light', 'dark'] as const).map(value => <Preview key={value} mode={value} scheme={scheme} original={!record}
        options={options} transfer={transfer} />)}
    </div>
    <p className="note">{line('In Codex, open Settings → Appearance → Import for the matching mode. Save your old theme before replacing it.',
      '在 Codex「设置 → 外观」中选择对应的明暗模式并导入。替换前请先备份原主题。')}</p>
    <p className="note">{line('The editor previews DSH inline code, links and borders. Codex uses its own layout and syntax colors. Fonts depend on what’s installed.',
      '编辑器预览 DSH 行内代码、链接和描边。Codex 使用自己的界面布局和语法配色，字体取决于本机安装情况。')}</p>
    {message && <div role="status">{message}</div>}
    <dialog ref={dialog} className="transfer">
      <h2>{manual ? line('Copy the selected theme', '复制选中的主题') : line('Paste a DSH scheme record', '粘贴 DSH 配色方案记录')}</h2>
      <textarea ref={input} key={manual} aria-label={line('Record', '记录')} readOnly={!!manual} defaultValue={manual} />
      {failure && <p role="alert">{failure}</p>}
      <div className="row">
        <button className="link" onClick={() => dialog.current!.close()}>{copy('paletteManagerClose')}</button>
        {!manual && <button className="primary" onClick={importRecord}>{line('Import as copy', '导入为副本')}</button>}
      </div>
    </dialog>
  </main>
}

document.documentElement.lang = language
createRoot(document.getElementById('root')!).render(<App />)
