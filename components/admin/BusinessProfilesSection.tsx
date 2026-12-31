'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import NextImage from 'next/image'
import { isOptimizableImageSrc } from '@/lib/image-utils'
import { useSearchParams } from 'next/navigation'
import { useAdmin } from '@/components/admin/AdminContext'
import AdminProfileEditModal from '@/components/admin/AdminProfileEditModal'
import AdminSearchFilterBar, { FoundersBadge } from '@/components/admin/AdminSearchFilterBar'
import {
  approveOrderAction,
  getSignedReceiptUrlAction,
  rejectOrderAction,
  updateOrderAction,
  uploadAdminImageAction,
} from '@/app/admin/actions'
import {
  DEFAULT_ADMIN_FILTERS,
  SITE_URL,
  buildReminderMessage,
  formatDateTime,
  formatMoney,
  formatShortDate,
  getDisplayName,
  getFoundersClubSet,
  getFulfillmentStatus,
  getMessengerUrl,
  getOnboardingChecklist,
  getOrderLifecycleStatus,
  getPaymentStatus,
  getPlanInfo,
  hasActiveAdminFilters,
  isDemoProfile,
  isFoundersClubMember,
  isSoftDeletedProfile,
  matchesAdminFilters,
  sortPendingOrdersFirst,
  type AdminCardRow,
  type AdminFilterState,
  type AdminProfileRow,
} from '@/lib/admin-helpers'

const PROFILE_BUCKET = 'profile-images'

type Props = {
  profiles: AdminProfileRow[]
  cards: AdminCardRow[]
  loading: boolean
  reload: () => void
  toast: (msg: string) => void
  onProfileUpdated: (updated: AdminProfileRow) => void
}

async function compressQrImage(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const maxWidth = 1000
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
      if (!ctx) return reject(new Error('Canvas not supported'))
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Could not process image'))
          resolve(
            new File([blob], file.name.replace(/\.[^/.]+$/, '') + '.webp', {
              type: 'image/webp',
            })
          )
        },
        'image/webp',
        0.92
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read image file'))
    }
    img.src = objectUrl
  })
}

export default function BusinessProfilesSection({
  profiles,
  cards,
  loading,
  reload,
  toast,
  onProfileUpdated,
}: Props) {
  const { showDemos } = useAdmin()
  const searchParams = useSearchParams()
  const requestedUsername = (searchParams?.get('profile') || '').trim().toLowerCase()

  const [profileFilters, setProfileFilters] = useState<AdminFilterState>(DEFAULT_ADMIN_FILTERS)
  const [filter, setFilter] = useState<'all' | 'incomplete' | 'complete'>('all')
  const [selectedUsername, setSelectedUsername] = useState<string | null>(null)
  const [editTarget, setEditTarget] = useState<AdminProfileRow | null>(null)
  const [reminderUsername, setReminderUsername] = useState<string | null>(null)
  const [reminderText, setReminderText] = useState('')

  const [emailDraft, setEmailDraft] = useState('')
  const [savingEmail, setSavingEmail] = useState(false)
  const [payActionBusy, setPayActionBusy] = useState<string | null>(null)
  const [uploadingQr, setUploadingQr] = useState<'gcash' | 'maya' | null>(null)
  const gcashRef = useRef<HTMLInputElement>(null)
  const mayaRef = useRef<HTMLInputElement>(null)

  const scopedProfiles = useMemo(() => {
    return profiles
      .filter((p) => !isSoftDeletedProfile(p))
      .filter((p) => (showDemos ? true : !isDemoProfile(p)))
  }, [profiles, showDemos])

  const foundersSet = useMemo(() => getFoundersClubSet(profiles), [profiles])

  const baseEnriched = useMemo(() => {
    return scopedProfiles.map((profile) => ({
      profile,
      checklist: getOnboardingChecklist(profile, cards),
      plan: getPlanInfo(profile),
      pay: getPaymentStatus(profile),
      ful: getFulfillmentStatus(profile),
    }))
  }, [scopedProfiles, cards])

  // Matches search + dropdown filters first, keeping pending orders at the top.
  const enriched = useMemo(() => {
    return baseEnriched
      .filter(({ profile }) =>
        matchesAdminFilters(profile, cards, profileFilters, foundersSet)
      )
      .sort((a, b) => sortPendingOrdersFirst(a.profile, b.profile))
  }, [baseEnriched, cards, profileFilters, foundersSet])

  // Open the requested ?profile=username directly (e.g. clicked from Needs Your Attention).
  useEffect(() => {
    if (!requestedUsername) return
    const match = profiles.find((p) => p.username.toLowerCase() === requestedUsername)
    if (match) {
      setSelectedUsername(match.username)
      setEmailDraft(String(match.email || ''))
    }
  }, [requestedUsername, profiles])

  const selectedEntry = useMemo(() => {
    if (!selectedUsername) return null
    const p = profiles.find((row) => row.username.toLowerCase() === selectedUsername.toLowerCase())
    if (!p) return null
    return {
      profile: p,
      checklist: getOnboardingChecklist(p, cards),
      plan: getPlanInfo(p),
      pay: getPaymentStatus(p),
      ful: getFulfillmentStatus(p),
    }
  }, [selectedUsername, profiles, cards])

  const reminderEntry = useMemo(() => {
    if (!reminderUsername) return null
    const p = profiles.find((row) => row.username.toLowerCase() === reminderUsername.toLowerCase())
    if (!p) return null
    return {
      profile: p,
      checklist: getOnboardingChecklist(p, cards),
    }
  }, [reminderUsername, profiles, cards])

  const stats = useMemo(() => {
    const complete = enriched.filter((e) => e.checklist.isComplete).length
    const incomplete = enriched.length - complete
    const withQr = enriched.filter((e) => Boolean(e.profile.gcash_qr_url || e.profile.maya_qr_url)).length
    return { total: enriched.length, complete, incomplete, withQr }
  }, [enriched])

  const filtered = useMemo(() => {
    return enriched.filter(({ checklist }) => {
      if (filter === 'incomplete' && checklist.isComplete) return false
      if (filter === 'complete' && !checklist.isComplete) return false
      return true
    })
  }, [enriched, filter])

  const clearAllProfileFilters = () => {
    setProfileFilters(DEFAULT_ADMIN_FILTERS)
    setFilter('all')
  }

  function openDetail(profile: AdminProfileRow) {
    setSelectedUsername(profile.username)
    setEmailDraft(String(profile.email || ''))
  }

  function openReminder(profile: AdminProfileRow) {
    const checklist = getOnboardingChecklist(profile, cards)
    setReminderUsername(profile.username)
    setReminderText(buildReminderMessage(profile, checklist))
  }

  async function copyProfileLink(username: string) {
    const url = `${SITE_URL}/${username}`
    try {
      await navigator.clipboard.writeText(url)
      toast('Profile link copied!')
    } catch {
      toast('Copy failed')
    }
  }

  async function copyReminderMessage() {
    try {
      await navigator.clipboard.writeText(reminderText)
      toast('Reminder message copied!')
    } catch {
      toast('Copy failed')
    }
  }

  function openReminderEmail(profile: AdminProfileRow) {
    const email = String(profile.email || '').trim()
    if (!email) {
      toast('No email saved for this client yet')
      return
    }
    const subject = 'Complete your TapVinci profile setup'
    window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(reminderText)}`
  }

  async function openReminderMessenger(profile: AdminProfileRow) {
    try {
      await navigator.clipboard.writeText(reminderText)
      toast('Message copied — paste into Messenger')
    } catch {
      toast('Opening Messenger — copy the message above to paste')
    }
    const url = getMessengerUrl(profile)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  async function saveEmailQuickFix() {
    if (!selectedEntry || savingEmail) return
    const profileId = String(selectedEntry.profile.id || '').trim()
    if (!profileId) return toast('This profile has no linked login account')
    const clean = emailDraft.trim().toLowerCase()
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return toast('Enter a valid email address')
    }

    setSavingEmail(true)
    const result = await updateOrderAction(profileId, { email: clean }).catch(() => ({
      ok: false as const,
      error: 'Could not save email.',
    }))
    setSavingEmail(false)
    if (!result.ok) return toast(result.error)

    onProfileUpdated(result.profile as AdminProfileRow)
    toast('Email saved — checklist updated!')
  }

  async function handleOpenReceipt(rawUrl: string) {
    const res = await getSignedReceiptUrlAction(rawUrl).catch(() => null)
    const targetUrl = res && res.ok ? res.url : rawUrl
    if (targetUrl) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer')
    }
  }

  async function handleMarkPaid(profile: AdminProfileRow) {
    const profileId = String(profile.id || '').trim()
    if (!profileId || payActionBusy) return
    setPayActionBusy(profile.username)
    const plan = getPlanInfo(profile)
    const result = await approveOrderAction(profileId).catch(() => ({
      ok: false as const,
      error: 'Could not approve order.',
    }))
    setPayActionBusy(null)
    if (!result.ok) return toast(result.error)
    onProfileUpdated(result.profile as AdminProfileRow)
    if (profile.username) {
      fetch('/api/send-approval-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: profile.username,
          cardCode: result.cardCode ?? undefined,
        }),
        keepalive: true,
      }).catch(() => {})
    }
    toast(
      plan.tier === 'card'
        ? `${profile.username} approved & added to Print Queue!`
        : `${profile.username} approved & profile is now live!`
    )
  }

  async function handleAskResend(profile: AdminProfileRow) {
    const profileId = String(profile.id || '').trim()
    if (!profileId || payActionBusy) return
    const entered = window.prompt(
      `Reject payment for /${profile.username}? Enter rejection reason to save & show the customer:`,
      String(profile.payment_note || '').trim() ||
        'Payment proof could not be verified. Please check your reference and resend.'
    )
    if (entered === null) return

    setPayActionBusy(profile.username)
    const result = await rejectOrderAction(profileId, entered).catch(() => ({
      ok: false as const,
      error: 'Could not reject order.',
    }))
    setPayActionBusy(null)
    if (!result.ok) return toast(result.error)
    onProfileUpdated(result.profile as AdminProfileRow)
    toast(`Rejected ${profile.username} — reason saved & profile kept inactive`)
  }

  async function uploadQrQuickFix(files: FileList | null, kind: 'gcash' | 'maya') {
    if (!files || files.length === 0 || !selectedEntry) return
    const profile = selectedEntry.profile
    const profileId = String(profile.id || '').trim()
    if (!profileId) return toast('This profile has no linked login account')

    const file = files[0]
    if (!file.type.startsWith('image/')) return toast('Please choose an image file')

    setUploadingQr(kind)
    try {
      const compressed = await compressQrImage(file)
      const fd = new FormData()
      fd.append('file', compressed, `${kind}-qr.webp`)
      fd.append('username', profile.username)
      fd.append('kind', kind)
      const uploadResult = await uploadAdminImageAction(fd)
      if (!uploadResult.ok) throw new Error(uploadResult.error)

      const field = kind === 'gcash' ? 'gcash_qr_url' : 'maya_qr_url'
      const result = await updateOrderAction(profileId, { [field]: uploadResult.url })
      if (!result.ok) throw new Error(result.error)

      onProfileUpdated(result.profile as AdminProfileRow)
      toast(`${kind === 'gcash' ? 'GCash' : 'Maya'} QR uploaded — checklist updated!`)
    } catch (err) {
      toast('Upload failed: ' + ((err as Error)?.message || 'unknown error'))
    } finally {
      setUploadingQr(null)
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <div className="ac-stat">
          <p className="text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">
            Active Profiles
          </p>
          <p className="ac-title text-[28px] font-bold text-white mt-2 leading-none">{stats.total}</p>
          <p className="text-[11px] text-[#A1A1A1] mt-2">
            {showDemos ? 'Including demo accounts' : 'Real clients only'}
          </p>
        </div>
        <div className="ac-stat">
          <p className="text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">
            Needs Attention
          </p>
          <p className="ac-title text-[28px] font-bold text-[#FFC21C] mt-2 leading-none">
            {stats.incomplete}
          </p>
          <p className="text-[11px] text-[#A1A1A1] mt-2">Incomplete onboarding checklist</p>
        </div>
        <div className="ac-stat">
          <p className="text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">
            Fully Onboarded
          </p>
          <p className="ac-title text-[28px] font-bold text-[#00D632] mt-2 leading-none">
            {stats.complete}
          </p>
          <p className="text-[11px] text-[#A1A1A1] mt-2">7 of 7 items complete</p>
        </div>
        <div className="ac-stat">
          <p className="text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">
            Payment QR Ready
          </p>
          <p className="ac-title text-[28px] font-bold text-[#D4AF37] mt-2 leading-none">
            {stats.withQr}
          </p>
          <p className="text-[11px] text-[#A1A1A1] mt-2">GCash or Maya QR uploaded</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        {(
          [
            { id: 'all', label: `All (${enriched.length})` },
            { id: 'incomplete', label: `Needs Attention (${stats.incomplete})` },
            { id: 'complete', label: `Complete (${stats.complete})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`ac-chip !h-10 !px-4 ${filter === tab.id ? 'on' : ''}`}
          >
            {tab.label}
          </button>
        ))}
        <button type="button" onClick={reload} className="ac-pill !h-10 ml-auto">
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <AdminSearchFilterBar
        value={profileFilters}
        onChange={setProfileFilters}
        onClear={clearAllProfileFilters}
        shownCount={filtered.length}
        totalCount={baseEnriched.length}
        itemLabel="profiles"
      />

      <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table ac-orders">
            <thead>
              <tr>
                <th>Client</th>
                <th>Profile URL</th>
                <th>Onboarding Progress</th>
                <th>Missing Info</th>
                <th>Card / Order</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500 !py-8">
                    Loading...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500 !py-8">
                    <div className="space-y-3">
                      <p>
                        {scopedProfiles.length === 0
                          ? 'No real client profiles yet (demos hidden while Show demos is OFF).'
                          : 'No profiles match your search.'}
                      </p>
                      {(hasActiveAdminFilters(profileFilters) || filter !== 'all') && (
                        <button type="button" onClick={clearAllProfileFilters} className="ac-mini ac-mini-gold">
                          Clear filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map(({ profile, checklist, plan, pay, ful }) => (
                  <tr
                    key={profile.username}
                    className="ac-row cursor-pointer"
                    onClick={() => openDetail(profile)}
                  >
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="relative w-9 h-9 rounded-full bg-[#121214] border border-[#2A2A2A] overflow-hidden flex items-center justify-center text-xs font-bold text-[#D4AF37] shrink-0">
                          {profile.hero_image || profile.avatar_url ? (
                            <NextImage
                              src={String(profile.hero_image || profile.avatar_url)}
                              alt={getDisplayName(profile)}
                              fill
                              sizes="36px"
                              className="object-cover"
                              unoptimized={!isOptimizableImageSrc(profile.hero_image || profile.avatar_url)}
                            />
                          ) : (
                            getDisplayName(profile).slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-white flex items-center gap-2">
                            <span>{getDisplayName(profile)}</span>
                            {isDemoProfile(profile) && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#FFC21C]/20 text-[#FFC21C]">
                                DEMO
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#A1A1A1]">{profile.email || 'No email'}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Link
                        href={`/${profile.username}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-[#D4AF37] hover:underline font-semibold text-[13px] whitespace-nowrap"
                      >
                        /{profile.username} →
                      </Link>
                      <p className="text-[10px] text-[#6B7280] mt-0.5">
                        Joined {formatShortDate(profile.created_at)}
                      </p>
                    </td>
                    <td className="min-w-[180px]">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-bold text-white">
                          {checklist.completedCount} of {checklist.totalCount} done
                        </span>
                        <span
                          className={`font-bold ${
                            checklist.isComplete ? 'text-[#00D632]' : 'text-[#FFC21C]'
                          }`}
                        >
                          {checklist.percent}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#1E1E20] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${checklist.percent}%`,
                            background: checklist.isComplete ? '#00D632' : '#D4AF37',
                          }}
                        />
                      </div>
                    </td>
                    <td>
                      {checklist.isComplete ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#00D632]">
                          <i className="fa-solid fa-circle-check" aria-hidden="true" />
                          All complete
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1 max-w-[260px]">
                          {checklist.missingLabels.map((m) => (
                            <span
                              key={m}
                              className="text-[10px] px-2 py-0.5 rounded-full bg-[#121214] border border-[#2A2A2A] text-[#FFC21C]"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      <p className="text-[11px] font-semibold text-white">
                        {checklist.linkedCard?.card_code || 'No card linked'}
                      </p>
                      <p className="text-[10px] text-[#A1A1A1] uppercase mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>
                          {plan.label} · {getOrderLifecycleStatus(profile)} ·{' '}
                          {ful === 'completed' ? 'fulfilled' : ful}
                        </span>
                        {isFoundersClubMember(profile, foundersSet) && <FoundersBadge />}
                      </p>
                      {pay === 'failed' && profile.payment_note && (
                        <p
                          className="text-[10px] text-red-300 mt-0.5 max-w-[220px] truncate"
                          title={String(profile.payment_note)}
                        >
                          Rejected: {String(profile.payment_note)}
                        </p>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditTarget(profile)}
                          className="ac-mini ac-mini-gold"
                        >
                          <i className="fa-solid fa-pen mr-1" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openDetail(profile)}
                          className="ac-mini"
                        >
                          Checklist
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyProfileLink(profile.username)}
                          className="ac-mini"
                        >
                          Copy link
                        </button>
                        <button
                          type="button"
                          onClick={() => openReminder(profile)}
                          className="ac-mini"
                        >
                          Send reminder
                        </button>
                        {!isDemoProfile(profile) && pay !== 'paid' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleMarkPaid(profile)}
                              disabled={payActionBusy === profile.username}
                              className="ac-mini ac-mini-gold disabled:opacity-50"
                            >
                              {payActionBusy === profile.username ? 'Saving...' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleAskResend(profile)}
                              disabled={payActionBusy === profile.username}
                              className="ac-mini ac-mini-red disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Business Profile Detail Modal */}
      {selectedEntry && (
        <div
          className="admin-edit-modal"
          onClick={() => setSelectedUsername(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Business profile ${selectedEntry.profile.username}`}
        >
          <div
            className="admin-edit-card flex flex-col"
            style={{ maxWidth: 680, maxHeight: '90vh', overflow: 'hidden' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#1E1E20] shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-white font-bold text-lg truncate">
                    {getDisplayName(selectedEntry.profile)}
                  </h3>
                  {isDemoProfile(selectedEntry.profile) && (
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#FFC21C]/20 text-[#FFC21C]">
                      DEMO
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#D4AF37] mt-0.5">
                  {SITE_URL}/{selectedEntry.profile.username}
                </p>
                <p className="text-[11px] text-[#A1A1A1] mt-1">
                  {selectedEntry.plan.label} · Payment: {selectedEntry.pay.toUpperCase()} ·
                  Fulfillment: {selectedEntry.ful.toUpperCase()}
                  {selectedEntry.checklist.linkedCard?.card_code
                    ? ` · Card: ${selectedEntry.checklist.linkedCard.card_code}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUsername(null)}
                aria-label="Close"
                className="w-8 h-8 bg-[#1E1E20] rounded-full flex items-center justify-center text-gray-400 hover:text-white shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto flex-1 min-h-0 py-4 pr-1 space-y-5">
              {/* Primary Action Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyProfileLink(selectedEntry.profile.username)}
                  className="ac-pill !h-10"
                >
                  <i className="fa-regular fa-copy mr-2" aria-hidden="true" />
                  Copy profile link
                </button>
                <button
                  type="button"
                  onClick={() => openReminder(selectedEntry.profile)}
                  className="h-10 px-4 rounded-full bg-[#E8C766] hover:bg-[#D4AF37] text-black font-bold text-xs transition"
                >
                  <i className="fa-solid fa-paper-plane mr-2" aria-hidden="true" />
                  Send reminder
                </button>
                <a
                  href={`/${selectedEntry.profile.username}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ac-mini !h-10 !inline-flex items-center !rounded-full !px-4"
                >
                  Open live profile →
                </a>
                <button
                  type="button"
                  onClick={() => setEditTarget(selectedEntry.profile)}
                  className="ac-mini ac-mini-gold !h-10 !inline-flex items-center !rounded-full !px-4"
                >
                  <i className="fa-solid fa-pen mr-2" aria-hidden="true" />
                  Edit profile
                </button>
              </div>

              {/* Payment Verification (manual Mark as Paid for friends nearby or pending submissions) */}
              {!isDemoProfile(selectedEntry.profile) && (
                <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#0A0A0A] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] uppercase tracking-[1.5px] text-[#D4AF37] font-bold">
                        Payment &amp; Activation
                      </p>
                      <p className="text-xs text-[#A1A1A1] mt-1">
                        Plan: <b className="text-white">{selectedEntry.plan.label}</b> (
                        {formatMoney(selectedEntry.plan.amount)}) · Status:{' '}
                        <b
                          className={
                            selectedEntry.pay === 'paid'
                              ? 'text-[#00D632]'
                              : selectedEntry.pay === 'pending'
                                ? 'text-[#FFC21C]'
                                : 'text-red-300'
                          }
                        >
                          {getOrderLifecycleStatus(selectedEntry.profile).toUpperCase()}
                        </b>
                      </p>
                      {selectedEntry.pay === 'failed' && selectedEntry.profile.payment_note && (
                        <p className="text-xs text-red-300 mt-1">
                          Rejection reason: {String(selectedEntry.profile.payment_note)}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedEntry.pay !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => void handleAskResend(selectedEntry.profile)}
                          disabled={payActionBusy === selectedEntry.profile.username}
                          className="ac-mini ac-mini-red disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                      {selectedEntry.pay !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => void handleMarkPaid(selectedEntry.profile)}
                          disabled={payActionBusy === selectedEntry.profile.username}
                          className="ac-mini ac-mini-gold disabled:opacity-50"
                        >
                          {payActionBusy === selectedEntry.profile.username
                            ? 'Saving...'
                            : 'Approve'}
                        </button>
                      )}
                    </div>
                  </div>

                  {(selectedEntry.profile.payment_reference ||
                    selectedEntry.profile.payment_receipt_url ||
                    selectedEntry.profile.receipt_url ||
                    selectedEntry.profile.payment_submitted_at) && (
                    <div className="rounded-xl border border-[#1E1E1E] bg-[#121214] px-3 py-2.5 text-xs text-[#A1A1A1] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span>
                          Method:{' '}
                          <b className="text-white uppercase">
                            {String(selectedEntry.profile.payment_method || '-')}
                          </b>{' '}
                          · Ref:{' '}
                          <b className="font-mono text-[#FFC21C]">
                            {String(selectedEntry.profile.payment_reference || 'None')}
                          </b>
                        </span>
                        {selectedEntry.profile.payment_submitted_at && (
                          <span className="ml-2">
                            · Submitted {formatDateTime(selectedEntry.profile.payment_submitted_at)}
                          </span>
                        )}
                      </div>
                      {(selectedEntry.profile.payment_receipt_url ||
                        selectedEntry.profile.receipt_url) && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleOpenReceipt(
                              String(
                                selectedEntry.profile.payment_receipt_url ||
                                  selectedEntry.profile.receipt_url
                              )
                            )
                          }
                          className="ac-mini !inline-flex items-center"
                        >
                          View Private Receipt →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 7-Item Onboarding Checklist */}
              <div className="rounded-2xl border border-[#2A2A2A] bg-[#0A0A0A] p-4">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <p className="text-[10px] uppercase tracking-[1.5px] text-[#D4AF37] font-bold">
                    Onboarding Checklist
                  </p>
                  <span className="text-xs font-bold text-white">
                    {selectedEntry.checklist.completedCount} of{' '}
                    {selectedEntry.checklist.totalCount} done ({selectedEntry.checklist.percent}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#1E1E20] overflow-hidden mb-4">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${selectedEntry.checklist.percent}%`,
                      background: selectedEntry.checklist.isComplete ? '#00D632' : '#D4AF37',
                    }}
                  />
                </div>
                <ul className="space-y-2">
                  {selectedEntry.checklist.items.map((item) => (
                    <li
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[#121214] border border-[#1E1E1E] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 ${
                            item.done
                              ? 'bg-[#00D632]/20 text-[#00D632]'
                              : 'bg-[#FFC21C]/15 text-[#FFC21C]'
                          }`}
                        >
                          <i
                            className={`fa-solid ${item.done ? 'fa-check' : 'fa-circle-exclamation'}`}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="text-[13px] font-medium text-white truncate">
                          {item.label}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          item.done ? 'text-[#00D632]' : 'text-[#FFC21C]'
                        }`}
                      >
                        {item.done ? item.detail || 'Done' : 'Missing'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Quick fix Email / GCash / Maya QR right from Business Profile */}
              <div className="rounded-2xl border border-[#2A2A2A] bg-[#0A0A0A] p-4 space-y-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[1.5px] text-[#D4AF37] font-bold">
                    Quick Fix Missing Info
                  </p>
                  <p className="text-[11px] text-[#A1A1A1] mt-0.5">
                    Updating email or uploading a payment QR automatically clears this item from
                    Needs Your Attention.
                  </p>
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-gray-400 mb-1.5">
                    Client Email
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={emailDraft}
                      onChange={(e) => setEmailDraft(e.target.value)}
                      placeholder="client@email.com"
                      className="flex-1 h-10 bg-[#1A1A1D] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-xl px-3 text-sm text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void saveEmailQuickFix()}
                      disabled={savingEmail}
                      className="h-10 px-4 rounded-xl bg-[#E8C766] hover:bg-[#D4AF37] text-black font-bold text-xs disabled:opacity-50"
                    >
                      {savingEmail ? 'Saving...' : 'Save Email'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <input
                      ref={gcashRef}
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        void uploadQrQuickFix(e.target.files, 'gcash')
                        e.target.value = ''
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => gcashRef.current?.click()}
                      disabled={uploadingQr !== null}
                      className="w-full h-11 rounded-xl border border-dashed border-[#3A3A3C] hover:border-[#D4AF37] bg-[#121214] text-xs font-semibold text-white flex items-center justify-center gap-2 transition disabled:opacity-50"
                    >
                      <i className="fa-solid fa-qrcode text-[#D4AF37]" aria-hidden="true" />
                      {uploadingQr === 'gcash'
                        ? 'Uploading GCash QR...'
                        : selectedEntry.profile.gcash_qr_url
                          ? 'Replace GCash QR'
                          : 'Upload GCash QR'}
                    </button>
                  </div>
                  <div>
                    <input
                      ref={mayaRef}
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        void uploadQrQuickFix(e.target.files, 'maya')
                        e.target.value = ''
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => mayaRef.current?.click()}
                      disabled={uploadingQr !== null}
                      className="w-full h-11 rounded-xl border border-dashed border-[#3A3A3C] hover:border-[#D4AF37] bg-[#121214] text-xs font-semibold text-white flex items-center justify-center gap-2 transition disabled:opacity-50"
                    >
                      <i className="fa-solid fa-qrcode text-[#00D632]" aria-hidden="true" />
                      {uploadingQr === 'maya'
                        ? 'Uploading Maya QR...'
                        : selectedEntry.profile.maya_qr_url
                          ? 'Replace Maya QR'
                          : 'Upload Maya QR'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Send Reminder Modal — never auto-sends */}
      {reminderEntry && (
        <div
          className="admin-delete-modal"
          onClick={() => setReminderUsername(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Send reminder to ${reminderEntry.profile.username}`}
        >
          <div
            className="admin-delete-card"
            style={{ maxWidth: 540, textAlign: 'left' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h3 className="text-white font-bold text-[16px]">
                  Send Reminder — {getDisplayName(reminderEntry.profile)}
                </h3>
                <p className="text-[11px] text-[#A1A1A1] mt-0.5">
                  Review the exact message before copying or opening Email / Messenger. Nothing is
                  sent automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReminderUsername(null)}
                aria-label="Close"
                className="w-8 h-8 bg-[#1E1E20] rounded-full flex items-center justify-center text-gray-400 hover:text-white shrink-0"
              >
                ✕
              </button>
            </div>

            <textarea
              rows={9}
              value={reminderText}
              onChange={(e) => setReminderText(e.target.value)}
              aria-label="Reminder message"
              className="w-full rounded-xl bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none p-3 text-xs leading-relaxed text-white"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4">
              <button
                type="button"
                onClick={() => void copyReminderMessage()}
                className="h-11 rounded-xl bg-[#1E1E20] border border-[#2A2A2A] hover:border-[#D4AF37] text-white text-xs font-bold transition"
              >
                <i className="fa-regular fa-copy mr-1.5" aria-hidden="true" />
                Copy Message
              </button>
              <button
                type="button"
                onClick={() => openReminderEmail(reminderEntry.profile)}
                disabled={!reminderEntry.profile.email}
                className="h-11 rounded-xl bg-[#E8C766] hover:bg-[#D4AF37] text-black text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <i className="fa-regular fa-envelope mr-1.5" aria-hidden="true" />
                {reminderEntry.profile.email ? 'Open Email' : 'No Email'}
              </button>
              <button
                type="button"
                onClick={() => void openReminderMessenger(reminderEntry.profile)}
                className="h-11 rounded-xl bg-[#006AFF] hover:brightness-110 text-white text-xs font-bold transition"
              >
                <i className="fa-brands fa-facebook-messenger mr-1.5" aria-hidden="true" />
                Messenger
              </button>
            </div>
          </div>
        </div>
      )}
      <AdminProfileEditModal
        profile={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={reload}
        toast={toast}
      />
    </>
  )
}
