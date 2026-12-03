'use client'

import { useState, useEffect, useRef } from 'react'
import TaplyTemplate from '../../components/TaplyTemplate'
import UnifiedEditForm from '../../components/dashboard/UnifiedEditForm'
import { createClient } from '@/lib/supabase-browser' // FIXED
import HamburgerMenu from '@/components/HamburgerMenu'
import PaymentModal, { type PaymentSubmission, type PlanTier } from '../../components/PaymentModal'
import { DEFAULT_SOCIALS, DEFAULT_VISIBLE } from '../../lib/profile-config'
import { isDemoProfile } from '@/lib/admin-helpers'
import { checkLinkedNfcCardAction } from '../c/[cardId]/actions'

const RECEIPT_BUCKET = 'payment-proofs'

const DEFAULT_PROFILE_DATA = {
  username: 'TapVinci',
  name: 'TapVinci',
  title: 'A NEW STANDARD OF INTRODUCTION • MADE TO CONNECT • PHILIPPINES 2026 ',
  bio: 'A simple tap. A smarter introduction. TapVinci turns calling cards into digital profiles where your contact details and links are easy to access and share.',
  about:
    'TapVinci helps professionals and local businesses get noticed - through NFC digital business cards that share contacts and links instantly. TapVinci goal is simple: make it personal, modern, and easy to share.',
  hero_image: 'hero.png',
  avatar_url: '',
  photoFocus: 'center 30%',
  phone: '+63 908 327 4971',
  email: 'tapvinci@yahoo.com',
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
  show_stats: true,
  show_views: true,
}

export default function Dashboard() {
  // FIXED: Initialize singleton client
  const supabase = createClient()

  const [profile, setProfile] = useState<any>({ ...DEFAULT_PROFILE_DATA })

  const [adminSession, setAdminSession] = useState(false)
  const [forceAdminPreview, setForceAdminPreview] = useState(false)

  const isAdminAccount =
    profile.is_admin === true || String(profile.role || '').toLowerCase() === 'admin'

  const [saving, setSaving] = useState(false)
  const [showLive, setShowLive] = useState(false)
  const sliderWrapperRef = useRef<HTMLDivElement>(null)
  const editPanelRef = useRef<HTMLDivElement>(null)
  const livePreviewRef = useRef<HTMLDivElement>(null)

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [initialPlanTier, setInitialPlanTier] = useState<PlanTier>('card')
  const [linkedCardCode, setLinkedCardCode] = useState<string | null>(null)

  const [demoCode, setDemoCode] = useState('')
  const [showDemoCode, setShowDemoCode] = useState(false)

  const [toast, setToast] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = (message: string) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 3000)
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('admin') === 'true') {
      setShowDemoCode(true)
      setForceAdminPreview(true)
    }

    try {
      if (sessionStorage.getItem('tapvinci_admin_ok') === '1') setAdminSession(true)
    } catch {}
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

  useEffect(() => {
    const load = async () => {
      const searchParams = new URLSearchParams(window.location.search)
      const pkgParam = (searchParams.get('package') || '').trim().toLowerCase()
      if (pkgParam === 'digital' || pkgParam === 'digital_only') {
        setInitialPlanTier('digital')
      } else if (pkgParam === 'card' || pkgParam === 'card_digital') {
        setInitialPlanTier('card')
      }

      const editParam = (searchParams.get('edit') || '').trim().toLowerCase()

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (editParam) {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('username', editParam)
          .maybeSingle()
        if (!data) return
        setProfile((previous: any) => ({
          ...previous,
          ...data,
          socials: { ...DEFAULT_SOCIALS, ...(data.socials || {}) },
          socials_visible: { ...DEFAULT_VISIBLE, ...(data.socials_visible || {}) },
        }))
        if (String(data.card_code || '').trim()) {
          setLinkedCardCode(String(data.card_code).trim())
        } else if (user) {
          const cardCheck = await checkLinkedNfcCardAction(data.id ?? null).catch(() => ({
            hasCard: false,
            cardCode: null,
            profileId: null,
          }))
          if (cardCheck.hasCard) {
            setLinkedCardCode(cardCheck.cardCode || 'LINKED')
          }
        }
        return
      }

      if (user) {
        let matched: any = null
        const { data: ownedRows } = await supabase
          .from('profiles')
          .select('*')
          .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
          .limit(1)

        if (ownedRows && ownedRows.length > 0) {
          matched = ownedRows[0]
        } else if (user.email) {
          const { data: byEmail } = await supabase
            .from('profiles')
            .select('*')
            .ilike('email', user.email.trim().toLowerCase())
            .limit(1)
          if (byEmail && byEmail.length > 0) {
            matched = byEmail[0]
          }
        }

        const cardCheck = await checkLinkedNfcCardAction(matched?.id ?? null).catch(() => ({
          hasCard: false,
          cardCode: null,
          profileId: null,
        }))
        if (cardCheck.hasCard) {
          setLinkedCardCode(cardCheck.cardCode || 'LINKED')
        }

        if (!matched && cardCheck.profileId) {
          const { data: byCardProfile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', cardCheck.profileId)
            .maybeSingle()
          if (byCardProfile) {
            matched = byCardProfile
          }
        }

        if (matched) {
          if (String(matched.card_code || '').trim()) {
            setLinkedCardCode(String(matched.card_code).trim())
          }
          setProfile((previous: any) => ({
            ...previous,
            ...matched,
            socials: { ...DEFAULT_SOCIALS, ...(matched.socials || {}) },
            socials_visible: { ...DEFAULT_VISIBLE, ...(matched.socials_visible || {}) },
          }))
          return
        }

        // Signed-in user without a profile yet starts with an unpublished draft.
        setProfile((previous: any) => ({
          ...previous,
          id: undefined,
          owner_id: user.id,
          username: '',
          name: String(user.user_metadata?.full_name || '').trim(),
          email: String(user.email || '').trim(),
          payment_status: cardCheck.hasCard ? 'paid' : 'unpaid',
          is_active: cardCheck.hasCard,
          is_admin: false,
          is_demo: false,
        }))
        return
      }

      const fallbackUsername = (
        process.env.NEXT_PUBLIC_DEFAULT_USERNAME || 'TapVinci'
      ).toLowerCase()
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('username', fallbackUsername)
        .maybeSingle()
      if (!data) return

      setProfile((previous: any) => ({
        ...previous,
        ...data,
        socials: { ...DEFAULT_SOCIALS, ...(data.socials || {}) },
        socials_visible: { ...DEFAULT_VISIBLE, ...(data.socials_visible || {}) },
      }))
    }
    load()
  }, [])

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
    const candidate = error as { code?: string; message?: string } | null
    return (
      candidate?.code === '23505' ||
      /duplicate key|already exists|unique constraint/i.test(candidate?.message || '')
    )
  }

  const handleSaveProfile = async () => {
    if (!validateProfile()) return

    setSaving(true)
    const fixedUsername = String(profile.username || '').trim().toLowerCase()

    const rest: Record<string, any> = { ...profile }
    for (const key of [
      'id',
      'created_at',
      'updated_at',
      'views',
      'receipt_url',
      'payment_status',
      'payment_reference',
      'payment_receipt_url',
      'payment_submitted_at',
      'payment_note',
      'is_active',
      'is_admin',
      'is_demo',
      'paid_at',
      'fulfillment',
      'fulfilled_at',
      'courier',
      'tracking_number',
      'card_code',
      'delivery_name',
      'delivery_phone',
      'delivery_address',
      'delivery_courier',
      'delivery_note',
      'deactivated_at',
      'package',
      'plan_tier',
      'plan_amount',
      'payment_method',
      'owner_id',
      'claimed_by',
      'role',
      'tier',
      'taps',
      'streak',
      'tap_count',
      'streak_count',
      'last_tap_date',
    ]) {
      delete rest[key]
    }

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) throw userError
      if (!user) {
        throw new Error('No active session found. Please log in again.')
      }

      const isDemoOrAdmin = isDemoProfile(profile) || isAdminAccount
      const rawPayStatus = String(profile.payment_status || '').trim().toLowerCase()
      const isPaid = rawPayStatus === 'paid'
      const isPending = !isDemoOrAdmin && rawPayStatus === 'pending'

      // Check whether this user already has a saved profile row.
      const existingId = String(profile.id || '').trim()
      let targetProfileId = existingId
      if (!targetProfileId) {
        const { data: existingRow } = await supabase
          .from('profiles')
          .select('id')
          .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
          .limit(1)
          .maybeSingle()
        targetProfileId = String(existingRow?.id || '').trim()
      }

      let profileHasCard = Boolean(linkedCardCode || String(profile.card_code || '').trim())
      if (!profileHasCard) {
        const liveCardCheck = await checkLinkedNfcCardAction(targetProfileId || null).catch(() => ({
          hasCard: false,
          cardCode: null,
          profileId: null,
        }))
        if (liveCardCheck.hasCard) {
          profileHasCard = true
          setLinkedCardCode(liveCardCheck.cardCode || 'LINKED')
        }
      }

      const nowIso = new Date().toISOString()
      let savedData: any = null
      if (targetProfileId) {
        const updatePayload: Record<string, any> = {
          ...rest,
          owner_id: profile.owner_id || user.id,
          username: fixedUsername,
        }
        if (profileHasCard) {
          updatePayload.payment_status = 'paid'
          updatePayload.is_active = true
          updatePayload.payment_note = null
          updatePayload.paid_at = profile.paid_at || nowIso
        }
        let { data, error } = await supabase
          .from('profiles')
          .update(updatePayload)
          .eq('id', targetProfileId)
          .select('*')
          .single()
        if (error && profileHasCard && /payment_note/i.test(error.message || '')) {
          const { payment_note: _omitNote, ...withoutNote } = updatePayload
          const retry = await supabase
            .from('profiles')
            .update(withoutNote)
            .eq('id', targetProfileId)
            .select('*')
            .single()
          data = retry.data
          error = retry.error
        }
        if (error) throw error
        savedData = data
      } else {
        const insertPayload: Record<string, any> = {
          ...rest,
          id: user.id,
          owner_id: user.id,
          username: fixedUsername,
          role: 'professional',
          is_active: isDemoOrAdmin || profileHasCard,
          payment_status: isDemoOrAdmin || profileHasCard ? 'paid' : 'unpaid',
          package: profileHasCard ? 'card' : initialPlanTier,
          plan_tier: profileHasCard ? 'card' : initialPlanTier,
          fulfillment: profileHasCard ? 'completed' : 'pending',
        }
        if (profileHasCard) {
          insertPayload.paid_at = nowIso
        }
        const { data, error } = await supabase
          .from('profiles')
          .insert(insertPayload)
          .select('*')
          .single()
        if (error) throw error
        savedData = data
      }

      if (!savedData) throw new Error('The database did not return the saved profile.')

      setProfile((previous: any) => ({
        ...previous,
        ...savedData,
        socials: { ...DEFAULT_SOCIALS, ...(savedData.socials || {}) },
        socials_visible: { ...DEFAULT_VISIBLE, ...(savedData.socials_visible || {}) },
        is_admin: previous.is_admin === true || savedData.is_admin === true,
      }))

      if (profileHasCard) {
        showToast('Profile saved and live!')
      } else if (isDemoOrAdmin || isPaid) {
        showToast('Profile updated successfully')
      } else if (isPending) {
        showToast('Draft saved — your payment is waiting for verification.')
      } else {
        showToast('Draft saved! Complete payment to activate your profile.')
        setIsPaymentModalOpen(true)
      }
    } catch (error) {
      console.error('RAW SAVE ERROR:', JSON.stringify(error, null, 2))
      console.error('[Dashboard save] Profile save failed:', error)
      showToast(
        isDuplicateUsername(error)
          ? 'That username is already taken. Please choose another one.'
          : error instanceof Error && error.message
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
      const {
        data: { user },
      } = await supabase.auth.getUser()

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
        if (uploadError) throw new Error('Receipt upload failed. Please try again.')

        receiptUrl = supabase.storage.from(RECEIPT_BUCKET).getPublicUrl(path).data.publicUrl
      }

      const isDemoAccount =
        demoCode.trim() !== '' && demoCode.trim() === process.env.NEXT_PUBLIC_DEMO_SECRET_CODE

      const paymentPatch: Record<string, any> = {
        username: fixedUsername,
        role: 'professional',
        package: planTier,
        plan_tier: planTier,
        plan_amount: planAmount,
        payment_method: paymentMethod,
        payment_reference: paymentReference,
        payment_submitted_at: new Date().toISOString(),
        payment_status: 'pending',
        payment_note: null,
        is_active: false,
        is_demo: isDemoAccount,
        fulfillment: 'pending',
      }
      if (planTier === 'card' && delivery) {
        paymentPatch.delivery_name = delivery.name
        paymentPatch.delivery_phone = delivery.phone
        paymentPatch.delivery_address = delivery.address
        paymentPatch.delivery_courier = delivery.courier
        paymentPatch.delivery_note = delivery.note || null
      }
      if (receiptUrl) {
        paymentPatch.payment_receipt_url = receiptUrl
        paymentPatch.receipt_url = receiptUrl
      }

      const targetId = String(profile.id || user?.id || '').trim()

      const runSave = async (payload: Record<string, any>) => {
        if (targetId) {
          const { data, error } = await supabase
            .from('profiles')
            .update(payload)
            .eq('id', targetId)
            .select('*')
            .maybeSingle()
          if (!error && data) return { data, error: null }
          if (error && !/plan_amount/i.test(error.message)) return { data: null, error }
        }
        return supabase
          .from('profiles')
          .upsert({ ...payload, ...(user?.id ? { id: targetId || user.id, owner_id: user.id } : {}) }, { onConflict: 'username' })
          .select('*')
          .single()
      }

      let { data: saved, error: dbError } = await runSave(paymentPatch)
      if (dbError && /plan_amount/i.test(dbError.message)) {
        const { plan_amount: _omit, ...withoutAmount } = paymentPatch
        const retry = await runSave(withoutAmount)
        saved = retry.data
        dbError = retry.error
      }

      if (dbError || !saved) {
        if (dbError && /delivery_(name|phone|address|courier|note)/i.test(dbError.message)) {
          throw new Error(
            'Run supabase-payment-verification.sql in Supabase SQL Editor first to save delivery details.'
          )
        }
        throw new Error(
          isDuplicateUsername(dbError)
            ? 'That username is already taken. Please choose another one.'
            : dbError?.message || 'Database save failed. Please try again.'
        )
      }

      setProfile((previous: any) => ({
        ...previous,
        ...saved,
        socials: { ...DEFAULT_SOCIALS, ...(saved.socials || {}) },
        socials_visible: { ...DEFAULT_VISIBLE, ...(saved.socials_visible || {}) },
      }))

      setIsPaymentModalOpen(false)
      showToast('Payment submitted! Waiting for verification.')

      try {
        fetch('/api/send-notification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: fixedUsername,
            type: 'updated',
          }),
          keepalive: true,
        }).catch(() => {})
      } catch {}
    } catch (error) {
      console.error('[Checkout] Payment submission failed:', error)
      throw error instanceof Error ? error : new Error('Payment submission failed.')
    } finally {
      setSaving(false)
    }
  }

  void adminSession
  void forceAdminPreview

  const hasPhysicalCard = Boolean(linkedCardCode || String(profile.card_code || '').trim())
  const isDemoOrAdmin = isDemoProfile(profile) || isAdminAccount
  const payStatus = String(profile.payment_status || '').trim().toLowerCase()
  const isPendingVerification = !isDemoOrAdmin && !hasPhysicalCard && payStatus === 'pending'
  const isResendNeeded =
    !isDemoOrAdmin &&
    !hasPhysicalCard &&
    (payStatus === 'unpaid' || payStatus === 'failed') &&
    Boolean(profile.payment_note)
  const isUnpaidDraft =
    !isDemoOrAdmin &&
    !hasPhysicalCard &&
    (payStatus === 'unpaid' || payStatus === 'failed') &&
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
        .dashboard-slider-wrapper { overflow: hidden !important; display: block !important; }
        .dashboard-slider { height: auto !important; min-height: auto !important; align-items: flex-start !important; }
        .edit-panel { height: auto !important; min-height: auto !important; padding-bottom: 24px !important; margin-bottom: 0 !important; }
        .live-panel { height: auto !important; min-height: auto !important; padding-bottom: 0 !important; margin-bottom: 0 !important; }
        .floating-toggle-btn { transition: opacity .3s ease, transform .3s ease; }
        body:has(.menu-panel.open) .floating-toggle-btn { opacity: 0 !important; transform: translateY(16px) !important; pointer-events: none !important; }
        .live-panel .taply-gold-wrapper { min-height: auto !important; height: auto !important; min-height: 0 !important; padding-bottom: 0 !important; }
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

      <div className="h-auto min-h-0 bg-[#050505] p-4 pb-6 text-white" style={{ height: 'auto', minHeight: 0 }}>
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
              className="h-auto min-h-0 w-[50%] flex-shrink-0 px-1 lg:px-3"
              style={{ height: 'auto', minHeight: 0 }}
            >
              <div className="mx-auto h-auto min-h-0 max-w-7xl" style={{ height: 'auto', minHeight: 0 }}>
                <div
                  className="edit-panel h-auto min-h-0 space-y-4 rounded-2xl bg-zinc-900 p-6 pb-6"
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
                          Payment Reference Needs Attention
                        </p>
                        <p className="text-sm text-white">{profile.payment_note}</p>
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
                    <div className="rounded-xl border border-zinc-700 bg-zinc-950/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-zinc-300">
                        Draft mode — fill out your profile and click <b className="text-white">Save Profile</b> to choose a plan and pay via GCash / Maya.
                      </p>
                      {profile.username && (
                        <button
                          type="button"
                          onClick={() => setIsPaymentModalOpen(true)}
                          className="rounded-lg border border-[#D4AF37]/50 px-3 py-1.5 text-[11px] font-bold text-[#E8C766] hover:bg-[#D4AF37]/10 transition"
                        >
                          Activate Now
                        </button>
                      )}
                    </div>
                  )}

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

            <div className="h-auto min-h-0 w-[50%] flex-shrink-0 px-1 lg:px-3">
              <div className="mx-auto h-auto min-h-0 max-w-7xl">
                <div
                  ref={livePreviewRef}
                  id="live-preview-section"
                  className="live-panel h-auto min-h-0 scroll-mt-24 pb-6"
                >
                  <TaplyTemplate profile={profile} />
                </div>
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