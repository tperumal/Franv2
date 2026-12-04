import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

const SessionContext = createContext({ session: null, loading: true })

export function SessionProvider({ children }) {
  const [state, setState] = useState({ session: null, loading: true })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setState({ session: data.session, loading: false })
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, loading: false })
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>
}

export function useSession() {
  return useContext(SessionContext)
}
