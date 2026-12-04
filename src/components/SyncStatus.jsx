import { useEffect, useState } from 'react'
import { subscribeOutbox } from '../lib/outbox'

// A quiet line that only appears when you're offline or changes are waiting to sync.
export default function SyncStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [pending, setPending] = useState(0)

  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    const unsubscribe = subscribeOutbox((queue) => setPending(queue.length))
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
      unsubscribe()
    }
  }, [])

  if (online && pending === 0) return null

  const changes = `${pending} change${pending === 1 ? '' : 's'}`
  const text = !online
    ? pending
      ? `No signal · ${changes} waiting to sync`
      : 'No signal · showing your lists from last time'
    : `Syncing ${changes}…`

  return (
    <p className="sync-status" role="status">
      <span className={online ? 'dot syncing' : 'dot'} aria-hidden="true" />
      {text}
    </p>
  )
}
