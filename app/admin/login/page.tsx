'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { ADMIN_AUTH_KEY } from '@/components/admin/AdminContext'

export default function AdminLoginPage() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pwSet, setPwSet] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/admin/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { pwSet: false }))
      .then((data) => {
        if (alive) setPwSet(!!data?.pwSet)
      })
      .catch(() => {
        if (alive) setPwSet(false)
      })
    return () => {
      alive = false
    }
  }, [])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (pwSet === false) {
      setError('Admin password is not configured on the server. Set ADMIN_PASSWORD.')
      return
    }
    if (!password) {
      setError('Enter the admin password.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })

      if (res.ok) {
        try {
          sessionStorage.setItem(ADMIN_AUTH_KEY, '1')
        } catch {}
        window.dispatchEvent(new Event('tv-admin-auth'))
        window.location.assign('/admin/overview')
        return
      }

      if (res.status === 401) {
        setError('Wrong admin password')
      } else {
        const data = await res.json().catch(() => ({}))
        setError(data?.error || 'Login failed. Please try again.')
      }
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-[#121214] border border-[#2A2A2A] rounded-3xl p-6 space-y-4"
      >
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-[#D4AF37] text-black flex items-center justify-center">
            <i className="fa-solid fa-lock" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold">Admin Password</h1>
        </div>

        <input
          type="password"
          autoFocus
          placeholder="Admin Password"
          aria-label="Admin Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full h-11 bg-[#1E1E20] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-xl px-3 text-sm text-white"
        />

        {pwSet === false && !error && (
          <p className="text-xs text-amber-400" role="status">
            Admin password is not configured on the server. Set ADMIN_PASSWORD.
          </p>
        )}
        {error && (
          <p className="text-xs text-red-400" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full h-11 rounded-xl bg-[#E8C766] hover:bg-[#D4AF37] disabled:opacity-60 text-black font-bold text-sm transition"
        >
          {busy ? 'Checking...' : 'Login'}
        </button>
      </form>
    </div>
  )
}
