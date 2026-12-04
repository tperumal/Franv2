import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { useHousehold } from '../lib/household'
import { colorFor } from '../lib/colors'

export default function Home() {
  const { household, members } = useHousehold()
  const [lists, setLists] = useState(null)
  const [error, setError] = useState(null)
  const [today] = useState(() => format(new Date()))

  const load = useCallback(async () => {
    const [listsRes, itemsRes] = await Promise.all([
      supabase.from('lists').select('*').eq('household_id', household.id).order('position'),
      supabase.from('list_items').select('list_id').eq('done', false),
    ])
    const err = listsRes.error || itemsRes.error
    if (err) return setError(err.message)
    const counts = {}
    for (const item of itemsRes.data) counts[item.list_id] = (counts[item.list_id] ?? 0) + 1
    setLists(listsRes.data.map((l) => ({ ...l, openCount: counts[l.id] ?? 0 })))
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

  return (
    <main className="home">
      <header className="home-header">
        <p className="eyebrow">{today}</p>
        <h1>Our lists</h1>
      </header>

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

      {lists && (
        <div className="tiles">
          {lists.map((list) => {
            const c = colorFor(list.color)
            return (
              <Link key={list.id} to={`/list/${list.id}`} className="tile" style={{ background: c.bg, color: c.fg }}>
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

      <footer className="home-footer">
        <span className="muted">{members.map((m) => m.display_name).filter(Boolean).join(' & ')}</span>
        <button className="btn-link" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </footer>
    </main>
  )
}
