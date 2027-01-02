'use client'

import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { FieldTutorialModal, type TutorialTopic } from './FieldTutorialModal'
import { EWalletLogo } from '@/components/EWalletLogo'
import NextImage from 'next/image'
import { isOptimizableImageSrc } from '@/lib/image-utils'
import { createClient } from '../../lib/supabase-browser'
import { resetMyViewsAction } from '@/app/actions'
import {
  SOCIALS_CONFIG,
  THEMES,
  isValidSpotifyUrl,
  isValidYouTubeUrl,
  resolveProfileTheme,
} from '../../lib/profile-config'
import { Field, InfoIconButton, VisibilityToggle, inputCls, labelCls } from './FormControls'
import { StatusPillEditor } from './StatusPillEditor'
import { CustomLinksEditor } from './CustomLinksEditor'

const BUCKET = 'profile-images'
const MAX_INPUT_BYTES = 20 * 1024 * 1024

type UploadKind = 'hero' | 'gallery' | 'gcash' | 'maya'
type EditorTab = 'all' | 'profile' | 'media' | 'links' | 'contact'

const EDITOR_TABS: { id: EditorTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'profile', label: 'Profile' },
  { id: 'media', label: 'Media' },
  { id: 'links', label: 'Links' },
  { id: 'contact', label: 'Contact' },
]

const PRIMARY_SOCIAL_KEYS = new Set(['facebook', 'instagram', 'tiktok', 'messenger'])

const bentoCardCls =
  'rounded-2xl border border-white/[0.08] bg-[#121214]/85 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] p-4 sm:p-5 space-y-4'

const bentoInsetListCls =
  'rounded-xl border border-white/[0.07] bg-white/[0.025] divide-y divide-white/[0.06]'

const UPLOAD_OPTS: Record<UploadKind, { maxWidth: number; quality: number }> = {
  hero: { maxWidth: 1000, quality: 0.8 },
  gallery: { maxWidth: 800, quality: 0.7 },
  gcash: { maxWidth: 1000, quality: 0.92 },
  maya: { maxWidth: 1000, quality: 0.92 },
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

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">{children}</p>
  )
}

export type UnifiedEditFormProps = {
  profile: any
  setProfile: Dispatch<SetStateAction<any>>
  onSave: () => void | Promise<void>
  saving: boolean
  isAdminAccount: boolean
  showDemoCode: boolean
  demoCode: string
  setDemoCode: (value: string) => void
  showToast: (message: string) => void
  /** Hide the form's own "Edit Profile" header (used inside the edit drawer). */
  embedded?: boolean
  /** Make the username read-only (printed cards keep their link). */
  lockUsername?: boolean
}

export default function UnifiedEditForm({
  profile,
  setProfile,
  onSave,
  saving,
  isAdminAccount,
  showDemoCode,
  demoCode,
  setDemoCode,
  showToast,
  embedded = false,
  lockUsername = false,
}: UnifiedEditFormProps) {
  const supabase = createClient()

  const heroInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const gcashInputRef = useRef<HTMLInputElement>(null)
  const mayaInputRef = useRef<HTMLInputElement>(null)

  const [activeTab, setActiveTab] = useState<EditorTab>('all')
  const [showMoreSocials, setShowMoreSocials] = useState(false)

  const [heroUploading, setHeroUploading] = useState(false)
  const [galleryUploading, setGalleryUploading] = useState(false)
  const [gcashUploading, setGcashUploading] = useState(false)
  const [mayaUploading, setMayaUploading] = useState(false)
  const [resettingViews, setResettingViews] = useState(false)

  const [dragOverHero, setDragOverHero] = useState(false)
  const [dragOverGallery, setDragOverGallery] = useState(false)
  const [dragOverGcash, setDragOverGcash] = useState(false)
  const [dragOverMaya, setDragOverMaya] = useState(false)
  const [activeTutorial, setActiveTutorial] = useState<TutorialTopic | null>(null)

  const socials = profile.socials || {}
  const socialsVisible = profile.socials_visible || {}

  const activeSocialCount = SOCIALS_CONFIG.filter(
    (s) => socialsVisible[s.key] !== false && socials[s.key]?.trim()
  ).length

  const visibleSocialConfigs = SOCIALS_CONFIG.filter(
    (s) => PRIMARY_SOCIAL_KEYS.has(s.key) || Boolean(socials[s.key]?.trim())
  )
  const extraSocialConfigs = SOCIALS_CONFIG.filter(
    (s) => !PRIMARY_SOCIAL_KEYS.has(s.key) && !socials[s.key]?.trim()
  )
  const displayedSocialConfigs = showMoreSocials
    ? [...visibleSocialConfigs, ...extraSocialConfigs]
    : visibleSocialConfigs

  const uploading = heroUploading || galleryUploading || gcashUploading || mayaUploading
  const showSection = (section: Exclude<EditorTab, 'all'>) =>
    activeTab === 'all' || activeTab === section

  const patch = (values: Record<string, any>) => {
    setProfile((previous: any) => ({ ...previous, ...values }))
  }

  const toggleVisibility = (key: string) => {
    setProfile((previous: any) => {
      const isCurrentlyVisible = previous.socials_visible?.[key] !== false
      return {
        ...previous,
        socials_visible: { ...previous.socials_visible, [key]: !isCurrentlyVisible },
      }
    })
  }

  const toggleProfileFlag = (key: string) => {
    setProfile((previous: any) => {
      const isCurrentlyVisible = previous[key] !== false
      return { ...previous, [key]: !isCurrentlyVisible }
    })
  }

  const handleResetViews = async () => {
    if (resettingViews) return
    const profileId = String(profile.id || '').trim()
    if (!profileId) {
      showToast('Save your profile before resetting views.')
      return
    }
    if (!window.confirm('Are you sure you want to reset your views to 0?')) return

    setResettingViews(true)
    try {
      const result = await resetMyViewsAction(profileId)
      if (!result.ok) {
        showToast(result.error)
        return
      }
      patch({ views: 0 })
      showToast('Views reset to 0.')
    } catch {
      showToast('Could not reset views. Please try again.')
    } finally {
      setResettingViews(false)
    }
  }

  const uploadToSupabase = async (file: File, kind: UploadKind): Promise<string | null> => {
    const username = String(profile.username || '').toLowerCase().replace(/[^a-z0-9_-]/g, '')
    if (!username) {
      showToast('Type a username first — photos are stored under it.')
      return null
    }
    if (file.size > MAX_INPUT_BYTES) {
      showToast(`${file.name} is too large (max ${MAX_INPUT_BYTES / 1024 / 1024} MB).`)
      return null
    }
    try {
      const { maxWidth, quality } = UPLOAD_OPTS[kind]
      const compressed = await compressImage(file, maxWidth, quality)
      const safeName =
        file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40) || 'photo'
      const stamp = Date.now()
      const isQR = kind === 'gcash' || kind === 'maya'
      const path =
        kind === 'hero'
          ? `${username}/avatar/${stamp}-avatar.webp`
          : kind === 'gallery'
            ? `${username}/gallery/${stamp}-${safeName}.webp`
            : `${username}/payment/${kind}-qr.webp`

      const { error } = await supabase.storage.from(BUCKET).upload(path, compressed, {
        cacheControl: '3600',
        upsert: isQR,
        contentType: 'image/webp',
      })
      if (error) throw error
      const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
      return isQR ? `${url}?v=${stamp}` : url
    } catch (error) {
      showToast(
        'Upload failed: ' +
          ((error as Error)?.message || 'unknown error') +
          ' — make sure the profile-images bucket exists.'
      )
      return null
    }
  }

  const handleHeroFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!file.type.startsWith('image/')) return
    setHeroUploading(true)
    const url = await uploadToSupabase(file, 'hero')
    setHeroUploading(false)
    if (url) patch({ hero_image: url })
  }

  const handleGalleryFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const newItems: any[] = []
    setGalleryUploading(true)
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      if (!file.type.startsWith('image/')) continue
      const url = await uploadToSupabase(file, 'gallery')
      if (url) newItems.push({ src: url, alt: 'Gallery photo', views: 0 })
    }
    setGalleryUploading(false)
    if (newItems.length > 0) {
      setProfile((previous: any) => ({
        ...previous,
        gallery: [...(previous.gallery || []), ...newItems],
      }))
    }
  }

  const handleGcashFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!file.type.startsWith('image/')) return
    setGcashUploading(true)
    const url = await uploadToSupabase(file, 'gcash')
    setGcashUploading(false)
    if (url) patch({ gcash_qr_url: url })
  }

  const handleMayaFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!file.type.startsWith('image/')) return
    setMayaUploading(true)
    const url = await uploadToSupabase(file, 'maya')
    setMayaUploading(false)
    if (url) patch({ maya_qr_url: url })
  }

  const removeGalleryItem = (index: number) => {
    setProfile((previous: any) => ({
      ...previous,
      gallery: (previous.gallery || []).filter((_: any, i: number) => i !== index),
    }))
  }

  const gallery = profile.gallery || []
  const activeTheme = resolveProfileTheme(profile)
  const mapsVisible = socialsVisible.google_maps !== false

  return (
    <div className="space-y-4">
      {/* HEADER */}
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3 pr-12 sm:pr-0">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-500">
              Card Studio
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-white">Edit Profile</h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#D4AF37]">
              <i className="fa-solid fa-briefcase" aria-hidden="true" />
              Professional
            </span>
            <button
              type="button"
              onClick={() => void onSave()}
              disabled={saving || uploading}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#050505] shadow-sm transition hover:bg-[#E8C766] active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* APPLE SEGMENTED CONTROL */}
      <div
        role="tablist"
        aria-label="Profile editor sections"
        className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5 backdrop-blur-md [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {EDITOR_TABS.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                isActive
                  ? 'bg-white/[0.13] text-white shadow-sm ring-1 ring-white/15'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* PROFILE TAB / SECTIONS */}
      {showSection('profile') && (
        <>
          {/* IDENTITY & PROFILE PHOTO */}
          <div className={bentoCardCls}>
            <SectionTitle>Identity &amp; Photo</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="tapvinci-username-input"
                    className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400"
                  >
                    Username
                  </label>
                  <InfoIconButton onClick={() => setActiveTutorial('username')} label="Username" />
                </div>
                <input
                  id="tapvinci-username-input"
                  value={profile.username || ''}
                  onChange={(event) => patch({ username: event.target.value.toLowerCase() })}
                  className={`${inputCls} ${lockUsername ? 'cursor-not-allowed opacity-60' : ''}`}
                  placeholder="your-name"
                  autoComplete="username"
                  readOnly={lockUsername}
                  aria-readonly={lockUsername}
                />
                {lockUsername && (
                  <span className="mt-1 block text-[10px] text-zinc-500">
                    Your card link uses this username, so it can&apos;t be changed here.
                  </span>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="tapvinci-name-input"
                    className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400"
                  >
                    Name
                  </label>
                  <InfoIconButton onClick={() => setActiveTutorial('name')} label="Name" />
                </div>
                <input
                  id="tapvinci-name-input"
                  value={profile.name || ''}
                  onChange={(event) => patch({ name: event.target.value })}
                  className={inputCls}
                  placeholder="Your full name"
                  autoComplete="name"
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-white/[0.06] pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                  Profile Photo
                </span>
                <InfoIconButton
                  onClick={() => setActiveTutorial('profile_photo')}
                  label="Profile Photo"
                />
              </div>
              <div
                onDragOver={(event) => {
                  event.preventDefault()
                  setDragOverHero(true)
                }}
                onDragLeave={() => setDragOverHero(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragOverHero(false)
                  handleHeroFiles(event.dataTransfer.files)
                }}
                onClick={() => heroInputRef.current?.click()}
                className={`relative w-full cursor-pointer rounded-xl border border-dashed p-3.5 transition-all ${
                  dragOverHero
                    ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                    : 'border-white/15 bg-white/[0.025] hover:border-[#D4AF37]/50 hover:bg-white/[0.04]'
                }`}
              >
                <input
                  ref={heroInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => handleHeroFiles(event.target.files)}
                />
                {profile.hero_image ? (
                  <div className="flex items-center gap-3">
                    <NextImage
                      src={profile.hero_image}
                      alt="Hero preview"
                      width={56}
                      height={56}
                      className="h-14 w-14 rounded-xl object-cover ring-1 ring-white/10"
                      unoptimized={!isOptimizableImageSrc(profile.hero_image)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">
                        {heroUploading ? 'Uploading...' : 'Profile photo set'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#D4AF37]">
                        Click or drag to replace photo
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 py-1">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-lg">
                      📸
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        {heroUploading ? 'Uploading...' : 'Upload or drop profile photo'}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Shown as the hero image at the top of your card
                      </p>
                    </div>
                  </div>
                )}
                {heroUploading && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/55 backdrop-blur-sm">
                    <div className="text-xs font-semibold text-[#D4AF37]">Uploading...</div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* THEMES */}
          <div className={bentoCardCls}>
            <div className="flex items-center justify-between gap-2">
              <SectionTitle>Themes</SectionTitle>
              <InfoIconButton onClick={() => setActiveTutorial('themes')} label="Themes" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {THEMES.map((theme) => {
                const isSelected = activeTheme.id === theme.id
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => patch({ accent_color: theme.hex, theme: theme.id })}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? 'bg-white/[0.06]'
                        : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.04]'
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: theme.secondary,
                            boxShadow: `0 0 0 1px ${theme.secondary}40, 0 8px 20px -10px ${theme.glow}70`,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative flex-shrink-0">
                        <div
                          className="h-5 w-5 rounded-full border border-white/20"
                          style={{ background: theme.gradient }}
                        />
                        <span
                          className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-zinc-950"
                          style={{ background: theme.secondary }}
                          aria-hidden="true"
                        />
                      </div>
                      <span className="truncate text-xs font-bold text-white">{theme.name}</span>
                    </div>
                    <p className="mt-1.5 truncate text-[10px] text-zinc-400">{theme.desc}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* HERO & STORY */}
          <div className={bentoCardCls}>
            <SectionTitle>Hero &amp; Story</SectionTitle>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="tapvinci-title-input"
                  className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400"
                >
                  Title
                </label>
                <InfoIconButton onClick={() => setActiveTutorial('title')} label="Title" />
              </div>
              <input
                id="tapvinci-title-input"
                value={profile.title || ''}
                onChange={(event) => patch({ title: event.target.value })}
                className={inputCls}
                placeholder="WEB DEVELOPER | TAPVINCI FOUNDER..."
              />
            </div>

            <Field
              label="Bio"
              visible={profile.show_bio !== false}
              onToggle={() => toggleProfileFlag('show_bio')}
              onInfo={() => setActiveTutorial('bio')}
              hint="Shown under your title."
            >
              <textarea
                value={profile.bio || ''}
                onChange={(event) => patch({ bio: event.target.value })}
                rows={3}
                className={inputCls}
                placeholder="A simple tap. A smarter introduction..."
              />
            </Field>

            <Field
              label="About Me"
              visible={profile.show_about !== false}
              onToggle={() => toggleProfileFlag('show_about')}
              onInfo={() => setActiveTutorial('about')}
              hint="Shown as its own section below Let's Connect."
            >
              <textarea
                value={profile.about || ''}
                onChange={(event) => patch({ about: event.target.value })}
                rows={4}
                className={inputCls}
                placeholder="Hi, I'm Shua, owner of TapVinci..."
              />
            </Field>

            <div className={bentoInsetListCls}>
              <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-200">
                    Stats (Taps + Streak)
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-zinc-500">
                    The tap counter and daily streak pills under your name.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <InfoIconButton
                    onClick={() => setActiveTutorial('stats')}
                    label="Stats (Taps + Streak)"
                  />
                  <VisibilityToggle
                    visible={profile.show_stats !== false}
                    onToggle={() => toggleProfileFlag('show_stats')}
                    label="Stats"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-200">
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
                  <p className="mt-0.5 text-[10.5px] text-zinc-500">
                    Show the blue verified checkmark badge next to your name.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <InfoIconButton
                    onClick={() => setActiveTutorial('verified')}
                    label="Verified Blue Check"
                  />
                  <VisibilityToggle
                    visible={profile.show_verified_badge !== false}
                    onToggle={() => toggleProfileFlag('show_verified_badge')}
                    label="Verified Blue Check"
                  />
                </div>
              </div>
            </div>

            <StatusPillEditor
              statusText={String(profile.status_text || '')}
              statusTone={profile.status_tone}
              showStatus={profile.show_status !== false}
              onChangeText={(nextText) => patch({ status_text: nextText })}
              onChangeTone={(nextTone) => patch({ status_tone: nextTone })}
              onToggleShow={() => toggleProfileFlag('show_status')}
              onInfo={() => setActiveTutorial('live_status')}
            />
          </div>

          {/* EDUCATION */}
          <div className={bentoCardCls}>
            <div>
              <SectionTitle>
                <span className="inline-flex items-center gap-2">
                  <i className="fa-solid fa-graduation-cap" aria-hidden="true" />
                  Education
                </span>
              </SectionTitle>
              <p className="mt-1 text-[11px] text-zinc-500">
                Optional details for students, grads, and educators. Toggle switches to control what is public.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="School"
                visible={profile.show_school !== false}
                onToggle={() => toggleProfileFlag('show_school')}
                onInfo={() => setActiveTutorial('school')}
              >
                <input
                  value={profile.school || ''}
                  onChange={(event) => patch({ school: event.target.value })}
                  className={inputCls}
                  placeholder="Your school"
                />
              </Field>
              <Field
                label="Year Level"
                visible={profile.show_year_level !== false}
                onToggle={() => toggleProfileFlag('show_year_level')}
                onInfo={() => setActiveTutorial('year_level')}
              >
                <input
                  value={profile.year_level || ''}
                  onChange={(event) => patch({ year_level: event.target.value })}
                  className={inputCls}
                  placeholder="e.g. 2nd Year"
                />
              </Field>
            </div>

            <Field
              label="Course"
              visible={profile.show_course !== false}
              onToggle={() => toggleProfileFlag('show_course')}
              onInfo={() => setActiveTutorial('course')}
            >
              <input
                value={profile.course || ''}
                onChange={(event) => patch({ course: event.target.value })}
                className={inputCls}
                placeholder="e.g. BS Computer Science"
              />
            </Field>
          </div>
        </>
      )}

      {/* MEDIA TAB / SECTIONS */}
      {showSection('media') && (
        <>
          {/* NOW PLAYING / MUSIC */}
          <div className={bentoCardCls}>
            <div>
              <SectionTitle>
                <span className="inline-flex items-center gap-2">
                  <i className="fa-solid fa-music" aria-hidden="true" />
                  Now Playing / Music
                </span>
              </SectionTitle>
              <p className="mt-1 text-[11px] text-zinc-500">
                Add a Spotify track or YouTube song to play directly on your card.
              </p>
            </div>

            <Field
              label="Spotify Link"
              visible={profile.show_spotify !== false}
              onToggle={() => toggleProfileFlag('show_spotify')}
              onInfo={() => setActiveTutorial('spotify')}
              hint="Paste a track, album, or playlist link. It appears on your public card."
            >
              <input
                value={profile.spotify_url || ''}
                onChange={(event) => patch({ spotify_url: event.target.value })}
                className={inputCls}
                placeholder="https://open.spotify.com/track/..."
                inputMode="url"
              />
              {profile.spotify_url && !isValidSpotifyUrl(profile.spotify_url) && (
                <p className="mt-1 text-[10px] text-red-400">
                  That doesn&apos;t look like a Spotify link yet.
                </p>
              )}
            </Field>

            <Field
              label="YouTube Link (Full Song)"
              visible={profile.show_youtube !== false}
              onToggle={() => toggleProfileFlag('show_youtube')}
              onInfo={() => setActiveTutorial('youtube')}
              hint="Paste a YouTube song link for full-track playback. Spotify shows first, YouTube second."
            >
              <input
                value={profile.youtube_url || ''}
                onChange={(event) => patch({ youtube_url: event.target.value })}
                className={inputCls}
                placeholder="https://www.youtube.com/watch?v=..."
                inputMode="url"
              />
              {profile.youtube_url && !isValidYouTubeUrl(profile.youtube_url) && (
                <p className="mt-1 text-[10px] text-red-400">
                  That doesn&apos;t look like a YouTube video or music link yet.
                </p>
              )}
            </Field>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-200">
                  Floating Play Button
                </p>
                <p className="mt-0.5 text-[10.5px] text-zinc-500">
                  Show the draggable floating Spotify / YouTube button on your public card.
                </p>
              </div>
              <VisibilityToggle
                visible={socialsVisible.floating_music !== false}
                onToggle={() => toggleVisibility('floating_music')}
                label="Floating Play Button"
              />
            </div>
          </div>

          {/* GALLERY */}
          <div className={bentoCardCls}>
            <div className="flex items-center justify-between gap-2">
              <SectionTitle>Gallery</SectionTitle>
              <InfoIconButton onClick={() => setActiveTutorial('gallery')} label="Gallery" />
            </div>

            <div
              onDragOver={(event) => {
                event.preventDefault()
                setDragOverGallery(true)
              }}
              onDragLeave={() => setDragOverGallery(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDragOverGallery(false)
                handleGalleryFiles(event.dataTransfer.files)
              }}
              onClick={() => galleryInputRef.current?.click()}
              className={`w-full cursor-pointer rounded-xl border border-dashed p-4 transition-all ${
                dragOverGallery
                  ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                  : 'border-white/15 bg-white/[0.025] hover:border-[#D4AF37]/50 hover:bg-white/[0.04]'
              }`}
            >
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => handleGalleryFiles(event.target.files)}
              />
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-lg">
                  🖼
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">
                    {galleryUploading ? 'Uploading images...' : 'Upload or drop gallery photos'}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Multiple images allowed — click to browse
                  </p>
                </div>
              </div>
            </div>

            {gallery.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#D4AF37]">
                  ✓ {gallery.length} image(s) saved — visible in Live Preview
                </p>
                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-white/[0.02]">
                  {gallery.map((item: any, index: number) => (
                    <div
                      key={index}
                      className="flex items-center justify-between gap-3 px-3.5 py-2"
                    >
                      <span className="truncate text-[11px] text-zinc-300">
                        /gallery-{index + 1}.webp
                        {typeof item?.views === 'number' && item.views > 0
                          ? ` • ${item.views} views`
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeGalleryItem(index)}
                        className="text-[11px] font-semibold text-zinc-400 transition hover:text-red-400"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-200">
                  Photo Views
                </p>
                <p className="mt-0.5 text-[10.5px] text-zinc-500">
                  Show the view count pill on gallery photos while keeping total views saved.
                </p>
              </div>
              <VisibilityToggle
                visible={socialsVisible.gallery_views !== false}
                onToggle={() => toggleVisibility('gallery_views')}
                label="Photo Views"
              />
            </div>
          </div>
        </>
      )}

      {/* SOCIAL LINKS TAB / SECTION */}
      {showSection('links') && (
        <>
        <div className={bentoCardCls}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <SectionTitle>Social Links</SectionTitle>
              <div className="flex items-center gap-2">
                <InfoIconButton onClick={() => setActiveTutorial('socials')} label="Social Links" />
                <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                  {activeSocialCount} visible
                </span>
              </div>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Toggle switches to show or hide links on your card without losing URLs.
            </p>
          </div>

          <div className="space-y-2.5">
            {displayedSocialConfigs.map((social) => {
              const hasUrl = !!socials[social.key]?.trim()
              const isVisible = socialsVisible[social.key] !== false
              const willShow = hasUrl && isVisible
              return (
                <div
                  key={social.key}
                  className={`rounded-xl border p-3 transition-all ${
                    willShow
                      ? 'border-white/[0.12] bg-white/[0.04]'
                      : 'border-white/[0.06] bg-white/[0.02] opacity-85'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className={`flex items-center gap-2 text-xs font-bold ${social.color}`}>
                      <i className={`${social.icon} text-xs`} aria-hidden="true" />
                      <span>{social.label}</span>
                      {hasUrl && !isVisible && (
                        <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[9px] font-semibold text-red-300">
                          Hidden
                        </span>
                      )}
                      {willShow && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-300">
                          Live
                        </span>
                      )}
                    </label>
                    <VisibilityToggle
                      visible={isVisible}
                      onToggle={() => toggleVisibility(social.key)}
                      label={social.label}
                    />
                  </div>
                  <input
                    value={socials[social.key] || ''}
                    onChange={(event) =>
                      patch({ socials: { ...socials, [social.key]: event.target.value } })
                    }
                    className={inputCls}
                    placeholder={social.placeholder}
                  />
                </div>
              )
            })}
          </div>

          {extraSocialConfigs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMoreSocials((prev) => !prev)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] px-4 py-2.5 text-xs font-semibold text-zinc-300 transition hover:border-[#D4AF37]/40 hover:bg-white/[0.06] hover:text-white"
            >
              <i
                className={`fa-solid ${showMoreSocials ? 'fa-chevron-up' : 'fa-plus'} text-[10px] text-[#D4AF37]`}
                aria-hidden="true"
              />
              <span>
                {showMoreSocials
                  ? 'Hide extra platforms'
                  : `More platforms (${extraSocialConfigs.length})`}
              </span>
            </button>
          )}
        </div>

        <CustomLinksEditor
          value={profile.custom_links}
          onChange={(next) => patch({ custom_links: next })}
          onInfo={() => setActiveTutorial('custom_links')}
        />
        </>
      )}

      {/* CONTACT TAB / SECTIONS */}
      {showSection('contact') && (
        <>
          {/* QUICK ACTIONS & CONTACT */}
          <div className={bentoCardCls}>
            <div>
              <SectionTitle>Quick Actions &amp; Contact Info</SectionTitle>
              <p className="mt-1 text-[11px] text-zinc-500">
                Hiding Phone or Email hides the written text in the Contact card while keeping Call,
                Text, and Email Quick Action buttons active for visitors.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label="Phone"
                visible={profile.show_phone !== false}
                onToggle={() => toggleProfileFlag('show_phone')}
                onInfo={() => setActiveTutorial('phone')}
              >
                <input
                  value={profile.phone || ''}
                  onChange={(event) => patch({ phone: event.target.value })}
                  className={inputCls}
                  placeholder="+63 9XX XXX XXXX"
                  inputMode="tel"
                  autoComplete="tel"
                />
              </Field>

              <Field
                label="Email"
                visible={profile.show_email !== false}
                onToggle={() => toggleProfileFlag('show_email')}
                onInfo={() => setActiveTutorial('email')}
              >
                <input
                  value={profile.email || ''}
                  onChange={(event) => patch({ email: event.target.value })}
                  className={inputCls}
                  placeholder="you@email.com"
                  inputMode="email"
                  autoComplete="email"
                />
              </Field>
            </div>

            <Field
              label="Address"
              visible={profile.show_address !== false}
              onToggle={() => toggleProfileFlag('show_address')}
              onInfo={() => setActiveTutorial('address')}
            >
              <input
                value={profile.address || ''}
                onChange={(event) => patch({ address: event.target.value })}
                className={inputCls}
                placeholder="City, Country"
                autoComplete="street-address"
              />
            </Field>

            <Field
              label="Google Maps Link"
              visible={mapsVisible}
              onToggle={() => toggleVisibility('google_maps')}
              onInfo={() => setActiveTutorial('google_maps')}
              hint={
                mapsVisible
                  ? '✅ Google Maps button visible on your card.'
                  : '🙈 Google Maps hidden — the address is still saved.'
              }
            >
              <input
                value={profile.mapsLink || ''}
                onChange={(event) => patch({ mapsLink: event.target.value })}
                className={inputCls}
                placeholder="https://maps.app.goo.gl/..."
                inputMode="url"
              />
            </Field>

            <div className={bentoInsetListCls}>
              <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-200">
                    <i className="fa-solid fa-qrcode text-[#D4AF37]" aria-hidden="true" />
                    My QR Pass
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-zinc-500">
                    Show the My QR button in Quick Actions to pop open your scan card.
                  </p>
                </div>
                <VisibilityToggle
                  visible={socialsVisible.my_qr !== false}
                  onToggle={() => toggleVisibility('my_qr')}
                  label="My QR Pass"
                />
              </div>

              <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-200">
                    <i className="fa-solid fa-handshake text-[#D4AF37]" aria-hidden="true" />
                    Exchange Contact
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-zinc-500">
                    Let visitors send their contact details directly to your Dashboard.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <InfoIconButton
                    onClick={() => setActiveTutorial('exchange_contact')}
                    label="Exchange Contact"
                  />
                  <VisibilityToggle
                    visible={profile.show_exchange_contact !== false}
                    onToggle={() => toggleProfileFlag('show_exchange_contact')}
                    label="Exchange Contact"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* PAYMENT QR CODES */}
          <div className={bentoCardCls}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <SectionTitle>
                  <span className="inline-flex items-center gap-2">
                    <i className="fa-solid fa-qrcode" aria-hidden="true" />
                    Payment QR Codes
                  </span>
                </SectionTitle>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Upload your GCash or Maya QR so your customers can pay you anytime.
                </p>
              </div>
              <InfoIconButton
                onClick={() => setActiveTutorial('payment_qr')}
                label="Payment QR Codes"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* GCASH */}
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-widest text-zinc-300">
                  <EWalletLogo brand="gcash" size={16} />
                  GCash QR
                </p>
                <div
                  onDragOver={(event) => {
                    event.preventDefault()
                    setDragOverGcash(true)
                  }}
                  onDragLeave={() => setDragOverGcash(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    setDragOverGcash(false)
                    handleGcashFiles(event.dataTransfer.files)
                  }}
                  onClick={() => gcashInputRef.current?.click()}
                  className={`group flex w-full cursor-pointer items-center gap-3 rounded-xl border border-dashed p-3.5 transition-all ${
                    dragOverGcash
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                      : 'border-white/15 bg-white/[0.025] hover:border-[#D4AF37]/50 hover:bg-white/[0.04]'
                  }`}
                >
                  <input
                    ref={gcashInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden"
                    onChange={(event) => handleGcashFiles(event.target.files)}
                  />
                  {profile.gcash_qr_url ? (
                    <div className="relative shrink-0">
                      <NextImage
                        src={profile.gcash_qr_url}
                        alt="GCash"
                        width={44}
                        height={44}
                        className="h-11 w-11 rounded-lg bg-white object-contain p-1"
                        unoptimized={!isOptimizableImageSrc(profile.gcash_qr_url)}
                      />
                    </div>
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                      <i className="fa-solid fa-qrcode text-xs text-zinc-400" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">
                      {gcashUploading
                        ? 'Uploading...'
                        : profile.gcash_qr_url
                          ? 'GCash QR uploaded'
                          : 'Drop or pick GCash QR'}
                    </p>
                    <p className="text-[10.5px] text-zinc-400">
                      {profile.gcash_qr_url ? 'Click to replace' : 'PNG, JPG or WebP'}
                    </p>
                  </div>
                </div>
              </div>

              {/* MAYA */}
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-widest text-zinc-300">
                  <EWalletLogo brand="maya" size={16} />
                  Maya QR
                </p>
                <div
                  onDragOver={(event) => {
                    event.preventDefault()
                    setDragOverMaya(true)
                  }}
                  onDragLeave={() => setDragOverMaya(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    setDragOverMaya(false)
                    handleMayaFiles(event.dataTransfer.files)
                  }}
                  onClick={() => mayaInputRef.current?.click()}
                  className={`group flex w-full cursor-pointer items-center gap-3 rounded-xl border border-dashed p-3.5 transition-all ${
                    dragOverMaya
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                      : 'border-white/15 bg-white/[0.025] hover:border-[#D4AF37]/50 hover:bg-white/[0.04]'
                  }`}
                >
                  <input
                    ref={mayaInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden"
                    onChange={(event) => handleMayaFiles(event.target.files)}
                  />
                  {profile.maya_qr_url ? (
                    <div className="relative shrink-0">
                      <NextImage
                        src={profile.maya_qr_url}
                        alt="Maya"
                        width={44}
                        height={44}
                        className="h-11 w-11 rounded-lg bg-white object-contain p-1"
                        unoptimized={!isOptimizableImageSrc(profile.maya_qr_url)}
                      />
                    </div>
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                      <i className="fa-solid fa-qrcode text-xs text-zinc-400" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">
                      {mayaUploading
                        ? 'Uploading...'
                        : profile.maya_qr_url
                          ? 'Maya QR uploaded'
                          : 'Drop or pick Maya QR'}
                    </p>
                    <p className="text-[10.5px] text-zinc-400">
                      {profile.maya_qr_url ? 'Click to replace' : 'PNG, JPG or WebP'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* HIDDEN DEMO CODE */}
          {showDemoCode && (
            <div className={bentoCardCls}>
              <label className="block">
                <span className={labelCls}>🔒 Admin only: demo secret code</span>
                <input
                  value={demoCode}
                  onChange={(event) => setDemoCode(event.target.value)}
                  className={inputCls}
                  placeholder="Type the secret code to create a demo"
                />
              </label>
              <p className="text-[10px] text-zinc-500">This field is hidden from public users.</p>
            </div>
          )}

          {/* VIEWS COUNTER */}
          <div className={bentoCardCls}>
            <Field
              label="Views Counter"
              visible={profile.show_views !== false}
              onToggle={() => toggleProfileFlag('show_views')}
              onInfo={() => setActiveTutorial('views')}
              hint={`${profile.views || 0} ${
                profile.views === 1 ? 'view' : 'views'
              } in your public footer.`}
            >
              <button
                type="button"
                onClick={() => void handleResetViews()}
                disabled={resettingViews}
                title="Reset view count to 0"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300 transition hover:border-[#D4AF37]/40 hover:text-[#D4AF37] disabled:opacity-50"
              >
                <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                {resettingViews ? 'Resetting' : 'Reset Views'}
              </button>
            </Field>
          </div>
        </>
      )}

      {/* REFINED BOTTOM SAVE BAR */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/[0.09] bg-white/[0.04] p-3 backdrop-blur-md">
        <span className="truncate text-[11px] font-medium text-zinc-400">
          {uploading
            ? 'Uploading media...'
            : isAdminAccount
              ? 'Admin mode • Live preview synced'
              : 'Changes sync with Live Preview'}
        </span>
        <button
          type="button"
          onClick={() => void onSave()}
          disabled={saving || uploading}
          className="w-full sm:w-auto shrink-0 rounded-xl bg-[#D4AF37] px-5 py-2.5 text-xs font-extrabold uppercase tracking-[0.12em] text-[#050505] shadow-[0_6px_20px_rgba(212,175,55,0.3)] transition hover:bg-[#E8C766] active:scale-[0.98] disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </div>

      {/* FIELD TUTORIAL POPUP */}
      <FieldTutorialModal
        topic={activeTutorial}
        onClose={() => setActiveTutorial(null)}
      />
    </div>
  )
}
