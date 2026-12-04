import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useSession } from './session'
import { isNetworkError, readCache, writeCache } from './cache'

const HouseholdContext = createContext(null)

export function HouseholdProvider({ children }) {
  const { session } = useSession()
  const userId = session?.user.id
  const [state, setState] = useState(() => {
    const cached = userId ? readCache(`household:${userId}`) : null
    return cached
      ? { household: cached.household, members: cached.members, loading: false, error: null }
      : { household: null, members: [], loading: true, error: null }
  })

  const load = useCallback(async () => {
    if (!userId) return
    const { data: mine, error } = await supabase
      .from('household_members')
      .select('household:households(*)')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) {
      // Offline with a cached household: carry on with what we know.
      if (isNetworkError(error) && readCache(`household:${userId}`)) return
      return setState((s) => ({ ...s, loading: false, error: error.message }))
    }
    const household = mine?.household ?? null
    let members = []
    if (household) {
      const { data } = await supabase
        .from('household_members')
        .select('profile:profiles(id, display_name)')
        .eq('household_id', household.id)
      members = (data ?? []).map((m) => m.profile).filter(Boolean)
    }
    writeCache(`household:${userId}`, { household, members })
    setState({ household, members, loading: false, error: null })
  }, [userId])

  useEffect(() => {
    load()
  }, [load])

  return (
    <HouseholdContext.Provider value={{ ...state, reload: load, userId }}>
      {children}
    </HouseholdContext.Provider>
  )
}

export function useHousehold() {
  return useContext(HouseholdContext)
}
