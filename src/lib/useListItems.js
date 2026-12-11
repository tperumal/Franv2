import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { readCache, writeCache } from './cache'
import { applyPending, enqueue, setRejectedHandler } from './outbox'

function sortItems(items) {
  return [...items].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
}

// Items for one list. Changes show on screen at once and go through the outbox,
// so they survive a dropped connection. The last-known items are cached so the
// list opens without signal. Supabase Realtime keeps both phones in step.
export function useListItems(listId, onError) {
  const cacheKey = `items:${listId}`
  const [items, setItemsState] = useState(() => sortItems(applyPending(readCache(cacheKey, []), listId)))
  const [loaded, setLoaded] = useState(() => readCache(cacheKey) !== null)
  const itemsRef = useRef(items)
  useLayoutEffect(() => {
    itemsRef.current = items
  }, [items])

  const setItems = useCallback(
    (update) =>
      setItemsState((cur) => {
        const next = sortItems(typeof update === 'function' ? update(cur) : update)
        writeCache(cacheKey, next)
        return next
      }),
    [cacheKey],
  )

  const fetchItems = useCallback(async () => {
    const { data, error } = await supabase.from('list_items').select('*').eq('list_id', listId)
    if (error) return // keep showing what we have; the outbox and next refresh catch up
    setItems(applyPending(data, listId))
    setLoaded(true)
  }, [listId, setItems])

  useEffect(() => {
    setRejectedHandler(() => {
      onError?.("A change couldn't be saved, so the list was refreshed.")
      fetchItems()
    })
  }, [onError, fetchItems])

  useEffect(() => {
    fetchItems()

    const upsert = (row) => setItems((cur) => [...cur.filter((i) => i.id !== row.id), row])
    const channel = supabase
      .channel(`list-items-${listId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'list_items', filter: `list_id=eq.${listId}` },
        (p) => upsert(p.new),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'list_items', filter: `list_id=eq.${listId}` },
        (p) => upsert(p.new),
      )
      // Supabase can't filter delete events, so match them by id.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'list_items' }, (p) =>
        setItems((cur) => cur.filter((i) => i.id !== p.old.id)),
      )
      .subscribe((status) => {
        // Catch up on anything missed while the connection was down.
        if (status === 'SUBSCRIBED') fetchItems()
      })

    const refresh = () => document.visibilityState === 'visible' && fetchItems()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [listId, fetchItems, setItems])

  const addItem = useCallback(
    (text, userId) => {
      const now = new Date().toISOString()
      const maxPos = itemsRef.current.reduce((m, i) => Math.max(m, i.position), 0)
      const row = {
        id: crypto.randomUUID(),
        list_id: listId,
        text,
        done: false,
        done_at: null,
        position: maxPos + 1,
        added_by: userId,
        created_at: now,
        updated_at: now,
      }
      itemsRef.current = [...itemsRef.current, row] // so a quick second add gets the next position
      setItems((cur) => [...cur, row])
      enqueue({ kind: 'insert', listId, row })
    },
    [listId, setItems],
  )

  const updateItem = useCallback(
    (id, changes) => {
      const extra = 'done' in changes ? { done_at: changes.done ? new Date().toISOString() : null } : {}
      setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...changes, ...extra } : i)))
      enqueue({ kind: 'update', listId, id, changes })
    },
    [listId, setItems],
  )

  // Returns the removed rows, so the caller can offer Undo.
  const deleteItems = useCallback(
    (ids) => {
      const removed = itemsRef.current.filter((i) => ids.includes(i.id))
      setItems((cur) => cur.filter((i) => !ids.includes(i.id)))
      enqueue({ kind: 'delete', listId, ids })
      return removed
    },
    [listId, setItems],
  )

  const restoreItems = useCallback(
    (rows) => {
      if (!rows.length) return
      setItems((cur) => [...cur.filter((i) => !rows.some((r) => r.id === i.id)), ...rows])
      enqueue({ kind: 'restore', listId, rows })
    },
    [listId, setItems],
  )

  return { items, loaded, addItem, updateItem, deleteItems, restoreItems }
}
