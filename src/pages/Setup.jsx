import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useHousehold } from '../lib/household'
import { clearCache } from '../lib/cache'

export default function Setup() {
  const { reload } = useHousehold()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function run(call) {
    setBusy(true)
    setError(null)
    const { error } = await call
    if (error) {
      setError(error.message)
      setBusy(false)
    } else {
      await reload()
    }
  }

  return (
    <main className="auth">
      <h1 className="brand">Welcome</h1>
      <p className="muted">Start a household, or join the one your partner started.</p>
      <section className="card stack">
        <h2>Start fresh</h2>
        <p className="muted">You'll get Groceries, To-do and Home lists to begin with, plus a code to invite your partner.</p>
        <button className="btn-primary" disabled={busy} onClick={() => run(supabase.rpc('create_household'))}>
          Start our household
        </button>
      </section>
      <form
        className="card stack"
        onSubmit={(e) => { e.preventDefault(); run(supabase.rpc('join_household', { code })) }}
      >
        <h2>Join your partner</h2>
        <label className="field">
          <span>Invite code</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            required
            maxLength={6}
            autoCapitalize="characters"
            autoComplete="off"
            className="code-input"
          />
        </label>
        <button className="btn-secondary" disabled={busy}>Join</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn-link" onClick={() => { clearCache(); supabase.auth.signOut() }}>Sign out</button>
    </main>
  )
}
