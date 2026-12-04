import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

function sortItems(items) {
  return [...items].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
}

// Items for one list, kept in sync with Supabase Realtime.
// Every change shows on screen first, then is saved; if the save fails it is rolled back.
export function useListItems(listId, onError) {
  const [items, setItems] = useState([])
  const [loaded, setLoaded] = useState(false)
  const itemsRef = useRef(items)
  useLayoutEffect(() => {
    itemsRef.current = items
  }, [items])

  const fetchItems = useCallback(async () => {
    const { data, error } = await supabase.from('list_items').select('*').eq('list_id', listId)
    if (error) return onError?.(error.message)
    setItems(sortItems(data))
    setLoaded(true)
  }, [listId, onError])

  useEffect(() => {
    fetchItems()

    const upsert = (row) =>
      setItems((cur) => sortItems([...cur.filter((i) => i.id !== row.id), row]))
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
  }, [listId, fetchItems])

  const run = useCallback(
    async (optimistic, save) => {
      const before = itemsRef.current
      setItems((cur) => sortItems(optimistic(cur)))
      const { error } = await save()
      if (error) {
        setItems(before)
        onError?.("Couldn't save that change. Check your connection and try again.")
      }
    },
    [onError],
  )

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
      return run(
        (cur) => [...cur, row],
        () => supabase.from('list_items').insert({ id: row.id, list_id: listId, text, position: row.position }),
      )
    },
    [listId, run],
  )

  const updateItem = useCallback(
    (id, changes) =>
      run(
        (cur) =>
          cur.map((i) =>
            i.id === id
              ? { ...i, ...changes, ...('done' in changes ? { done_at: changes.done ? new Date().toISOString() : null } : {}) }
              : i,
          ),
        () => supabase.from('list_items').update(changes).eq('id', id),
      ),
    [run],
  )

  const deleteItems = useCallback(
    (ids) =>
      run(
        (cur) => cur.filter((i) => !ids.includes(i.id)),
        () => supabase.from('list_items').delete().in('id', ids),
      ),
    [run],
  )

  return { items, loaded, addItem, updateItem, deleteItems }
}
