'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'

export const ADMIN_AUTH_KEY = 'tapvinci_admin_ok'
const SHOW_DEMOS_KEY = 'tapvinci_admin_show_demos'

type AdminContextValue = {
  authed: boolean
  authChecked: boolean
  showDemos: boolean
  setShowDemos: (value: boolean) => void
  toggleShowDemos: () => void
  markAuthed: () => void
  logout: () => Promise<void>
}

const AdminContext = createContext<AdminContextValue | null>(null)

export function AdminProvider({
  children,
  initialAuthed = false,
}: {
  children: ReactNode
  initialAuthed?: boolean
}) {
  const [authed, setAuthed] = useState(initialAuthed)
  const [authChecked] = useState(true)
  const [showDemos, setShowDemosState] = useState(false)

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SHOW_DEMOS_KEY)
      if (saved === '1') setShowDemosState(true)
    } catch {}
  }, [])

  useEffect(() => {
    setAuthed(initialAuthed)
    try {
      if (initialAuthed) sessionStorage.setItem(ADMIN_AUTH_KEY, '1')
      else sessionStorage.removeItem(ADMIN_AUTH_KEY)
    } catch {}
  }, [initialAuthed])

  const setShowDemos = useCallback((value: boolean) => {
    setShowDemosState(value)
    try {
      sessionStorage.setItem(SHOW_DEMOS_KEY, value ? '1' : '0')
    } catch {}
  }, [])

  const toggleShowDemos = useCallback(() => {
    setShowDemosState((prev) => {
      const next = !prev
      try {
        sessionStorage.setItem(SHOW_DEMOS_KEY, next ? '1' : '0')
      } catch {}
      return next
    })
  }, [])

  const markAuthed = useCallback(() => {
    setAuthed(true)
    try {
      sessionStorage.setItem(ADMIN_AUTH_KEY, '1')
    } catch {}
    window.dispatchEvent(new Event('tv-admin-auth'))
  }, [])

  useEffect(() => {
    const onAuthEvent = () => {
      try {
        setAuthed(sessionStorage.getItem(ADMIN_AUTH_KEY) === '1')
      } catch {}
    }
    window.addEventListener('tv-admin-auth', onAuthEvent)
    return () => {
      window.removeEventListener('tv-admin-auth', onAuthEvent)
    }
  }, [])

  const logout = useCallback(async () => {
    setAuthed(false)
    try {
      sessionStorage.removeItem(ADMIN_AUTH_KEY)
    } catch {}
    window.dispatchEvent(new Event('tv-admin-auth'))
    try {
      await fetch('/api/admin/login', { method: 'DELETE' })
    } catch {}
    window.location.assign('/')
  }, [])

  return (
    <AdminContext.Provider
      value={{
        authed,
        authChecked,
        showDemos,
        setShowDemos,
        toggleShowDemos,
        markAuthed,
        logout,
      }}
    >
      {children}
    </AdminContext.Provider>
  )
}

export function useAdmin() {
  const ctx = useContext(AdminContext)
  if (!ctx) {
    throw new Error('useAdmin must be used within AdminProvider')
  }
  return ctx
}
