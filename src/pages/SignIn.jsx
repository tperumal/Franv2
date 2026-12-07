import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function SignIn() {
  const [mode, setMode] = useState('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setMessage({ kind: 'error', text: error.message })
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: name.trim() }, emailRedirectTo: window.location.origin },
      })
      if (error) setMessage({ kind: 'error', text: error.message })
      else if (!data.session)
        setMessage({ kind: 'info', text: 'Check your email for a link to confirm your account, then sign in here.' })
    }
    setBusy(false)
  }

  const signingUp = mode === 'signup'

  return (
    <main className="auth">
      <h1 className="brand">FRAN</h1>
      <p className="muted">Shared lists for the two of you.</p>
      <form onSubmit={submit} className="stack" id={signingUp ? 'signup-form' : 'signin-form'}>
        {signingUp && (
          <label className="field">
            <span>Your name</span>
            <input name="name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="given-name" />
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            id="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            // "username" is what iOS Keychain and password managers look for to pair with the password.
            autoComplete="username"
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            name="password"
            id={signingUp ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={signingUp ? 6 : undefined}
            autoComplete={signingUp ? 'new-password' : 'current-password'}
          />
        </label>
        {message && <p className={message.kind === 'error' ? 'error' : 'info'} role="status">{message.text}</p>}
        <button className="btn-primary" disabled={busy}>
          {busy ? 'One moment…' : signingUp ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <button className="btn-link" onClick={() => { setMode(signingUp ? 'signin' : 'signup'); setMessage(null) }}>
        {signingUp ? 'I already have an account' : 'New here? Create an account'}
      </button>
    </main>
  )
}
