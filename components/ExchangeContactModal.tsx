'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'

type ExchangeContactModalProps = {
  isOpen: boolean
  onClose: () => void
  profileUsername: string
  profileName: string
  isDark: boolean
  accentColor: string
  buttonGradient: string
  buttonText: string
}

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''

export default function ExchangeContactModal({
  isOpen,
  onClose,
  profileUsername,
  profileName,
  isDark,
  accentColor,
  buttonGradient,
  buttonText,
}: ExchangeContactModalProps) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [social, setSocial] = useState('')
  const [note, setNote] = useState('')
  const [website, setWebsite] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const turnstileRef = useRef<HTMLDivElement | null>(null)
  const turnstileWidgetId = useRef<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setName('')
    setPhone('')
    setEmail('')
    setSocial('')
    setNote('')
    setWebsite('')
    setTurnstileToken('')
    setError('')
    setSubmitted(false)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [isOpen, submitting, onClose])

  useEffect(() => {
    if (!isOpen || !TURNSTILE_SITE_KEY || typeof window === 'undefined') return
    let active = true

    const renderWidget = () => {
      if (!active || !turnstileRef.current) return
      const api = (
        window as unknown as {
          turnstile?: {
            render: (
              el: HTMLElement,
              opts: { sitekey: string; theme?: 'dark' | 'light'; callback: (token: string) => void }
            ) => string
            remove?: (id: string) => void
          }
        }
      ).turnstile
      if (!api) return
      if (turnstileWidgetId.current && api.remove) {
        try {
          api.remove(turnstileWidgetId.current)
        } catch {}
      }
      turnstileWidgetId.current = api.render(turnstileRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: isDark ? 'dark' : 'light',
        callback: (token: string) => setTurnstileToken(token),
      })
    }

    const scriptId = 'tapvinci-turnstile-script'
    if (!document.getElementById(scriptId)) {
      const s = document.createElement('script')
      s.id = scriptId
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.defer = true
      s.onload = renderWidget
      document.head.appendChild(s)
    } else {
      renderWidget()
    }

    return () => {
      active = false
    }
  }, [isOpen, isDark])

  if (!isOpen || typeof document === 'undefined') return null

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError('')

    const cleanName = name.trim()
    const cleanPhone = phone.trim()
    const cleanEmail = email.trim()
    const cleanSocial = social.trim()
    const cleanNote = note.trim()

    if (cleanName.length < 2 || cleanName.length > 60) {
      setError('Please enter your name (2–60 characters).')
      return
    }
    if (!cleanPhone && !cleanEmail && !cleanSocial) {
      setError('Please share a phone number, email, or social handle.')
      return
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError('Please complete the verification check first.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/exchange-contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileUsername,
          name: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          social: cleanSocial,
          note: cleanNote,
          website,
          turnstileToken,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean }
      if (!res.ok) {
        setError(json.error || 'Could not share contact. Please try again.')
        return
      }
      setSubmitted(true)
    } catch {
      setError('Network error while sending contact. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const inputClass = `w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${
    isDark
      ? 'border-white/10 bg-black/35 text-white placeholder-zinc-500 focus:border-white/25 focus:bg-black/50'
      : 'border-gray-200 bg-white/80 text-gray-900 placeholder-gray-400 focus:border-gray-400 focus:bg-white'
  }`

  const labelClass = `mb-1 block text-[11px] font-medium ${
    isDark ? 'text-zinc-300' : 'text-gray-600'
  }`

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exchange-contact-modal-title"
      onClick={() => !submitting && onClose()}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-[390px] max-h-[90vh] overflow-y-auto rounded-3xl border p-6 sm:p-7 backdrop-blur-xl transition-colors ${
          isDark
            ? 'border-white/[0.09] bg-[#121214]/92 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_28px_80px_rgba(0,0,0,0.78)]'
            : 'border-gray-900/[0.08] bg-white/95 text-gray-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_24px_70px_rgba(0,0,0,0.14)]'
        }`}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
              Two-Way Connect
            </p>
            <h3
              id="exchange-contact-modal-title"
              className="mt-0.5 text-[19px] font-bold leading-snug tracking-tight"
            >
              Exchange Contact
            </h3>
            <p className={`mt-1 text-xs ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
              Share your details privately with {profileName || `@${profileUsername}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose()}
            aria-label="Close"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs transition ${
              isDark
                ? 'border-white/10 bg-white/[0.05] text-zinc-400 hover:bg-white/[0.1] hover:text-white'
                : 'border-gray-200 bg-gray-100/80 text-gray-500 hover:bg-gray-200/80 hover:text-gray-900'
            }`}
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div className="space-y-5 py-3 text-center">
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border"
              style={{
                backgroundColor: `${accentColor}1A`,
                borderColor: `${accentColor}44`,
                color: accentColor,
              }}
            >
              <i className="fa-solid fa-check text-lg" aria-hidden="true" />
            </div>
            <div>
              <p className="text-base font-bold">Contact Shared!</p>
              <p className={`mt-1.5 text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-gray-600'}`}>
                Your details were sent directly to {profileName || `@${profileUsername}`}.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-full py-2.5 text-xs font-bold tracking-wide transition hover:brightness-105 active:scale-[0.98]"
              style={{ background: buttonGradient, color: buttonText }}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Honeypot */}
            <input
              type="text"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
            />

            <div>
              <label htmlFor="exchange-name" className={labelClass}>
                Your Name <span className="text-rose-400">*</span>
              </label>
              <input
                id="exchange-name"
                type="text"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alex Santos"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="exchange-phone" className={labelClass}>
                  Phone / Viber / WhatsApp
                </label>
                <input
                  id="exchange-phone"
                  type="tel"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+63 9XX XXX XXXX"
                  inputMode="tel"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="exchange-email" className={labelClass}>
                  Email
                </label>
                <input
                  id="exchange-email"
                  type="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@email.com"
                  inputMode="email"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor="exchange-social" className={labelClass}>
                Instagram / LinkedIn / Handle
              </label>
              <input
                id="exchange-social"
                type="text"
                maxLength={80}
                value={social}
                onChange={(e) => setSocial(e.target.value)}
                placeholder="e.g. @alexsantos or LinkedIn"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="exchange-note" className={labelClass}>
                Meeting Note (optional)
              </label>
              <textarea
                id="exchange-note"
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Met at networking night — let's collaborate!"
                className={`${inputClass} resize-none`}
              />
            </div>

            {TURNSTILE_SITE_KEY && <div ref={turnstileRef} className="pt-1" />}

            {error && (
              <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full py-3 text-xs font-bold tracking-wide transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
              style={{ background: buttonGradient, color: buttonText }}
            >
              {submitting ? 'Sending...' : 'Share My Contact'}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  )
}
