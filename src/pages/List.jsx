import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useHousehold } from '../lib/household'
import { colorFor } from '../lib/colors'

function Initial({ member }) {
  const letter = (member?.display_name || '?').trim().charAt(0).toUpperCase() || '?'
  return <span className="initial" title={member?.display_name}>{letter}</span>
}

export default function List() {
  const { id } = useParams()
  const { members } = useHousehold()
  const [list, setList] = useState(null)
  const [items, setItems] = useState([])
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const [listRes, itemsRes] = await Promise.all([
        supabase.from('lists').select('*').eq('id', id).maybeSingle(),
        supabase.from('list_items').select('*').eq('list_id', id).order('position'),
      ])
      if (cancelled) return
      const err = listRes.error || itemsRes.error
      if (err) return setError(err.message)
      if (!listRes.data) return setError('This list no longer exists.')
      setList(listRes.data)
      setItems(itemsRes.data)
    }
    load()
    return () => { cancelled = true }
  }, [id])

  const byId = Object.fromEntries(members.map((m) => [m.id, m]))
  const open = items.filter((i) => !i.done)
  const done = items.filter((i) => i.done)
  const c = colorFor(list?.color)

  return (
    <main className="list">
      <header className="list-header" style={{ background: c.bg, color: c.fg }}>
        <Link to="/" className="back" aria-label="Back to all lists" style={{ color: c.fg }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        <h1>{list?.name ?? ' '}</h1>
        {list && <p className="list-sub">{open.length} to get{list.shared ? ' · shared' : ' · just you'}</p>}
      </header>

      {error && <p className="error pad" role="alert">{error}</p>}

      {list && open.length === 0 && done.length === 0 && (
        <p className="muted pad">Nothing here yet. Adding items comes in the next update.</p>
      )}

      <ul className="items">
        {open.map((item) => (
          <li key={item.id} className="item">
            <span className="check" aria-hidden="true" />
            <span className="item-text">{item.text}</span>
            <Initial member={byId[item.added_by]} />
          </li>
        ))}
      </ul>

      {done.length > 0 && (
        <>
          <h2 className="section-label pad">Got it · {done.length}</h2>
          <ul className="items">
            {done.map((item) => (
              <li key={item.id} className="item done">
                <span className="check checked" aria-hidden="true" />
                <span className="item-text">{item.text}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}
