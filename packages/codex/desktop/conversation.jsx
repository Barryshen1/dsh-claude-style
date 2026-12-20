import { memo, useLayoutEffect, useRef, useState } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { answer, native, notice, openThread, update } from './protocol'
import { Icon, Tool } from './components'

// Never mount raw tool output or user-provided HTML. Links leave WebKit only
// after a click and a second scheme check in the native process.
const Markdown = memo(function Markdown({ text }) {
  const html = DOMPurify.sanitize(marked.parse(text || '', { async: false }), {
    ALLOWED_TAGS: ['p','br','b','strong','i','em','s','del','hr','pre','code','ul','li','ol','h1','h2','h3','h4','h5','h6',
      'blockquote','table','thead','tbody','tr','th','td','a','kbd','details','summary','sub','sup'],
    ALLOWED_ATTR: ['href','title','start'], ALLOW_DATA_ATTR: false, ALLOWED_URI_REGEXP: /^https?:\/\//i,
  })
  return <div className="answer" onClick={e => {
    const link = e.target.closest('a')
    if (!link) return
    e.preventDefault()
    if (link.href) native('link', { url: link.href })
  }} dangerouslySetInnerHTML={{ __html: html }} />
})
const clock = value => value ? new Date(value*1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
function elapsed(ms) {
  const secs = Math.round(ms/1000)
  return secs >= 60 ? Math.floor(secs/60) + 'm ' + secs%60 + 's' : Math.max(1, secs) + 's'
}
function copy(text) {
  native('copy', { text })
  notice('Copied')
}
function inputText(item) {
  return item.content.map(c => {
    if (c.type === 'text') return c.text
    if (c.type === 'localImage' || c.type === 'image' || c.type === 'deferredImage') return c.path || '[Image]'
    return c.name || c.path || c.type
  }).join('\n')
}
function traceLabel(item) {
  switch (item.type) {
    case 'commandExecution': return item.command
    case 'fileChange': return 'Files · ' + item.changes.map(c => c.path).join(', ')
    case 'webSearch': return 'Search · ' + item.query
    case 'mcpToolCall': return item.server + ' · ' + item.tool
    case 'dynamicToolCall': return item.tool
    case 'plan': return 'Plan'
    case 'agentMessage': return 'Progress'
    default: return item.type.replace(/[A-Z]/g, c => ' ' + c.toLowerCase())
  }
}
function Trace({ items }) {
  return <section className="trace">{items.map(item => {
    const body = item.text || item.aggregatedOutput || item.changes?.map(c => c.diff).join('\n')
    return <details key={item.id}>
      <summary>{traceLabel(item)} {item.status && <small>{item.status}</small>}</summary>
      <pre>{body?.slice(0, 24000) || traceLabel(item)}</pre>
    </details>
  })}</section>
}
const Turn = memo(function Turn({ turn, view, busy }) {
  const messages = turn.items.filter(i => i.type === 'userMessage')
  const agents = turn.items.filter(i => i.type === 'agentMessage')
  const final = agents.findLast(i => i.phase === 'final_answer') || agents.at(-1)
  const steps = turn.items.filter(i => !['userMessage','reasoning','functionCallOutput'].includes(i.type) && i !== final)
  const status = { completed:'Completed', inProgress:'Working…', interrupted:'Interrupted', failed:'Failed' }[turn.status]
  return <article id={'turn-' + turn.id}>
    {messages.map(item => {
      const text = inputText(item)
      return <div className="user" key={item.id}>
        <div className="bubble">{text}</div>
        <div className="actions">{clock(turn.startedAt)}
          <Tool icon="copy" label="Copy prompt" click={() => copy(text)} size={14}/>
          <Tool icon="edit" label="Use in composer" disabled={busy} size={14}
            click={() => { update({ draft: text }); document.querySelector('textarea')?.focus() }} />
        </div>
      </div>
    })}
    {view === 'Chat' ? <details className="progress">
      <summary>{status}{turn.durationMs ? ' in ' + elapsed(turn.durationMs) : ''} <Icon name="down" size={12}/></summary>
      {steps.length ? <Trace items={steps} /> : <small>No tool activity</small>}
    </details> : <Trace items={steps} />}
    {turn.error && <p className="error">{turn.error.message}</p>}
    {final && <><Markdown text={final.text}/>
      <div className="actions"><Tool icon="copy" label="Copy reply" click={() => copy(final.text)} size={14} />
        {clock(turn.completedAt)}
      </div></>}
  </article>
})
export function History({ s }) {
  const scroll = useRef()
  const position = useRef(null)
  const follow = useRef(true)
  useLayoutEffect(() => {
    const node = scroll.current
    if (position.current != null && !s.loading) {
      node.scrollTop = node.scrollHeight - position.current
      position.current = null
    } else if (follow.current) node.scrollTop = node.scrollHeight
  }, [s.turns, s.loading, s.view])
  return <div className="history" ref={scroll} onScroll={e => {
    const node = e.currentTarget
    follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 75
  }}>
    <div className="transcript">
      {s.older && !s.loading && <button className="earlier" onClick={() => {
        position.current = scroll.current.scrollHeight - scroll.current.scrollTop
        openThread(s.thread, true)
      }}>Load earlier messages</button>}
      {s.loading && <div className="empty">Opening chat…</div>}
      {s.historyError && <p className="error">{s.historyError} <button onClick={() => openThread(s.thread)}>Retry</button></p>}
      {s.turns.map(turn => <Turn key={turn.id} turn={turn} view={s.view} busy={s.busy}/>)}
      {s.busy && !s.turnId && <div className="empty">Getting ready…</div>}
    </div>
  </div>
}

export function Request({ req, s }) {
  const [answers, change] = useState({})
  const { id, method, params } = req
  if (method === 'item/tool/requestUserInput') return <form className="form" onSubmit={e => {
    e.preventDefault()
    answer(id, { answers: Object.fromEntries(params.questions.map(q => [q.id, { answers: [answers[q.id]] }])) })
  }}>
    {params.questions.map(q => <div key={q.id}>
      <label>{q.question}
        <input autoComplete="off" type={q.isSecret ? 'password' : 'text'} required value={answers[q.id] || ''}
          onChange={e => change({ ...answers, [q.id]: e.target.value })} />
      </label>
      {q.options?.map(o => <button key={o.label} type="button" title={o.description}
        onClick={() => change({ ...answers, [q.id]: o.label })}>{o.label}</button>)}
    </div>)}
    <div className="buttons"><button type="button" onClick={() => answer(id, { answers: {} })}>Skip</button>
      <button className="primary">Submit</button></div>
  </form>
  const changes = s.turns.flatMap(t => t.items).find(i => i.id === params.itemId)?.changes
  const details = params.command || params.grantRoot || changes?.map(c => c.path + '\n' + c.diff).join('\n') ||
    params.networkApprovalContext?.host
  return <div>
    <p>{params.reason || 'Codex requests permission to perform this action.'}</p>
    <pre>{details || 'No command or file details available.'}</pre>
    <div>{params.cwd}</div>
    <div className="buttons"><button onClick={() => answer(id, { decision:'decline' })}>Decline</button>
      <button disabled={!details} className="primary" onClick={() => answer(id, { decision:'accept' })}>Allow</button></div>
  </div>
}
