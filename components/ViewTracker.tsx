'use client'

import { useEffect } from 'react'

export default function ViewTracker({ username }: { username: string }) {
  useEffect(() => {
    const clean = username.trim().toLowerCase()
    if (!clean) return

    const storageKey = `tapvinci_viewed_${clean}`
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') return
      window.sessionStorage.setItem(storageKey, '1')
    } catch {}

    fetch('/api/track-view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: clean }),
    }).catch(() => {})
  }, [username])

  return null
}
