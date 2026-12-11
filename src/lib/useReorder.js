import { useEffect, useRef, useState } from 'react'

const HOLD_MS = 350 // how long to press before a tile lifts
const SLOP_PX = 8 // moving further than this before the lift means you're scrolling

// Press and hold an item, then drag it to a new place. Items are elements
// carrying data-reorder-id. `items` must have an `id`; `onMove(next)` shows the
// new order while dragging and `onDrop(next, before)` saves it.
export default function useReorder(items, { onMove, onDrop }) {
  const [draggingId, setDraggingId] = useState(null)
  const drag = useRef(null)
  const suppressClick = useRef(false)
  const latest = useRef({ items, onMove, onDrop })
  useEffect(() => {
    latest.current = { items, onMove, onDrop }
  })

  function stop() {
    const d = drag.current
    if (!d) return
    clearTimeout(d.timer)
    window.removeEventListener('pointermove', d.move)
    window.removeEventListener('pointerup', d.up)
    window.removeEventListener('pointercancel', d.cancel)
    window.removeEventListener('touchmove', d.touchmove)
    document.body.classList.remove('reordering')
    drag.current = null
    setDraggingId(null)
  }

  useEffect(() => stop, [])

  function onPointerDown(e, id) {
    if (e.button !== 0 || drag.current) return
    const d = { id, x: e.clientX, y: e.clientY, active: false, before: latest.current.items }
    d.timer = setTimeout(() => {
      d.active = true
      d.before = latest.current.items
      document.body.classList.add('reordering')
      setDraggingId(id)
      navigator.vibrate?.(10)
    }, HOLD_MS)
    d.move = (ev) => {
      if (!d.active) {
        if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > SLOP_PX) stop()
        return
      }
      ev.preventDefault()
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-reorder-id]')
      const overId = over?.dataset.reorderId
      if (!overId || overId === d.id) return
      const list = latest.current.items
      const from = list.findIndex((x) => x.id === d.id)
      const to = list.findIndex((x) => x.id === overId)
      if (from < 0 || to < 0) return
      const next = [...list]
      next.splice(to, 0, next.splice(from, 1)[0])
      latest.current.onMove(next)
    }
    d.up = () => {
      if (d.active) {
        suppressClick.current = true
        setTimeout(() => { suppressClick.current = false }, 400)
        const before = d.before
        const after = latest.current.items
        stop()
        if (after.some((x, i) => x.id !== before[i]?.id)) latest.current.onDrop(after, before)
      } else {
        stop()
      }
    }
    d.cancel = () => {
      if (d.active) latest.current.onMove(d.before)
      stop()
    }
    // Once lifted, stop the page from scrolling under your finger.
    d.touchmove = (ev) => d.active && ev.preventDefault()
    window.addEventListener('pointermove', d.move)
    window.addEventListener('pointerup', d.up)
    window.addEventListener('pointercancel', d.cancel)
    window.addEventListener('touchmove', d.touchmove, { passive: false })
    drag.current = d
  }

  function itemProps(id) {
    return {
      'data-reorder-id': id,
      draggable: false, // links are draggable by default, which cancels the pointer
      onPointerDown: (e) => onPointerDown(e, id),
      onContextMenu: (e) => e.preventDefault(),
      onClickCapture: (e) => {
        // The finger-up that ends a drag shouldn't also open the list.
        if (suppressClick.current) {
          suppressClick.current = false
          e.preventDefault()
          e.stopPropagation()
        }
      },
    }
  }

  return { draggingId, isDragging: () => !!drag.current?.active, itemProps }
}
