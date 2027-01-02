'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import NextImage from 'next/image'
import { THEMES } from '@/lib/profile-config'
import { EWalletLogo } from '@/components/EWalletLogo'

export type TutorialTopic =
  | 'username'
  | 'name'
  | 'profile_photo'
  | 'themes'
  | 'title'
  | 'bio'
  | 'about'
  | 'stats'
  | 'verified'
  | 'live_status'
  | 'exchange_contact'
  | 'school'
  | 'year_level'
  | 'course'
  | 'spotify'
  | 'youtube'
  | 'gallery'
  | 'socials'
  | 'custom_links'
  | 'phone'
  | 'email'
  | 'address'
  | 'google_maps'
  | 'payment_qr'
  | 'views'

type Props = {
  topic: TutorialTopic | null
  onClose: () => void
}

const LOOP_DURATION_MS = 8800
const TICK_MS = 80
const DEMO_USERNAME = 'tapvinci'
const DEMO_TITLE = 'A NEW STANDARD OF INTRODUCTION • MADE TO CONNECT'

const TOPIC_META: Record<TutorialTopic, { heading: string; subtitle: string }> = {
  username: {
    heading: 'How Username Works',
    subtitle: 'Your username becomes your card link',
  },
  name: {
    heading: 'How Name Works',
    subtitle: 'Your main heading shown under your photo',
  },
  profile_photo: {
    heading: 'How Profile Photo Works',
    subtitle: 'The hero image at the very top of your card',
  },
  themes: {
    heading: 'How Themes Work',
    subtitle: 'Instant accent color, glow, and button style',
  },
  title: {
    heading: 'How Title Works',
    subtitle: 'Your role or tagline right under your name',
  },
  bio: {
    heading: 'How Bio Works',
    subtitle: 'Short intro shown beneath your title',
  },
  about: {
    heading: 'How About Me Works',
    subtitle: "Your longer story section below Let's Connect",
  },
  stats: {
    heading: 'How Stats Works',
    subtitle: 'Live tap counter & streak badges under your name',
  },
  verified: {
    heading: 'How Verified Blue Check Works',
    subtitle: 'Blue trust badge next to your display name',
  },
  live_status: {
    heading: 'How Live Status Pill Works',
    subtitle: "Shows a live availability badge above Let's Connect",
  },
  exchange_contact: {
    heading: 'How Exchange Contact Works',
    subtitle: 'Visitors send their Name, Phone, Email or IG straight to your Dashboard',
  },
  school: {
    heading: 'How School Works',
    subtitle: 'Shown inside the Education section on your card',
  },
  year_level: {
    heading: 'How Year Level Works',
    subtitle: 'Shown inside the Education section on your card',
  },
  course: {
    heading: 'How Course Works',
    subtitle: 'Your degree or program in Education',
  },
  spotify: {
    heading: 'How Spotify Link Works',
    subtitle: 'Adds a Spotify player & floating green button',
  },
  youtube: {
    heading: 'How YouTube Link Works',
    subtitle: 'Plays your full song with a floating YouTube button',
  },
  gallery: {
    heading: 'How Gallery Works',
    subtitle: 'Swipeable photo showcase on your public card',
  },
  socials: {
    heading: 'How Social Links Work',
    subtitle: 'Controls which app buttons appear under Social Media',
  },
  custom_links: {
    heading: 'How Custom CTA Buttons Work',
    subtitle: 'Adds up to 4 custom link buttons directly on your card',
  },
  phone: {
    heading: 'How Phone Works',
    subtitle: 'Powers Call & Text buttons plus Contact info',
  },
  email: {
    heading: 'How Email Works',
    subtitle: 'Powers the Email button plus Contact info',
  },
  address: {
    heading: 'How Address Works',
    subtitle: 'Shown inside the Contact card near the footer',
  },
  google_maps: {
    heading: 'How Google Maps Link Works',
    subtitle: 'Opens directions from Quick Actions on your card',
  },
  payment_qr: {
    heading: 'How Payment QR Codes Work',
    subtitle: 'Let customers scan & pay you right from your card',
  },
  views: {
    heading: 'How Views Counter Works',
    subtitle: 'Shows or hides total profile views in your footer',
  },
}

function CursorArrow({ clicking }: { clicking: boolean }) {
  return (
    <>
      {clicking && (
        <span className="absolute -left-2 -top-2 h-6 w-6 animate-ping rounded-full bg-white/30" />
      )}
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        className={`drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)] transition-transform duration-200 ${
          clicking ? 'scale-90' : 'scale-100'
        }`}
      >
        <path
          d="M4 2L19 11.5L11.5 13.5L8.5 21L4 2Z"
          fill="#FFFFFF"
          stroke="#050505"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    </>
  )
}

function FloatingCursor({
  reducedMotion,
  clicking,
  style,
}: {
  reducedMotion: boolean
  clicking: boolean
  style: { left: string; top: string; opacity: number }
}) {
  if (reducedMotion) return null
  return (
    <div
      aria-hidden="true"
      style={style}
      className="pointer-events-none absolute z-20 -translate-x-1 -translate-y-1 transition-all duration-700 ease-out"
    >
      <CursorArrow clicking={clicking} />
    </div>
  )
}

function BlueCheckIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
      <path
        fill="#1877F2"
        d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34Z"
      />
      <path
        fill="#FFFFFF"
        d="M10.45 15.85a.9.9 0 0 1-.64-.26l-2.6-2.6a.9.9 0 1 1 1.27-1.27l1.96 1.96 5.08-5.08a.9.9 0 1 1 1.27 1.27l-5.7 5.72a.9.9 0 0 1-.64.26Z"
      />
    </svg>
  )
}

function TogglePillPreview({ on }: { on: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider transition-all duration-300 ${
        on
          ? 'border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#D4AF37]'
          : 'border-zinc-700 bg-zinc-800 text-zinc-400'
      }`}
    >
      <i className={`fa-solid ${on ? 'fa-eye' : 'fa-eye-slash'}`} aria-hidden="true" />
      {on ? 'Show' : 'Hide'}
    </span>
  )
}

function TapVinciLogoBanner() {
  return (
    <div className="mx-auto mb-2 flex h-9 w-28 items-center justify-center rounded-xl border border-zinc-800/80 bg-black/80 px-2.5">
      <NextImage
        src="/logo.png"
        alt="TapVinci"
        width={96}
        height={28}
        className="h-5 w-auto object-contain"
      />
    </div>
  )
}

/**
 * Looping visual tutorial modal demonstrating what each TapVinci profile control does.
 */
export function FieldTutorialModal({ topic, onClose }: Props) {
  const [elapsed, setElapsed] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    if (!topic) return

    const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    setReducedMotion(Boolean(mq?.matches))

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)

    if (mq?.matches) {
      setElapsed(6500)
      return () => window.removeEventListener('keydown', onKey)
    }

    setElapsed(0)
    const id = window.setInterval(() => {
      setElapsed((prev) => (prev + TICK_MS) % LOOP_DURATION_MS)
    }, TICK_MS)

    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearInterval(id)
    }
  }, [topic, onClose])

  if (!topic || typeof document === 'undefined') return null

  const meta = TOPIC_META[topic]
  const fadeOut = !reducedMotion && elapsed >= 8100
  const wrapCls = `space-y-3 transition-opacity duration-500 ${fadeOut ? 'opacity-25' : 'opacity-100'}`

  const toggledOn = reducedMotion || (elapsed >= 1950 && elapsed < 8250)
  const toggleClicking = !reducedMotion && elapsed >= 1650 && elapsed < 2050
  const toggleCursor = reducedMotion
    ? { left: '52%', top: '72%', opacity: 0 }
    : elapsed >= 3100
      ? { left: '54%', top: '72%', opacity: fadeOut ? 0 : 1 }
      : { left: '84%', top: '16%', opacity: fadeOut ? 0 : 1 }

  const typeHelper = (text: string, startMs = 1500, durationMs = 1800) => {
    if (reducedMotion) return text
    if (elapsed >= 8300) return ''
    if (elapsed < startMs) return ''
    const progress = Math.min(1, (elapsed - startMs) / durationMs)
    return text.slice(0, Math.round(progress * text.length))
  }

  const renderTypedFieldPreview = ({
    label,
    placeholder,
    sampleValue,
    cardSectionTitle,
    cardHighlightContent,
    durationMs = 1800,
  }: {
    label: string
    placeholder: string
    sampleValue: string
    cardSectionTitle: string
    cardHighlightContent: (typed: string, ready: boolean) => ReactNode
    durationMs?: number
  }) => {
    const startMs = 1500
    const endTypeMs = startMs + durationMs + 300
    const isClicking = !reducedMotion && elapsed >= 1100 && elapsed < 1420
    const isFocused = elapsed >= 1180 && elapsed < 8250
    const typed = typeHelper(sampleValue, startMs, durationMs)
    const ready = reducedMotion || (elapsed >= endTypeMs && elapsed < 8250)

    const cursorStyle = reducedMotion
      ? { left: '52%', top: '72%', opacity: 0 }
      : elapsed >= endTypeMs
        ? { left: '52%', top: '70%', opacity: fadeOut ? 0 : 1 }
        : { left: '52%', top: '22%', opacity: fadeOut ? 0 : 1 }

    return (
      <>
        <div className={wrapCls}>
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
            <div className="min-w-0 flex-1 pr-2">
              <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                {label}
              </span>
              <div
                className={`mt-1 flex h-8 items-center overflow-hidden rounded-lg border px-2.5 text-xs transition-all duration-300 ${
                  isFocused
                    ? 'border-[#D4AF37]/80 bg-[#141416] shadow-[0_0_0_2px_rgba(212,175,55,0.14)]'
                    : 'border-zinc-800 bg-[#09090b]'
                }`}
              >
                <span className={`truncate ${typed ? 'text-white' : 'text-zinc-600'}`}>
                  {typed || placeholder}
                </span>
                {!reducedMotion && elapsed >= 1180 && elapsed < endTypeMs && (
                  <span className="ml-0.5 inline-block h-3.5 w-[1.5px] shrink-0 animate-pulse bg-[#D4AF37]" />
                )}
              </div>
            </div>
            <TogglePillPreview on={true} />
          </div>

          <div
            className={`rounded-2xl border p-3.5 transition-all duration-500 ${
              ready
                ? 'border-[#D4AF37]/45 bg-[#121214] shadow-[0_0_20px_rgba(212,175,55,0.1)]'
                : 'border-zinc-800/80 bg-[#0b0b0d]'
            }`}
          >
            <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
              {cardSectionTitle}
            </p>
            {cardHighlightContent(typed, ready)}
          </div>
        </div>
        <FloatingCursor reducedMotion={reducedMotion} clicking={isClicking} style={cursorStyle} />
      </>
    )
  }

  const renderStage = () => {
    switch (topic) {
      case 'username': {
        const isAtInput = elapsed >= 900 && elapsed < 3950
        const isClicking = elapsed >= 1200 && elapsed < 1550
        const isFocused = elapsed >= 1350 && elapsed < 8250
        const typed = typeHelper(DEMO_USERNAME, 1700, 1800)
        const cursorAtBar = elapsed >= 3950 && elapsed < 8050
        const barHighlighted = reducedMotion || (elapsed >= 4600 && elapsed < 8250)
        const cardReady = reducedMotion || (elapsed >= 5100 && elapsed < 8250)

        const cursorStyle = reducedMotion
          ? { left: '68%', top: '57%', opacity: 0 }
          : cursorAtBar
            ? { left: '66%', top: '56%', opacity: fadeOut ? 0 : 1 }
            : isAtInput || elapsed >= 300
              ? { left: '54%', top: '24%', opacity: fadeOut ? 0 : 1 }
              : { left: '84%', top: '12%', opacity: 0.7 }

        return (
          <>
            <div className={wrapCls}>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-zinc-500">Username</span>
                  <span className="text-[9px] font-medium text-zinc-500">1. Type name</span>
                </div>
                <div
                  className={`flex h-10 items-center rounded-xl border px-3 font-mono text-sm transition-all duration-300 ${
                    isFocused
                      ? 'border-[#D4AF37]/80 bg-[#141416] shadow-[0_0_0_2px_rgba(212,175,55,0.16)]'
                      : 'border-zinc-800 bg-[#0d0d10]'
                  }`}
                >
                  <span className={typed ? 'text-white' : 'text-zinc-600'}>{typed || 'your-username'}</span>
                  {!reducedMotion && elapsed >= 1350 && elapsed < 3950 && (
                    <span className="ml-0.5 inline-block h-4 w-[1.5px] animate-pulse bg-[#D4AF37]" />
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-zinc-500">Your Link</span>
                  <span className={`text-[9px] font-semibold transition-colors ${barHighlighted ? 'text-[#D4AF37]' : 'text-zinc-600'}`}>
                    2. Ready to tap &amp; share
                  </span>
                </div>
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-all duration-300 ${
                    barHighlighted
                      ? 'border-[#D4AF37]/60 bg-[#18181c] shadow-[0_0_24px_rgba(212,175,55,0.14)]'
                      : 'border-zinc-800 bg-[#121216]'
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`h-3.5 w-3.5 shrink-0 transition-colors ${barHighlighted ? 'text-[#D4AF37]' : 'text-zinc-500'}`}
                    aria-hidden="true"
                  >
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <div className="min-w-0 flex-1 truncate font-mono text-xs">
                    <span className="text-zinc-400">tapvinci.vercel.app/</span>
                    <span className={typed ? 'font-bold text-[#D4AF37]' : 'text-zinc-600'}>{typed || '...'}</span>
                  </div>
                </div>
              </div>

              <div
                className={`flex items-center justify-between rounded-xl border px-3 py-2.5 transition-all duration-500 ${
                  cardReady
                    ? 'translate-y-0 border-zinc-700/80 bg-[#121214] opacity-100'
                    : 'translate-y-1 border-zinc-900 bg-[#0b0b0d] opacity-35'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-black p-1">
                    <NextImage src="/logo.png" alt="TapVinci" width={24} height={24} className="h-4 w-auto object-contain" />
                  </div>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 truncate text-xs font-semibold text-white">
                      TapVinci
                      <BlueCheckIcon className="h-3 w-3" />
                    </p>
                    <p className="truncate font-mono text-[10px] text-zinc-400">/{typed || 'your-username'}</p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    cardReady ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800/70 text-zinc-500'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${cardReady ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
                  {cardReady ? 'Live' : 'Draft'}
                </span>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={isClicking} style={cursorStyle} />
          </>
        )
      }

      case 'name': {
        const isClicking = !reducedMotion && elapsed >= 1100 && elapsed < 1420
        const isFocused = elapsed >= 1180 && elapsed < 8250
        const typed = typeHelper('TapVinci', 1500, 1400)
        const ready = reducedMotion || (elapsed >= 3200 && elapsed < 8250)
        const cursorStyle = reducedMotion
          ? { left: '52%', top: '70%', opacity: 0 }
          : elapsed >= 3100
            ? { left: '52%', top: '72%', opacity: fadeOut ? 0 : 1 }
            : { left: '52%', top: '22%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div className="space-y-1">
                <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-zinc-500">Name</span>
                <div
                  className={`flex h-9 items-center rounded-xl border px-3 text-xs transition-all duration-300 ${
                    isFocused
                      ? 'border-[#D4AF37]/80 bg-[#141416] shadow-[0_0_0_2px_rgba(212,175,55,0.16)]'
                      : 'border-zinc-800 bg-[#0d0d10]'
                  }`}
                >
                  <span className={typed ? 'font-semibold text-white' : 'text-zinc-600'}>{typed || 'Your full name'}</span>
                  {!reducedMotion && elapsed >= 1180 && elapsed < 3100 && (
                    <span className="ml-0.5 inline-block h-3.5 w-[1.5px] animate-pulse bg-[#D4AF37]" />
                  )}
                </div>
              </div>

              <div
                className={`rounded-2xl border p-4 text-center transition-all duration-500 ${
                  ready ? 'border-[#D4AF37]/50 bg-[#121214]' : 'border-zinc-800/80 bg-[#0b0b0d]'
                }`}
              >
                <TapVinciLogoBanner />
                <p className={`inline-flex items-center gap-1 text-base font-bold transition-colors ${typed ? 'text-white' : 'text-zinc-600'}`}>
                  {typed || 'Your Name'}
                  {typed && <BlueCheckIcon className="h-3.5 w-3.5" />}
                </p>
                <p className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">
                  MADE TO CONNECT • PHILIPPINES 2026
                </p>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={isClicking} style={cursorStyle} />
          </>
        )
      }

      case 'profile_photo': {
        const uploaded = reducedMotion || (elapsed >= 2300 && elapsed < 8250)
        const clickDrop = !reducedMotion && elapsed >= 1750 && elapsed < 2250
        const cursorStyle = reducedMotion
          ? { left: '50%', top: '70%', opacity: 0 }
          : uploaded
            ? { left: '50%', top: '68%', opacity: fadeOut ? 0 : 1 }
            : { left: '50%', top: '20%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div
                className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed py-3 text-xs font-semibold transition-all duration-300 ${
                  clickDrop
                    ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                    : uploaded
                      ? 'border-zinc-700 bg-[#0d0d10] text-emerald-400'
                      : 'border-zinc-800 bg-[#0d0d10] text-zinc-400'
                }`}
              >
                <span>{uploaded ? '✓' : '📸'}</span>
                <span>{uploaded ? 'Profile photo set' : 'Drop profile photo'}</span>
              </div>

              <div className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#121214] text-center">
                <div
                  className={`flex h-20 items-center justify-center transition-all duration-500 ${
                    uploaded ? 'bg-black opacity-100' : 'bg-zinc-900/60 opacity-35'
                  }`}
                >
                  {uploaded ? (
                    <NextImage src="/logo.png" alt="TapVinci" width={120} height={36} className="h-7 w-auto object-contain" />
                  ) : (
                    <span className="text-[10px] text-zinc-600">Top Hero Image</span>
                  )}
                </div>
                <div className="px-4 pb-3 pt-1">
                  <p className="inline-flex items-center gap-1 text-sm font-bold text-white">
                    TapVinci <BlueCheckIcon className="h-3.5 w-3.5" />
                  </p>
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={clickDrop} style={cursorStyle} />
          </>
        )
      }

      case 'themes': {
        const themeIdx = reducedMotion
          ? 2
          : elapsed >= 4500
            ? 2
            : elapsed >= 2200
              ? 1
              : 0
        const demoThemes = [THEMES[0], THEMES[1], THEMES[2]]
        const activeDemoTheme = demoThemes[themeIdx]
        const cursorLeft = ['22%', '50%', '78%'][themeIdx]
        const clicking =
          !reducedMotion &&
          ((elapsed >= 1950 && elapsed < 2250) || (elapsed >= 4250 && elapsed < 4550))
        const cursorStyle = reducedMotion
          ? { left: '78%', top: '18%', opacity: 0 }
          : { left: cursorLeft, top: '18%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div className="grid grid-cols-3 gap-2">
                {demoThemes.map((t, idx) => (
                  <div
                    key={t.id}
                    className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[10px] font-bold transition-all duration-300 ${
                      idx === themeIdx ? 'bg-zinc-900 text-white' : 'border-zinc-800 bg-[#0d0d10] text-zinc-500'
                    }`}
                    style={idx === themeIdx ? { borderColor: t.secondary } : undefined}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                      style={{ background: t.gradient }}
                    />
                    <span className="truncate">{t.id === 'gold' ? 'Gold' : t.id === 'purple' ? 'Purple' : 'Blue'}</span>
                  </div>
                ))}
              </div>

              <div
                className="rounded-2xl border bg-[#121214] p-4 text-center transition-all duration-500"
                style={{
                  borderColor: `${activeDemoTheme.glow}66`,
                  boxShadow: `0 0 32px ${activeDemoTheme.glow}38`,
                }}
              >
                <TapVinciLogoBanner />
                <p className="inline-flex items-center gap-1 text-sm font-bold text-white">
                  TapVinci <BlueCheckIcon className="h-3.5 w-3.5" />
                </p>
                <p
                  className="mt-0.5 text-[9px] font-bold uppercase tracking-widest"
                  style={{ color: activeDemoTheme.secondary }}
                >
                  {activeDemoTheme.name} Theme
                </p>
                <div
                  className="mx-auto mt-2.5 inline-flex rounded-full px-3.5 py-1 text-[10px] font-bold transition-all duration-300"
                  style={{
                    background: activeDemoTheme.gradient,
                    color: activeDemoTheme.buttonText,
                    boxShadow:
                      activeDemoTheme.buttonShadow && activeDemoTheme.buttonShadow !== 'none'
                        ? activeDemoTheme.buttonShadow
                        : activeDemoTheme.id === 'purple'
                          ? '0 0 18px rgba(147, 51, 234, 0.55)'
                          : undefined,
                  }}
                >
                  Let&apos;s Connect ↓
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={clicking} style={cursorStyle} />
          </>
        )
      }

      case 'title': {
        const isClicking = elapsed >= 1100 && elapsed < 1450
        const isFocused = elapsed >= 1200 && elapsed < 8250
        const typed = typeHelper(DEMO_TITLE, 1600, 2500)
        const cardHighlighted = reducedMotion || (elapsed >= 4400 && elapsed < 8250)
        const cursorStyle = reducedMotion
          ? { left: '52%', top: '72%', opacity: 0 }
          : elapsed >= 4250
            ? { left: '52%', top: '72%', opacity: fadeOut ? 0 : 1 }
            : { left: '52%', top: '22%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div className="space-y-1">
                <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-zinc-500">Title</span>
                <div
                  className={`flex h-9 items-center overflow-hidden rounded-xl border px-3 text-[11px] transition-all duration-300 ${
                    isFocused
                      ? 'border-[#D4AF37]/80 bg-[#141416] shadow-[0_0_0_2px_rgba(212,175,55,0.16)]'
                      : 'border-zinc-800 bg-[#0d0d10]'
                  }`}
                >
                  <span className={`truncate ${typed ? 'font-semibold tracking-wider text-white' : 'text-zinc-600'}`}>
                    {typed || 'A NEW STANDARD OF INTRODUCTION...'}
                  </span>
                  {!reducedMotion && elapsed >= 1200 && elapsed < 4250 && (
                    <span className="ml-0.5 inline-block h-3.5 w-[1.5px] shrink-0 animate-pulse bg-[#D4AF37]" />
                  )}
                </div>
              </div>

              <div
                className={`rounded-2xl border p-4 text-center transition-all duration-500 ${
                  cardHighlighted
                    ? 'border-[#D4AF37]/50 bg-[#121214] shadow-[0_0_24px_rgba(212,175,55,0.12)]'
                    : 'border-zinc-800/80 bg-[#0b0b0d]'
                }`}
              >
                <TapVinciLogoBanner />
                <p className="inline-flex items-center gap-1 text-sm font-bold text-white">
                  TapVinci <BlueCheckIcon className="h-3.5 w-3.5" />
                </p>
                <p
                  className={`mt-1 min-h-[24px] text-[9px] font-bold uppercase tracking-[0.16em] leading-relaxed transition-colors duration-300 ${
                    typed ? 'text-[#D4AF37]' : 'text-zinc-600'
                  }`}
                >
                  {typed || 'TITLE APPEARS HERE'}
                </p>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={isClicking} style={cursorStyle} />
          </>
        )
      }

      case 'bio':
        return (
          <>
            <div className={wrapCls}>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">Bio</span>
                <TogglePillPreview on={toggledOn} />
              </div>
              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-4 text-center">
                <TapVinciLogoBanner />
                <p className="inline-flex items-center gap-1 text-sm font-bold text-white">
                  TapVinci <BlueCheckIcon className="h-3.5 w-3.5" />
                </p>
                <p className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">
                  A NEW STANDARD OF INTRODUCTION • MADE TO CONNECT
                </p>
                <div
                  className={`mt-2.5 rounded-xl border px-3 py-2 text-[11px] leading-relaxed transition-all duration-500 ${
                    toggledOn
                      ? 'border-[#D4AF37]/40 bg-[#09090b] text-zinc-200 opacity-100'
                      : 'border-dashed border-zinc-800 bg-transparent text-zinc-600 opacity-50'
                  }`}
                >
                  {toggledOn
                    ? 'A simple tap. A smarter introduction. TapVinci turns calling cards into digital profiles where contacts and links are easy to share.'
                    : 'Bio hidden on public card'}
                </div>
                <div className="mx-auto mt-2.5 inline-flex rounded-full bg-[#D4AF37] px-3.5 py-1 text-[10px] font-bold text-black">
                  Let&apos;s Connect ↓
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={toggleClicking} style={toggleCursor} />
          </>
        )

      case 'about':
        return (
          <>
            <div className={wrapCls}>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">About Me</span>
                <TogglePillPreview on={toggledOn} />
              </div>
              <div className="space-y-2.5 rounded-2xl border border-zinc-800/90 bg-[#121214] p-3.5">
                <div className="flex justify-center">
                  <span className="rounded-full bg-[#D4AF37] px-3.5 py-1 text-[10px] font-bold text-black">
                    Let&apos;s Connect ↓
                  </span>
                </div>
                <div
                  className={`rounded-xl border p-3 transition-all duration-500 ${
                    toggledOn
                      ? 'border-[#D4AF37]/45 bg-[#09090b] opacity-100'
                      : 'border-dashed border-zinc-800 bg-[#09090b]/40 opacity-45'
                  }`}
                >
                  <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                    <i className="fa-regular fa-user" aria-hidden="true" />
                    About Me
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-300">
                    {toggledOn
                      ? 'TapVinci helps professionals and local businesses get noticed — through NFC digital business cards that share contacts and links instantly.'
                      : 'About Me section hidden'}
                  </p>
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={toggleClicking} style={toggleCursor} />
          </>
        )

      case 'stats': {
        const bumped = reducedMotion || (elapsed >= 4400 && elapsed < 8250)
        return (
          <>
            <div className={wrapCls}>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                  Stats (Taps + Streak)
                </span>
                <TogglePillPreview on={toggledOn} />
              </div>
              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-4 text-center">
                <TapVinciLogoBanner />
                <p className="inline-flex items-center gap-1 text-sm font-bold text-white">
                  TapVinci <BlueCheckIcon className="h-3.5 w-3.5" />
                </p>
                <p className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">
                  PHILIPPINES 2026
                </p>
                <div
                  className={`mt-3 flex items-center justify-center gap-2 transition-all duration-500 ${
                    toggledOn ? 'scale-100 opacity-100' : 'scale-95 opacity-25'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/35 bg-[#09090b] px-3 py-1 text-[11px] font-semibold text-zinc-200">
                    <span aria-hidden="true">👆</span>
                    {bumped ? '1 tap' : '0 taps'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-[#09090b] px-3 py-1 text-[11px] font-semibold text-amber-300">
                    🔥 1 day streak
                  </span>
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={toggleClicking} style={toggleCursor} />
          </>
        )
      }

      case 'verified':
        return (
          <>
            <div className={wrapCls}>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
                <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                  <BlueCheckIcon />
                  Verified Blue Check
                </span>
                <TogglePillPreview on={toggledOn} />
              </div>
              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-4 text-center">
                <TapVinciLogoBanner />
                <div className="inline-flex items-center gap-1.5">
                  <span className="text-base font-bold text-white">TapVinci</span>
                  <span
                    className={`inline-flex transition-all duration-500 ${
                      toggledOn ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                    }`}
                  >
                    <BlueCheckIcon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-1 text-[10px] text-zinc-400">
                  {toggledOn ? 'Blue badge visible on your card' : 'Badge hidden'}
                </p>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={toggleClicking} style={toggleCursor} />
          </>
        )

      case 'live_status': {
        const pickedSecond = reducedMotion || (elapsed >= 3400 && elapsed < 8250)
        const switchedTone = reducedMotion || (elapsed >= 5300 && elapsed < 8250)
        const activeLabel = pickedSecond ? 'Open for bookings' : 'Available for projects'
        const activeDot = switchedTone ? '#3B82F6' : '#22C55E'
        const statusCursorClicking =
          !reducedMotion &&
          ((elapsed >= 3050 && elapsed < 3450) || (elapsed >= 4950 && elapsed < 5350))
        const statusCursorStyle = reducedMotion
          ? { left: '54%', top: '68%', opacity: 0 }
          : elapsed >= 5750
            ? { left: '52%', top: '68%', opacity: fadeOut ? 0 : 1 }
            : elapsed >= 4200
              ? { left: '78%', top: '26%', opacity: fadeOut ? 0 : 1 }
              : { left: '66%', top: '14%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div className="space-y-2 rounded-xl border border-zinc-800 bg-[#0d0d10] p-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold transition ${
                      !pickedSecond
                        ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E8C766]'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    Available for projects
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold transition ${
                      pickedSecond
                        ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E8C766]'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    Open for bookings
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                    Status Color
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'green', color: '#22C55E', active: !switchedTone },
                      { id: 'gold', color: '#D4AF37', active: false },
                      { id: 'blue', color: '#3B82F6', active: switchedTone },
                      { id: 'amber', color: '#F59E0B', active: false },
                    ].map((dot) => (
                      <span
                        key={dot.id}
                        className={`inline-flex h-4 w-4 items-center justify-center rounded-full border ${
                          dot.active ? 'border-white/50 bg-white/10' : 'border-zinc-800 bg-zinc-900'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: dot.color }}
                        />
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-4 text-center">
                <TapVinciLogoBanner />
                <p className="inline-flex items-center gap-1 text-sm font-bold text-white">
                  TapVinci <BlueCheckIcon className="h-3.5 w-3.5" />
                </p>
                <div className="mt-3 flex justify-center">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[10.5px] font-semibold text-white/95 backdrop-blur-md">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: activeDot,
                        boxShadow: `0 0 8px ${activeDot}`,
                      }}
                    />
                    <span>{activeLabel}</span>
                  </span>
                </div>
                <div
                  className="mx-auto mt-3 inline-flex rounded-full px-5 py-1.5 text-[10.5px] font-bold text-black transition-all duration-300"
                  style={{
                    background: switchedTone
                      ? '#2563EB'
                      : 'linear-gradient(135deg, #C084FC 0%, #9333EA 55%, #7E22CE 100%)',
                  }}
                >
                  Let&apos;s Connect ↓
                </div>
              </div>
            </div>
            <FloatingCursor
              reducedMotion={reducedMotion}
              clicking={statusCursorClicking}
              style={statusCursorStyle}
            />
          </>
        )
      }

      case 'exchange_contact': {
        const openedSheet = reducedMotion || (elapsed >= 2300 && elapsed < 8250)
        const sentLead = reducedMotion || (elapsed >= 5200 && elapsed < 8250)
        const exCursorClicking =
          !reducedMotion &&
          ((elapsed >= 1950 && elapsed < 2350) || (elapsed >= 4850 && elapsed < 5250))
        const exCursorStyle = reducedMotion
          ? { left: '54%', top: '72%', opacity: 0 }
          : elapsed >= 5600
            ? { left: '52%', top: '74%', opacity: fadeOut ? 0 : 1 }
            : elapsed >= 3400
              ? { left: '50%', top: '72%', opacity: fadeOut ? 0 : 1 }
              : { left: '56%', top: '26%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div className="rounded-xl border border-zinc-800 bg-[#0d0d10] p-2.5 flex items-center justify-between gap-2">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                  Quick Actions
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold transition ${
                    openedSheet
                      ? 'bg-[#D4AF37] text-black shadow-[0_0_16px_rgba(212,175,55,0.45)]'
                      : 'border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#E8C766]'
                  }`}
                >
                  <i className="fa-solid fa-handshake text-[10px]" aria-hidden="true" />
                  Exchange Contact
                </span>
              </div>

              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-4 space-y-2.5">
                {sentLead ? (
                  <div className="space-y-1.5 py-2 text-center">
                    <span className="mx-auto inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/20 text-xs text-emerald-400">
                      ✓
                    </span>
                    <p className="text-xs font-bold text-white">Lead saved to Dashboard</p>
                    <p className="text-[10px] text-zinc-400">
                      Alex Santos • +63 917 555 0192
                    </p>
                  </div>
                ) : (
                  <div className={`space-y-2 transition-opacity duration-300 ${openedSheet ? 'opacity-100' : 'opacity-45'}`}>
                    <div className="rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-1.5 text-[10.5px] text-zinc-200">
                      Alex Santos
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="rounded-lg border border-zinc-800 bg-[#09090b] px-2 py-1.5 text-[10px] text-zinc-400">
                        +63 917 555 0192
                      </div>
                      <div className="rounded-lg border border-zinc-800 bg-[#09090b] px-2 py-1.5 text-[10px] text-zinc-400">
                        @alexsantos
                      </div>
                    </div>
                    <div className="rounded-full bg-gradient-to-r from-[#C084FC] to-[#9333EA] py-1.5 text-center text-[10px] font-bold text-black">
                      Share My Contact
                    </div>
                  </div>
                )}
              </div>
            </div>
            <FloatingCursor
              reducedMotion={reducedMotion}
              clicking={exCursorClicking}
              style={exCursorStyle}
            />
          </>
        )
      }

      case 'school':
        return renderTypedFieldPreview({
          label: 'School',
          placeholder: 'Your school',
          sampleValue: 'University of the Philippines',
          cardSectionTitle: 'Education',
          cardHighlightContent: (typed, ready) => (
            <div className={`rounded-xl border px-3 py-2.5 transition-all ${ready ? 'border-[#D4AF37]/40 bg-[#09090b]' : 'border-zinc-800 bg-[#09090b]'}`}>
              <p className="text-[9px] font-bold uppercase tracking-widest text-zinc-500">School</p>
              <p className={`mt-0.5 text-xs font-semibold ${typed ? 'text-white' : 'text-zinc-600'}`}>
                {typed || 'School name appears here'}
              </p>
            </div>
          ),
        })

      case 'year_level':
        return renderTypedFieldPreview({
          label: 'Year Level',
          placeholder: 'e.g. 2nd Year',
          sampleValue: '3rd Year',
          cardSectionTitle: 'Education',
          durationMs: 1200,
          cardHighlightContent: (typed, ready) => (
            <div className={`flex items-center justify-between rounded-xl border px-3 py-2.5 transition-all ${ready ? 'border-[#D4AF37]/40 bg-[#09090b]' : 'border-zinc-800 bg-[#09090b]'}`}>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-widest text-zinc-500">Year Level</p>
                <p className={`mt-0.5 text-xs font-semibold ${typed ? 'text-white' : 'text-zinc-600'}`}>
                  {typed || 'Year level'}
                </p>
              </div>
              <span className="rounded-full bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#D4AF37]">
                {typed || '...'}
              </span>
            </div>
          ),
        })

      case 'course':
        return renderTypedFieldPreview({
          label: 'Course',
          placeholder: 'e.g. BS Computer Science',
          sampleValue: 'BS Computer Science',
          cardSectionTitle: 'Education',
          cardHighlightContent: (typed, ready) => (
            <div className={`rounded-xl border px-3 py-2.5 transition-all ${ready ? 'border-[#D4AF37]/40 bg-[#09090b]' : 'border-zinc-800 bg-[#09090b]'}`}>
              <p className="text-[9px] font-bold uppercase tracking-widest text-zinc-500">Course</p>
              <p className={`mt-0.5 text-xs font-semibold ${typed ? 'text-white' : 'text-zinc-600'}`}>
                {typed || 'Course / Program appears here'}
              </p>
            </div>
          ),
        })

      case 'spotify':
        return renderTypedFieldPreview({
          label: 'Spotify Link',
          placeholder: 'https://open.spotify.com/track/...',
          sampleValue: 'open.spotify.com/track/4PTG3Z...',
          cardSectionTitle: 'Now Playing • Spotify',
          cardHighlightContent: (typed, ready) => (
            <div className="flex items-center justify-between gap-2.5 rounded-xl border border-emerald-500/30 bg-[#09090b] px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {typed ? 'TapVinci Soundtrack' : 'Paste a Spotify link'}
                </p>
                <p className="truncate text-[10px] text-emerald-400">
                  {ready ? 'One-tap play ready' : 'Waiting for link...'}
                </p>
              </div>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-black transition-all duration-300 ${
                  ready ? 'scale-100 bg-[#1DB954] shadow-[0_0_18px_rgba(29,185,84,0.45)]' : 'scale-90 bg-zinc-800 text-zinc-500'
                }`}
              >
                <i className="fa-brands fa-spotify text-base" aria-hidden="true" />
              </span>
            </div>
          ),
        })

      case 'youtube':
        return renderTypedFieldPreview({
          label: 'YouTube Link (Full Song)',
          placeholder: 'https://www.youtube.com/watch?v=...',
          sampleValue: 'youtube.com/watch?v=dQw4w9WgXcQ',
          cardSectionTitle: 'Now Playing • YouTube',
          cardHighlightContent: (typed, ready) => (
            <div className="flex items-center justify-between gap-2.5 rounded-xl border border-red-500/30 bg-[#09090b] px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {typed ? 'Full Song Ready' : 'Paste a YouTube link'}
                </p>
                <p className="truncate text-[10px] text-red-400">
                  {ready ? 'Draggable YouTube button active' : 'Waiting for link...'}
                </p>
              </div>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-all duration-300 ${
                  ready ? 'scale-100 bg-[#FF0000] shadow-[0_0_18px_rgba(255,0,0,0.45)]' : 'scale-90 bg-zinc-800 text-zinc-500'
                }`}
              >
                <i className="fa-solid fa-play text-xs" aria-hidden="true" />
              </span>
            </div>
          ),
        })

      case 'gallery': {
        const added = reducedMotion || (elapsed >= 2300 && elapsed < 8250)
        const clickDrop = !reducedMotion && elapsed >= 1750 && elapsed < 2250
        const cursorStyle = reducedMotion
          ? { left: '50%', top: '70%', opacity: 0 }
          : added
            ? { left: '50%', top: '70%', opacity: fadeOut ? 0 : 1 }
            : { left: '50%', top: '20%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div
                className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed py-3 text-xs font-semibold transition-all duration-300 ${
                  clickDrop
                    ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                    : added
                      ? 'border-zinc-700 bg-[#0d0d10] text-[#D4AF37]'
                      : 'border-zinc-800 bg-[#0d0d10] text-zinc-400'
                }`}
              >
                <span>🖼</span>
                <span>{added ? '4 photos uploaded' : 'Drop gallery images'}</span>
              </div>

              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-3">
                <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                  Gallery
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((idx) => (
                    <div
                      key={idx}
                      className={`flex h-12 items-center justify-center rounded-lg border text-[10px] transition-all duration-500 ${
                        added
                          ? 'border-[#D4AF37]/35 bg-zinc-900 text-[#D4AF37] opacity-100'
                          : 'border-zinc-800 bg-[#09090b] text-zinc-700 opacity-40'
                      }`}
                    >
                      <i className="fa-regular fa-image" aria-hidden="true" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={clickDrop} style={cursorStyle} />
          </>
        )
      }

      case 'socials':
        return (
          <>
            <div className={wrapCls}>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                  Social Links
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[9px] text-zinc-300">
                    {toggledOn ? '4 visible' : '2 visible'}
                  </span>
                  <TogglePillPreview on={toggledOn} />
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-3.5">
                <p className="mb-2.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                  Social Media
                </p>
                <div className="flex items-center justify-center gap-2.5">
                  {[
                    { icon: 'fa-facebook-f', bg: '#1877F2', always: true },
                    { icon: 'fa-instagram', bg: '#E1306C', always: true },
                    { icon: 'fa-tiktok', bg: '#111111', always: false },
                    { icon: 'fa-facebook-messenger', bg: '#0084FF', always: false },
                  ].map((s, idx) => {
                    const show = s.always || toggledOn
                    return (
                      <span
                        key={idx}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-sm text-white transition-all duration-500 ${
                          show ? 'scale-100 opacity-100' : 'scale-75 opacity-20'
                        }`}
                        style={{ backgroundColor: s.bg }}
                      >
                        <i className={`fa-brands ${s.icon}`} aria-hidden="true" />
                      </span>
                    )
                  })}
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={toggleClicking} style={toggleCursor} />
          </>
        )

      case 'custom_links': {
        const addedLink = reducedMotion || (elapsed >= 2900 && elapsed < 8250)
        const ctaCursorClicking = !reducedMotion && elapsed >= 2550 && elapsed < 2950
        const ctaCursorStyle = reducedMotion
          ? { left: '50%', top: '74%', opacity: 0 }
          : elapsed >= 3400
            ? { left: '50%', top: '72%', opacity: fadeOut ? 0 : 1 }
            : { left: '52%', top: '26%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div className="rounded-xl border border-zinc-800 bg-[#0d0d10] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                  <span>Custom CTA Buttons</span>
                  <span className="text-[#E8C766]">{addedLink ? '2 / 4' : '1 / 4'}</span>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-1.5 text-[10.5px] text-zinc-200">
                  Book a Free Discovery Call
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-4 space-y-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">
                  Quick Links
                </p>
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-xs font-semibold text-white">
                  <span>Book a Free Discovery Call</span>
                  <span className="text-[#D4AF37]">↗</span>
                </div>
                {addedLink && (
                  <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs font-semibold text-white">
                    <span>Download 2027 Rate Card</span>
                    <span className="text-[#D4AF37]">↗</span>
                  </div>
                )}
              </div>
            </div>
            <FloatingCursor
              reducedMotion={reducedMotion}
              clicking={ctaCursorClicking}
              style={ctaCursorStyle}
            />
          </>
        )
      }

      case 'phone':
        return renderTypedFieldPreview({
          label: 'Phone',
          placeholder: '+63 9XX XXX XXXX',
          sampleValue: '+63 908 327 4971',
          cardSectionTitle: 'Quick Actions & Contact',
          cardHighlightContent: (typed, ready) => (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {['Call', 'Text'].map((action) => (
                  <div
                    key={action}
                    className={`rounded-lg border py-1.5 text-center text-[10px] font-bold transition-all ${
                      ready ? 'border-[#D4AF37]/45 bg-[#09090b] text-[#D4AF37]' : 'border-zinc-800 bg-[#09090b] text-zinc-500'
                    }`}
                  >
                    {action}
                  </div>
                ))}
              </div>
              <p className="truncate font-mono text-[11px] text-zinc-200">
                {typed || '+63 9XX XXX XXXX'}
              </p>
            </div>
          ),
        })

      case 'email':
        return renderTypedFieldPreview({
          label: 'Email',
          placeholder: 'you@email.com',
          sampleValue: 'hello.tapvinci@gmail.com',
          cardSectionTitle: 'Quick Actions & Contact',
          cardHighlightContent: (typed, ready) => (
            <div className="space-y-2">
              <div
                className={`rounded-lg border py-1.5 text-center text-[10px] font-bold transition-all ${
                  ready ? 'border-[#D4AF37]/45 bg-[#09090b] text-[#D4AF37]' : 'border-zinc-800 bg-[#09090b] text-zinc-500'
                }`}
              >
                ✉ Email
              </div>
              <p className="truncate font-mono text-[11px] text-zinc-200">
                {typed || 'hello.tapvinci@gmail.com'}
              </p>
            </div>
          ),
        })

      case 'address':
        return renderTypedFieldPreview({
          label: 'Address',
          placeholder: 'City, Country',
          sampleValue: 'Quezon City, Philippines',
          cardSectionTitle: 'Contact',
          cardHighlightContent: (typed, ready) => (
            <div className={`rounded-xl border px-3 py-2.5 transition-all ${ready ? 'border-[#D4AF37]/40 bg-[#09090b]' : 'border-zinc-800 bg-[#09090b]'}`}>
              <p className="text-[9px] font-bold uppercase tracking-widest text-zinc-500">Address</p>
              <p className={`mt-0.5 text-xs font-semibold ${typed ? 'text-white' : 'text-zinc-600'}`}>
                {typed || 'Quezon City, Philippines'}
              </p>
            </div>
          ),
        })

      case 'google_maps':
        return (
          <>
            <div className={wrapCls}>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                  Google Maps Link
                </span>
                <TogglePillPreview on={toggledOn} />
              </div>
              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-4 text-center">
                <p className="mb-2.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                  Quick Actions
                </p>
                <div className="inline-flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold transition-all duration-500 ${
                      toggledOn
                        ? 'bg-white text-black shadow-[0_0_16px_rgba(255,255,255,0.25)] opacity-100'
                        : 'border border-zinc-700 bg-zinc-900 text-zinc-500 opacity-40'
                    }`}
                  >
                    📍 Google Maps
                  </span>
                  <span className="rounded-full bg-[#D4AF37] px-3 py-1 text-[10px] font-bold text-black">
                    Save Contact
                  </span>
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={toggleClicking} style={toggleCursor} />
          </>
        )

      case 'payment_qr': {
        const qrOpened = reducedMotion || (elapsed >= 2350 && elapsed < 8250)
        const payClick = !reducedMotion && elapsed >= 1900 && elapsed < 2350
        const cursorStyle = reducedMotion
          ? { left: '54%', top: '72%', opacity: 0 }
          : qrOpened
            ? { left: '54%', top: '72%', opacity: fadeOut ? 0 : 1 }
            : { left: '84%', top: '20%', opacity: fadeOut ? 0 : 1 }

        return (
          <>
            <div className={wrapCls}>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <NextImage src="/logo.png" alt="TapVinci" width={52} height={16} className="h-3.5 w-auto object-contain" />
                  <span className="truncate text-[10px] font-medium text-zinc-400">Card</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold transition-all duration-300 ${
                    qrOpened
                      ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200'
                  }`}
                >
                  <i className="fa-solid fa-qrcode" aria-hidden="true" />
                  Pay via QR
                </span>
              </div>

              <div
                className={`rounded-2xl border p-3.5 transition-all duration-500 ${
                  qrOpened
                    ? 'border-[#D4AF37]/45 bg-[#121214] opacity-100'
                    : 'border-zinc-800/70 bg-[#0b0b0d] opacity-40'
                }`}
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col items-center rounded-xl border border-zinc-800 bg-[#09090b] p-2.5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white p-1.5 text-black">
                      <i className="fa-solid fa-qrcode text-2xl" aria-hidden="true" />
                    </div>
                    <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-sky-400">
                      <EWalletLogo brand="gcash" size={13} />
                      GCash
                    </span>
                  </div>
                  <div className="flex flex-col items-center rounded-xl border border-zinc-800 bg-[#09090b] p-2.5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white p-1.5 text-black">
                      <i className="fa-solid fa-qrcode text-2xl" aria-hidden="true" />
                    </div>
                    <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                      <EWalletLogo brand="maya" size={13} />
                      Maya
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={payClick} style={cursorStyle} />
          </>
        )
      }

      case 'views':
        return (
          <>
            <div className={wrapCls}>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#0d0d10] px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                  Views Counter
                </span>
                <TogglePillPreview on={toggledOn} />
              </div>
              <div className="rounded-2xl border border-zinc-800/90 bg-[#121214] p-4 text-center">
                <p className="text-[10px] text-zinc-500">
                  Powered by <span className="font-semibold text-[#D4AF37]">TapVinci</span> © 2026.
                </p>
                <div
                  className={`mt-2 flex items-center justify-center gap-2 text-[10px] transition-all duration-500 ${
                    toggledOn ? 'opacity-100' : 'opacity-25'
                  }`}
                >
                  <span className="text-[#D4AF37]">👁 0 views</span>
                  <span className="text-zinc-700">|</span>
                  <span className="uppercase tracking-wider text-zinc-500">Sign in to edit</span>
                </div>
              </div>
            </div>
            <FloatingCursor reducedMotion={reducedMotion} clicking={toggleClicking} style={toggleCursor} />
          </>
        )
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="field-tutorial-title"
      onClick={onClose}
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-[#2A2A2A] bg-[#121214] p-5 text-white shadow-[0_24px_80px_rgba(0,0,0,0.85)] space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="field-tutorial-title" className="text-sm font-bold text-white">
              {meta.heading}
            </h2>
            <p className="text-xs text-zinc-400">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tutorial"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-xs text-zinc-400 transition hover:border-zinc-600 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-[#2A2A2A] bg-[#050505] p-4 select-none">
          {renderStage()}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl bg-zinc-100 py-2.5 text-xs font-bold text-black transition hover:bg-white"
        >
          Got it
        </button>
      </div>
    </div>,
    document.body
  )
}
