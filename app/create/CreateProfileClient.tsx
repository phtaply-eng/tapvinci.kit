'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import TaplyTemplate from '../../components/TaplyTemplate'
import UnifiedEditForm from '../../components/dashboard/UnifiedEditForm'
import HamburgerMenu from '@/components/HamburgerMenu'
import PaymentModal, { type PaymentSubmission, type PlanTier } from '../../components/PaymentModal'
import { createClient } from '@/lib/supabase-browser'
import { DEFAULT_SOCIALS, DEFAULT_VISIBLE, THEMES } from '../../lib/profile-config'
import {
  clearGuestDrafts,
  dataUrlToFile,
  fileToCompressedDataUrl,
  loadGuestPaymentDraft,
  loadGuestProfileDraft,
  saveGuestPaymentDraft,
  saveGuestProfileDraft,
  type GuestPaymentDraft,
} from '@/lib/guest-draft'
import { submitCompleteProfileOrderAction } from '../dashboard/actions'

const RECEIPT_BUCKET = 'payment-proofs'

const DEFAULT_GUEST_PROFILE = {
  username: '',
  name: '',
  title: 'A NEW STANDARD OF INTRODUCTION • MADE TO CONNECT • PHILIPPINES 2026 ',
  bio: 'A simple tap. A smarter introduction. TapVinci turns calling cards into digital profiles where your contact details and links are easy to access and share.',
  about:
    'TapVinci helps professionals and local businesses get noticed - through NFC digital business cards that share contacts and links instantly. TapVinci goal is simple: make it personal, modern, and easy to share.',
  hero_image: 'hero.png',
  avatar_url: '',
  photoFocus: 'center 30%',
  phone: '+63 908 327 4971',
  email: 'hello.tapvinci@gmail.com',
  address: 'Quezon City, Philippines',
  mapsLink: 'https://maps.app.goo.gl/Rz2wrV8uDwbg4qox7',
  accent_color: '#D4AF37',
  theme: 'gold',
  galleryTitle: 'Gallery',
  gallerySubtitle: '',
  gallery: [],
  socials: { ...DEFAULT_SOCIALS },
  socials_visible: { ...DEFAULT_VISIBLE },
  spotify_url: '',
  youtube_url: '',
  school: '',
  course: '',
  year_level: '',
  is_admin: false,
  gcash_qr_url: '',
  maya_qr_url: '',
  gcash_name: '',
  maya_name: '',
  gcash_number: '',
  maya_number: '',
  show_phone: true,
  show_email: true,
  show_address: true,
  show_school: true,
  show_year_level: true,
  show_course: true,
  show_bio: true,
  show_about: true,
  show_spotify: true,
  show_youtube: true,
  show_verified_badge: true,
  show_stats: true,
  show_exchange_contact: true,
  status_text: '',
  status_tone: 'green',
  show_status: true,
  show_views: true,
}

type CreateProfileClientProps = {
  initialPlanTier: PlanTier
  isAuthenticated: boolean
  autoComplete: boolean
}

function mergeDraftProfile(draft: Record<string, any> | null) {
  const safe = draft && typeof draft === 'object' ? draft : {}
  const migratedEmail =
    typeof safe.email === 'string' && safe.email.trim().toLowerCase() === 'tapvinci@yahoo.com'
      ? 'hello.tapvinci@gmail.com'
      : safe.email
  return {
    ...DEFAULT_GUEST_PROFILE,
    ...safe,
    ...(migratedEmail !== undefined ? { email: migratedEmail } : {}),
    socials: { ...DEFAULT_SOCIALS, ...(safe.socials || {}) },
    socials_visible: { ...DEFAULT_VISIBLE, ...(safe.socials_visible || {}) },
  }
}

export default function CreateProfileClient({
  initialPlanTier,
  isAuthenticated,
  autoComplete,
}: CreateProfileClientProps) {
  const supabase = createClient()

  const [profile, setProfile] = useState<any>(() => ({ ...DEFAULT_GUEST_PROFILE }))
  const [hydrated, setHydrated] = useState(false)
  const [pendingPaymentDraft, setPendingPaymentDraft] = useState<GuestPaymentDraft | null>(null)
  const [finalizing, setFinalizing] = useState(false)
  const [finalizeError, setFinalizeError] = useState<string | null>(null)
  const finalizeLockRef = useRef(false)

  const [saving, setSaving] = useState(false)
  const [showLive, setShowLive] = useState(false)
  const sliderWrapperRef = useRef<HTMLDivElement>(null)
  const editPanelRef = useRef<HTMLDivElement>(null)
  const livePreviewRef = useRef<HTMLDivElement>(null)

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [demoCode, setDemoCode] = useState('')
  const [toast, setToast] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 3500)
  }, [])

  // Hydrate guest draft + any saved payment proof from localStorage on mount.
  useEffect(() => {
    const savedProfile = loadGuestProfileDraft()
    const savedPayment = loadGuestPaymentDraft()
    const merged = mergeDraftProfile(savedProfile)

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const paramName = params.get('name')?.trim() || ''
      const paramUsername = (params.get('username') || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 40)
      const paramTheme = params.get('theme')?.trim().toLowerCase() || ''

      const hasDraftName = Boolean(String(savedProfile?.name || '').trim())
      const hasDraftUsername = Boolean(String(savedProfile?.username || '').trim())

      if (paramName && !hasDraftName) {
        merged.name = paramName
      }
      if (paramUsername && !hasDraftUsername) {
        merged.username = paramUsername
      }
      if (paramTheme && (!savedProfile || (!hasDraftName && !hasDraftUsername))) {
        const matchedTheme = THEMES.find((t) => t.id === paramTheme)
        if (matchedTheme) {
          merged.theme = matchedTheme.id
          merged.accent_color = matchedTheme.hex
        }
      }
    }

    setProfile(merged)
    setPendingPaymentDraft(savedPayment)
    setHydrated(true)
  }, [])

  // Persist every edit in localStorage so refreshing never loses form data.
  useEffect(() => {
    if (!hydrated) return
    saveGuestProfileDraft(profile)
  }, [hydrated, profile])

  // Sync slider height for Edit <-> Live Preview.
  useEffect(() => {
    const wrapper = sliderWrapperRef.current
    const activeEl = showLive ? livePreviewRef.current : editPanelRef.current
    if (!wrapper || !activeEl) return
    const updateHeight = () => {
      wrapper.style.height = activeEl.scrollHeight + 'px'
    }
    updateHeight()
    window.addEventListener('resize', updateHeight)
    const timer = setTimeout(updateHeight, 300)
    let observer: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateHeight)
      observer.observe(activeEl)
      if (activeEl.firstElementChild) observer.observe(activeEl.firstElementChild)
    }
    return () => {
      window.removeEventListener('resize', updateHeight)
      clearTimeout(timer)
      observer?.disconnect()
    }
  }, [showLive, profile, finalizing, finalizeError])

  const validateProfile = (candidate: Record<string, any>) => {
    const username = String(candidate.username || '').trim().toLowerCase()
    const name = String(candidate.name || '').trim()

    if (!username || !name) {
      showToast('Username and Name are required.')
      return false
    }
    if (!/^[a-z0-9_-]+$/.test(username)) {
      showToast('Username can only use letters, numbers, hyphens, and underscores.')
      return false
    }
    return true
  }

  const isDuplicateUsername = (error: unknown) => {
    const candidate = error as { code?: string | null; message?: string } | null
    return (
      candidate?.code === '23505' ||
      /duplicate key|already exists|unique constraint/i.test(candidate?.message || '')
    )
  }

  const finalizeOrderAfterAuth = useCallback(
    async (profileSnapshot: Record<string, any>, paymentDraft: GuestPaymentDraft) => {
      if (finalizeLockRef.current) return
      finalizeLockRef.current = true
      setFinalizing(true)
      setSaving(true)
      setFinalizeError(null)

      const fixedUsername = String(profileSnapshot.username || '').trim().toLowerCase()

      try {
        let receiptUrl: string | null = null
        if (paymentDraft.receiptDataUrl && paymentDraft.receiptFileName) {
          try {
            const receiptFile = dataUrlToFile(
              paymentDraft.receiptDataUrl,
              paymentDraft.receiptFileName,
              paymentDraft.receiptFileType || 'image/jpeg'
            )
            const extMatch = /\.([a-z0-9]+)$/i.exec(receiptFile.name)
            const fileExt = extMatch?.[1]?.toLowerCase() || 'jpg'
            const path = `${fixedUsername}/receipts/receipt-${Date.now()}.${fileExt}`

            const { error: uploadError } = await supabase.storage
              .from(RECEIPT_BUCKET)
              .upload(path, receiptFile)
            if (uploadError) {
              console.error('[CreateProfile] Receipt upload Supabase error:', uploadError)
              throw new Error(uploadError.message || 'Receipt upload failed.')
            }
            // Store private bucket reference only; Admin resolves 1h signed URLs server-side.
            receiptUrl = `storage://${RECEIPT_BUCKET}/${path}`
          } catch (uploadErr) {
            console.error('[CreateProfile] Stored receipt upload error:', uploadErr)
            throw uploadErr instanceof Error
              ? uploadErr
              : new Error('Could not upload your receipt image. Please try again.')
          }
        }

        const result = await submitCompleteProfileOrderAction({
          profile: profileSnapshot,
          planTier: paymentDraft.planTier,
          planAmount: paymentDraft.planAmount,
          paymentMethod: paymentDraft.paymentMethod,
          paymentReference: paymentDraft.paymentReference,
          receiptUrl,
          delivery: paymentDraft.delivery,
        })

        if (!result.ok) {
          console.error('[CreateProfile] Supabase save error:', result.errorDetails || result.error)
          const msg = isDuplicateUsername(result.errorDetails)
            ? `Username "${fixedUsername}" is already taken. Change your username below and click Retry Save.`
            : result.error || 'Could not save your profile and payment.'
          setFinalizeError(msg)
          showToast(msg)
          return
        }

        clearGuestDrafts()
        setPendingPaymentDraft(null)
        showToast('Profile and payment submitted! Waiting for verification.')

        window.location.href = `/dashboard?edit=${encodeURIComponent(
          String(result.profile.username || fixedUsername)
        )}`
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Could not complete your profile submission.'
        console.error('[CreateProfile] Finalize failed:', err)
        setFinalizeError(message)
        showToast(message)
      } finally {
        finalizeLockRef.current = false
        setFinalizing(false)
        setSaving(false)
      }
    },
    [showToast, supabase]
  )

  // Auto-submit once Google OAuth returns to /create?complete=1.
  useEffect(() => {
    if (!hydrated || !isAuthenticated || !autoComplete) return
    if (finalizeLockRef.current) return

    const savedPayment = loadGuestPaymentDraft()
    if (!savedPayment) {
      window.location.href = '/dashboard'
      return
    }
    const savedProfile = loadGuestProfileDraft() || profile
    void finalizeOrderAfterAuth(savedProfile, savedPayment)
  }, [hydrated, isAuthenticated, autoComplete, finalizeOrderAfterAuth, profile])

  const handleSaveProfile = () => {
    if (!validateProfile(profile)) return
    if (String(profile.card_code || '').trim()) {
      window.location.href = '/dashboard'
      return
    }
    saveGuestProfileDraft(profile)
    setFinalizeError(null)

    if (isAuthenticated && pendingPaymentDraft) {
      void finalizeOrderAfterAuth(profile, pendingPaymentDraft)
      return
    }

    setIsPaymentModalOpen(true)
  }

  const handlePaymentConfirm = async ({
    planTier,
    planAmount,
    paymentMethod,
    paymentReference,
    receiptFile,
    delivery,
  }: PaymentSubmission) => {
    saveGuestProfileDraft(profile)

    if (!isAuthenticated) {
      let receiptDataUrl: string | null = null
      let receiptFileName: string | null = null
      let receiptFileType: string | null = null

      if (receiptFile) {
        const converted = await fileToCompressedDataUrl(receiptFile)
        receiptDataUrl = converted.dataUrl
        receiptFileName = converted.fileName
        receiptFileType = converted.fileType
      }

      const draft: GuestPaymentDraft = {
        planTier,
        planAmount,
        paymentMethod,
        paymentReference,
        delivery,
        receiptDataUrl,
        receiptFileName,
        receiptFileType,
        savedAt: new Date().toISOString(),
      }

      const persisted = saveGuestPaymentDraft(draft)
      if (!persisted) {
        throw new Error('Could not save your checkout draft in browser storage.')
      }
      setPendingPaymentDraft(draft)

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            '/create?complete=1'
          )}`,
        },
      })

      if (oauthError) {
        console.error('[CreateProfile] Google OAuth error:', oauthError)
        throw new Error(oauthError.message || 'Could not start Google sign-in.')
      }
      return
    }

    // Already authenticated on /create (e.g. direct navigation with ?complete=1 retry).
    const fixedUsername = String(profile.username || '').trim().toLowerCase()
    setSaving(true)
    try {
      let receiptUrl: string | null = null
      if (receiptFile) {
        const rawExt = receiptFile.name.split('.').pop()?.toLowerCase() || ''
        const fileExt = /^(png|jpe?g|webp)$/.test(rawExt)
          ? rawExt
          : receiptFile.type === 'image/webp'
            ? 'webp'
            : receiptFile.type === 'image/png'
              ? 'png'
              : 'jpg'
        const path = `${fixedUsername}/receipts/receipt-${Date.now()}.${fileExt}`
        const { error: uploadError } = await supabase.storage
          .from(RECEIPT_BUCKET)
          .upload(path, receiptFile)
        if (uploadError) {
          console.error('[CreateProfile] Receipt upload Supabase error:', uploadError)
          throw new Error(uploadError.message || 'Receipt upload failed. Please try again.')
        }
        const { data: signedData, error: signedError } = await supabase.storage
          .from(RECEIPT_BUCKET)
          .createSignedUrl(path, 3600)
        if (signedError || !signedData?.signedUrl) {
          console.error('[CreateProfile] Receipt signed URL error:', signedError)
          throw new Error('Could not create secure receipt link.')
        }
        receiptUrl = signedData.signedUrl
      }

      const result = await submitCompleteProfileOrderAction({
        profile,
        planTier,
        planAmount,
        paymentMethod,
        paymentReference,
        receiptUrl,
        delivery,
      })

      if (!result.ok) {
        console.error('[CreateProfile] Supabase save error:', result.errorDetails || result.error)
        throw new Error(
          isDuplicateUsername(result.errorDetails)
            ? 'That username is already taken. Please choose another one.'
            : result.error || 'Database save failed. Please try again.'
        )
      }

      clearGuestDrafts()
      setIsPaymentModalOpen(false)
      showToast('Profile and payment submitted! Waiting for verification.')
      window.location.href = `/dashboard?edit=${encodeURIComponent(
        String(result.profile.username || fixedUsername)
      )}`
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <HamburgerMenu />

      <PaymentModal
        isOpen={isPaymentModalOpen}
        username={String(profile.username || '').trim().toLowerCase()}
        initialPlanTier={pendingPaymentDraft?.planTier ?? initialPlanTier}
        initialDelivery={{
          name: String(pendingPaymentDraft?.delivery?.name || profile.name || '').trim(),
          phone: String(pendingPaymentDraft?.delivery?.phone || profile.phone || '').trim(),
          courier: String(pendingPaymentDraft?.delivery?.courier || '').trim(),
          note: String(pendingPaymentDraft?.delivery?.note || '').trim(),
        }}
        requireGoogleLogin={!isAuthenticated}
        onClose={() => setIsPaymentModalOpen(false)}
        onConfirm={handlePaymentConfirm}
      />

      <style jsx global>{`
        .dashboard-slider-wrapper { overflow-x: clip !important; overflow-y: visible !important; display: block !important; }
        .dashboard-slider { height: auto !important; min-height: auto !important; align-items: flex-start !important; }
        .edit-panel { height: auto !important; min-height: auto !important; margin-bottom: 0 !important; }
        .live-panel { height: auto !important; min-height: auto !important; padding-bottom: 0 !important; margin-bottom: 0 !important; }
        .floating-toggle-btn { transition: opacity .3s ease, transform .3s ease; }
        body:has(.menu-panel.open) .floating-toggle-btn { opacity: 0 !important; transform: translateY(16px) !important; pointer-events: none !important; }
        .live-panel .taply-gold-wrapper { min-height: 100vh !important; min-height: 100dvh !important; padding: 28px 16px 64px !important; }
        @media (max-width: 640px) { .live-panel .taply-gold-wrapper { padding: 18px 14px 56px !important; } }
      `}</style>

      {!showLive && (
        <button
          onClick={() => setShowLive(true)}
          className="floating-toggle-btn fixed bottom-6 right-6 z-[30] rounded-full border border-black/10 px-6 py-3.5 text-[12px] font-extrabold uppercase tracking-[0.15em] shadow-[0_8px_32px_rgba(212,175,55,0.4)] transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] md:bottom-8 md:right-8"
          style={{ background: '#D4AF37', color: '#050505' }}
        >
          LIVE PREVIEW ↓
        </button>
      )}
      {showLive && (
        <button
          onClick={() => setShowLive(false)}
          className="floating-toggle-btn fixed bottom-6 right-6 z-[30] rounded-full border border-black/10 px-6 py-3.5 text-[12px] font-extrabold uppercase tracking-[0.15em] shadow-[0_8px_32px_rgba(212,175,55,0.4)] transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] md:bottom-8 md:right-8"
          style={{ background: '#D4AF37', color: '#050505' }}
        >
          ↑ BACK TO EDIT
        </button>
      )}

      <div className="h-auto min-h-0 bg-[#050505] text-white" style={{ height: 'auto', minHeight: 0 }}>
        <div
          className="dashboard-slider-wrapper h-auto min-h-0 w-full overflow-hidden"
          ref={sliderWrapperRef}
          style={{ transition: 'height 0.3s ease' }}
        >
          <div
            className="dashboard-slider flex w-[200%] items-start will-change-transform"
            style={{
              transform: showLive ? 'translateX(-50%) translate3d(0,0,0)' : 'translateX(0) translate3d(0,0,0)',
              transition: 'transform 0.5s cubic-bezier(0.4,0,0.2,1)',
            }}
          >
            <div
              ref={editPanelRef}
              className="h-auto min-h-0 w-[50%] flex-shrink-0 p-4 pb-24 sm:pb-10 lg:px-6"
              style={{ height: 'auto', minHeight: 0 }}
            >
              <div className="mx-auto h-auto min-h-0 max-w-3xl" style={{ height: 'auto', minHeight: 0 }}>
                <div
                  className="edit-panel h-auto min-h-0 space-y-5 rounded-3xl border border-white/[0.08] bg-[#0B0B0D]/90 p-5 sm:p-7 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_28px_80px_rgba(0,0,0,0.65)]"
                  style={{ height: 'auto', minHeight: 0 }}
                >
                  {finalizing && (
                    <div
                      role="status"
                      className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 p-4 flex items-center gap-3"
                    >
                      <span
                        className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#D4AF37]/30 border-t-[#D4AF37]"
                        aria-hidden="true"
                      />
                      <p className="text-sm text-white">
                        Finishing your profile and payment submission...
                      </p>
                    </div>
                  )}

                  {finalizeError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-bold uppercase tracking-wider text-red-300">
                          Could Not Complete Save
                        </p>
                        <p className="text-sm text-white">{finalizeError}</p>
                      </div>
                      {pendingPaymentDraft && (
                        <button
                          type="button"
                          onClick={() => void finalizeOrderAfterAuth(profile, pendingPaymentDraft)}
                          disabled={finalizing}
                          className="rounded-xl bg-[#E8C766] hover:bg-[#D4AF37] px-4 py-2 text-xs font-bold text-black transition disabled:opacity-50"
                        >
                          Retry Save
                        </button>
                      )}
                    </div>
                  )}

                  {!finalizing && !finalizeError && (
                    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs leading-relaxed text-zinc-300">
                        Draft saved in your browser — customize your card, check Live Preview, and tap{' '}
                        <b className="text-white">Save Profile</b> when ready to activate.
                      </p>
                      {pendingPaymentDraft && isAuthenticated && (
                        <button
                          type="button"
                          onClick={() => void finalizeOrderAfterAuth(profile, pendingPaymentDraft)}
                          className="rounded-full bg-[#E8C766] hover:bg-[#D4AF37] px-3.5 py-1.5 text-[11px] font-bold text-black transition"
                        >
                          Submit Saved Order
                        </button>
                      )}
                    </div>
                  )}

                  <UnifiedEditForm
                    profile={profile}
                    setProfile={setProfile}
                    onSave={handleSaveProfile}
                    saving={saving}
                    isAdminAccount={false}
                    showDemoCode={false}
                    demoCode={demoCode}
                    setDemoCode={setDemoCode}
                    showToast={showToast}
                  />
                </div>
              </div>
            </div>

            <div className="h-auto min-h-0 w-[50%] flex-shrink-0">
              <div
                ref={livePreviewRef}
                id="live-preview-section"
                className="live-panel h-auto min-h-0 scroll-mt-24"
              >
                <TaplyTemplate profile={profile} isLivePreview />
              </div>
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="success-toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
