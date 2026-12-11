import { useEffect, useRef, useState } from 'react'
import { appleCalendarUrl, googleCalendarUrl, suggestedStart, toDateInput, toTimeInput } from '../lib/calendar'

const LENGTHS = [
  [30, '30 min'],
  [60, '1 hour'],
  [120, '2 hours'],
]

// Bottom sheet to put a list or an item on the calendar.
export default function ScheduleSheet({ title: initialTitle, notes, url, onClose }) {
  const first = suggestedStart()
  const [title, setTitle] = useState(initialTitle)
  const [day, setDay] = useState(toDateInput(first))
  const [time, setTime] = useState(toTimeInput(first))
  const [minutes, setMinutes] = useState(60)
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  function event() {
    const start = new Date(`${day}T${time}`)
    const end = new Date(start.getTime() + minutes * 60000)
    return { title: title.trim() || initialTitle, start, end, notes, url }
  }

  const ready = Boolean(day && time && !Number.isNaN(new Date(`${day}T${time}`).getTime()))

  function addToApple() {
    window.location.href = appleCalendarUrl(event())
    onClose()
  }

  function addToGoogle() {
    window.open(googleCalendarUrl(event()), '_blank', 'noopener')
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      aria-labelledby="schedule-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === dialogRef.current && onClose()}
    >
      <div className="sheet-body stack">
        <div className="sheet-head">
          <h2 id="schedule-title">Add to calendar</h2>
          <button type="button" className="btn-link small" onClick={onClose}>Cancel</button>
        </div>

        <label className="field">
          <span>What</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        </label>

        <div className="field-row">
          <label className="field">
            <span>Day</span>
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <label className="field">
            <span>Time</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>

        <fieldset className="segmented three">
          <legend>How long</legend>
          {LENGTHS.map(([value, label]) => (
            <label key={value} className={minutes === value ? 'on' : ''}>
              <input type="radio" name="length" checked={minutes === value} onChange={() => setMinutes(value)} />
              {label}
            </label>
          ))}
        </fieldset>

        <button type="button" className="btn-primary" disabled={!ready} onClick={addToApple}>
          Apple Calendar
        </button>
        <button type="button" className="btn-secondary neutral" disabled={!ready} onClick={addToGoogle}>
          Google Calendar
        </button>
        <p className="muted small-print">You'll see the event before it's saved.</p>
      </div>
    </dialog>
  )
}
