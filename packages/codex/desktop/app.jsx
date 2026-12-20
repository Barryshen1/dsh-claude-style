import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { basename, blocked, connect, efforts, modelInfo, native, newChat, openThread, plugins,
  refresh, rename, save, setModel, snapshot, stop, submit, subscribe, title, update } from './protocol'
import { count, Dashboard, Icon, Mascot, pathLabel, Tool } from './components'
import { History, Request } from './conversation'
import '../../client/src/features/home/home-panel.css'
import '../../client/src/features/home/home-overview.css'
import '../../client/src/features/composer/vars.css'
import '../../client/src/features/mascot/whale-girl.css'
import './desktop.css'

const show = panel => update({ panel })
const folder = () => native('selectFolder')
function relative(timestamp) {
  const min = Math.max(0, (Date.now()/1000-timestamp)/60)
  if (min < 1) return 'now'
  if (min < 60) return Math.floor(min) + 'm'
  if (min < 1440) return Math.floor(min/60) + 'h'
  return Math.floor(min/1440) + 'd'
}
function groups(s) {
  const result = new Map()
  for (const t of s.threads) {
    if (!result.has(t.cwd)) result.set(t.cwd, [])
    result.get(t.cwd).push(t)
  }
  if (s.cwd && !result.has(s.cwd)) result.set(s.cwd, [])
  return [...result]
}
function Sidebar({ s }) {
  const [closed, fold] = useState({})
  const [alpha, sort] = useState(false)
  const workspaces = groups(s)
  if (alpha) workspaces.sort(([a],[b]) => basename(a).localeCompare(basename(b)))
  const menu = [
    ['plus','New chat', () => newChat(), s.busy], ['search','Search', () => show('Search')],
    ['plugins','Plugins', plugins, !s.online], ['history','Recent chats', () => show('Recent chats')],
    ['more','More', () => show('Settings')],
  ]
  return <aside className="sidebar">
    <div className="brand">
      <i className="mark" /><i className="word" aria-label="DeepSeek" /><b>CODEX</b>
      <Tool icon="panel" label="Hide sidebar" click={() => save({ collapsed: true })}/>
    </div>
    <nav>{menu.map(([icon,label,click,disabled]) => <button key={label} onClick={click} disabled={disabled}>
      <Icon name={icon}/>{label}</button>)}</nav>
    <div className="workspace">Workspaces
      <Tool icon="refresh" label="Refresh chats" click={() => refresh()} disabled={s.listing || !s.online || s.busy}/>
      <Tool icon="filter" label={alpha ? 'Sort by activity' : 'Sort by name'} click={() => sort(!alpha)}/>
      <Tool icon="add" label="Choose folder" click={folder} disabled={s.busy}/>
    </div>
    <div className="threads">
      {s.listing && !s.threads.length && <div className="loading">{s.online ? 'Loading chats…' : 'Connecting…'}</div>}
      {workspaces.map(([cwd,rows]) => <section key={cwd}>
        <div className="folder">
          <button title={cwd} onClick={() => fold({ ...closed, [cwd]: !closed[cwd] })}>
            <span>{pathLabel(cwd)}</span>{closed[cwd] && <Icon name="next" size={12}/>}
          </button>
          <Tool icon="plus" label={'New chat in ' + pathLabel(cwd)} disabled={s.busy} click={() => newChat(cwd)}/>
        </div>
        {!closed[cwd] && <>
          {!s.thread && s.cwd === cwd && <div className="row active">New chat</div>}
          {rows.map(t => <button key={t.id} className={'row ' + (t.id === s.thread?.id ? 'active' : '')}
            title={title(t)} onClick={() => openThread(t)} disabled={s.busy}>
            <span>{title(t)}</span><time>{relative(t.updatedAt)}</time>
          </button>)}
        </>}
      </section>)}
      {s.next && <button className="earlier" disabled={s.listing} onClick={() => refresh(true)}>Load more chats</button>}
    </div>
    <button className="account" onClick={() => show('Settings')}><Icon name="more" size={14}/><span>{s.username}</span>
      <Icon name="down" size={12} /></button>
  </aside>
}
function Header({ s }) {
  return <header className={s.thread ? 'chatbar' : 'homebar'}>
    {s.prefs.collapsed && <Tool icon="panel" label="Show sidebar" click={() => save({ collapsed:false })}/>}
    {s.thread && <>
      <button className="subject" title="Rename chat" onClick={() => show('Rename chat')} disabled={s.busy}>
        <span>{title(s.thread)}</span><Icon name="down"/></button>
      <small className="mode"><Icon name="standard" size={13}/>{s.sandbox === 'read-only' ? 'Read only' : 'Standard mode'}</small>
      <div className="views">{['Chat','Trace'].map(v => <button key={v} className={s.view === v ? 'chosen' : ''}
        onClick={() => update({ view:v })}>{v}</button>)}</div>
      <Tool icon="more" label="Chat settings" click={() => show('Settings')} />
      <Tool icon="list" label="Jump to message" click={() => show('Messages')} />
    </>}
    <Tool icon="right" label="Toggle details" click={() => update({ details: !s.details })} />
  </header>
}
function Inspector({ s }) {
  const data = [['Workspace',s.cwd],['Model',s.model],['Reasoning',s.effort],['Permissions',s.sandbox]]
  if (s.thread) data.push(['Updated',new Date(s.thread.updatedAt*1000).toLocaleString()])
  if (s.usageInfo) data.push(['Context',count(s.usageInfo.last.totalTokens) + ' tokens'],['Total',count(s.usageInfo.total.totalTokens)])
  return <aside className="details">
    <h3>Details<Tool icon="close" label="Close details" click={() => update({ details:false })}/></h3>
    {data.map(([key,value]) => <div key={key}><small>{key}</small><div>{value || 'Default'}</div></div>)}
    {s.thread && <button disabled={s.busy || s.loading} onClick={() => openThread(s.thread)}>Refresh chat</button>}
  </aside>
}
const permissions = [['workspace-write','Workspace edits'],['read-only','Read only']]
function Picker({ label, value, onChange, children, disabled, options, className = '' }) {
  return <label className={'picker ' + className} title={label}>{children}
    <select value={value} aria-label={label} disabled={disabled} onChange={e => onChange(e.target.value)}>
      {options.map(([v,name]) => <option key={v} value={v}>{name}</option>)}
    </select>
  </label>
}
function Composer({ s }) {
  const text = useRef()
  const model = modelInfo(s.model)
  const used = s.usageInfo?.modelContextWindow ?
    Math.round(100 * s.usageInfo.last.totalTokens / s.usageInfo.modelContextWindow) : null
  const mode = value => update({ sandbox:value })
  const readOnly = s.sandbox === 'read-only'
  const locked = blocked(s)
  const disabled = s.busy ? !s.turnId : locked || !(s.draft.trim() || s.files.length)
  useLayoutEffect(() => {
    const el = text.current
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  }, [s.draft, s.thread])
  useEffect(() => { if (!s.busy && !s.panel) text.current.focus() }, [s.thread, s.busy, s.panel])
  return <footer>
    {!s.thread && <div className="context">
      <button onClick={() => show('Workspace')} disabled={s.busy} title={s.cwd}>
        <Icon name="folder"/><span>{pathLabel(s.cwd)}</span></button>
      <Picker label="Mode" value={s.sandbox} onChange={mode} options={permissions} disabled={s.busy}>
        <Icon name="standard"/>{readOnly ? 'Read only' : 'Standard mode'}
      </Picker>
    </div>}
    {s.thread && locked && !s.busy && s.online && !s.loading && <button className="refresh" onClick={() => openThread(s.thread)}>
      Refresh chat to check availability</button>}
    <div className="card">
      {s.prefs.mascot !== false && <Mascot busy={s.busy} draft={!!s.draft} />}
      <div className="input">
        {!!s.files.length && <div className="attachments">{s.files.map(path => <button key={path} title={path} disabled={s.busy}
          onClick={() => update({ files: s.files.filter(f => f !== path) })}><span>{basename(path)}</span><Icon name="close" size={13}/></button>)}</div>}
        <div className="entry">
          <textarea aria-label="Message Codex" rows={1} ref={text} value={s.draft} disabled={s.busy} spellCheck="false"
            placeholder={s.busy ? 'Working…' : s.thread ? 'Message Codex' : 'Describe a task or ask a question'}
            onChange={e => update({ draft:e.target.value })} onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault()
                submit()
              }
            }}/>
          <button className="send" title={s.busy ? 'Stop' : 'Send'} aria-label={s.busy ? 'Stop' : 'Send'}
            disabled={disabled} onClick={s.busy ? stop : submit}><Icon name={s.busy ? 'stop' : disabled ? 'enter' : 'up'} size={17}/></button>
        </div>
      </div>
      <div className="bar">
        <Picker label="Permissions" options={permissions} value={s.sandbox} onChange={mode} disabled={s.busy}>
          {readOnly ? 'Read only' : 'Workspace edits'}</Picker>
        <Tool icon="plus" label="Attach images or reference local files" click={() => native('attach')} disabled={s.busy} />
        <Picker label="Model" options={s.models.map(m => [m.model,m.displayName])} value={s.model} onChange={v => setModel(v,s.effort)}
          className="model" disabled={s.busy || !model}><span>{model?.displayName || s.model || 'Codex'}</span></Picker>
        {!!efforts(model).length && <Picker label="Reasoning effort" options={efforts(model).map(e => [e,e])} value={s.effort}
          onChange={effort => update({ effort })} disabled={s.busy} className="effort">{s.effort}</Picker>}
        <button className="meter" title="Context usage" onClick={() => update({ details:!s.details })}>
          <i style={{ '--percent': (used || 0) + '%' }}/>{used != null && used + '%'}</button>
      </div>
    </div>
  </footer>
}
function Panel({ s }) {
  const [query, set] = useState('')
  const req = s.requests[0]
  const label = req ? (req.method.includes('UserInput') ? 'Codex needs your input' : 'Approval required') : s.panel
  const close = () => show(null)
  return <div className="sheet" onMouseDown={e => { if (!req && e.target === e.currentTarget) close() }}>
    <section className="dialog" role="dialog" aria-modal="true" aria-label={label}>
      <h3>{label}{!req && <Tool icon="close" label="Close" click={close}/>}</h3>
      {req ? <Request req={req} s={s}/> : <>
        {label === 'Settings' && <div className="form">
          <label>Appearance<select value={s.prefs.theme || 'system'} onChange={e => save({ theme:e.target.value })}>
            <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
          </select></label>
          <label>Whalegirl<input type="checkbox" checked={s.prefs.mascot !== false} onChange={e => save({ mascot:e.target.checked })}/></label>
          <label>Display name<input value={s.username} onChange={e => { update({ username:e.target.value }); save({ username:e.target.value }) }} /></label>
          <p>Codex DSH · DeepSeek · Claude typography · Relaxed sidebar</p>
          <p>⌘N New chat　⌘K Search　⌘B Toggle sidebar</p>
        </div>}
        {label === 'Rename chat' && <form className="form" onSubmit={e => {e.preventDefault(); rename(e.target.elements.name.value)}}>
          <input name="name" defaultValue={title(s.thread)} required autoFocus/><button className="primary">Rename</button></form>}
        {label === 'Workspace' && <>
          <button className="option" onClick={folder}><Icon name="add"/>Choose another folder…</button>
          {groups(s).map(([path]) => <button className="option" key={path} onClick={() => {
            save({ cwd:path }); newChat(path)
          }}>{path}</button>)}
        </>}
        {label === 'Search' && <input type="search" autoFocus placeholder="Search chat titles and folders" value={query} onChange={e => set(e.target.value)}/>}
        {(label === 'Search' || label === 'Recent chats') && <>
          {s.threads.filter(t => (title(t) + ' ' + t.cwd).toLowerCase().includes(query.toLowerCase())).map(t =>
            <button className="option" key={t.id} disabled={s.busy} onClick={() => openThread(t)}>
              <span>{title(t)}</span><small>{basename(t.cwd)}</small>
            </button>)}
          {s.next && <button className="option" disabled={s.listing} onClick={() => refresh(true)}>Load more chats</button>}
        </>}
        {label === 'Plugins' && (!s.extensions ? <p>Loading installed plugins…</p> : s.extensions.length ? s.extensions.map(p =>
          <div key={p.id} className="option"><span>{p.interface?.displayName || p.name}</span><small>{p.enabled ? 'Enabled' : 'Disabled'}</small></div>) : <p>No installed plugins.</p>)}
        {label === 'Messages' && s.turns.map(t => <button key={t.id} className="option" onClick={() => {
          close(); document.getElementById('turn-' + t.id)?.scrollIntoView()
        }}><span>{t.items.find(i => i.type === 'userMessage')?.content?.find(c => c.type === 'text')?.text || t.status}</span></button>)}
      </>}
    </section>
  </div>
}
function App() {
  const s = useSyncExternalStore(subscribe, snapshot)
  useLayoutEffect(() => { document.documentElement.dataset.theme = s.prefs.theme || 'system' }, [s.prefs.theme])
  useEffect(() => {
    function key(e) {
      const current = snapshot()
      if (current.requests.length) return
      if (e.key === 'Escape') { show(null); return }
      if (!e.metaKey || current.panel) return
      if (e.key === 'n') newChat()
      else if (e.key === 'k') show('Search')
      else if (e.key === 'b') save({ collapsed: !current.prefs.collapsed })
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const modal = s.panel || s.requests.length > 0
  return <>
    <div className={'shell' + (s.prefs.collapsed ? ' collapsed' : '')} ref={node => { if (node) node.inert = !!modal }}>
      {!s.prefs.collapsed && <Sidebar s={s}/>}
      <main className={s.thread ? 'chat' : 'home'}>
        <Header s={s}/>
        {s.thread ? <History key={s.thread.id} s={s}/> : <Dashboard s={s}/>}
        <Composer s={s}/>
      </main>
      {s.details && <Inspector s={s}/>}
    </div>
    {modal && <Panel key={s.requests[0]?.id || s.panel} s={s}/>}
    {(s.notice || s.offline) && <div className="notice" role="status">{s.offline || s.notice}</div>}
  </>
}
createRoot(document.getElementById('app')).render(<App/>)
connect()
