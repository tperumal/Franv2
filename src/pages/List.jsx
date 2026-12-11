import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useHousehold } from '../lib/household'
import { useListItems } from '../lib/useListItems'
import { colorFor } from '../lib/colors'
import ListSheet from '../components/ListSheet'
import ScheduleSheet from '../components/ScheduleSheet'
import SyncStatus from '../components/SyncStatus'
import { isNetworkError, readCache, writeCache } from '../lib/cache'

const INITIAL_COLORS = ['#d6dcff', '#ffd8c2', '#c9e7d4', '#f4cfe6']

function Initial({ member, index }) {
  const letter = (member?.display_name || '?').trim().charAt(0).toUpperCase() || '?'
  return (
    <span
      className="initial"
      title={member ? `Added by ${member.display_name}` : undefined}
      style={{ background: INITIAL_COLORS[index % INITIAL_COLORS.length] }}
    >
      {letter}
    </span>
  )
}

function ItemRow({ item, member, memberIndex, onToggle, onSave, onDelete, onSchedule }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(item.text)
  const inputRef = useRef(null)

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  function startEditing() {
    setDraft(item.text)
    setEditing(true)
  }

  function finish() {
    if (!editing) return
    setEditing(false)
    const text = draft.trim()
    if (!text) onDelete(item.id)
    else if (text !== item.text) onSave(item.id, text)
  }

  return (
    <li className={item.done ? 'item done' : 'item'}>
      <input
        type="checkbox"
        className="check"
        checked={item.done}
        onChange={() => onToggle(item.id, !item.done)}
        aria-label={item.done ? `Uncheck ${item.text}` : `Check off ${item.text}`}
      />
      {editing ? (
        <>
          <input
            ref={inputRef}
            className="item-edit"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={finish}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                setDraft(item.text)
                setEditing(false)
              }
            }}
            aria-label="Edit item"
          />
          <button
            className="icon-btn"
            aria-label={`Add ${item.text} to calendar`}
            // Like delete below: runs before the input's blur.
            onPointerDown={(e) => {
              e.preventDefault()
              setEditing(false)
              onSchedule(item)
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
          </button>
          <button
            className="icon-btn danger"
            aria-label={`Delete ${item.text}`}
            // Runs before the input's blur, so the delete wins over a save.
            onPointerDown={(e) => {
              e.preventDefault()
              setEditing(false)
              onDelete(item.id)
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          </button>
        </>
      ) : (
        <>
          <button className="item-text" onClick={startEditing}>{item.text}</button>
          {!item.done && member && <Initial member={member} index={memberIndex} />}
        </>
      )}
    </li>
  )
}

export default function List() {
  const { id } = useParams()
  const { members, userId } = useHousehold()
  const [list, setList] = useState(() => readCache(`list:${id}`))
  const [listError, setListError] = useState(null)
  const [toast, setToast] = useState(null)
  const [undo, setUndo] = useState(null) // { rows, label } for the last delete
  const undoTimer = useRef(null)
  const [newText, setNewText] = useState('')
  const [editingList, setEditingList] = useState(false)
  const [schedule, setSchedule] = useState(null) // { title, notes } for the calendar sheet
  const navigate = useNavigate()

  const showError = useCallback((message) => {
    setToast(message)
    setTimeout(() => setToast(null), 4000)
  }, [])

  const { items, loaded, addItem, updateItem, deleteItems, restoreItems } = useListItems(id, showError)

  useEffect(() => () => clearTimeout(undoTimer.current), [])

  function removeWithUndo(ids, label) {
    const rows = deleteItems(ids)
    if (!rows.length) return
    clearTimeout(undoTimer.current)
    setUndo({ rows, label: label(rows) })
    undoTimer.current = setTimeout(() => setUndo(null), 6000)
  }

  function undoDelete() {
    clearTimeout(undoTimer.current)
    if (undo) restoreItems(undo.rows)
    setUndo(null)
  }

  useEffect(() => {
    let cancelled = false
    supabase
      .from('lists')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          if (!isNetworkError(error)) setListError(error.message)
        } else if (!data) setListError('This list no longer exists.')
        else {
          setList(data)
          writeCache(`list:${id}`, data)
        }
      })
    return () => {
      cancelled = true
    }
  }, [id])

  function submit(e) {
    e.preventDefault()
    const text = newText.trim()
    if (!text) return
    addItem(text, userId)
    setNewText('')
  }

  async function saveList(changes) {
    const { data, error } = await supabase.from('lists').update(changes).eq('id', id).select().single()
    if (error) return isNetworkError(error) ? 'Editing a list needs a connection. Try again when you have signal.' : "Couldn't save the list. Try again."
    setList(data)
    writeCache(`list:${id}`, data)
    setEditingList(false)
  }

  async function deleteList() {
    const { error } = await supabase.from('lists').delete().eq('id', id)
    if (error) return isNetworkError(error) ? 'Deleting a list needs a connection. Try again when you have signal.' : "Couldn't delete the list. Try again."
    navigate('/', { replace: true })
  }

  const memberIndex = Object.fromEntries(members.map((m, i) => [m.id, i]))
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]))
  const open = items.filter((i) => !i.done)
  const done = items.filter((i) => i.done)
  const c = colorFor(list?.color)

  const rowProps = {
    onToggle: (itemId, value) => updateItem(itemId, { done: value }),
    onSave: (itemId, text) => updateItem(itemId, { text }),
    onSchedule: (item) => setSchedule({ title: item.text, notes: list ? `From ${list.name} in FRAN` : '' }),
    onDelete: (itemId) => removeWithUndo([itemId], (rows) => `Deleted "${rows[0].text}"`),
  }

  return (
    <main className="list">
      <header className="list-header" style={{ background: c.bg, color: c.fg }}>
        <div className="list-header-row">
          <Link to="/" className="back" aria-label="Back to all lists" style={{ color: c.fg }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          </Link>
          {list && (
            <div className="header-actions">
            <button
              className="icon-btn"
              aria-label="Add to calendar"
              style={{ color: c.fg }}
              onClick={() =>
                setSchedule({
                  title: list.name,
                  notes: open.length ? open.map((i) => `• ${i.text}`).join('\n') : '',
                })
              }
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
            </button>
            <button className="icon-btn" aria-label="Edit list" style={{ color: c.fg }} onClick={() => setEditingList(true)}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
            </button>
            </div>
          )}
        </div>
        <h1>{list?.name ?? ' '}</h1>
        {list && (
          <p className="list-sub">
            {open.length} to go{list.shared ? ' · shared' : ' · just you'}
          </p>
        )}
      </header>

      <div className="pad"><SyncStatus /></div>

      {listError && <p className="error pad" role="alert">{listError}</p>}

      {loaded && items.length === 0 && <p className="muted pad empty">Nothing here yet. Add the first thing below.</p>}

      <ul className="items">
        {open.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            member={memberById[item.added_by]}
            memberIndex={memberIndex[item.added_by] ?? 0}
            {...rowProps}
          />
        ))}
      </ul>

      {done.length > 0 && (
        <>
          <div className="section-row pad">
            <h2 className="section-label">Got it · {done.length}</h2>
            <button className="btn-link small" onClick={() =>
                removeWithUndo(
                  done.map((i) => i.id),
                  (rows) => `Cleared ${rows.length} item${rows.length === 1 ? '' : 's'}`,
                )
              }>
              Clear
            </button>
          </div>
          <ul className="items">
            {done.map((item) => (
              <ItemRow key={item.id} item={item} {...rowProps} />
            ))}
          </ul>
        </>
      )}

      <form className="add-bar" onSubmit={submit}>
        <label htmlFor="add-item" className="visually-hidden">Add an item</label>
        <input
          id="add-item"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Add an item"
          autoComplete="off"
          enterKeyHint="done"
        />
        <button className="add-btn" aria-label="Add" disabled={!newText.trim()}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </form>

      {toast ? (
        <div className="toast" role="alert">{toast}</div>
      ) : (
        undo && (
          <div className="toast undo-toast" role="status">
            <span className="undo-label">{undo.label}</span>
            <button className="undo-btn" onClick={undoDelete}>Undo</button>
          </div>
        )
      )}

      {schedule && (
        <ScheduleSheet
          title={schedule.title}
          notes={schedule.notes}
          url={`${window.location.origin}/list/${id}`}
          onClose={() => setSchedule(null)}
        />
      )}

      {editingList && list && (
        <ListSheet
          list={list}
          canChangeSharing={list.created_by === userId}
          itemCount={items.length}
          onSave={saveList}
          onDelete={deleteList}
          onClose={() => setEditingList(false)}
        />
      )}
    </main>
  )
}
