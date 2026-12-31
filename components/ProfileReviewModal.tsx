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

const RATING_LABELS: Record<number, string> = {
  1: 'Far from great',
  2: 'Not great',
  3: 'Good',
  4: 'Great',
  5: 'Exceptional',
}

/**
 * Frosted glass Bento "Leave a Review" modal opened directly from `/[username]`.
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
  const sentimentLabel = RATING_LABELS[activeStars] || 'Exceptional'

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError('')

    const cleanName = name.trim()
    const cleanComment = comment.trim()
    if (cleanName.length < 2 || cleanName.length > 50) {
      setError('Please enter your name or nickname (2–50 characters).')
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
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-[380px] rounded-3xl border p-6 sm:p-7 backdrop-blur-xl transition-colors ${
          isDark
            ? 'border-white/[0.09] bg-[#121214]/90 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_28px_80px_rgba(0,0,0,0.78)]'
            : 'border-gray-900/[0.08] bg-white/95 text-gray-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_24px_70px_rgba(0,0,0,0.14)]'
        }`}
      >
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h3 id="profile-review-modal-title" className="text-[19px] font-bold tracking-tight leading-snug">
              Leave a Review
            </h3>
            <p className={`text-xs mt-1 ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
              Share your experience with {profileName || `@${profileUsername}`}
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
                borderColor: `${accentColor}55`,
                background: `${accentColor}16`,
                color: accentColor,
              }}
            >
              <i className="fa-solid fa-check text-lg" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <p className="text-base font-bold">Thank you for your review</p>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
                Your feedback has been received and is pending TapVinci admin approval before appearing on this card.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl py-3 text-xs font-bold shadow-[0_8px_22px_rgba(0,0,0,0.22)] transition hover:brightness-105 active:scale-[0.99]"
              style={{ background: buttonGradient, color: buttonText }}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Unboxed Google-Style Star Selector + Sentiment Label */}
            <div
              className={`rounded-2xl border px-4 py-4 text-center ${
                isDark
                  ? 'border-white/[0.07] bg-white/[0.03] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                  : 'border-gray-900/[0.06] bg-gray-900/[0.025] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]'
              }`}
            >
              <p
                className={`text-xs font-medium ${
                  isDark ? 'text-zinc-300' : 'text-gray-700'
                }`}
              >
                How would you like to rate your experience?
              </p>

              <div
                className="mt-3 flex items-center justify-center gap-2.5"
                role="radiogroup"
                aria-label="Star rating"
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const isFilled = star <= activeStars
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(star)}
                      aria-label={`${star} star${star === 1 ? '' : 's'} — ${RATING_LABELS[star]}`}
                      className="inline-flex items-center justify-center bg-transparent border-0 p-0.5 cursor-pointer transition-transform duration-150 hover:scale-110 active:scale-95 focus:outline-none"
                    >
                      <SingleStarSVG
                        size={31}
                        filled={isFilled}
                        color="#D4AF37"
                        stroke={
                          isFilled
                            ? '#D4AF37'
                            : isDark
                              ? 'rgba(255, 255, 255, 0.34)'
                              : 'rgba(17, 24, 39, 0.28)'
                        }
                        strokeWidth={1.6}
                        className={
                          isFilled
                            ? 'drop-shadow-[0_2px_8px_rgba(212,175,55,0.32)] transition-all duration-150'
                            : 'transition-all duration-150'
                        }
                      />
                    </button>
                  )
                })}
              </div>

              <p
                aria-live="polite"
                className={`mt-2.5 text-xs font-semibold tracking-wide transition-colors ${
                  isDark ? 'text-[#E8C766]' : 'text-[#8F6A00]'
                }`}
              >
                {sentimentLabel}
              </p>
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

            <label className="block space-y-1.5">
              <span
                className={`block text-[11px] font-semibold tracking-wide ${
                  isDark ? 'text-zinc-300' : 'text-gray-700'
                }`}
              >
                Name / Nickname
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={50}
                required
                placeholder="e.g. Shua Vallinas"
                className={`h-11 w-full rounded-2xl border px-3.5 text-sm outline-none transition ${
                  isDark
                    ? 'border-white/[0.09] bg-white/[0.04] text-white placeholder:text-zinc-500 focus:border-[#D4AF37]/70 focus:bg-white/[0.06]'
                    : 'border-gray-200 bg-gray-50/80 text-gray-900 placeholder:text-gray-400 focus:border-gray-400 focus:bg-white'
                }`}
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11px] font-semibold tracking-wide ${
                    isDark ? 'text-zinc-300' : 'text-gray-700'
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
                className={`w-full rounded-2xl border p-3.5 text-sm outline-none transition resize-none ${
                  isDark
                    ? 'border-white/[0.09] bg-white/[0.04] text-white placeholder:text-zinc-500 focus:border-[#D4AF37]/70 focus:bg-white/[0.06]'
                    : 'border-gray-200 bg-gray-50/80 text-gray-900 placeholder:text-gray-400 focus:border-gray-400 focus:bg-white'
                }`}
              />
            </label>

            {TURNSTILE_SITE_KEY && <div ref={turnstileRef} className="flex justify-center" />}

            {error && (
              <p className="rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-2xl py-3 text-xs font-bold tracking-wide shadow-[0_8px_20px_rgba(0,0,0,0.22)] transition hover:brightness-105 active:scale-[0.99] disabled:opacity-50"
              style={{ background: buttonGradient, color: buttonText }}
            >
              {submitting ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  )
}
