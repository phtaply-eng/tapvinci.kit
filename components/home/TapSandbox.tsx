'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { THEMES, type ThemeToken } from '@/lib/profile-config'

type UsernameStatus =
  | { state: 'idle' }
  | { state: 'invalid'; reason: string }
  | { state: 'checking' }
  | { state: 'available' }
  | { state: 'taken'; reason: string }

function sanitizeHandle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 40)
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'TV'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function TapSandbox() {
  const [name, setName] = useState('')
  const [handle, setHandle] = useState('')
  const [handleEditedManually, setHandleEditedManually] = useState(false)
  const [selectedTheme, setSelectedTheme] = useState<ThemeToken>(THEMES[0])
  const [isDark, setIsDark] = useState(true)
  const [status, setStatus] = useState<UsernameStatus>({ state: 'idle' })

  const [tapCount, setTapCount] = useState(1)
  const [rippleTick, setRippleTick] = useState(0)
  const [isWaking, setIsWaking] = useState(false)
  const [showNfcBanner, setShowNfcBanner] = useState(false)

  const wakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current)
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current)
    }
  }, [])

  // Debounced live username availability check
  useEffect(() => {
    const clean = handle.trim().toLowerCase()
    if (!clean) {
      setStatus({ state: 'idle' })
      return
    }
    if (clean.length < 2) {
      setStatus({ state: 'invalid', reason: 'Enter at least 2 characters.' })
      return
    }
    if (!/^[a-z0-9_-]{2,40}$/.test(clean)) {
      setStatus({
        state: 'invalid',
        reason: 'Use lowercase letters, numbers, hyphens (-), or underscores (_).',
      })
      return
    }

    const controller = new AbortController()
    setStatus({ state: 'checking' })

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/check-username?username=${encodeURIComponent(clean)}`,
          { signal: controller.signal }
        )
        const json = (await res.json().catch(() => ({}))) as {
          available?: boolean
          reason?: string
        }
        if (controller.signal.aborted) return

        if (res.ok && json.available) {
          setStatus({ state: 'available' })
        } else {
          setStatus({
            state: 'taken',
            reason: json.reason || 'This link is already taken.',
          })
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return
        setStatus({ state: 'idle' })
      }
    }, 340)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [handle])

  const handleNameChange = (value: string) => {
    setName(value)
    if (!handleEditedManually) {
      setHandle(sanitizeHandle(value))
    }
  }

  const handleLinkChange = (value: string) => {
    const cleaned = value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40)
    setHandleEditedManually(cleaned.length > 0)
    setHandle(cleaned)
  }

  const handleSimulateTap = () => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(15)
      }
    } catch {
      // Ignore on browsers without Vibration API support
    }

    if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current)
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current)

    setIsWaking(true)
    setRippleTick((n) => n + 1)
    setTapCount((n) => n + 1)
    setShowNfcBanner(true)

    wakeTimerRef.current = setTimeout(() => {
      setIsWaking(false)
    }, 460)

    bannerTimerRef.current = setTimeout(() => {
      setShowNfcBanner(false)
    }, 2800)
  }

  const claimHref = useMemo(() => {
    const qs = new URLSearchParams({
      package: 'card_digital',
      price: '799',
      new: 'true',
      theme: selectedTheme.id,
    })
    if (name.trim()) qs.set('name', name.trim())
    if (handle.trim()) qs.set('username', handle.trim().toLowerCase())
    return `/create?${qs.toString()}`
  }, [handle, name, selectedTheme.id])

  const previewName = name.trim() || 'Shua Vallinas'
  const previewHandle = handle.trim() || 'shua-vallinas'
  const initials = getInitials(previewName)
  const secondary = isDark ? selectedTheme.secondary : selectedTheme.lightSecondary

  return (
    <section
      id="sandbox"
      aria-labelledby="sandbox-title"
      className="tv-section pv-mont relative overflow-x-clip"
    >
      <div className="tv-wrap">
        <div className="tv-head tv-rise">
          <p className="tv-label">
            <span className="tv-label-line" aria-hidden="true" />
            Live Sandbox
          </p>
          <h2 id="sandbox-title" className="tv-h2">
            Type your name. Tap to preview.
          </h2>
        </div>

        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* LEFT — Interactive Sandbox Controls */}
          <div className="lg:col-span-6">
            <div className="rounded-[24px] border border-[#1E1E1E] bg-[#121214] p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]">
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
                    Instant Preview
                  </p>
                  <p className="mt-1 text-xs text-white/55">
                    Personalize your NFC card and claim your handle before checkout.
                  </p>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1 text-[10px] font-semibold text-[#E8C766]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-pulse" />
                  Live
                </span>
              </div>

              <div className="mt-5 space-y-5">
                {/* Your Name */}
                <div>
                  <label
                    htmlFor="sandbox-name-input"
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-white/75"
                  >
                    Your Name
                  </label>
                  <input
                    id="sandbox-name-input"
                    type="text"
                    maxLength={50}
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Shua Vallinas"
                    className="w-full rounded-xl border border-white/10 bg-[#09090B] px-4 py-3 text-sm text-white placeholder-white/30 outline-none transition focus:border-[#D4AF37]/70 focus:ring-2 focus:ring-[#D4AF37]/15"
                  />
                </div>

                {/* Your TapVinci Link */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="sandbox-handle-input"
                      className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75"
                    >
                      Your TapVinci Link
                    </label>
                    {status.state === 'checking' && (
                      <span className="text-[10.5px] font-semibold text-[#D4AF37]">
                        Checking availability...
                      </span>
                    )}
                    {status.state === 'available' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        ✓ Available
                      </span>
                    )}
                    {status.state === 'taken' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                        ✕ Taken
                      </span>
                    )}
                    {status.state === 'invalid' && (
                      <span className="text-[10px] font-semibold text-amber-300">
                        Invalid format
                      </span>
                    )}
                  </div>

                  <div className="flex items-center overflow-hidden rounded-xl border border-white/10 bg-[#09090B] transition focus-within:border-[#D4AF37]/70 focus-within:ring-2 focus-within:ring-[#D4AF37]/15">
                    <span className="shrink-0 border-r border-white/10 bg-white/[0.03] px-3 py-3 text-xs font-medium text-white/45">
                      tapvinci.vercel.app/
                    </span>
                    <input
                      id="sandbox-handle-input"
                      type="text"
                      value={handle}
                      onChange={(e) => handleLinkChange(e.target.value)}
                      placeholder="your-name"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm font-medium text-white placeholder-white/30 outline-none"
                    />
                  </div>

                  {status.state === 'taken' || status.state === 'invalid' ? (
                    <p className="mt-1.5 text-[11px] text-rose-300/90">{status.reason}</p>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-white/40">
                      Lowercase letters, numbers, hyphens, or underscores.
                    </p>
                  )}
                </div>

                {/* Theme Pills + Dark/Light Mode */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">
                      Card Theme
                    </span>
                    <div
                      role="group"
                      aria-label="Preview appearance mode"
                      className="inline-flex rounded-full border border-white/10 bg-[#09090B] p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => setIsDark(true)}
                        className={`rounded-full px-3 py-1 text-[10.5px] font-semibold transition ${
                          isDark
                            ? 'bg-[#1F1F24] text-white shadow-sm'
                            : 'text-white/45 hover:text-white/80'
                        }`}
                      >
                        <i className="fa-solid fa-moon mr-1 text-[9.5px]" aria-hidden="true" />
                        Dark
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsDark(false)}
                        className={`rounded-full px-3 py-1 text-[10.5px] font-semibold transition ${
                          !isDark
                            ? 'bg-white text-black shadow-sm'
                            : 'text-white/45 hover:text-white/80'
                        }`}
                      >
                        <i className="fa-solid fa-sun mr-1 text-[9.5px]" aria-hidden="true" />
                        Light
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {THEMES.map((theme) => {
                      const active = selectedTheme.id === theme.id
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setSelectedTheme(theme)}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-all ${
                            active
                              ? 'border-[#D4AF37]/75 bg-[#D4AF37]/10 text-white shadow-[0_0_20px_rgba(212,175,55,0.12)]'
                              : 'border-white/[0.08] bg-[#09090B]/70 text-white/65 hover:border-white/20 hover:text-white'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                            style={{ background: theme.gradient }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-[11.5px] font-semibold">{theme.name}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Simulate NFC Tap + Claim CTA */}
                <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleSimulateTap}
                    className="group relative inline-flex flex-1 items-center justify-center gap-2 overflow-hidden rounded-full bg-[#D4AF37] px-5 py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-black shadow-[0_10px_30px_rgba(212,175,55,0.35)] transition-all hover:bg-[#E8C766] hover:shadow-[0_12px_36px_rgba(212,175,55,0.5)] active:scale-[0.98]"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    >
                      <path d="M6 8.32a7.43 7.43 0 0 1 0 7.36" />
                      <path d="M9.46 6.21a11.76 11.76 0 0 1 0 11.58" />
                      <path d="M12.91 4.1a16.09 16.09 0 0 1 0 15.8" />
                      <path d="M16.37 2a20.42 20.42 0 0 1 0 20" />
                    </svg>
                    Simulate NFC Tap
                  </button>

                  <Link
                    href={claimHref}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#D4AF37]/55 bg-[#18181B] px-5 py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-[#F5F1E8] transition-all hover:border-[#D4AF37] hover:bg-[#D4AF37]/10 active:scale-[0.98]"
                  >
                    Claim This Card →
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT — Live iPhone-style Preview Frame */}
          <div className="relative flex justify-center lg:col-span-6">
            {/* Ambient Theme Glow */}
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 h-[340px] w-[260px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25 blur-[70px] transition-colors duration-500"
              style={{ background: selectedTheme.glow }}
              aria-hidden="true"
            />

            {/* Expanding #D4AF37 NFC Ripple Rings triggered on tap */}
            {rippleTick > 0 && (
              <div
                key={rippleTick}
                className="pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2"
                aria-hidden="true"
              >
                <span className="tv-sandbox-ripple" />
                <span className="tv-sandbox-ripple is-delay-1" />
                <span className="tv-sandbox-ripple is-delay-2" />
              </div>
            )}

            {/* iPhone Titanium Bezel */}
            <div className="relative z-10 w-full max-w-[318px] rounded-[44px] border border-white/15 bg-gradient-to-b from-[#27272B] via-[#131316] to-[#0A0A0C] p-[9px] shadow-[0_32px_90px_rgba(0,0,0,0.85)]">
              {/* Screen */}
              <div
                className={`relative overflow-hidden rounded-[36px] border transition-colors duration-300 ${
                  isDark
                    ? 'border-white/10 bg-[#050505] text-white'
                    : 'border-gray-200 bg-[#F8FAFC] text-[#111827]'
                }`}
              >
                {/* Dynamic Island + Top Status Bar */}
                <div className="relative z-20 flex items-center justify-between px-5 pt-3 pb-1.5 text-[10px] font-semibold">
                  <span className={isDark ? 'text-white/80' : 'text-gray-800'}>9:41</span>
                  <div className="h-[18px] w-[76px] rounded-full bg-black border border-white/10 shadow-inner" />
                  <span className="flex items-center gap-1 text-[9px]">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#D4AF37]" />
                    <span className={isDark ? 'text-white/75' : 'text-gray-700'}>NFC</span>
                  </span>
                </div>

                {/* NFC Tap Toast Banner */}
                <div
                  className={`pointer-events-none absolute left-3 right-3 top-10 z-30 flex items-center justify-center transition-all duration-300 ${
                    showNfcBanner
                      ? 'translate-y-0 opacity-100'
                      : '-translate-y-3 opacity-0'
                  }`}
                >
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/45 bg-[#121214]/90 px-3 py-1.5 text-[10px] font-semibold text-white shadow-lg backdrop-blur-md">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37]" />
                    <span className="truncate max-w-[205px]">
                      NFC Read • tapvinci.vercel.app/{previewHandle}
                    </span>
                  </div>
                </div>

                {/* Mini TapVinci Card Body (animated wake on Simulate NFC Tap) */}
                <div
                  className={`transition-all duration-500 ease-out ${
                    isWaking ? 'translate-y-2 scale-[0.985] opacity-75' : 'translate-y-0 scale-100 opacity-100'
                  }`}
                >
                  {/* Mini Hero Cover */}
                  <div
                    className="relative flex flex-col items-center px-5 pt-4 pb-5 text-center"
                    style={{
                      background: isDark
                        ? `radial-gradient(circle at 50% 0%, ${selectedTheme.glow}26, rgba(18,18,20,0.95) 70%)`
                        : `radial-gradient(circle at 50% 0%, ${selectedTheme.glow}18, rgba(255,255,255,0.96) 75%)`,
                    }}
                  >
                    {/* Avatar / Monogram */}
                    <div
                      className="flex h-16 w-16 items-center justify-center rounded-2xl border text-lg font-extrabold tracking-tight shadow-lg"
                      style={{
                        background: isDark
                          ? 'rgba(18, 18, 20, 0.9)'
                          : 'rgba(255, 255, 255, 0.95)',
                        borderColor: `${secondary}55`,
                        color: secondary,
                        boxShadow: `0 10px 26px -8px ${selectedTheme.glow}66`,
                      }}
                    >
                      {initials}
                    </div>

                    {/* Name + Verified Badge */}
                    <h3
                      className={`mt-3 flex max-w-full items-center justify-center gap-1.5 truncate text-[19px] font-bold leading-tight tracking-tight ${
                        isDark ? 'text-[#FFF8E7]' : 'text-[#111827]'
                      }`}
                      style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
                    >
                      <span className="truncate">{previewName}</span>
                      <svg viewBox="0 0 24 24" width="14" height="14" className="shrink-0" aria-hidden="true">
                        <path
                          fill="#1877F2"
                          d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34Z"
                        />
                        <path
                          fill="#FFFFFF"
                          d="M10.45 15.85a.9.9 0 0 1-.64-.26l-2.6-2.6a.9.9 0 1 1 1.27-1.27l1.96 1.96 5.08-5.08a.9.9 0 1 1 1.27 1.27l-5.7 5.72a.9.9 0 0 1-.64.26Z"
                        />
                      </svg>
                    </h3>

                    <p
                      className="mt-1 text-[8px] font-semibold uppercase tracking-[0.14em]"
                      style={{ color: secondary }}
                    >
                      NFC Digital Card · Philippines
                    </p>

                    <div
                      className="my-2.5 h-[1.5px] w-12 rounded-full"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${secondary}, transparent)`,
                      }}
                    />

                    {/* Apple Frosted Glass Hero Stats Capsule */}
                    <div
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[9.5px] font-semibold backdrop-blur-md ${
                        isDark
                          ? 'border-white/10 bg-white/[0.06] text-white/90'
                          : 'border-gray-900/10 bg-white/85 text-gray-800 shadow-sm'
                      }`}
                    >
                      <span>{tapCount} {tapCount === 1 ? 'tap' : 'taps'}</span>
                      <span
                        className={`h-2.5 w-px ${isDark ? 'bg-white/15' : 'bg-gray-900/15'}`}
                      />
                      <span>🔥 1 day streak</span>
                      <span
                        className={`h-2.5 w-px ${isDark ? 'bg-white/15' : 'bg-gray-900/15'}`}
                      />
                      <span className="text-[#D4AF37]">★ 5.0</span>
                    </div>

                    {/* Preview URL pill */}
                    <p
                      className={`mt-2.5 max-w-full truncate text-[10px] ${
                        isDark ? 'text-white/50' : 'text-gray-500'
                      }`}
                    >
                      tapvinci.vercel.app/{previewHandle}
                    </p>

                    {/* Primary Let's Connect button */}
                    <div
                      className="mt-3 inline-flex items-center justify-center rounded-full px-5 py-2 text-[11px] font-bold"
                      style={{
                        background: selectedTheme.gradient,
                        color: selectedTheme.buttonText,
                        boxShadow: `0 6px 18px -6px ${selectedTheme.glow}80`,
                      }}
                    >
                      Let&apos;s Connect ↓
                    </div>
                  </div>

                  {/* Mini Quick Actions + Social Icons */}
                  <div
                    className={`border-t px-4 py-4 space-y-3.5 ${
                      isDark
                        ? 'border-white/[0.08] bg-[#121214]/90'
                        : 'border-gray-200/80 bg-white/90'
                    }`}
                  >
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { icon: 'fa-phone', label: 'Call' },
                        { icon: 'fa-comment-sms', label: 'Text' },
                        { icon: 'fa-envelope', label: 'Email' },
                      ].map((action) => (
                        <div
                          key={action.label}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 ${
                            isDark
                              ? 'border-white/10 bg-[#1A1A1D]'
                              : 'border-gray-200 bg-[#F8FAFC]'
                          }`}
                        >
                          <i
                            className={`fa-solid ${action.icon} text-xs`}
                            style={{ color: secondary }}
                            aria-hidden="true"
                          />
                          <span
                            className={`text-[9.5px] font-semibold ${
                              isDark ? 'text-white/80' : 'text-gray-700'
                            }`}
                          >
                            {action.label}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-center gap-2.5 pt-0.5">
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-white text-sm shadow-sm"
                        style={{ background: '#1877F2' }}
                        aria-hidden="true"
                      >
                        <i className="fa-brands fa-facebook-f" />
                      </span>
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-white text-sm shadow-sm"
                        style={{
                          background:
                            'linear-gradient(45deg, #f09433 0%,#e6683c 25%,#dc2743 50%,#cc2366 75%,#bc1888 100%)',
                        }}
                        aria-hidden="true"
                      >
                        <i className="fa-brands fa-instagram" />
                      </span>
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black text-white text-sm shadow-sm"
                        aria-hidden="true"
                      >
                        <i className="fa-brands fa-tiktok" />
                      </span>
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-white text-sm shadow-sm"
                        style={{ background: 'linear-gradient(45deg, #0084FF, #7a5cff)' }}
                        aria-hidden="true"
                      >
                        <i className="fa-brands fa-facebook-messenger" />
                      </span>
                    </div>

                    <p
                      className={`pt-1 text-center text-[9px] ${
                        isDark ? 'text-white/30' : 'text-gray-400'
                      }`}
                    >
                      Powered by{' '}
                      <span className="font-semibold" style={{ color: secondary }}>
                        TapVinci
                      </span>{' '}
                      © 2026
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
