'use client'

import { useState, useEffect, useRef } from 'react'
import TaplyTemplate from '../../components/TaplyTemplate'
import UnifiedEditForm from '../../components/dashboard/UnifiedEditForm'
import { DashboardInsightsAndLeads } from '../../components/dashboard/DashboardInsightsAndLeads'
import { createClient } from '@/lib/supabase-browser'
import HamburgerMenu from '@/components/HamburgerMenu'
import PaymentModal, { type PaymentSubmission, type PlanTier } from '../../components/PaymentModal'
import { DEFAULT_SOCIALS, DEFAULT_VISIBLE } from '../../lib/profile-config'
import { isDemoProfile } from '@/lib/admin-helpers'
import { saveDashboardProfileAction, submitDashboardPaymentAction } from './actions'

const RECEIPT_BUCKET = 'payment-proofs'

const DEFAULT_PROFILE_DATA = {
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

type DashboardClientProps = {
  initialProfile: Record<string, any>
  initialLinkedCardCode: string | null
  initialPlanTier: PlanTier
  initialShowDemoCode: boolean
  initialBootstrapError?: Record<string, any> | null
}

function hydrateProfileState(raw: Record<string, any>) {
  return {
    ...DEFAULT_PROFILE_DATA,
    ...raw,
    socials: { ...DEFAULT_SOCIALS, ...(raw?.socials || {}) },
    socials_visible: { ...DEFAULT_VISIBLE, ...(raw?.socials_visible || {}) },
  }
}

export default function DashboardClient({
  initialProfile,
  initialLinkedCardCode,
  initialPlanTier,
  initialShowDemoCode,
  initialBootstrapError = null,
}: DashboardClientProps) {
  const supabase = createClient()

  const [profile, setProfile] = useState<any>(() => hydrateProfileState(initialProfile))

  const isAdminAccount =
    profile.is_admin === true || String(profile.role || '').toLowerCase() === 'admin'

  const [saving, setSaving] = useState(false)
  const [showLive, setShowLive] = useState(false)
  const sliderWrapperRef = useRef<HTMLDivElement>(null)
  const editPanelRef = useRef<HTMLDivElement>(null)
  const livePreviewRef = useRef<HTMLDivElement>(null)

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [linkedCardCode, setLinkedCardCode] = useState<string | null>(initialLinkedCardCode)

  const [demoCode, setDemoCode] = useState('')
  const [showDemoCode, setShowDemoCode] = useState(initialShowDemoCode)

  const [toast, setToast] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = (message: string) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 3000)
  }

  useEffect(() => {
    setProfile(hydrateProfileState(initialProfile))
    setLinkedCardCode(initialLinkedCardCode)
  }, [initialProfile, initialLinkedCardCode])

  useEffect(() => {
    if (initialBootstrapError) {
      console.error('[Dashboard] Profile bootstrap Supabase error:', initialBootstrapError)
    }
  }, [initialBootstrapError])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('admin') === 'true') {
      setShowDemoCode(true)
    }
  }, [])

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
  }, [showLive, profile])

  const validateProfile = () => {
    const username = (profile.username || '').trim().toLowerCase()
    const name = (profile.name || '').trim()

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

  const redirectToLogin = () => {
    const returnTo = `${window.location.pathname}${window.location.search}`
    window.location.href = `/login?returnTo=${encodeURIComponent(returnTo)}`
  }

  const handleSaveProfile = async () => {
    if (!validateProfile()) return

    setSaving(true)
    try {
      const result = await saveDashboardProfileAction({
        profile,
        targetProfileId: profile.id ? String(profile.id) : null,
        initialPlanTier,
        claimedCardCode: linkedCardCode,
      })

      if (!result.ok) {
        console.error('[Dashboard save] Supabase save error:', result.errorDetails || result.error)
        if (result.authMissing) {
          showToast('Session expired. Redirecting to sign in...')
          redirectToLogin()
          return
        }
        showToast(
          isDuplicateUsername(result.errorDetails)
            ? 'That username is already taken. Please choose another one.'
            : result.error || 'Could not save profile. Please try again.'
        )
        return
      }

      if (result.linkedCardCode) {
        setLinkedCardCode(result.linkedCardCode)
      }

      setProfile((previous: any) => ({
        ...previous,
        ...result.profile,
        socials: { ...DEFAULT_SOCIALS, ...(result.profile.socials || {}) },
        socials_visible: { ...DEFAULT_VISIBLE, ...(result.profile.socials_visible || {}) },
        is_admin: previous.is_admin === true || result.profile.is_admin === true,
      }))

      if (result.hasPhysicalCard || hasPhysicalCard) {
        setIsPaymentModalOpen(false)
        showToast('Profile saved and live!')
      } else if (result.isDemoOrAdmin || result.isPaid) {
        showToast('Profile updated successfully')
      } else if (result.isPending) {
        showToast('Draft saved — your payment is waiting for verification.')
      } else {
        showToast('Draft saved! Complete payment to activate your profile.')
        setIsPaymentModalOpen(true)
      }
    } catch (error) {
      console.error('[Dashboard save] Profile save failed:', error)
      showToast(
        error instanceof Error && error.message
          ? error.message
          : 'Could not save profile. Please try again.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmPayment = async ({
    planTier,
    planAmount,
    paymentMethod,
    paymentReference,
    receiptFile,
    delivery,
  }: PaymentSubmission) => {
    setSaving(true)
    const fixedUsername = String(profile.username || '').trim().toLowerCase()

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
          console.error('[Dashboard payment] Receipt upload Supabase error:', uploadError)
          throw new Error(uploadError.message || 'Receipt upload failed. Please try again.')
        }

        // Store private bucket reference only; Admin resolves 1h signed URLs server-side.
        receiptUrl = `storage://${RECEIPT_BUCKET}/${path}`
      }

      const result = await submitDashboardPaymentAction({
        profileId: profile.id ? String(profile.id) : null,
        username: fixedUsername,
        planTier,
        planAmount,
        paymentMethod,
        paymentReference,
        receiptUrl,
        delivery,
        demoCode,
      })

      if (!result.ok) {
        console.error('[Dashboard payment] Supabase payment error:', result.errorDetails || result.error)
        if (result.authMissing) {
          redirectToLogin()
          return
        }
        throw new Error(
          isDuplicateUsername(result.errorDetails)
            ? 'That username is already taken. Please choose another one.'
            : result.error || 'Database save failed. Please try again.'
        )
      }

      setProfile((previous: any) => ({
        ...previous,
        ...result.profile,
        socials: { ...DEFAULT_SOCIALS, ...(result.profile.socials || {}) },
        socials_visible: { ...DEFAULT_VISIBLE, ...(result.profile.socials_visible || {}) },
      }))

      setIsPaymentModalOpen(false)
      showToast('Payment submitted! Waiting for verification.')
    } catch (error) {
      console.error('[Checkout] Payment submission failed:', error)
      throw error instanceof Error ? error : new Error('Payment submission failed.')
    } finally {
      setSaving(false)
    }
  }

  const hasPhysicalCard = Boolean(linkedCardCode || String(profile.card_code || '').trim())
  const isDemoOrAdmin = isDemoProfile(profile) || isAdminAccount
  const payStatus = String(profile.payment_status || '').trim().toLowerCase()
  const isPendingVerification = !isDemoOrAdmin && !hasPhysicalCard && payStatus === 'pending'
  const isRejectedPayment =
    !isDemoOrAdmin &&
    !hasPhysicalCard &&
    (payStatus === 'failed' ||
      payStatus === 'rejected' ||
      (payStatus === 'unpaid' && Boolean(profile.payment_note)))
  const isResendNeeded = isRejectedPayment
  const isUnpaidDraft =
    !isDemoOrAdmin &&
    !hasPhysicalCard &&
    payStatus === 'unpaid' &&
    !profile.payment_note

  return (
    <>
      <HamburgerMenu />

      <PaymentModal
        isOpen={isPaymentModalOpen}
        username={String(profile.username || '').trim().toLowerCase()}
        initialPlanTier={initialPlanTier}
        initialDelivery={{
          name: String(profile.delivery_name || profile.name || '').trim(),
          phone: String(profile.delivery_phone || profile.phone || '').trim(),
          courier: String(profile.delivery_courier || '').trim(),
          note: String(profile.delivery_note || '').trim(),
        }}
        onClose={() => setIsPaymentModalOpen(false)}
        onConfirm={handleConfirmPayment}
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
                  {isPendingVerification && (
                    <div
                      role="status"
                      className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-4 text-left space-y-1.5"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-[#FFC21C]">
                        Pending Verification
                      </p>
                      <p className="text-sm text-white leading-relaxed">
                        Your payment is waiting for verification. Reference:{' '}
                        <span className="font-mono font-bold text-[#FFC21C]">
                          {profile.payment_reference || 'N/A'}
                        </span>
                        . We will activate your profile after we check your GCash / Maya payment.
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        You can keep editing your draft and check Live Preview anytime. Your public link will go live once verified.
                      </p>
                    </div>
                  )}

                  {isResendNeeded && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-bold uppercase tracking-wider text-red-300">
                          Payment Rejected
                        </p>
                        <p className="text-sm text-white">
                          {profile.payment_note ||
                            'Your payment proof was rejected. Please review your reference and submit again.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsPaymentModalOpen(true)}
                        className="rounded-xl bg-[#E8C766] hover:bg-[#D4AF37] px-4 py-2 text-xs font-bold text-black transition"
                      >
                        Submit Payment Again
                      </button>
                    </div>
                  )}

                  {isUnpaidDraft && (
                    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs leading-relaxed text-zinc-300">
                        Draft mode — customize your profile and tap <b className="text-white">Save Profile</b> to choose a plan and pay via GCash / Maya.
                      </p>
                      {profile.username && (
                        <button
                          type="button"
                          onClick={() => setIsPaymentModalOpen(true)}
                          className="rounded-full border border-[#D4AF37]/50 px-3.5 py-1.5 text-[11px] font-bold text-[#E8C766] hover:bg-[#D4AF37]/10 transition"
                        >
                          Activate Now
                        </button>
                      )}
                    </div>
                  )}

                  <DashboardInsightsAndLeads profile={profile} showToast={showToast} />

                  <UnifiedEditForm
                    profile={profile}
                    setProfile={setProfile}
                    onSave={handleSaveProfile}
                    saving={saving}
                    isAdminAccount={isAdminAccount}
                    showDemoCode={showDemoCode}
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
