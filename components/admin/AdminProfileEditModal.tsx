'use client'

import { useEffect, useRef, useState } from 'react'
import NextImage from 'next/image'
import { isOptimizableImageSrc } from '@/lib/image-utils'
import {
  SOCIALS_CONFIG,
  THEMES,
  isValidSpotifyUrl,
  isValidYouTubeUrl,
  resolveProfileTheme,
} from '@/lib/profile-config'
import { getDisplayName, type AdminProfileRow } from '@/lib/admin-helpers'
import { getStreakCount, getTapCount } from '@/lib/profile-display'
import { Field, VisibilityToggle, inputCls } from '@/components/dashboard/FormControls'
import { StatusPillEditor } from '@/components/dashboard/StatusPillEditor'
import { CustomLinksEditor } from '@/components/dashboard/CustomLinksEditor'
import { normalizeCustomLinks, sanitizeCustomLinksForSave } from '@/lib/custom-links'
import type { CustomLinkItem } from '@/lib/types'
import { EWalletLogo } from '@/components/EWalletLogo'
import {
  resetViewsAsAdmin,
  updateOrderAction,
  uploadAdminImageAction,
} from '@/app/admin/actions'

type GalleryItem = { src: string; alt?: string; views?: number }
type UploadKind = 'hero' | 'gallery' | 'gcash' | 'maya'

const UPLOAD_OPTS: Record<UploadKind, { maxWidth: number; quality: number }> = {
  hero: { maxWidth: 1000, quality: 0.8 },
  gallery: { maxWidth: 800, quality: 0.7 },
  gcash: { maxWidth: 1000, quality: 0.92 },
  maya: { maxWidth: 1000, quality: 0.92 },
}
const MAX_INPUT_BYTES = 20 * 1024 * 1024

const SOCIAL_VISIBILITY_KEYS = [
  ...SOCIALS_CONFIG.map((social) => social.key),
  'google_maps',
  'my_qr',
  'gallery_views',
  'floating_music',
]
const sectionTitle = 'text-[10px] uppercase tracking-[1.5px] text-[#D4AF37] font-bold'

type EditFormState = {
  name: string
  title: string
  bio: string
  about: string
  phone: string
  email: string
  socials: Record<string, string>
  custom_links: CustomLinkItem[]
  address: string
  mapsLink: string
  hero_image: string
  gallery: GalleryItem[]
  theme: string
  accent_color: string
  spotify_url: string
  youtube_url: string
  gcash_qr_url: string
  maya_qr_url: string
  school: string
  year_level: string
  course: string
  views: number
  taps: string
  streak: string
  show_stats: boolean
  show_exchange_contact: boolean
  status_text: string
  status_tone: string
  show_status: boolean
  show_verified_badge: boolean
  show_reviews: boolean
  show_review_comments: boolean
  show_bio: boolean
  show_about: boolean
  show_phone: boolean
  show_email: boolean
  show_address: boolean
  show_views: boolean
  show_school: boolean
  show_year_level: boolean
  show_course: boolean
  show_spotify: boolean
  show_youtube: boolean
  socials_visible: Record<string, boolean>
}

const EMPTY_FORM: EditFormState = {
  name: '',
  title: '',
  bio: '',
  about: '',
  phone: '',
  email: '',
  socials: {},
  custom_links: [],
  address: '',
  mapsLink: '',
  hero_image: '',
  gallery: [],
  theme: 'gold',
  accent_color: '#D4AF37',
  spotify_url: '',
  youtube_url: '',
  gcash_qr_url: '',
  maya_qr_url: '',
  school: '',
  year_level: '',
  course: '',
  views: 0,
  taps: '0',
  streak: '1',
  show_stats: true,
  show_exchange_contact: true,
  status_text: '',
  status_tone: 'green',
  show_status: true,
  show_verified_badge: true,
  show_reviews: true,
  show_review_comments: true,
  show_bio: true,
  show_about: true,
  show_phone: true,
  show_email: true,
  show_address: true,
  show_views: true,
  show_school: true,
  show_year_level: true,
  show_course: true,
  show_spotify: true,
  show_youtube: true,
  socials_visible: {},
}

function socialUrl(v: unknown): string {
  if (typeof v === 'string') return v
  if (v && typeof v === 'object' && typeof (v as { url?: unknown }).url === 'string') {
    return (v as { url: string }).url
  }
  return ''
}

function withSocial(socials: Record<string, unknown>, key: string, url: string): unknown {
  const cur = socials[key]
  return cur && typeof cur === 'object' ? { ...(cur as object), url } : url
}

function compressImage(file: File, maxWidth: number, quality: number): Promise<File> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      let width = img.naturalWidth
      let height = img.naturalHeight
      if (width > maxWidth) {
        height = Math.round((maxWidth / width) * height)
        width = maxWidth
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return reject(new Error('Canvas not supported in this browser'))
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Could not compress the image'))
          resolve(
            new File([blob], file.name.replace(/\.[^/.]+$/, '') + '.webp', {
              type: 'image/webp',
            })
          )
        },
        'image/webp',
        quality
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read this image. Try a JPG or PNG.'))
    }
    img.src = objectUrl
  })
}

type Props = {
  profile: AdminProfileRow | null
  onClose: () => void
  onSaved: () => void
  toast: (message: string) => void
}

/**
 * Full-field profile editor for admins authenticated via `tapvinci_admin_session`.
 * Never requires customer Gmail login and includes admin-only `taps` and `streak` fields.
 */
export default function AdminProfileEditModal({ profile, onClose, onSaved, toast }: Props) {
  const [form, setForm] = useState<EditFormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<UploadKind | null>(null)
  const [dragOver, setDragOver] = useState<UploadKind | null>(null)
  const [resettingViews, setResettingViews] = useState(false)

  const heroInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const gcashInputRef = useRef<HTMLInputElement>(null)
  const mayaInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!profile) return

    const soc = (profile.socials && typeof profile.socials === 'object' ? profile.socials : {}) as Record<string, unknown>
    const visibleRaw = (
      profile.socials_visible && typeof profile.socials_visible === 'object'
        ? profile.socials_visible
        : {}
    ) as Record<string, unknown>

    const resolvedTheme = resolveProfileTheme(profile)
    const gallery = Array.isArray(profile.gallery)
      ? profile.gallery
          .map((g: unknown): GalleryItem =>
            typeof g === 'string'
              ? { src: g, alt: 'Gallery photo', views: 0 }
              : {
                  src: (g as GalleryItem)?.src || '',
                  alt: (g as GalleryItem)?.alt || 'Gallery photo',
                  views:
                    typeof (g as GalleryItem)?.views === 'number' &&
                    Number.isFinite((g as GalleryItem).views)
                      ? Math.max(0, Math.floor(Number((g as GalleryItem).views)))
                      : 0,
                }
          )
          .filter((g) => Boolean(g.src))
      : []

    const socials = Object.fromEntries(
      SOCIALS_CONFIG.map((social) => [social.key, socialUrl(soc[social.key])])
    ) as Record<string, string>
    const socialsVisible = Object.fromEntries(
      SOCIAL_VISIBILITY_KEYS.map((key) => [key, visibleRaw[key] !== false])
    ) as Record<string, boolean>

    setForm({
      ...EMPTY_FORM,
      name: getDisplayName(profile),
      title: String(profile.title || ''),
      bio: String(profile.bio || ''),
      about: String(profile.about || ''),
      phone: String(profile.phone || ''),
      email: String(profile.email || ''),
      socials,
      custom_links: normalizeCustomLinks(profile.custom_links),
      socials_visible: socialsVisible,
      address: String(profile.address || ''),
      mapsLink: String(profile.mapsLink || profile.maps_link || ''),
      hero_image: String(profile.hero_image || profile.avatar_url || ''),
      gallery,
      theme: resolvedTheme.id,
      accent_color: String(profile.accent_color || resolvedTheme.hex),
      spotify_url: String(profile.spotify_url || ''),
      youtube_url: String(profile.youtube_url || ''),
      gcash_qr_url: String(profile.gcash_qr_url || ''),
      maya_qr_url: String(profile.maya_qr_url || ''),
      school: String(profile.school || ''),
      year_level: String(profile.year_level || ''),
      course: String(profile.course || ''),
      views: Number(profile.views) || 0,
      taps: String(getTapCount(profile)),
      streak: String(getStreakCount(profile)),
      show_stats: profile.show_stats !== false,
      show_exchange_contact: profile.show_exchange_contact !== false,
      status_text: typeof profile.status_text === 'string' ? profile.status_text : '',
      status_tone: typeof profile.status_tone === 'string' ? profile.status_tone : 'green',
      show_status: profile.show_status !== false,
      show_verified_badge: profile.show_verified_badge !== false,
      show_reviews: profile.show_reviews !== false,
      show_review_comments: profile.show_review_comments !== false,
      show_bio: profile.show_bio !== false,
      show_about: profile.show_about !== false,
      show_phone: profile.show_phone !== false,
      show_email: profile.show_email !== false,
      show_address: profile.show_address !== false,
      show_views: profile.show_views !== false,
      show_school: profile.show_school !== false,
      show_year_level: profile.show_year_level !== false,
      show_course: profile.show_course !== false,
      show_spotify: profile.show_spotify !== false,
      show_youtube: profile.show_youtube !== false,
    })
    setUploading(null)
    setDragOver(null)
  }, [profile])

  useEffect(() => {
    if (!profile) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !uploading) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [profile, saving, uploading, onClose])

  if (!profile) return null

  const uploadProfileImage = async (file: File, kind: UploadKind): Promise<string | null> => {
    const username = (profile.username || '').toLowerCase().replace(/[^a-z0-9_-]/g, '')
    if (!username) {
      toast('Missing username - cannot upload photos')
      return null
    }
    if (!file.type.startsWith('image/')) {
      toast('Please choose an image file')
      return null
    }
    if (file.size > MAX_INPUT_BYTES) {
      toast(`${file.name} is too large (max ${MAX_INPUT_BYTES / 1024 / 1024} MB)`)
      return null
    }
    try {
      const { maxWidth, quality } = UPLOAD_OPTS[kind]
      const compressed = await compressImage(file, maxWidth, quality)
      const fd = new FormData()
      fd.append('file', compressed, `${kind}.webp`)
      fd.append('username', username)
      fd.append('kind', kind)
      const result = await uploadAdminImageAction(fd)
      if (!result.ok) throw new Error(result.error)
      return result.url
    } catch (err) {
      toast('Upload failed: ' + ((err as Error)?.message || 'unknown error'))
      return null
    }
  }

  const handleHeroUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading('hero')
    const url = await uploadProfileImage(files[0], 'hero')
    setUploading(null)
    if (url) setForm((p) => ({ ...p, hero_image: url }))
  }

  const handleGalleryUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading('gallery')
    const added: GalleryItem[] = []
    for (let i = 0; i < files.length; i++) {
      const url = await uploadProfileImage(files[i], 'gallery')
      if (url) added.push({ src: url, alt: 'Gallery photo', views: 0 })
    }
    setUploading(null)
    if (added.length > 0) setForm((p) => ({ ...p, gallery: [...p.gallery, ...added] }))
  }

  const handleQrUpload = async (files: FileList | null, kind: 'gcash' | 'maya') => {
    if (!files || files.length === 0) return
    setUploading(kind)
    const url = await uploadProfileImage(files[0], kind)
    setUploading(null)
    if (url) {
      setForm((p) => ({
        ...p,
        [kind === 'gcash' ? 'gcash_qr_url' : 'maya_qr_url']: url,
      }))
    }
  }

  const handleResetViews = async () => {
    if (resettingViews) return
    const profileId = String(profile.id || '').trim()
    if (!profileId) return toast('This profile has no linked record')
    if (!window.confirm(`Reset views for ${profile.username}?`)) return

    setResettingViews(true)
    const result = await resetViewsAsAdmin(profileId).catch(() => ({
      ok: false as const,
      error: 'Could not reach the server. Please try again.',
    }))
    setResettingViews(false)
    if (!result.ok) return toast('Failed: ' + result.error)
    setForm((p) => ({ ...p, views: 0 }))
    toast('Views reset to 0')
    onSaved()
  }

  const handleSave = async () => {
    if (uploading) return toast('Wait for the upload to finish')
    if (!isValidSpotifyUrl(form.spotify_url)) return toast('That does not look like a Spotify link')
    if (!isValidYouTubeUrl(form.youtube_url)) return toast('That does not look like a YouTube link')

    const profileId = String(profile.id || '').trim()
    if (!profileId) return toast('This profile has no linked database ID - cannot save.')

    const parsedTaps = Math.floor(Number(form.taps))
    const safeTaps = Number.isFinite(parsedTaps) && parsedTaps >= 0 ? Math.min(parsedTaps, 999999) : 0
    const parsedStreak = Math.floor(Number(form.streak))
    const safeStreak = Number.isFinite(parsedStreak) && parsedStreak >= 1 ? Math.min(parsedStreak, 9999) : 1

    setSaving(true)
    const base = (
      profile.socials && typeof profile.socials === 'object' ? profile.socials : {}
    ) as Record<string, unknown>

    const socials: Record<string, unknown> = { ...base }
    for (const social of SOCIALS_CONFIG) {
      socials[social.key] = withSocial(base, social.key, (form.socials[social.key] || '').trim())
    }

    const socialsVisible: Record<string, boolean> = { ...form.socials_visible }
    for (const key of SOCIAL_VISIBILITY_KEYS) {
      socialsVisible[key] = form.socials_visible[key] !== false
    }

    const nameKey = 'business' in profile && !('name' in profile) ? 'business' : 'name'

    const result = await updateOrderAction(profileId, {
      [nameKey]: form.name.trim(),
      title: form.title.trim(),
      bio: form.bio,
      about: form.about,
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      mapsLink: form.mapsLink.trim(),
      socials,
      custom_links: sanitizeCustomLinksForSave(form.custom_links),
      socials_visible: socialsVisible,
      hero_image: form.hero_image,
      avatar_url: form.hero_image,
      gallery: form.gallery,
      theme: form.theme,
      accent_color: form.accent_color,
      spotify_url: form.spotify_url.trim(),
      youtube_url: form.youtube_url.trim(),
      gcash_qr_url: form.gcash_qr_url,
      maya_qr_url: form.maya_qr_url,
      school: form.school.trim(),
      year_level: form.year_level.trim(),
      course: form.course.trim(),
      taps: safeTaps,
      streak: safeStreak,
      show_stats: form.show_stats,
      show_exchange_contact: form.show_exchange_contact,
      status_text: form.status_text.trim() || null,
      status_tone: form.status_tone || 'green',
      show_status: form.show_status,
      show_verified_badge: form.show_verified_badge,
      show_reviews: form.show_reviews,
      show_review_comments: form.show_review_comments,
      show_bio: form.show_bio,
      show_about: form.show_about,
      show_phone: form.show_phone,
      show_email: form.show_email,
      show_address: form.show_address,
      show_views: form.show_views,
      show_school: form.show_school,
      show_year_level: form.show_year_level,
      show_course: form.show_course,
      show_spotify: form.show_spotify,
      show_youtube: form.show_youtube,
    }).catch(() => ({ ok: false as const, error: 'Could not reach the server. Please try again.' }))

    setSaving(false)
    if (!result.ok) return toast('Save failed: ' + result.error)
    toast('Profile updated!')
    onClose()
    onSaved()
  }

  return (
    <div
      className="admin-edit-modal"
      onClick={() => !saving && !uploading && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${profile.username}`}
    >
      <div
        className="admin-edit-card flex flex-col"
        style={{ maxWidth: 680, maxHeight: '90vh', overflow: 'hidden' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center gap-3 pb-4 border-b border-[#1E1E20] shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-white font-bold">Edit {profile.username}</h3>
              <span className="rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#E8C766]">
                Admin Direct Edit
              </span>
            </div>
            <p className="text-[10px] text-gray-500 mt-0.5">
              Edits save directly with your Admin session — no client Gmail sign-in required.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !saving && !uploading && onClose()}
            aria-label="Close"
            className="w-8 h-8 bg-[#1E1E20] rounded-full flex items-center justify-center text-gray-400 hover:text-white shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="max-h-[90vh] overflow-y-auto flex-1 min-h-0 py-4 pr-2 space-y-5 [scrollbar-width:thin] [scrollbar-color:#2e2e32_transparent]">
          {/* BASIC INFO */}
          <div className="space-y-3">
            <p className={sectionTitle}>Basic Info</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name">
                <input
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className={inputCls}
                />
              </Field>
              <Field label="Title">
                <input
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  className={inputCls}
                  placeholder="WEB DEVELOPER | TAPVINCI FOUNDER..."
                />
              </Field>
            </div>

            <Field
              label="Bio"
              visible={form.show_bio}
              onToggle={() => setForm((p) => ({ ...p, show_bio: !p.show_bio }))}
              hint="Shown under the title."
            >
              <textarea
                rows={3}
                value={form.bio}
                onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                className={inputCls}
              />
            </Field>

            <Field
              label="About Me"
              visible={form.show_about}
              onToggle={() => setForm((p) => ({ ...p, show_about: !p.show_about }))}
              hint="Shown as its own section below Let's Connect."
            >
              <textarea
                rows={4}
                value={form.about}
                onChange={(e) => setForm((p) => ({ ...p, about: e.target.value }))}
                className={inputCls}
              />
            </Field>

            {/* ADMIN-ONLY STATS (TAPS + STREAK) */}
            <div className="rounded-xl border border-[#D4AF37]/30 bg-zinc-950/60 p-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#E8C766]">
                    Stats (Taps + Streak)
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-400">
                    Admin-only numbers — clients can only toggle Show / Hide.
                  </p>
                </div>
                <VisibilityToggle
                  visible={form.show_stats}
                  onToggle={() => setForm((p) => ({ ...p, show_stats: !p.show_stats }))}
                  label="Stats"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                    Taps
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={999999}
                    step={1}
                    value={form.taps}
                    onChange={(e) => setForm((p) => ({ ...p, taps: e.target.value }))}
                    className={inputCls}
                    placeholder="0"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                    Streak (days)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    step={1}
                    value={form.streak}
                    onChange={(e) => setForm((p) => ({ ...p, streak: e.target.value }))}
                    className={inputCls}
                    placeholder="1"
                  />
                </label>
              </div>
            </div>

            {/* VERIFIED BLUE CHECK */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-300">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                    <path
                      fill="#1877F2"
                      d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34Z"
                    />
                    <path
                      fill="#FFFFFF"
                      d="M10.45 15.85a.9.9 0 0 1-.64-.26l-2.6-2.6a.9.9 0 1 1 1.27-1.27l1.96 1.96 5.08-5.08a.9.9 0 1 1 1.27 1.27l-5.7 5.72a.9.9 0 0 1-.64.26Z"
                    />
                  </svg>
                  Verified Blue Check
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-500">
                  Show the blue verified checkmark badge next to the name.
                </p>
              </div>
              <VisibilityToggle
                visible={form.show_verified_badge}
                onToggle={() =>
                  setForm((p) => ({ ...p, show_verified_badge: !p.show_verified_badge }))
                }
                label="Verified Blue Check"
              />
            </div>

            <StatusPillEditor
              accentBorder
              statusText={form.status_text}
              statusTone={form.status_tone}
              showStatus={form.show_status}
              onChangeText={(nextText) => setForm((p) => ({ ...p, status_text: nextText }))}
              onChangeTone={(nextTone) => setForm((p) => ({ ...p, status_tone: nextTone }))}
              onToggleShow={() => setForm((p) => ({ ...p, show_status: !p.show_status }))}
            />
          </div>

          {/* EDUCATION */}
          <div className="space-y-3 border-t border-zinc-800/80 pt-4">
            <p className={`${sectionTitle} flex items-center gap-2`}>
              <i className="fa-solid fa-graduation-cap" aria-hidden="true" />
              Education
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label="School"
                visible={form.show_school}
                onToggle={() => setForm((p) => ({ ...p, show_school: !p.show_school }))}
              >
                <input
                  value={form.school}
                  onChange={(e) => setForm((p) => ({ ...p, school: e.target.value }))}
                  className={inputCls}
                  placeholder="Your school"
                />
              </Field>
              <Field
                label="Year Level"
                visible={form.show_year_level}
                onToggle={() =>
                  setForm((p) => ({ ...p, show_year_level: !p.show_year_level }))
                }
              >
                <input
                  value={form.year_level}
                  onChange={(e) => setForm((p) => ({ ...p, year_level: e.target.value }))}
                  className={inputCls}
                  placeholder="e.g. 2nd Year"
                />
              </Field>
            </div>
            <Field
              label="Course"
              visible={form.show_course}
              onToggle={() => setForm((p) => ({ ...p, show_course: !p.show_course }))}
            >
              <input
                value={form.course}
                onChange={(e) => setForm((p) => ({ ...p, course: e.target.value }))}
                className={inputCls}
                placeholder="e.g. BS Computer Science"
              />
            </Field>
          </div>

          {/* HERO IMAGE */}
          <div className="space-y-2 border-t border-zinc-800/80 pt-4">
            <p className={`${sectionTitle} flex items-center gap-2`}>
              <i className="fa-solid fa-camera" aria-hidden="true" />
              Profile Photo
            </p>
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver('hero')
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(null)
                void handleHeroUpload(e.dataTransfer.files)
              }}
              onClick={() => heroInputRef.current?.click()}
              className={`relative w-full rounded-xl border-2 border-dashed p-4 cursor-pointer transition-all ${
                dragOver === 'hero'
                  ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                  : 'border-[#2A2A2A] bg-[#1A1A1C] hover:border-[#3a3a3c]'
              }`}
            >
              <input
                ref={heroInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleHeroUpload(e.target.files)
                  e.target.value = ''
                }}
              />
              {form.hero_image ? (
                <div className="flex items-center gap-3">
                  <NextImage
                    src={form.hero_image}
                    alt="Hero preview"
                    width={64}
                    height={64}
                    className="w-16 h-16 rounded-lg object-cover bg-white/5 shrink-0"
                    unoptimized={!isOptimizableImageSrc(form.hero_image)}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-white truncate">
                      {uploading === 'hero' ? 'Uploading...' : 'Hero image set'}
                    </p>
                    <p className="text-[11px] text-[#D4AF37] mt-1">
                      Click or drag a new image to replace
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setForm((p) => ({ ...p, hero_image: '' }))
                    }}
                    className="text-[11px] text-red-300 hover:text-red-200 px-2 py-1 rounded-md bg-red-500/10 border border-red-500/25 shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="text-center py-2">
                  <div className="text-2xl mb-1">📸</div>
                  <p className="text-xs text-white font-semibold">
                    {uploading === 'hero' ? 'Uploading...' : 'Drop profile photo here'}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    JPG, PNG or WebP — compressed automatically
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* THEME */}
          <div className="space-y-2 border-t border-zinc-800/80 pt-4">
            <p className={`${sectionTitle} flex items-center gap-2`}>
              <i className="fa-solid fa-palette" aria-hidden="true" />
              Themes
            </p>
            <div className="grid grid-cols-2 gap-2">
              {THEMES.map((t) => {
                const active = form.theme === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, theme: t.id, accent_color: t.hex }))}
                    className={`p-3 rounded-xl border-2 text-left transition ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                        : 'border-[#2A2A2A] bg-[#1A1A1C] hover:border-[#3a3a3c]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                        style={{ background: t.gradient }}
                      />
                      <span className="text-xs font-bold text-white">{t.name}</span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-1">
                      {t.desc} • {t.hex}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* GALLERY */}
          <div className="space-y-2 border-t border-zinc-800/80 pt-4">
            <div className="flex items-center justify-between">
              <p className={`${sectionTitle} flex items-center gap-2`}>
                <i className="fa-regular fa-images" aria-hidden="true" />
                Gallery
              </p>
              <span className="text-[10px] text-gray-500">
                {form.gallery.length} image{form.gallery.length === 1 ? '' : 's'}
              </span>
            </div>
            {form.gallery.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {form.gallery.map((item, idx) => (
                  <div
                    key={`${item.src}-${idx}`}
                    className="relative group rounded-lg overflow-hidden border border-[#2A2A2A] bg-[#1A1A1C] aspect-square"
                  >
                    <NextImage
                      src={item.src}
                      alt={item.alt || 'Gallery photo'}
                      fill
                      sizes="120px"
                      loading="lazy"
                      className="object-cover"
                      unoptimized={!isOptimizableImageSrc(item.src)}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          gallery: p.gallery.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label={`Delete gallery image ${idx + 1}`}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-red-300 hover:bg-red-500 hover:text-white text-[11px] flex items-center justify-center transition"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver('gallery')
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(null)
                void handleGalleryUpload(e.dataTransfer.files)
              }}
              onClick={() => galleryInputRef.current?.click()}
              className={`w-full rounded-xl border-2 border-dashed p-6 cursor-pointer text-center transition-all ${
                dragOver === 'gallery'
                  ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                  : 'border-[#2A2A2A] bg-[#1A1A1C] hover:border-[#3a3a3c]'
              }`}
            >
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleGalleryUpload(e.target.files)
                  e.target.value = ''
                }}
              />
              <div className="text-2xl mb-1">🖼</div>
              <p className="text-xs text-white font-semibold">
                {uploading === 'gallery' ? 'Uploading...' : 'Drop images here'}
              </p>
              <p className="text-[11px] text-gray-500">
                or click to pick from computer — multiple allowed
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-300">
                  Photo Views
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-500">
                  Show the view count pill on gallery photos (counts stay saved when hidden).
                </p>
              </div>
              <VisibilityToggle
                visible={form.socials_visible.gallery_views !== false}
                onToggle={() =>
                  setForm((p) => ({
                    ...p,
                    socials_visible: {
                      ...p.socials_visible,
                      gallery_views: !(p.socials_visible.gallery_views !== false),
                    },
                  }))
                }
                label="Photo Views"
              />
            </div>
          </div>

          {/* NOW PLAYING / MUSIC */}
          <div className="space-y-3 border-t border-zinc-800/80 pt-4">
            <p className={`${sectionTitle} flex items-center gap-2`}>
              <i className="fa-solid fa-music" aria-hidden="true" />
              Now Playing / Music
            </p>
            <Field
              label="Spotify Link"
              visible={form.show_spotify}
              onToggle={() => setForm((p) => ({ ...p, show_spotify: !p.show_spotify }))}
              hint="Paste a track, album, or playlist link."
            >
              <input
                value={form.spotify_url}
                onChange={(e) => setForm((p) => ({ ...p, spotify_url: e.target.value }))}
                className={inputCls}
                placeholder="https://open.spotify.com/track/..."
                inputMode="url"
              />
              {!isValidSpotifyUrl(form.spotify_url) && (
                <p className="mt-1 text-[10px] text-red-400">
                  That doesn&apos;t look like a Spotify link yet.
                </p>
              )}
            </Field>

            <Field
              label="YouTube Link (Full Song)"
              visible={form.show_youtube}
              onToggle={() => setForm((p) => ({ ...p, show_youtube: !p.show_youtube }))}
              hint="Paste a YouTube song link for full-track playback."
            >
              <input
                value={form.youtube_url}
                onChange={(e) => setForm((p) => ({ ...p, youtube_url: e.target.value }))}
                className={inputCls}
                placeholder="https://www.youtube.com/watch?v=..."
                inputMode="url"
              />
              {!isValidYouTubeUrl(form.youtube_url) && (
                <p className="mt-1 text-[10px] text-red-400">
                  That doesn&apos;t look like a YouTube video or music link yet.
                </p>
              )}
            </Field>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-300">
                  Floating Play Button
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-500">
                  Show the draggable floating Spotify / YouTube button on the public card.
                </p>
              </div>
              <VisibilityToggle
                visible={form.socials_visible.floating_music !== false}
                onToggle={() =>
                  setForm((p) => ({
                    ...p,
                    socials_visible: {
                      ...p.socials_visible,
                      floating_music: p.socials_visible.floating_music === false,
                    },
                  }))
                }
                label="Floating Play Button"
              />
            </div>
          </div>

          {/* SOCIAL LINKS */}
          <div className="space-y-3 border-t border-zinc-800/80 pt-4">
            <div className="flex items-center justify-between">
              <p className={`${sectionTitle} flex items-center gap-2`}>
                <i className="fa-solid fa-share-nodes" aria-hidden="true" />
                Social Links
              </p>
              <span className="rounded-full bg-zinc-800 px-2 py-1 text-[10px] text-zinc-300">
                {
                  SOCIALS_CONFIG.filter(
                    (social) =>
                      form.socials_visible[social.key] !== false &&
                      (form.socials[social.key] || '').trim()
                  ).length
                }{' '}
                visible
              </span>
            </div>
            {SOCIALS_CONFIG.map((social) => {
              const value = form.socials[social.key] || ''
              const isVisible = form.socials_visible[social.key] !== false
              const willShow = Boolean(value.trim()) && isVisible
              return (
                <div
                  key={social.key}
                  className={`rounded-xl border p-3 transition-all ${
                    willShow
                      ? 'border-zinc-700 bg-zinc-800'
                      : 'border-zinc-800/50 bg-zinc-800/50 opacity-75'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className={`flex items-center gap-2 text-xs font-bold ${social.color}`}>
                      {social.label}
                      {!value.trim() && (
                        <span className="rounded bg-zinc-700 px-1.5 py-0.5 text-[9px] text-zinc-400">
                          EMPTY
                        </span>
                      )}
                      {value.trim() && !isVisible && (
                        <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[9px] text-red-300">
                          HIDDEN
                        </span>
                      )}
                      {willShow && (
                        <span className="rounded bg-green-500/20 px-1.5 py-0.5 text-[9px] text-green-300">
                          VISIBLE
                        </span>
                      )}
                    </label>
                    <VisibilityToggle
                      visible={isVisible}
                      onToggle={() =>
                        setForm((p) => ({
                          ...p,
                          socials_visible: {
                            ...p.socials_visible,
                            [social.key]: !(p.socials_visible[social.key] !== false),
                          },
                        }))
                      }
                      label={social.label}
                    />
                  </div>
                  <input
                    value={value}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        socials: { ...p.socials, [social.key]: e.target.value },
                      }))
                    }
                    className={inputCls}
                    placeholder={social.placeholder}
                    inputMode="url"
                  />
                </div>
              )
            })}
          </div>

          {/* CUSTOM CTA BUTTONS */}
          <div className="border-t border-zinc-800/80 pt-4">
            <CustomLinksEditor
              accentBorder
              value={form.custom_links}
              onChange={(next) => setForm((p) => ({ ...p, custom_links: next }))}
            />
          </div>

          {/* QUICK ACTIONS & CONTACT */}
          <div className="space-y-3 border-t border-zinc-800/80 pt-4">
            <p className={`${sectionTitle} flex items-center gap-2`}>
              <i className="fa-solid fa-bolt" aria-hidden="true" />
              Quick Actions &amp; Contact Info
            </p>
            <p className="text-[11px] text-zinc-500">
              Hiding Phone or Email hides only the written Contact card text while keeping the Call,
              Text, and Email Quick Action buttons working for visitors.
            </p>
            <Field
              label="Phone"
              visible={form.show_phone}
              onToggle={() => setForm((p) => ({ ...p, show_phone: !p.show_phone }))}
            >
              <input
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className={inputCls}
                placeholder="+63 9XX XXX XXXX"
                inputMode="tel"
              />
            </Field>
            <Field
              label="Email"
              visible={form.show_email}
              onToggle={() => setForm((p) => ({ ...p, show_email: !p.show_email }))}
            >
              <input
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className={inputCls}
                placeholder="you@email.com"
                inputMode="email"
              />
            </Field>
            <Field
              label="Address"
              visible={form.show_address}
              onToggle={() => setForm((p) => ({ ...p, show_address: !p.show_address }))}
            >
              <input
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                className={inputCls}
                placeholder="City, Country"
              />
            </Field>
            <Field
              label="Google Maps Link"
              visible={form.socials_visible.google_maps !== false}
              onToggle={() =>
                setForm((p) => ({
                  ...p,
                  socials_visible: {
                    ...p.socials_visible,
                    google_maps: !(p.socials_visible.google_maps !== false),
                  },
                }))
              }
            >
              <input
                value={form.mapsLink}
                onChange={(e) => setForm((p) => ({ ...p, mapsLink: e.target.value }))}
                className={inputCls}
                placeholder="https://maps.app.goo.gl/..."
                inputMode="url"
              />
            </Field>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-300">
                  <i className="fa-solid fa-qrcode text-[#D4AF37]" aria-hidden="true" />
                  My QR Pass
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-500">
                  Show the frosted My QR button in Quick Actions to open the scan modal.
                </p>
              </div>
              <VisibilityToggle
                visible={form.socials_visible.my_qr !== false}
                onToggle={() =>
                  setForm((p) => ({
                    ...p,
                    socials_visible: {
                      ...p.socials_visible,
                      my_qr: !(p.socials_visible.my_qr !== false),
                    },
                  }))
                }
                label="My QR Pass"
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-300">
                  <i className="fa-solid fa-handshake text-[#D4AF37]" aria-hidden="true" />
                  Exchange Contact
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-500">
                  Show the two-way Exchange Contact lead capture button in Quick Actions.
                </p>
              </div>
              <VisibilityToggle
                visible={form.show_exchange_contact}
                onToggle={() =>
                  setForm((p) => ({ ...p, show_exchange_contact: !p.show_exchange_contact }))
                }
                label="Exchange Contact"
              />
            </div>
          </div>

          {/* PAYMENT QR CODES */}
          <div className="space-y-3 border-t border-zinc-800/80 pt-4">
            <p className={`${sectionTitle} flex items-center gap-2`}>
              <i className="fa-solid fa-qrcode" aria-hidden="true" />
              Payment QR Codes
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    kind: 'gcash' as const,
                    label: 'GCash QR',
                    url: form.gcash_qr_url,
                    ref: gcashInputRef,
                    key: 'gcash_qr_url' as const,
                  },
                  {
                    kind: 'maya' as const,
                    label: 'Maya QR',
                    url: form.maya_qr_url,
                    ref: mayaInputRef,
                    key: 'maya_qr_url' as const,
                  },
                ] as const
              ).map((qr) => (
                <div key={qr.kind} className="space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-gray-400 font-bold">
                    <EWalletLogo brand={qr.kind} size={16} />
                    {qr.label}
                  </p>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragOver(qr.kind)
                    }}
                    onDragLeave={() => setDragOver(null)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDragOver(null)
                      void handleQrUpload(e.dataTransfer.files, qr.kind)
                    }}
                    onClick={() => qr.ref.current?.click()}
                    className={`group relative w-full rounded-[12px] border border-dashed p-4 cursor-pointer text-center transition-all ${
                      dragOver === qr.kind
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                        : 'border-[#3a3a3c] bg-[#1A1A1C] hover:border-[#555]'
                    }`}
                  >
                    <input
                      ref={qr.ref}
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        void handleQrUpload(e.target.files, qr.kind)
                        e.target.value = ''
                      }}
                    />
                    {qr.url ? (
                      <div className="flex items-center gap-3">
                        <NextImage
                          src={qr.url}
                          alt={qr.label}
                          width={48}
                          height={48}
                          className="w-12 h-12 rounded-[8px] object-contain bg-white p-1 shrink-0"
                          unoptimized={!isOptimizableImageSrc(qr.url)}
                        />
                        <div className="flex-1 min-w-0 text-left">
                          <p className="text-[12px] font-semibold text-white truncate">
                            {uploading === qr.kind ? 'Uploading...' : 'QR uploaded'}
                          </p>
                          <p className="text-[10px] text-[#D4AF37] mt-0.5">
                            Click or drag to replace
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setForm((p) => ({ ...p, [qr.key]: '' }))
                          }}
                          className="text-[11px] text-red-300 hover:text-red-200 px-2 py-1 rounded-md bg-red-500/10 border border-red-500/25 shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center">
                        <div className="w-8 h-8 rounded-full bg-[#2A2A2A] flex items-center justify-center mb-2">
                          <i className="fa-solid fa-qrcode text-gray-400 text-[12px]" aria-hidden="true" />
                        </div>
                        <p className="text-[13px] font-semibold text-white">
                          {uploading === qr.kind ? 'Uploading...' : `Drop ${qr.label} here`}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ADMIN-ONLY 5-STAR REVIEWS VISIBILITY */}
          <div className="rounded-xl border border-[#D4AF37]/30 bg-zinc-950/60 px-3 py-2.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#E8C766]">
                  <i className="fa-solid fa-star text-[11px]" aria-hidden="true" />
                  5-Star Reviews Section
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-400">
                  Admin-only control — clients cannot enable, hide, or edit reviews in /dashboard.
                </p>
              </div>
              <VisibilityToggle
                visible={form.show_reviews}
                onToggle={() => setForm((p) => ({ ...p, show_reviews: !p.show_reviews }))}
                label="5-Star Reviews"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-zinc-800/80 pt-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-200">
                  Review Comments (Stars Always Stay Visible)
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-400">
                  Hide all written comments on /{profile.username} while keeping the star rating &amp; count visible.
                </p>
              </div>
              <VisibilityToggle
                visible={form.show_review_comments}
                onToggle={() =>
                  setForm((p) => ({ ...p, show_review_comments: !p.show_review_comments }))
                }
                label="Review Comments"
              />
            </div>
          </div>

          {/* VIEWS COUNTER */}
          <div className="rounded-xl border border-[#1E1E20] bg-[#141416] px-3 py-2.5">
            <Field
              label="Views Counter"
              visible={form.show_views}
              onToggle={() => setForm((p) => ({ ...p, show_views: !p.show_views }))}
              hint={`${form.views} ${form.views === 1 ? 'view' : 'views'} in the public footer.`}
            >
              <button
                type="button"
                onClick={() => void handleResetViews()}
                disabled={resettingViews}
                title="Reset view count to 0"
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-zinc-300 transition hover:border-[#D4AF37]/40 hover:text-[#D4AF37] disabled:opacity-50"
              >
                <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                {resettingViews ? 'Resetting' : 'Reset Views'}
              </button>
            </Field>
          </div>
        </div>

        {/* Sticky footer */}
        <div className="pt-4 border-t border-[#1E1E20] shrink-0">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || !!uploading}
              className="h-[44px] bg-[#1E1E20] border border-[#2A2A2A] rounded-[12px] text-white text-sm disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !!uploading}
              className="h-[44px] bg-[#E8C766] hover:bg-[#D4AF37] text-black rounded-[12px] font-bold text-sm disabled:opacity-50"
            >
              {saving ? 'Saving...' : uploading ? 'Uploading...' : 'Save Changes'}
            </button>
          </div>
          <p className="text-[10px] text-gray-500 mt-3 text-center">
            Saves every field directly to this client&apos;s Supabase profile via Admin.
          </p>
        </div>
      </div>
    </div>
  )
}
