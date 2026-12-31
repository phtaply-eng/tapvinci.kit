'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { adminCreateReviewAction } from '@/app/admin/actions'

type ProfileOption = {
  username: string
  name?: string | null
  business?: string | null
}

type Props = {
  isOpen: boolean
  profiles: ProfileOption[]
  initialTarget?: string
  onClose: () => void
  onCreated: () => void
  toast: (message: string) => void
}

/**
 * Admin-only modal for creating a curated or verified 1-5 star review
 * for either a user's `/[username]` card or the general TapVinci `/reviews` page.
 */
export default function AdminAddReviewModal({
  isOpen,
  profiles,
  initialTarget = '',
  onClose,
  onCreated,
  toast,
}: Props) {
  const [targetUsername, setTargetUsername] = useState(initialTarget)
  const [name, setName] = useState('')
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [approved, setApproved] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setTargetUsername(initialTarget)
    setName('')
    setRating(5)
    setComment('')
    setApproved(true)
    setError('')
  }, [isOpen, initialTarget])

  if (!isOpen) return null

  const sortedProfiles = [...profiles].sort((a, b) =>
    a.username.localeCompare(b.username)
  )

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    setError('')
    setSaving(true)
    try {
      const res = await adminCreateReviewAction({
        profileUsername: targetUsername || null,
        name,
        rating,
        comment,
        approved,
      })
      if (!res.ok) {
        setError(res.error)
        return
      }
      toast(
        targetUsername
          ? `Review added for /${targetUsername}`
          : 'Review added to TapVinci /reviews'
      )
      onCreated()
      onClose()
    } catch {
      setError('Could not save review. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Admin Review"
      onClick={() => !saving && onClose()}
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#2A2A2A] bg-[#121214] p-6 text-white shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Add 5-Star Review</h3>
            <p className="text-[11px] text-[#A1A1A1] mt-0.5">
              Admin-only · Publish to a specific profile card or TapVinci site reviews.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !saving && onClose()}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E1E20] text-xs text-gray-400 hover:text-white"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <label className="block space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1A1]">
              Target Profile
            </span>
            <select
              value={targetUsername}
              onChange={(e) => setTargetUsername(e.target.value)}
              className="w-full h-10 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
            >
              <option value="">TapVinci Site (/reviews)</option>
              {sortedProfiles.map((p) => {
                const label = p.name || p.business || p.username
                return (
                  <option key={p.username} value={p.username}>
                    /{p.username} — {label}
                  </option>
                )
              })}
            </select>
          </label>

          <div className="space-y-1">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#A1A1A1]">
              Rating
            </span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`${star} star${star === 1 ? '' : 's'}`}
                  className={`h-9 w-9 rounded-lg border text-lg transition ${
                    star <= rating
                      ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                      : 'border-[#2A2A2A] bg-[#0A0A0A] text-zinc-600 hover:text-zinc-400'
                  }`}
                >
                  ★
                </button>
              ))}
              <span className="ml-2 text-xs font-semibold text-[#D4AF37]">{rating}.0 / 5</span>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1A1]">
              Reviewer Name
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
              required
              placeholder="e.g. Marco Reyes"
              className="w-full h-10 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1A1]">
              Comment
            </span>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={500}
              rows={3}
              required
              placeholder="Fast response, clean digital card, and super easy to save contacts!"
              className="w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3 text-sm text-white outline-none focus:border-[#D4AF37]"
            />
          </label>

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
              className="h-4 w-4 accent-[#D4AF37]"
            />
            Publish immediately (approved)
          </label>

          {error && (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-10 rounded-xl border border-[#2A2A2A] bg-[#1E1E20] text-xs font-semibold text-white hover:bg-[#2A2A2A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-xl bg-[#D4AF37] text-xs font-bold text-black hover:bg-[#E8C766] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
