'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import { resolveAdminProfile } from '@/lib/admin-auth'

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
  const router = useRouter()
  const [authed, setAuthed] = useState(initialAuthed)
  const [authChecked, setAuthChecked] = useState(initialAuthed)
  const [showDemos, setShowDemosState] = useState(false)

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SHOW_DEMOS_KEY)
      if (saved === '1') setShowDemosState(true)
    } catch {}
  }, [])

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
    setAuthChecked(true)
    try {
      sessionStorage.setItem(ADMIN_AUTH_KEY, '1')
    } catch {}
    window.dispatchEvent(new Event('tv-admin-auth'))
  }, [])

  useEffect(() => {
    if (initialAuthed) {
      setAuthed(true)
      setAuthChecked(true)
      try {
        sessionStorage.setItem(ADMIN_AUTH_KEY, '1')
      } catch {}
      return
    }

    let active = true
    const supabase = createClient()

    const checkSession = async () => {
      let isSupabaseAdmin = false
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (user) {
          const resolved = await resolveAdminProfile(supabase, user)
          isSupabaseAdmin = resolved.isAdmin
        }
      } catch {}

      if (!active) return

      if (isSupabaseAdmin) {
        setAuthed(true)
        setAuthChecked(true)
        try {
          sessionStorage.setItem(ADMIN_AUTH_KEY, '1')
        } catch {}
      } else {
        setAuthed(false)
        setAuthChecked(true)
        try {
          sessionStorage.removeItem(ADMIN_AUTH_KEY)
        } catch {}
        router.replace('/')
      }
    }

    void checkSession()

    const onAuthEvent = () => {
      try {
        setAuthed(sessionStorage.getItem(ADMIN_AUTH_KEY) === '1')
      } catch {}
    }
    window.addEventListener('tv-admin-auth', onAuthEvent)
    return () => {
      active = false
      window.removeEventListener('tv-admin-auth', onAuthEvent)
    }
  }, [initialAuthed, router])

  const logout = useCallback(async () => {
    setAuthed(false)
    try {
      sessionStorage.removeItem(ADMIN_AUTH_KEY)
    } catch {}
    window.dispatchEvent(new Event('tv-admin-auth'))
    try {
      await fetch('/api/admin/login', { method: 'DELETE' })
    } catch {}
    try {
      const supabase = createClient()
      await supabase.auth.signOut()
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
