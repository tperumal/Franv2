// Hand an event to the phone's calendar. A web app can't write to a calendar
// directly, so FRAN opens a pre-filled event and the person saves it.

// 20261212T180000Z
function stamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

// Apple Calendar: a .ics file served by /api/ics. iPhone shows it with an
// "Add to Calendar" button.
export function appleCalendarUrl({ title, start, end, notes, url }) {
  const params = new URLSearchParams({ title, start: stamp(start), end: stamp(end), notes, url })
  return `/api/ics?${params}`
}

// Google Calendar: its own new-event screen, filled in.
export function googleCalendarUrl({ title, start, end, notes, url }) {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${stamp(start)}/${stamp(end)}`,
    details: url ? `${notes}\n\n${url}`.trim() : notes,
  })
  return `https://calendar.google.com/calendar/render?${params}`
}

// A sensible first suggestion: the next whole hour today, or 10am tomorrow
// if it's already evening.
export function suggestedStart(now = new Date()) {
  const d = new Date(now)
  d.setMinutes(0, 0, 0)
  if (d.getHours() >= 19) {
    d.setDate(d.getDate() + 1)
    d.setHours(10)
  } else {
    d.setHours(d.getHours() + 1)
  }
  return d
}

const pad = (n) => String(n).padStart(2, '0')
export const toDateInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const toTimeInput = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
