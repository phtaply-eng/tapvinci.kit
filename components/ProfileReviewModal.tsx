'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { SingleStarSVG } from '@/components/StarRating'

type Props = {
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

/**
 * Interactive visitor "Leave a Review ★" modal opened directly from `/[username]`.
 * Always inserts with `approved: false` through rate-limited `POST /api/reviews`.
 */
export default function ProfileReviewModal({
  isOpen,
  onClose,
  profileUsername,
  profileName,
  isDark,
  accentColor,
  buttonGradient,
  buttonText,
}: Props) {
  const [name, setName] = useState('')
  const [rating, setRating] = useState(5)
  const [hoverRating, setHoverRating] = useState(0)
  const [comment, setComment] = useState('')
  const [website, setWebsite] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const turnstileRef = useRef<HTMLDivElement | null>(null)
  const turnstileWidgetId = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!isOpen) return
    setName('')
    setRating(5)
    setHoverRating(0)
    setComment('')
    setWebsite('')
    setTurnstileToken('')
    setError('')
    setSubmitted(false)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, submitting, onClose])

  useEffect(() => {
    if (!isOpen || !TURNSTILE_SITE_KEY || typeof window === 'undefined') return
    let active = true

    const renderWidget = () => {
      if (!active || !turnstileRef.current) return
      const api = (window as unknown as {
        turnstile?: {
          render: (
            el: HTMLElement,
            opts: { sitekey: string; theme?: 'dark' | 'light'; callback: (token: string) => void }
          ) => string
          remove?: (id: string) => void
        }
      }).turnstile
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

  const activeStars = hoverRating || rating

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError('')

    const cleanName = name.trim()
    const cleanComment = comment.trim()
    if (cleanName.length < 2 || cleanName.length > 50) {
      setError('Please enter your name (2–50 characters).')
      return
    }
    if (rating < 1 || rating > 5) {
      setError('Please select 1 to 5 stars.')
      return
    }
    if (cleanComment.length < 10 || cleanComment.length > 500) {
      setError('Please write between 10 and 500 characters.')
      return
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError('Please complete the verification check first.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileUsername,
          name: cleanName,
          rating,
          comment: cleanComment,
          website,
          turnstileToken,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean }
      if (!res.ok) {
        setError(json.error || 'Could not submit review. Please try again.')
        return
      }
      setSubmitted(true)
    } catch {
      setError('Network error while sending review. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-review-modal-title"
      onClick={() => !submitting && onClose()}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-[360px] rounded-3xl border p-6 shadow-2xl transition-colors ${
          isDark
            ? 'border-[#2A2A2A] bg-[#121214] text-white'
            : 'border-gray-200 bg-white text-gray-900'
        }`}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 id="profile-review-modal-title" className="text-lg font-bold leading-snug">
              Leave a Review
            </h3>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
              Share your experience with {profileName || `@${profileUsername}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose()}
            aria-label="Close"
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs transition ${
              isDark
                ? 'bg-[#1E1E20] text-zinc-400 hover:text-white'
                : 'bg-gray-100 text-gray-500 hover:text-gray-900'
            }`}
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div className="space-y-4 py-2 text-center">
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border"
              style={{
                borderColor: `${accentColor}66`,
                background: `${accentColor}1A`,
                color: accentColor,
              }}
            >
              <i className="fa-solid fa-check text-lg" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold">Thank you for your review!</p>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
                Your feedback has been received and is pending TapVinci admin approval before appearing on this card.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl py-3 text-xs font-bold transition hover:brightness-110"
              style={{ background: buttonGradient, color: buttonText }}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Interactive 1-5 Star Selector */}
            <div>
              <span
                className={`mb-1.5 block text-[10px] font-bold uppercase tracking-[0.16em] ${
                  isDark ? 'text-zinc-400' : 'text-gray-500'
                }`}
              >
                Your Rating
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} star${star === 1 ? '' : 's'}`}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-transform hover:scale-105 active:scale-95 ${
                      isDark
                        ? 'border-white/10 bg-[#1A1A1D]'
                        : 'border-gray-200 bg-gray-50'
                    }`}
                    style={{
                      borderColor: star <= activeStars ? 'rgba(212, 175, 55, 0.5)' : undefined,
                    }}
                  >
                    <SingleStarSVG
                      size={18}
                      color={star <= activeStars ? '#D4AF37' : isDark ? '#3F3F46' : '#D1D5DB'}
                    />
                  </button>
                ))}
                <span className="ml-1.5 text-xs font-bold text-[#D4AF37]">
                  {rating}.0
                </span>
              </div>
            </div>

            {/* Honeypot hidden from real users */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
            />

            <label className="block space-y-1">
              <span
                className={`block text-[10px] font-bold uppercase tracking-[0.16em] ${
                  isDark ? 'text-zinc-400' : 'text-gray-500'
                }`}
              >
                Your Name
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={50}
                required
                placeholder="e.g. Alex Santos"
                className={`h-10 w-full rounded-xl border px-3 text-sm outline-none transition ${
                  isDark
                    ? 'border-white/10 bg-[#0A0A0C] text-white placeholder:text-zinc-600 focus:border-[#D4AF37]'
                    : 'border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-400 focus:border-gray-400'
                }`}
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between">
                <span
                  className={`text-[10px] font-bold uppercase tracking-[0.16em] ${
                    isDark ? 'text-zinc-400' : 'text-gray-500'
                  }`}
                >
                  Short Review
                </span>
                <span className={`text-[10px] ${isDark ? 'text-zinc-500' : 'text-gray-400'}`}>
                  {comment.trim().length}/500
                </span>
              </div>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                minLength={10}
                maxLength={500}
                rows={3}
                required
                placeholder="Share a quick thought (at least 10 characters)..."
                className={`w-full rounded-xl border p-3 text-sm outline-none transition ${
                  isDark
                    ? 'border-white/10 bg-[#0A0A0C] text-white placeholder:text-zinc-600 focus:border-[#D4AF37]'
                    : 'border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-400 focus:border-gray-400'
                }`}
              />
            </label>

            {TURNSTILE_SITE_KEY && <div ref={turnstileRef} className="flex justify-center" />}

            {error && (
              <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl py-3 text-xs font-bold transition hover:brightness-110 disabled:opacity-50"
              style={{ background: buttonGradient, color: buttonText }}
            >
              {submitting ? 'Submitting...' : 'Submit Review ★'}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  )
}
