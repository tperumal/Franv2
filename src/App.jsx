import { Navigate, Route, Routes } from 'react-router-dom'
import { isConfigured } from './lib/supabase'
import { SessionProvider, useSession } from './lib/session'
import { HouseholdProvider, useHousehold } from './lib/household'
import SignIn from './pages/SignIn'
import Setup from './pages/Setup'
import Home from './pages/Home'
import List from './pages/List'

function Loading() {
  return <div className="center-screen" aria-busy="true">Loading…</div>
}

function Signedin() {
  const { household, loading, error } = useHousehold()
  if (loading) return <Loading />
  if (error)
    return (
      <div className="center-screen">
        {navigator.onLine ? `Couldn't load your household: ${error}` : 'No signal. Open FRAN again once you have a connection.'}
      </div>
    )
  if (!household) return <Setup />
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/list/:id" element={<List />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function Gate() {
  const { session, loading } = useSession()
  if (loading) return <Loading />
  if (!session) return <SignIn />
  return (
    <HouseholdProvider key={session.user.id}>
      <Signedin />
    </HouseholdProvider>
  )
}

export default function App() {
  if (!isConfigured) {
    return (
      <div className="center-screen">
        FRAN isn't connected to a database yet. Copy .env.example to .env.local and fill it in.
      </div>
    )
  }
  return (
    <SessionProvider>
      <Gate />
    </SessionProvider>
  )
}
