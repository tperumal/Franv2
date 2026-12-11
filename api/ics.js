// Turns a FRAN event into a calendar file. iPhone opens text/calendar responses
// with an "Add to Calendar" button, which is how a web app adds an event to
// Apple Calendar. Nothing is stored.

const STAMP = /^\d{8}T\d{6}Z$/

// RFC 5545 text escaping. Long lines are folded below the 75-byte limit, leaving
// room for multi-byte characters like the bullets in notes.
function text(value) {
  return String(value ?? '')
    .slice(0, 2000)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

function fold(line) {
  const out = []
  for (let i = 0; i < line.length; i += 40) out.push((i ? ' ' : '') + line.slice(i, i + 40))
  return out.join('\r\n')
}

export default function handler(req, res) {
  const { title, start, end, notes, url } = req.query
  if (!STAMP.test(start) || !STAMP.test(end)) {
    res.status(400).send('Missing or invalid start and end')
    return
  }
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FRAN//Lists//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${now}-${Math.random().toString(36).slice(2)}@fran`,
    `DTSTAMP:${now}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${text(title || 'FRAN')}`,
    notes ? `DESCRIPTION:${text(notes)}` : null,
    /^https:\/\//.test(url ?? '') ? `URL:${text(url)}` : null,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean)
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
  res.setHeader('Content-Disposition', 'inline; filename="fran-event.ics"')
  res.setHeader('Cache-Control', 'no-store')
  res.send(lines.map(fold).join('\r\n') + '\r\n')
}
