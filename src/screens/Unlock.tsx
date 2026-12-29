import { useState, type FormEvent } from 'react'
import { login } from '../api'

export default function Unlock({ onUnlocked }: { onUnlocked: () => void }) {
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (await login(password)) onUnlocked()
      else setError("That's not it.")
    } catch {
      setError("Couldn't unlock. Try again in a minute.") // offline, server error or rate-limited
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="unlock" onSubmit={submit}>
      <h1>Expenses</h1>
      <p>Only you can open this.</p>
      <div className="pw">
        <label className="f">
          <span>Password</span>
          <input
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            autoCapitalize="none" // as text, phones would autocorrect it and spellcheckers could upload it
            autoCorrect="off"
            spellCheck={false}
            value={password}
            onChange={e => setPassword(e.target.value)}
            aria-invalid={error !== ''}
            aria-describedby="unlock-error"
            required
          />
        </label>
        <button type="button" aria-label="Show password" aria-pressed={show} onClick={() => setShow(!show)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {show && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
      <button className="btn pri" type="submit" disabled={busy}>Unlock</button>
      <p id="unlock-error" className="error" role="alert">{error}</p>
    </form>
  )
}
