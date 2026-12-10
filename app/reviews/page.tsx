'use client'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { Fraunces, DM_Sans } from 'next/font/google'
import SiteFooter from '../../components/SiteFooter'

const fraunces = Fraunces({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-fraunces', display: 'swap' })
const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dmsans', display: 'swap' })

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string
          theme?: 'dark' | 'light' | 'auto'
          callback?: (token: string) => void
          'expired-callback'?: () => void
          'error-callback'?: () => void
        }
      ) => string
      reset: (widgetId?: string) => void
    }
  }
}

type Review = {
  id: string
  name: string
  rating: number
  comment: string
  created_at: string
  approved: boolean
}

function Stars({ rating, size = 16, interactive = false, onSelect, hoverRating }: { rating: number, size?: number, interactive?: boolean, onSelect?: (r: number) => void, hoverRating?: number }) {
  const display = hoverRating || rating
  return (
    <div style={{ display: 'flex', gap: '4px' }}>
      {[1,2,3,4,5].map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => interactive && onSelect?.(s)}
          onMouseEnter={() => {}}
          style={{
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: interactive ? 'pointer' : 'default',
            transition: 'transform 0.2s ease',
          }}
          onMouseOver={(e) => { if(interactive) e.currentTarget.style.transform = 'scale(1.2)' }}
          onMouseOut={(e) => { if(interactive) e.currentTarget.style.transform = 'scale(1)' }}
        >
          <i
            className="fa-solid fa-star"
            style={{
              fontSize: `${size}px`,
              color: s <= display ? '#D4AF37' : '#1E1E20',
              textShadow: s <= display ? '0 0 8px rgba(212,175,55,0.5)' : 'none',
              WebkitTextStroke: s <= display ? '0' : '1px #2A2A2A',
            }}
          />
        </button>
      ))}
    </div>
  )
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [avgRating, setAvgRating] = useState(0)
  const [totalReviews, setTotalReviews] = useState(0)

  // Form state
  const [name, setName] = useState('')
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [comment, setComment] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showSuccess, setShowSuccess] = useState(false)
  const [error, setError] = useState('')

  const turnstileRef = useRef<HTMLDivElement | null>(null)
  const turnstileWidgetId = useRef<string | undefined>(undefined)

  const fetchReviews = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/reviews', { cache: 'no-store' })
      if (res.ok) {
        const json = (await res.json()) as { reviews?: Review[] }
        const data = json.reviews || []
        setReviews(data)
        const total = data.length
        setTotalReviews(total)
        if (total > 0) {
          const avg = data.reduce((sum, r) => sum + r.rating, 0) / total
          setAvgRating(Math.round(avg * 10) / 10)
        } else {
          setAvgRating(0)
        }
      }
    } catch {
      // Keep existing UI state on transient fetch error
    }
    setLoading(false)
  }

  useEffect(() => {
    void fetchReviews()
  }, [])

  // Optional Cloudflare Turnstile widget when NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured.
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !turnstileRef.current) return

    const renderWidget = () => {
      if (!window.turnstile || !turnstileRef.current || turnstileWidgetId.current) return
      turnstileWidgetId.current = window.turnstile.render(turnstileRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'dark',
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      })
    }

    if (window.turnstile) {
      renderWidget()
      return
    }

    const existing = document.querySelector('script[data-tv-turnstile="1"]')
    if (existing) {
      existing.addEventListener('load', renderWidget)
      return () => existing.removeEventListener('load', renderWidget)
    }

    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
    script.dataset.tvTurnstile = '1'
    script.onload = renderWidget
    document.head.appendChild(script)
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError('Please enter your name')
      return
    }
    if (rating === 0) {
      setError('Please select a star rating')
      return
    }
    if (comment.trim().length < 10) {
      setError('Please write at least 10 characters')
      return
    }
    if (comment.length > 500) {
      setError('Review must be under 500 characters')
      return
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError('Please complete the verification check')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          rating,
          comment: comment.trim(),
          website: honeypot,
          turnstileToken,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error || 'Failed to submit review. Please try again.')
        if (TURNSTILE_SITE_KEY && window.turnstile && turnstileWidgetId.current) {
          window.turnstile.reset(turnstileWidgetId.current)
          setTurnstileToken('')
        }
        return
      }

      setShowSuccess(true)
      setName('')
      setRating(0)
      setComment('')
      setTurnstileToken('')
      if (TURNSTILE_SITE_KEY && window.turnstile && turnstileWidgetId.current) {
        window.turnstile.reset(turnstileWidgetId.current)
      }
      setTimeout(() => setShowSuccess(false), 5000)
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
  }

  return (
    <main className={`${fraunces.variable} ${dmSans.variable} tv-reviews-page tv-home`} style={{ background: '#050505' }}>
  <div className="tv-vignette" aria-hidden="true" />
      {/* Header */}
      <header className="tv-reviews-header">
        <div className="tv-wrap tv-reviews-header-inner">
          <Link href="/" className="tv-reviews-logo">
            <Image src="/logo.png" alt="TapVinci" width={132} height={36} className="h-8 w-auto object-contain" priority />
          </Link>
          <Link href="/" className="tv-reviews-back mr-11">
            <i className="fa-solid fa-arrow-left"></i> Back to Home
          </Link>
        </div>
      </header>

      {/* Hero - Average Rating */}
      <section className="tv-reviews-hero">
        <div className="tv-wrap">
          <p className="tv-label" style={{ justifyContent: 'center' }}>
            <span className="tv-label-line" />GET IN TOUCH • REVIEWS
          </p>
          <h1 className="tv-reviews-title">What People Say About TapVinci</h1>
          
          <div className="tv-reviews-avg-card">
            <div className="tv-reviews-avg-number">{avgRating > 0 ? avgRating.toFixed(1) : '—'}</div>
            <div className="tv-reviews-avg-stars">
              <Stars rating={Math.round(avgRating)} size={20} />
            </div>
            <p className="tv-reviews-avg-count">
              {totalReviews > 0 ? `${totalReviews} review${totalReviews !== 1 ? 's' : ''}` : 'No reviews yet'}
            </p>
            <p className="tv-tagline" style={{ marginTop: '16px' }}>A NEW STANDARD OF INTRODUCTION • MADE TO CONNECT • PHILIPPINES 2026</p>
          </div>
        </div>
      </section>

      <div className="tv-wrap tv-reviews-grid">
        {/* Write a Review Form */}
        <section className="tv-reviews-form-section">
          <div className="tv-reviews-form-card">
            <h2 className="tv-reviews-form-title">Write a Review</h2>
            <p className="tv-reviews-form-sub">Share your experience with TapVinci</p>

            <form onSubmit={handleSubmit} className="tv-reviews-form">
              {/* Honeypot field for bot filtering */}
              <div style={{ position: 'absolute', left: '-9999px', opacity: 0, pointerEvents: 'none' }} aria-hidden="true">
                <label htmlFor="review-website">Website</label>
                <input
                  id="review-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="tv-reviews-field">
                <label>YOUR NAME *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Name"
                  className="tv-reviews-input"
                  maxLength={50}
                />
              </div>

              <div className="tv-reviews-field">
                <label>YOUR RATING *</label>
                <div 
                  className="tv-reviews-stars-select"
                  onMouseLeave={() => setHoverRating(0)}
                >
                  {[1,2,3,4,5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      onMouseEnter={() => setHoverRating(s)}
                      className={`tv-star-btn ${s <= (hoverRating || rating) ? 'active' : ''}`}
                    >
                      <i className="fa-solid fa-star"></i>
                    </button>
                  ))}
                </div>
                <p className="tv-reviews-rating-hint">
                  {rating === 0 ? 'Click to rate' : rating === 5 ? 'Excellent!' : rating === 4 ? 'Great!' : rating === 3 ? 'Good' : rating === 2 ? 'Fair' : 'Poor'}
                </p>
              </div>

              <div className="tv-reviews-field">
                <label>YOUR REVIEW * <span className="tv-char-count">{comment.length}/500</span></label>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="What do you think about TapVinci? Your NFC card experience?"
                  className="tv-reviews-textarea"
                  rows={4}
                  maxLength={500}
                />
              </div>

              {TURNSTILE_SITE_KEY && (
                <div ref={turnstileRef} className="flex justify-center" />
              )}

              {error && <p className="tv-reviews-error">{error}</p>}

              <button type="submit" disabled={submitting} className="tv-reviews-submit">
                {submitting ? 'Submitting...' : 'Submit Review'}
              </button>

              <p className="tv-reviews-privacy">We don&apos;t share your information. Ever.</p>
            </form>
          </div>

          {showSuccess && (
            <div className="tv-reviews-success">
              <div className="tv-reviews-success-icon">✓</div>
              <h3>Thank you! Review submitted for approval.</h3>
              <p>It will appear publicly once reviewed by the TapVinci team.</p>
            </div>
          )}
        </section>

        {/* Read Reviews List */}
        <section className="tv-reviews-list-section">
          <h2 className="tv-reviews-list-title">Customer Reviews</h2>
          
          {loading ? (
            <div className="tv-reviews-skeleton">
              {[1,2,3].map((i) => (
                <div key={i} className="tv-review-card skeleton">
                  <div className="skeleton-line w-32"></div>
                  <div className="skeleton-line w-24"></div>
                  <div className="skeleton-line w-full"></div>
                  <div className="skeleton-line w-5/6"></div>
                </div>
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div className="tv-reviews-empty">
              <div className="tv-reviews-empty-icon">★</div>
              <h3>No reviews yet</h3>
              <p>Be the first to review TapVinci and help others discover premium NFC cards.</p>
            </div>
          ) : (
            <div className="tv-reviews-list">
              {reviews.map((r) => (
                <div key={r.id} className="tv-review-card">
                  <div className="tv-review-top">
                    <div className="tv-review-user">
                      <div className="tv-review-avatar">
                        {r.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="tv-review-name">{r.name}</p>
                        <p className="tv-review-date">{formatDate(r.created_at)}</p>
                      </div>
                    </div>
                    <Stars rating={r.rating} size={14} />
                  </div>
                  <p className="tv-review-comment">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Divider - pushed down 100px to not overlap review box */}
      <div className="tv-divider" aria-hidden="true" style={{ marginTop: '50px', marginBottom: '20px' }}><i /></div>

      {/* Footer - COPIED FROM MAIN SITE - EXACT SAME */}
      <SiteFooter />
    </main>
  )
}
