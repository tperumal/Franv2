import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ago, format } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { useHousehold } from '../lib/household'
import { clearCache, isNetworkError, readCache, writeCache } from '../lib/cache'
import SyncStatus from '../components/SyncStatus'
import { colorFor } from '../lib/colors'
import ListSheet from '../components/ListSheet'
import useReorder from '../lib/useReorder'

const INITIAL_COLORS = ['#d6dcff', '#ffd8c2', '#c9e7d4', '#f4cfe6']
const LAYOUT_KEY = 'fran:home-layout'

function readLayout() {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'rows' ? 'rows' : 'tiles'
  } catch {
    return 'tiles'
  }
}

export default function Home() {
  const { household, members, userId } = useHousehold()
  const navigate = useNavigate()
  const [lists, setLists] = useState(() => readCache(`home:${household.id}`)?.lists ?? null)
  const [recent, setRecent] = useState(() => readCache(`home:${household.id}`)?.recent ?? [])
  const [error, setError] = useState(null)
  const [creating, setCreating] = useState(false)
  const [today] = useState(() => format(new Date()))
  const [layout, setLayout] = useState(readLayout)

  function toggleLayout() {
    const next = layout === 'tiles' ? 'rows' : 'tiles'
    setLayout(next)
    try {
      localStorage.setItem(LAYOUT_KEY, next)
    } catch {
      // Private mode: the choice just won't stick.
    }
  }

  const busy = useRef(() => false) // true while dragging or saving a new order

  const load = useCallback(async () => {
    const [listsRes, itemsRes, recentRes] = await Promise.all([
      supabase.from('lists').select('*').eq('household_id', household.id).order('position'),
      supabase.from('list_items').select('list_id').eq('done', false),
      supabase
        .from('list_items')
        .select('id, text, list_id, added_by, created_at')
        .eq('done', false)
        .order('created_at', { ascending: false })
        .limit(5),
    ])
    const err = listsRes.error || itemsRes.error || recentRes.error
    if (err) {
      if (!isNetworkError(err)) setError(err.message)
      return
    }
    const counts = {}
    for (const item of itemsRes.data) counts[item.list_id] = (counts[item.list_id] ?? 0) + 1
    const nextLists = listsRes.data.map((l) => ({ ...l, openCount: counts[l.id] ?? 0 }))
    if (busy.current()) return
    setLists(nextLists)
    setRecent(recentRes.data)
    writeCache(`home:${household.id}`, { lists: nextLists, recent: recentRes.data })
    setError(null)
  }, [household.id])

  useEffect(() => {
    load()
    // Keep the counts current when either of you changes something.
    const channel = supabase
      .channel(`home-${household.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'list_items' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lists', filter: `household_id=eq.${household.id}` }, () => load())
      .subscribe()
    const refresh = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [household.id, load])

  const saving = useRef(false)
  const reorder = useReorder(lists ?? [], {
    onMove: setLists,
    onDrop: async (next, before) => {
      // Reuse the positions the lists already had, so lists the other person
      // keeps private stay where they were.
      const slots = before.map((l) => l.position).sort((a, b) => a - b)
      const distinct = new Set(slots).size === slots.length
      const placed = next.map((l, i) => ({ ...l, position: distinct ? slots[i] : i + 1 }))
      setLists(placed)
      const changed = placed.filter((l) => l.position !== before.find((b) => b.id === l.id)?.position)
      saving.current = true
      const results = await Promise.all(
        changed.map((l) => supabase.from('lists').update({ position: l.position }).eq('id', l.id)),
      )
      saving.current = false
      if (results.some((r) => r.error)) {
        setLists(before)
        setError("Couldn't save the new order. Try again when you have signal.")
        return
      }
      writeCache(`home:${household.id}`, { lists: placed, recent })
      load()
    },
  })
  useEffect(() => {
    busy.current = () => saving.current || reorder.isDragging()
  })

  async function createList({ name, color, shared }) {
    const position = (lists ?? []).reduce((m, l) => Math.max(m, l.position), 0) + 1
    const { data, error } = await supabase
      .from('lists')
      .insert({ household_id: household.id, name, color, shared, position, created_by: userId })
      .select()
      .single()
    if (error) return isNetworkError(error) ? 'New lists need a connection. Try again when you have signal.' : "Couldn't create the list. Try again."
    navigate(`/list/${data.id}`)
  }

  const listById = Object.fromEntries((lists ?? []).map((l) => [l.id, l]))
  const memberIndex = Object.fromEntries(members.map((m, i) => [m.id, i]))
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]))

  return (
    <main className="home">
      <header className="home-header">
        <div>
          <p className="eyebrow">{today}</p>
          <h1>Our Lists</h1>
        </div>
        <div className="header-actions">
          <button
            className="round-btn light"
            aria-label={layout === 'tiles' ? 'Show lists as rows' : 'Show lists as tiles'}
            onClick={toggleLayout}
          >
            {layout === 'tiles' ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
            )}
          </button>
          <button className="round-btn" aria-label="New list" onClick={() => setCreating(true)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
      </header>

      <SyncStatus />

      {members.length < 2 && (
        <section className="card invite">
          <h2>Invite your partner</h2>
          <p>
            They create an account, choose Join, and enter <strong className="code">{household.invite_code}</strong>
          </p>
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      {!lists && !error && <p className="muted">Loading…</p>}

      {lists && lists.length === 0 && (
        <p className="muted">No lists yet. Tap + to make your first one.</p>
      )}

      {lists && lists.length > 0 && (
        <div className={layout === 'rows' ? 'tiles rows' : 'tiles'}>
          {lists.map((list) => {
            const c = colorFor(list.color)
            return (
              <Link
                key={list.id}
                to={`/list/${list.id}`}
                className={reorder.draggingId === list.id ? 'tile dragging' : 'tile'}
                style={{ background: c.bg, color: c.fg }}
                {...reorder.itemProps(list.id)}
              >
                <span className="tile-name">{list.name}</span>
                <span className="tile-foot">
                  <span className="tile-count">{list.openCount}</span>
                  <span className="tile-note">{list.shared ? 'shared' : 'just me'}</span>
                </span>
              </Link>
            )
          })}
        </div>
      )}

      {recent.length > 0 && (
        <section className="card feed">
          <h2 className="feed-title">Just added</h2>
          <ul>
            {recent.map((item) => {
              const who = memberById[item.added_by]
              const list = listById[item.list_id]
              return (
                <li key={item.id}>
                  <Link to={`/list/${item.list_id}`} className="feed-row">
                    <span
                      className="initial"
                      style={{ background: INITIAL_COLORS[(memberIndex[item.added_by] ?? 0) % INITIAL_COLORS.length] }}
                      title={who?.display_name}
                    >
                      {(who?.display_name || '?').charAt(0).toUpperCase()}
                    </span>
                    <span className="feed-text">
                      {item.text}
                      {list && <span className="muted"> · {list.name}</span>}
                    </span>
                    <span className="feed-when">{ago(item.created_at)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <footer className="home-footer">
        <span className="muted">{members.map((m) => m.display_name).filter(Boolean).join(' & ')}</span>
        <button className="btn-link" onClick={() => { clearCache(); supabase.auth.signOut() }}>Sign out</button>
      </footer>

      {creating && <ListSheet list={null} canChangeSharing onSave={createList} onClose={() => setCreating(false)} />}
    </main>
  )
}
