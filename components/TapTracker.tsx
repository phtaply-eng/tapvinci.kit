'use client'

import { useEffect, useRef } from 'react'

/**
 * Invisible counter used by every public profile.
 * Calls `/api/track-tap` once per browser session per profile, with server-side
 * bot filtering, dedup cookie, and Postgres rate limiting.
 */
export default function TapTracker({ username }: { username: string }) {
  const hasCounted = useRef(false)

  useEffect(() => {
    if (hasCounted.current) return
    hasCounted.current = true

    const clean = username.trim().toLowerCase()
    if (!clean) return

    const storageKey = `tapvinci_tapped_${clean}`
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') return
      window.sessionStorage.setItem(storageKey, '1')
    } catch {}

    fetch('/api/track-tap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: clean }),
    }).catch(() => {})
  }, [username])

  return null
}
