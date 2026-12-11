import { supabase } from './supabase'
import { OUTBOX_KEY, isNetworkError } from './cache'

// Item changes waiting to be saved. They're applied on screen right away and
// sent in order; anything that fails for lack of signal waits for the next try.

let queue = load()
let flushing = false
const listeners = new Set()

function load() {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX_KEY)) ?? []
  } catch {
    return []
  }
}

function save() {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue))
  } catch {
    // Ignore: the queue still lives in memory for this session.
  }
  for (const fn of listeners) fn(queue)
}

export function subscribeOutbox(fn) {
  listeners.add(fn)
  fn(queue)
  return () => listeners.delete(fn)
}

export function pendingFor(listId) {
  return queue.filter((op) => op.listId === listId)
}

// Replay waiting changes on top of rows fetched from the server, so a refresh
// never undoes something that hasn't synced yet.
export function applyPending(rows, listId) {
  let out = [...rows]
  for (const op of pendingFor(listId)) {
    if (op.kind === 'insert' && !out.some((r) => r.id === op.row.id)) out.push(op.row)
    if (op.kind === 'update') out = out.map((r) => (r.id === op.id ? { ...r, ...op.changes } : r))
    if (op.kind === 'delete') out = out.filter((r) => !op.ids.includes(r.id))
    if (op.kind === 'restore') out.push(...op.rows.filter((row) => !out.some((r) => r.id === row.id)))
  }
  return out
}

async function send(op) {
  const table = supabase.from('list_items')
  if (op.kind === 'insert') {
    const { id, list_id, text, position } = op.row
    const res = await table.insert({ id, list_id, text, position })
    // Already saved by an earlier try that lost its reply.
    if (res.error?.code === '23505') return { error: null }
    return res
  }
  if (op.kind === 'update') return table.update(op.changes).eq('id', op.id)
  if (op.kind === 'delete') return table.delete().in('id', op.ids)
  if (op.kind === 'restore') {
    // Put deleted items back exactly as they were, with the same ids.
    const rows = op.rows.map(({ id, list_id, text, done, done_at, position, added_by, created_at }) => ({
      id, list_id, text, done, done_at, position, added_by, created_at,
    }))
    const res = await table.insert(rows)
    // Already saved by an earlier try that lost its reply.
    if (res.error?.code === '23505') return { error: null }
    return res
  }
  return { error: null }
}

let onRejected = null
export function setRejectedHandler(fn) {
  onRejected = fn
}

export async function flush() {
  if (flushing) return
  flushing = true
  try {
    while (queue.length) {
      const op = queue[0]
      const { error } = await send(op)
      if (error && isNetworkError(error)) break // try again when signal returns
      queue = queue.slice(1)
      save()
      if (error) onRejected?.(op, error)
    }
  } finally {
    flushing = false
  }
}

export function enqueue(op) {
  queue = [...queue, { ...op, queuedAt: Date.now() }]
  save()
  flush()
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => flush())
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && flush())
  setInterval(() => queue.length && navigator.onLine && flush(), 15000)
}
