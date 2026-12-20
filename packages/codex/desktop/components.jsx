import { useState } from 'react'
import { WHALE_GIRL_SHEETS } from '../../client/src/features/mascot/sheets'
import idle from '../../assets/src/mascot/whalegirl/idle.png'
import typing from '../../assets/src/mascot/whalegirl/typing.png'
import thinking from '../../assets/src/mascot/whalegirl/thinking.png'
import { basename } from './protocol'

const strokes = {
  plus: 'M12 3v18M3 12h18', close: 'm6 6 12 12M6 18 18 6',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15 15l6 6',
  panel: 'M3 3h18v18H3zM9 3v18', right: 'M3 3h18v18H3zM15 3v18',
  down: 'm6 9 6 6 6-6', next: 'm9 6 6 6-6 6', up: 'm5 12 7-7 7 7M12 5v15',
  more: 'M3 12a1 1 0 1 1 2 0 1 1 0 0 1-2 0M11 12a1 1 0 1 1 2 0 1 1 0 0 1-2 0M19 12a1 1 0 1 1 2 0 1 1 0 0 1-2 0',
  plugins: 'M8.5 8.5C9 0 15 0 15.5 8.5C24 9 24 15 15.5 15.5C15 24 9 24 8.5 15.5C0 15 0 9 8.5 8.5ZM8.5 8.5l2.5 3M15.5 15.5l-3-2',
  history: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2',
  folder: 'M2 18V6q0-2 2-2h5l2 3h8q2 0 2 2v2M3 20 6 11h17l-3 9H3Z',
  add: 'M20 15v3q0 2-2 2H4q-2 0-2-2V6q0-2 2-2h5l2 3h2M18 4v8M14 8h8',
  refresh: 'M20 10A8.3 8.3 0 1 0 19 17M20 4v6h-6',
  filter: 'M2 7h10m5 0h5M2 17h5m5 0h10M17 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M12 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  standard: 'M15 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM22 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM4 13l4-6M16 7l4 6M9 18h6',
  enter: 'M15 5h5v11H4m5-5-5 5 5 5', stop: 'M6 6h12v12H6Z',
  copy: 'M4 7h12v14H4zM8 4h12v13', edit: 'M4 16 16 4l4 4L8 20H4ZM14 6l4 4',
  list: 'M6 5h12M6 12h12M6 19h12', check: 'M4 12l5 5L20 6',
}
export function Icon({ name, size = 16 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={name === 'stop' ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={strokes[name]} />
  </svg>
}
export function Tool({ icon, label, click, disabled, size }) {
  return <button type="button" className="tool" aria-label={label} title={label} disabled={disabled} onClick={click}>
    <Icon name={icon} size={size} />
  </button>
}

const sprites = { idle, typing, thinking }
export function Mascot({ busy, draft }) {
  const pose = busy ? 'thinking' : draft ? 'typing' : 'idle'
  const { durs, still, box } = WHALE_GIRL_SHEETS[pose]
  const total = durs.reduce((a, b) => a + b, 0)
  const width = box[2] * 2
  let time = 0
  const frames = durs.map((duration, i) => {
    const frame = (100 * time / total) + '%{background-position:' + (-width * i) + 'px 0}'
    time += duration
    return frame
  })
  return <div className="dsh-claude-whalegirl" aria-hidden="true">
    <style>{'@keyframes whale-' + pose + '{' + frames.join('') + '}'}</style>
    <div key={pose} className="dsh-claude-whalegirl-strip" style={{
      backgroundImage: 'url(' + sprites[pose] + ')', backgroundSize: width * durs.length + 'px auto',
      backgroundPosition: (-width * still) + 'px 0', animation: 'whale-' + pose + ' ' + total + 'ms steps(1,end) infinite',
    }} />
  </div>
}
const dateKey = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
const today = offset => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return dateKey(date)
}
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
export const count = n => compact.format(n)
export function Dashboard({ s }) {
  const [tab, choose] = useState('Overview')
  const [range, days] = useState(0)
  const since = range ? today(1-range) : ''
  const threads = s.threads.filter(t => dateKey(new Date(t.updatedAt*1000)) >= since)
  const byModel = new Map()
  const buckets = new Map()
  for (const thread of threads) {
    const label = thread.model || 'Unspecified'
    byModel.set(label, (byModel.get(label) || 0) + 1)
    const day = dateKey(new Date(thread.updatedAt*1000))
    buckets.set(day, (buckets.get(day) || 0) + 1)
  }
  const usage = s.usage?.length > 0
  if (usage) {
    buckets.clear()
    for (const row of s.usage) {
      const key = row.startDate.slice(0, 10)
      if (key >= since && row.tokens) buckets.set(key, row.tokens)
    }
  }
  const models = [...byModel].sort((a,b) => b[1] - a[1])
  const amounts = [...buckets.values()]
  const peak = Math.max(0, ...amounts)
  const stats = [
    ['Chats', threads.length], ['Workspaces', new Set(threads.map(t => t.cwd)).size],
    usage ? ['Tokens', count(amounts.reduce((a,b) => a+b, 0))] : ['Models', models.length],
    ['Active days', buckets.size], [usage ? 'Peak daily tokens' : 'Peak daily chats', count(peak)],
    ['Top model', models[0]?.[0] || '—'],
  ]
  const heatEnd = 6 - new Date().getDay()
  return <div className="start" data-dsh-claude-part="composer-hero">
    <div className="greeting"><i className="mark" /> What’s up next{s.username ? ', ' + s.username : ''}?</div>
    <section className="dsh-claude-home-panel" aria-label="Activity">
      <div className="dsh-claude-home-panel-head">
        <div className="dsh-claude-home-tabs">{['Overview','Models'].map(t =>
          <button key={t} className="dsh-claude-home-tab" data-active={tab === t ? '' : undefined} onClick={() => choose(t)}>{t}</button>)}</div>
        <div className="dsh-claude-home-ranges">{[0,30,7].map(d =>
          <button key={d} className="dsh-claude-home-range" data-active={range === d ? '' : undefined} onClick={() => days(d)}>{d ? d + ' days' : 'All'}</button>)}</div>
      </div>
      {tab === 'Overview' ? <>
        <div className="dsh-claude-home-stats">{stats.map(([label, value]) =>
          <div className="dsh-claude-home-stat" data-stat={label === 'Top model' ? 'model' : ''} key={label}>
            <span className="dsh-claude-home-stat-label">{label}</span>
            <span className="dsh-claude-home-stat-value" title={String(value)}>{s.listing && !s.threads.length ? '—' : value}</span>
          </div>)}</div>
        <div className="dsh-claude-home-heat">{Array.from({ length: 189 }, (_, i) => {
          const offset = i+heatEnd-188
          const day = today(offset)
          const n = buckets.get(day)
          return <div key={day} className="dsh-claude-home-heat-cell"
            title={day + (n ? ' · ' + n.toLocaleString() + (usage ? ' tokens' : ' chats') : '')}
            style={offset > 0 ? { visibility: 'hidden' } : n ? { backgroundColor: 'rgba(51,104,206,' + (.28+.66*Math.sqrt(n/peak)) + ')' } : {}} />
        })}</div>
        <div className="dsh-claude-home-fun" title={s.usageError}>{!s.online ? 'Connecting to Codex…' :
          usage ? 'Daily token usage across your Codex account' : 'Last activity in your saved chats'}</div>
      </> : <div className="models">
        {models.length === 0 && <p>No chats in this period.</p>}
        {models.map(([id, amount]) => <div key={id}><span>{id}</span><b>{amount}</b>
          <div style={{ width: 100*amount/threads.length + '%' }} /></div>)}
      </div>}
    </section>
  </div>
}
export function pathLabel(path) { return path && path.length > 1 ? basename(path) : path || 'Choose folder' }
