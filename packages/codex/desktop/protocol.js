// One stdio session per window. Opening a thread only reads a page of turns.
// Resume on an explicit send and never automatically retry a turn.
const listeners = new Set()
const pending = new Map()
const drafts = new Map()
let sequence = 0
let page = 0
let errorTimer
let state = {
  prefs: {}, cwd: '', username: '', threads: [], models: [], turns: [], files: [], requests: [],
  draft: '', online: false, loading: false, listing: true, busy: false, thread: null,
  view: 'Chat', sandbox: 'workspace-write', usage: null, panel: null, model: '', effort: '',
}
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }
export function snapshot() { return state }
export function update(changes) {
  state = { ...state, ...changes }
  for (const fn of listeners) fn()
}
export function native(action, fields = {}) {
  window.webkit.messageHandlers.desktop.postMessage({ action, ...fields })
}
export function save(values) {
  const prefs = { ...state.prefs, ...values }
  update({ prefs })
  native('keep', { data: prefs })
}
export function notice(message) {
  clearTimeout(errorTimer)
  update({ notice: String(message) })
  errorTimer = setTimeout(() => update({ notice: '' }), 7000)
}
function send(msg) { native('rpc', { msg }) }
function rpc(method, params = {}) {
  if (state.offline) return Promise.reject(new Error(state.offline))
  return new Promise((resolve, reject) => {
    const id = ++sequence
    pending.set(id, { resolve, reject })
    send({ method, id, params })
  })
}
export const basename = path => path?.split('/').filter(Boolean).pop() || '/'
export const title = thread => thread?.name?.trim() || thread?.preview?.trim().split('\n')[0].slice(0, 110) || 'New chat'
export const modelInfo = id => state.models.find(m => m.model === id || m.id === id)
export const efforts = m => m?.supportedReasoningEfforts.map(x => x.reasoningEffort) || []
export function setModel(id, preferred) {
  const m = modelInfo(id) || state.models.find(m => m.isDefault) || state.models[0]
  if (m) update({ model: m.model, effort: efforts(m).includes(preferred) ? preferred : m.defaultReasoningEffort })
}

let refreshId = 0
export async function refresh(more = false) {
  const id = ++refreshId
  update({ listing: true })
  try {
    const list = await rpc('thread/list', {
      sortKey: 'updated_at', archived: false, currentAccountOnly: true, useStateDbOnly: true,
      limit: 100, ...(more ? { cursor: state.next } : {}),
    })
    if (id !== refreshId) return
    const all = more ? [...state.threads, ...list.data] : list.data
    update({ threads: Array.from(new Map(all.map(t => [t.id, t])).values()), next: list.nextCursor })
  } catch (err) { notice('Could not read chats. ' + err.message) }
  finally { if (id === refreshId) update({ listing: false }) }
}
async function syncUsage() {
  try {
    const data = await rpc('account/usage/read')
    update({ usage: data.dailyUsageBuckets })
  } catch (error) {
    // Accounts without token analytics still get a calendar of saved chats.
    update({ usageError: error.message })
  }
}
async function syncModels() {
  const [list, config] = await Promise.all([rpc('model/list', { limit: 100 }), rpc('config/read', { includeLayers: false })])
  update({ models: list.data.filter(m => !m.hidden), defaults: config.config })
  setModel(state.thread?.model || config.config.model, state.thread?.reasoningEffort || config.config.model_reasoning_effort)
}
export async function plugins() {
  update({ panel: 'Plugins', extensions: null })
  try {
    const data = await rpc('plugin/list', { cwds: [state.cwd] })
    update({ extensions: data.marketplaces.flatMap(m => m.plugins).filter(p => p.installed) })
  } catch (err) { update({ extensions: [] }); notice(err.message) }
}
function draftKey(thread, cwd) { return thread?.id || 'new:' + cwd }
function change(thread, cwd) {
  page++
  drafts.set(draftKey(state.thread, state.cwd), { draft: state.draft, files: state.files })
  const saved = drafts.get(draftKey(thread, cwd)) || { draft: '', files: [] }
  update({ thread, cwd, ...saved, panel: null, view: 'Chat', turns: [], older: null,
    loading: !!thread, usageInfo: null, turnId: null, historyError: null })
  setModel(thread?.model || state.defaults?.model, thread?.reasoningEffort || state.defaults?.model_reasoning_effort)
}
export function newChat(cwd = state.prefs.cwd || state.cwd) {
  if (state.busy) return notice('Finish or stop the current turn first.')
  change(null, cwd)
}
export async function openThread(thread, older = false) {
  if (state.busy || (older && state.loading)) return
  if (older) update({ loading: true })
  else change(thread, thread.cwd)
  const current = page
  try {
    const list = await rpc('thread/turns/list', {
      threadId: thread.id, limit: 5, sortDirection: 'desc', deferImages: true, itemsView: 'full',
      ...(older ? { cursor: state.older } : {}),
    })
    if (current !== page) return
    update({ turns: [...list.data.reverse(), ...state.turns], older: list.nextCursor })
  } catch (err) {
    if (current === page) update({ historyError: err.message })
  } finally { if (current === page) update({ loading: false }) }
}
export async function rename(name) {
  if (!name.trim() || !state.thread) return
  const id = state.thread.id
  try {
    await rpc('thread/name/set', { threadId: id, name: name.trim() })
    changeName(id, name.trim())
    update({ panel: null })
  } catch (err) { notice(err.message) }
}
function changeName(id, name) {
  const replace = t => t?.id === id ? { ...t, name } : t
  update({ thread: replace(state.thread), threads: state.threads.map(replace) })
}
function busy(value) {
  update({ busy: value, ...(!value ? { turnId: null, requests: [] } : {}) })
  native('busy', { value })
}
export function blocked(s) {
  return !s.online || s.loading || !!s.historyError || s.thread?.canAcceptDirectInput === false ||
    s.thread?.status?.type === 'active' || s.turns.at(-1)?.status === 'inProgress'
}
export async function submit() {
  if (blocked(state) || state.busy || !(state.draft.trim() || state.files.length)) return
  const { thread, model, effort, cwd, sandbox, draft, files } = state
  const input = []
  const text = [draft.trim()]
  for (const path of files) {
    if (/\.(png|jpe?g|gif|webp)$/i.test(path)) input.push({ type: 'localImage', path })
    else text.push('Attached local file ' + JSON.stringify(path))
  }
  if (text.join('')) input.unshift({ type: 'text', text: text.filter(Boolean).join('\n\n'), text_elements: [] })
  busy(true)
  update({ view: 'Chat' })
  try {
    const options = { sandbox, approvalPolicy: 'on-request', ...(model ? { model } : {}) }
    const response = thread
      ? await rpc('thread/resume', { threadId: thread.id, excludeTurns: true, ...options })
      : await rpc('thread/start', { cwd, ...options })
    const current = response.thread
    if (current.status?.type === 'active' || current.canAcceptDirectInput === false) {
      throw new Error('This chat is busy in another window. Refresh it before sending.')
    }
    if (response.sandbox?.type !== (sandbox === 'read-only' ? 'readOnly' : 'workspaceWrite') ||
        response.approvalPolicy !== 'on-request') {
      throw new Error('Codex did not confirm the selected permissions. No message sent.')
    }
    const row = { ...current, preview: current.preview || draft }
    update({ thread: row, threads: [row, ...state.threads.filter(t => t.id !== row.id)] })
    const data = await rpc('turn/start', {
      threadId: row.id, input, ...(model ? { model } : {}), ...(effort ? { effort } : {}),
    })
    drafts.delete(draftKey(thread, cwd))
    update({ draft: '', files: [] })
    if (state.busy && !state.turnId) started(data.turn)
  } catch (err) {
    busy(false)
    notice(err.message)
  }
}
export async function stop() {
  if (!state.turnId) return
  try { await rpc('turn/interrupt', { threadId: state.thread.id, turnId: state.turnId }) }
  catch (err) { notice(err.message) }
}
function started(turn) {
  if (state.turns.some(t => t.id === turn.id)) return
  update({ turnId: turn.id, turns: [...state.turns, turn] })
}
function editTurn(id, change) {
  update({ turns: state.turns.map(t => t.id === id ? change(t) : t) })
}
function receiveItem(params, delta = false) {
  editTurn(params.turnId, t => {
    const items = t.items.slice()
    const id = delta ? params.itemId : params.item.id
    const i = items.findIndex(x => x.id === id)
    const item = delta ? { ...items[i], id, type: 'agentMessage', text: (items[i]?.text || '') + params.delta } : params.item
    if (i < 0) items.push(item)
    else items[i] = item
    return { ...t, items }
  })
}
function event(method, p) {
  if (method === 'thread/name/updated') return changeName(p.threadId, p.threadName)
  if (method === 'serverRequest/resolved') return update({ requests: state.requests.filter(r => r.id !== p.requestId) })
  if (!state.thread || p.threadId !== state.thread.id) return
  if (method === 'thread/tokenUsage/updated') update({ usageInfo: p.tokenUsage })
  if (!state.busy) return
  if (method === 'turn/started') started(p.turn)
  if (method === 'item/agentMessage/delta') receiveItem(p, true)
  if (method === 'item/started' || method === 'item/completed') receiveItem(p)
  if (method === 'turn/completed') {
    editTurn(p.turn.id, t => ({ ...t, ...p.turn, items: p.turn.items?.length ? p.turn.items : t.items }))
    busy(false)
    refresh()
    syncUsage()
  }
  if (method === 'error' && !p.willRetry) notice(p.error?.message || 'Codex stopped the turn.')
}
function request(msg) {
  const { id, method, params } = msg
  if (method === 'item/permissions/requestApproval') return send({ id, result: { permissions: {}, scope: 'turn' } })
  if (['item/commandExecution/requestApproval', 'item/fileChange/requestApproval', 'item/tool/requestUserInput'].includes(method)) {
    if (params.threadId === state.thread?.id && state.busy) {
      update({ requests: [...state.requests, msg] })
      return
    }
  }
  send({ id, error: { code: -32601, message: 'Request is unavailable in this window.' } })
}
export function answer(id, result) {
  send({ id, result })
  update({ requests: state.requests.filter(r => r.id !== id) })
}
function disconnected(message) {
  for (const p of pending.values()) p.reject(new Error(message))
  pending.clear()
  busy(false)
  update({ offline: message, online: false, listing: false })
  if (state.checking) native('report', { report: { online: false } })
}
async function ready(info) {
  const prefs = { ...info.local, cwd: info.cwd }
  update({ prefs, username: prefs.username || info.username, cwd: info.cwd, checking: info.checking })
  await rpc('initialize', {
    clientInfo: { name: 'codex_dsh', title: 'Codex DSH', version: '1.0.0' },
    capabilities: { experimentalApi: true },
  })
  send({ method: 'initialized' })
  update({ online: true })
  await Promise.all([refresh(), syncModels(), syncUsage()])
  if (info.checking) verify()
}
const paint = () => new Promise(resolve => setTimeout(resolve, 260))
async function verify() {
  await document.fonts.ready
  await paint()
  const width = selector => Math.round(document.querySelector(selector)?.getBoundingClientRect().width || 0)
  const report = { online: true, models: state.models.length, chats: state.threads.length, days: state.usage?.length,
    sidebar: width('.sidebar'), composer: width('.input'), dashboard: width('.dsh-claude-home-panel'),
    mascot: width('.dsh-claude-whalegirl'), fits: document.documentElement.scrollWidth <= innerWidth }
  if (state.threads.length) {
    await openThread(state.threads[0])
    await paint()
    Object.assign(report, { turns: state.turns.length, user: width('.bubble'), markdown: width('.answer'), historyError: !!state.historyError })
  }
  native('report', { report })
}
export function connect() {
  window.receive = msg => {
    if (msg.event === 'ready') { ready(msg).catch(err => disconnected(err.message)); return }
    if (msg.event === 'disconnected') return disconnected(msg.message)
    if (msg.event === 'selectFolder') {
      save({ cwd: msg.paths[0] })
      newChat(msg.paths[0])
    } else if (msg.event === 'attach') update({ files: [...new Set([...state.files, ...msg.paths])] })
    else if (msg.method) {
      if (msg.id != null) request(msg)
      else event(msg.method, msg.params || {})
    } else if (pending.has(msg.id)) {
      const request = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) request.reject(new Error(msg.error.message))
      else request.resolve(msg.result)
    }
  }
  native('connect')
}
