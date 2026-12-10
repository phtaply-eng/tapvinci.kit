'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { Space_Grotesk, Inter } from 'next/font/google'
import { AdminProvider, useAdmin } from '@/components/admin/AdminContext'
import { getUnreadInboxCountAction } from '@/app/admin/actions'

const grotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-grotesk', display: 'swap' })
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })

const MENU = [
  { label: 'Overview', icon: 'fa-gauge-high', href: '/admin/overview' },
  { label: 'Inbox', icon: 'fa-inbox', href: '/admin/inbox' },
  { label: 'NFC Cards & URLs', icon: 'fa-credit-card', href: '/admin/nfc' },
  { label: 'Review Stands & QRs', icon: 'fa-star', href: '/admin/review-stands' },
  { label: 'Business Profiles', icon: 'fa-briefcase', href: '/admin/profiles' },
  { label: 'Orders & Sales', icon: 'fa-bag-shopping', href: '/admin' },
  { label: 'Live Test Demos', icon: 'fa-flask', href: '/admin/demos' },
  { label: 'User Feedbacks', icon: 'fa-comment-dots', href: '/admin/feedbacks' },
  { label: 'Scan Analytics', icon: 'fa-chart-column', href: '/admin/analytics' },
  { label: 'Content CMS', icon: 'fa-file-lines', href: '/admin/cms' },
  { label: 'Packages & Pricing', icon: 'fa-box', href: '/admin/packages' },
  { label: 'Admin Account', icon: 'fa-user', href: '/admin/account' },
]

function GlobalDemoToggleBar() {
  const { showDemos, toggleShowDemos } = useAdmin()

  return (
    <div className="border-b border-[#1E1E1E] bg-[#0A0A0A]/90 backdrop-blur px-4 md:px-8 py-2.5">
      <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] text-[#A1A1A1]">
          <span
            className={`w-2 h-2 rounded-full ${showDemos ? 'bg-[#FFC21C]' : 'bg-[#00D632]'}`}
            aria-hidden="true"
          />
          <span>
            {showDemos
              ? 'Demo & brand profiles (tapvinci, shuashushu) are visible in tables (excluded from real revenue & Print Queue)'
              : 'Real clients & orders only — demo profiles hidden everywhere'}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={showDemos}
          onClick={toggleShowDemos}
          className={`inline-flex items-center gap-2.5 h-8 px-3 rounded-full border text-[11px] font-bold tracking-wide transition ${
            showDemos
              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#FFC21C]'
              : 'border-[#2A2A2A] bg-[#121214] text-[#A1A1A1] hover:border-[#D4AF37]/50 hover:text-white'
          }`}
        >
          <span>Show demos: {showDemos ? 'ON' : 'OFF'}</span>
          <span
            className={`relative inline-flex h-4 w-7 items-center rounded-full transition ${
              showDemos ? 'bg-[#D4AF37]' : 'bg-[#2A2A2A]'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-black transition ${
                showDemos ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  )
}

function AdminShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/admin'
  const { authed, logout } = useAdmin()
  const [open, setOpen] = useState(false)
  const [unreadInbox, setUnreadInbox] = useState(0)
  const isLoginRoute = pathname === '/admin/login'

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (isLoginRoute || !authed) {
      setUnreadInbox(0)
      return
    }
    let alive = true
    const refreshCount = () => {
      getUnreadInboxCountAction()
        .then((res) => {
          if (alive && res.ok) setUnreadInbox(res.count)
        })
        .catch(() => {})
    }
    refreshCount()
    window.addEventListener('tv-inbox-updated', refreshCount)
    window.addEventListener('focus', refreshCount)
    return () => {
      alive = false
      window.removeEventListener('tv-inbox-updated', refreshCount)
      window.removeEventListener('focus', refreshCount)
    }
  }, [isLoginRoute, authed, pathname])

  useEffect(() => {
    if (!isLoginRoute && !authed) {
      window.location.replace('/admin/login')
    }
  }, [isLoginRoute, authed])

  const wrap = `${grotesk.variable} ${inter.variable} ac-root`
  if (isLoginRoute) return <div className={wrap}>{children}</div>
  if (!authed) return <div className={`${wrap} min-h-screen bg-[#050505]`} />

  const isActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin'
    if (href === '/admin/packages') return pathname.startsWith('/admin/packages') || pathname.startsWith('/admin/pricing')
    if (href === '/admin/nfc') return pathname.startsWith('/admin/nfc') || pathname.startsWith('/admin/cards')
    return pathname.startsWith(href)
  }

  const nav = (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
      {MENU.map((m) => (
        <Link key={m.label} href={m.href} className={`ac-link ${isActive(m.href) ? 'active' : ''}`}>
          <i className={`fa-solid ${m.icon}`} />
          <span className="flex-1">{m.label}</span>
          {m.href === '/admin/inbox' && unreadInbox > 0 && (
            <span className="ml-auto inline-flex min-w-[20px] h-5 px-1.5 items-center justify-center rounded-full bg-[#D4AF37] text-black text-[10px] font-bold">
              {unreadInbox > 99 ? '99+' : unreadInbox}
            </span>
          )}
        </Link>
      ))}
      <div className="h-px bg-[#1E1E1E] my-3" />
      <a href="/" target="_blank" className="ac-link">
        <i className="fa-solid fa-arrow-up-right-from-square" />
        <span>View Main Website</span>
      </a>
      <button type="button" onClick={() => void logout()} className="ac-link danger w-full text-left">
        <i className="fa-solid fa-right-from-bracket" />
        <span>Safe Logout</span>
      </button>
    </nav>
  )

  const brand = (
    <div className="flex flex-col items-center justify-center gap-2 px-5 py-8 border-b border-[#1E1E1E]">
      <Image src="/logo.png" alt="TapVinci" width={150} height={40} className="object-contain h-auto w-[150px]" priority />
      <p className="text-[11px] tracking-[3px] text-[#D4AF37] font-bold mt-1">ADMIN CONSOLE</p>
    </div>
  )

  const brandMobile = (
    <div className="flex items-center gap-3 px-5 h-[68px] border-b border-[#1E1E1E]">
      <Image src="/logo.png" alt="TapVinci" width={110} height={28} className="object-contain h-auto w-[110px]" />
    </div>
  )

  return (
    <div className={`${wrap} min-h-screen bg-[#050505]`}>
      <aside className="ac-sidebar hidden lg:flex">
        {brand}
        {nav}
      </aside>
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-[#0A0A0A]/95 backdrop-blur border-b border-[#1E1E1E]">
        <Image src="/logo.png" alt="TapVinci" width={110} height={28} className="object-contain h-auto w-[110px]" />
        <button
          onClick={() => setOpen(true)}
          aria-label="Open admin menu"
          className="w-10 h-10 rounded-xl bg-[#121214] border border-[#2A2A2A] text-white"
        >
          <i className="fa-solid fa-bars" />
        </button>
      </header>
      {open && (
        <div className="ac-overlay lg:hidden" onClick={() => setOpen(false)}>
          <aside className="ac-sidebar ac-drawer flex" onClick={(e) => e.stopPropagation()}>
            {brandMobile}
            {nav}
          </aside>
        </div>
      )}
      <div className="lg:ml-[280px]">
        <GlobalDemoToggleBar />
        {children}
      </div>
    </div>
  )
}

export default function AdminShell({
  children,
  initialAuthed = false,
}: {
  children: ReactNode
  initialAuthed?: boolean
}) {
  return (
    <AdminProvider initialAuthed={initialAuthed}>
      <AdminShellInner>{children}</AdminShellInner>
    </AdminProvider>
  )
}
