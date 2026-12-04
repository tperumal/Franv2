import { useEffect, useRef, useState } from 'react'
import { COLORS } from '../lib/colors'

// Bottom sheet for creating a list, or editing one (rename, recolor, share, delete).
// `list` is null when creating.
export default function ListSheet({ list, canChangeSharing, itemCount, onSave, onDelete, onClose }) {
  const editing = Boolean(list)
  const [name, setName] = useState(list?.name ?? '')
  const [color, setColor] = useState(list?.color ?? 'green')
  const [shared, setShared] = useState(list?.shared ?? true)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  async function save(e) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setBusy(true)
    setError(null)
    const message = await onSave({ name: trimmed, color, shared })
    if (message) {
      setError(message)
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    const message = await onDelete()
    if (message) {
      setError(message)
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === dialogRef.current && onClose()}
    >
      <form className="sheet-body stack" onSubmit={save}>
        <div className="sheet-head">
          <h2 id="sheet-title">{editing ? 'Edit list' : 'New list'}</h2>
          <button type="button" className="btn-link small" onClick={onClose}>Cancel</button>
        </div>

        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoFocus={!editing} />
        </label>

        <fieldset className="swatches">
          <legend>Color</legend>
          {Object.entries(COLORS).map(([key, c]) => (
            <label key={key} className="swatch" style={{ background: c.bg, color: c.fg }}>
              <input
                type="radio"
                name="color"
                value={key}
                checked={color === key}
                onChange={() => setColor(key)}
                aria-label={key}
              />
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
            </label>
          ))}
        </fieldset>

        {canChangeSharing && (
          <fieldset className="segmented">
            <legend>Who sees it</legend>
            <label className={shared ? 'on' : ''}>
              <input type="radio" name="shared" checked={shared} onChange={() => setShared(true)} />
              Both of us
            </label>
            <label className={!shared ? 'on' : ''}>
              <input type="radio" name="shared" checked={!shared} onChange={() => setShared(false)} />
              Just me
            </label>
          </fieldset>
        )}

        {error && <p className="error" role="alert">{error}</p>}

        <button className="btn-primary" disabled={busy || !name.trim()}>
          {editing ? 'Save' : 'Create list'}
        </button>

        {editing &&
          (confirmingDelete ? (
            <div className="confirm stack">
              <p>
                Delete <strong>{list.name}</strong>
                {itemCount > 0 ? ` and its ${itemCount} item${itemCount === 1 ? '' : 's'}` : ''}? This can't be undone.
              </p>
              <div className="confirm-row">
                <button type="button" className="btn-secondary neutral" onClick={() => setConfirmingDelete(false)}>
                  Keep it
                </button>
                <button type="button" className="btn-danger" disabled={busy} onClick={remove}>
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn-link danger-text" onClick={() => setConfirmingDelete(true)}>
              Delete this list
            </button>
          ))}
      </form>
    </dialog>
  )
}
