'use client'

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useAdmin } from '@/components/admin/AdminContext'
import AdminSearchFilterBar, {
  AdminEmptyFilterState,
  FoundersBadge,
} from '@/components/admin/AdminSearchFilterBar'
import { AdminSingleOrderModal, AdminBulkTeamModal } from '@/components/admin/AdminOrderModals'
import {
  approveOrderAction,
  getSignedReceiptUrlAction,
  listAdminDashboardDataAction,
  rejectOrderAction,
} from '../actions'
import {
  DEFAULT_ADMIN_FILTERS,
  FULFILLMENT_STAGES,
  formatDateTime,
  formatMoney,
  formatShortDate,
  getDisplayName,
  getFoundersClubSet,
  getFulfillmentStatus,
  getOnboardingChecklist,
  getOrderLifecycleStatus,
  getOrderNumber,
  getPaymentStatus,
  getPlanAmount,
  getPlanInfo,
  hasActiveAdminFilters,
  isCardToPrint,
  isDemoProfile,
  isFoundersClubMember,
  isInPrintQueue,
  isPendingVerification,
  isSoftDeletedProfile,
  matchesAdminFilters,
  parseValidDate,
  sortPendingOrdersFirst,
  type AdminCardRow,
  type AdminFilterState,
  type AdminProfileRow,
  type FulfillmentStatus,
} from '@/lib/admin-helpers'

type Review = { rating: number }

const DEMO_BADGE_STYLE = { background: 'rgba(255,194,28,0.2)', color: '#FFC21C' } as const
const DEMO_PAY_STYLE = { background: '#1E1E1E', color: '#A1A1A1', borderColor: '#2A2A2A' } as const

export default function AdminOverview() {
  const { authed, authChecked, showDemos } = useAdmin()
  const [profiles, setProfiles] = useState<AdminProfileRow[]>([])
  const [cards, setCards] = useState<AdminCardRow[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState<AdminFilterState>(DEFAULT_ADMIN_FILTERS)
  const [payActionBusy, setPayActionBusy] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [singleOrderOpen, setSingleOrderOpen] = useState(false)
  const [bulkOrderOpen, setBulkOrderOpen] = useState(false)

  const existingUsernamesSet = useMemo(
    () =>
      new Set(
        profiles
          .map((p) => String(p.username || '').trim().toLowerCase())
          .filter(Boolean)
      ),
    [profiles]
  )

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2400)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')

    const res = await listAdminDashboardDataAction().catch(() => ({
      ok: false as const,
      error: 'Could not load admin data.',
    }))
    if (!res.ok) {
      setError(res.error)
    } else {
      setProfiles((res.profiles as AdminProfileRow[]) || [])
      setCards(res.cards)
      setReviews((res.reviews as Review[]) || [])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    if (authed) void load()
  }, [authed, load])

  const foundersSet = useMemo(() => getFoundersClubSet(profiles), [profiles])

  const d = useMemo(() => {
    const nonDeleted = profiles.filter((p) => !isSoftDeletedProfile(p))
    const active = nonDeleted.filter((p) => p.is_active !== false)
    const demo = active.filter(isDemoProfile)
    const realActive = active.filter((p) => !isDemoProfile(p))
    const realAll = nonDeleted.filter((p) => !isDemoProfile(p))
    const visible = showDemos ? active : realActive

    const filteredRealActive = realActive.filter((p) =>
      matchesAdminFilters(p, cards, filters, foundersSet)
    )
    const filteredRealAll = realAll.filter((p) =>
      matchesAdminFilters(p, cards, filters, foundersSet)
    )
    const filteredVisible = visible.filter((p) =>
      matchesAdminFilters(p, cards, filters, foundersSet)
    )
    const paidReal = filteredRealActive.filter((p) => getPaymentStatus(p) === 'paid')

    const now = new Date()
    const sameMonth = (v?: string | null, back = 0) => {
      const x = parseValidDate(v)
      const t = new Date(now.getFullYear(), now.getMonth() - back, 1)
      return !!x && x.getFullYear() === t.getFullYear() && x.getMonth() === t.getMonth()
    }

    const months = Array.from({ length: 6 }, (_, i) => {
      const back = 5 - i
      const label = new Date(now.getFullYear(), now.getMonth() - back, 1).toLocaleDateString('en-US', {
        month: 'short',
      })
      const rows = paidReal.filter((p) => sameMonth(p.created_at, back))
      return {
        label,
        orders: rows.length,
        revenue: rows.reduce((s, p) => s + getPlanAmount(p), 0),
      }
    })

    // Pipeline counts match the filtered visible scope (real-only when Show demos is OFF)
    // and use the single source of truth getFulfillmentStatus().
    const byFul: Record<FulfillmentStatus, number> = {
      pending: 0,
      printing: 0,
      shipped: 0,
      completed: 0,
    }
    filteredVisible.forEach((p) => {
      byFul[getFulfillmentStatus(p)] += 1
    })

    // Cards to Print = count of real Card + Digital orders where Payment is Paid and Fulfillment is Pending.
    const toPrint = filteredRealActive.filter(isCardToPrint).length
    const printQueueCount = filteredRealActive.filter(isInPrintQueue).length
    const printing = filteredRealActive.filter(
      (p) => getPaymentStatus(p) === 'paid' && getFulfillmentStatus(p) === 'printing'
    ).length
    const toDeliver = filteredRealActive.filter(
      (p) => getPaymentStatus(p) === 'paid' && getFulfillmentStatus(p) === 'shipped'
    ).length
    const awaitingPay = filteredRealAll.filter((p) => getPaymentStatus(p) === 'pending').length
    const failedPay = filteredRealAll.filter((p) => getPaymentStatus(p) === 'failed').length

    // New payment to verify: non-demo profiles with payment_status === 'pending' (newest first).
    const pendingVerifications = filteredRealAll
      .filter(isPendingVerification)
      .sort(sortPendingOrdersFirst)

    const orderRowsPool = showDemos ? nonDeleted : realAll
    const recentOrders = orderRowsPool
      .filter((p) => matchesAdminFilters(p, cards, filters, foundersSet))
      .sort(sortPendingOrdersFirst)
      .slice(0, 6)

    const allIncompleteProfiles = visible
      .map((p) => ({ profile: p, checklist: getOnboardingChecklist(p, cards) }))
      .filter((entry) => !entry.checklist.isComplete)

    const incompleteProfiles = filteredVisible
      .map((p) => ({ profile: p, checklist: getOnboardingChecklist(p, cards) }))
      .filter((entry) => !entry.checklist.isComplete)

    const revenue = paidReal.reduce((s, p) => s + getPlanAmount(p), 0)

    return {
      active,
      real: realActive,
      demo,
      visible: filteredVisible,
      unfilteredVisibleCount: visible.length,
      months,
      byFul,
      revenue,
      monthRevenue: months[5].revenue,
      monthOrders: months[5].orders,
      avgOrder: paidReal.length ? revenue / paidReal.length : 0,
      awaitingPay,
      failedPay,
      toPrint,
      printQueueCount,
      printing,
      toDeliver,
      pendingVerifications,
      allIncompleteCount: allIncompleteProfiles.length,
      incompleteProfiles,
      recent: recentOrders,
    }
  }, [profiles, cards, showDemos, filters, foundersSet])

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
      error: 'Could not reach the server.',
    }))
    setPayActionBusy(null)
    if (!result.ok) return showToast('Failed: ' + result.error)
    setProfiles((list) =>
      list.map((r) => (r.id === profileId ? { ...r, ...(result.profile as AdminProfileRow) } : r))
    )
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
    showToast(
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
      error: 'Could not reach the server.',
    }))
    setPayActionBusy(null)
    if (!result.ok) return showToast('Failed: ' + result.error)
    setProfiles((list) =>
      list.map((r) => (r.id === profileId ? { ...r, ...(result.profile as AdminProfileRow) } : r))
    )
    showToast(`Rejected ${profile.username} — reason saved & profile kept inactive`)
  }

  const reviewAvg = reviews.length
    ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
    : 0
  const maxRev = Math.max(1, ...d.months.map((m) => m.revenue))

  if (!authChecked) return <div className="min-h-screen bg-[#050505]" />
  if (!authed) return <div className="min-h-screen bg-[#050505]" />

  const orderAlerts = [
    {
      n: d.toPrint,
      text: 'paid orders ready to print (Pending)',
      icon: 'fa-print',
      tone: '#D4AF37',
      cta: 'Open Print Queue',
      href: '/admin/nfc#print-queue',
    },
    {
      n: d.awaitingPay,
      text: 'orders waiting for payment confirmation',
      icon: 'fa-hourglass-half',
      tone: '#FFC21C',
      cta: 'Review payments',
      href: '/admin?pay=pending',
    },
    {
      n: d.failedPay,
      text: 'failed payments to follow up',
      icon: 'fa-triangle-exclamation',
      tone: '#f87171',
      cta: 'Review failed',
      href: '/admin?pay=failed',
    },
    {
      n: d.printing,
      text: 'orders currently printing — ready to ship',
      icon: 'fa-box',
      tone: '#c084fc',
      cta: 'Mark shipped',
      href: '/admin?ful=printing',
    },
    {
      n: d.toDeliver,
      text: 'shipped orders — mark completed once delivered',
      icon: 'fa-truck',
      tone: '#4da3ff',
      cta: 'Mark completed',
      href: '/admin?ful=shipped',
    },
  ].filter((t) => t.n > 0)

  const badge = (cls: string, text: string, style?: CSSProperties) => (
    <span className={`ac-badge ${cls} !cursor-default`} style={style}>
      {text}
    </span>
  )
  const demoCount = d.demo.length
  const hasRevenue = d.months.some((m) => m.revenue > 0)
  const hasAttention =
    d.pendingVerifications.length > 0 ||
    orderAlerts.length > 0 ||
    d.incompleteProfiles.length > 0

  return (
    <div className="min-h-screen bg-[#050505] text-white p-4 md:p-8">
      <div className="max-w-[1400px] mx-auto">
        <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
          <div>
            <h1 className="ac-title text-2xl md:text-[28px] font-bold">Overview</h1>
            <p className="text-[12px] text-[#A1A1A1] mt-1">
              Revenue, fulfillment queue, incomplete client profiles, and latest orders at a glance
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/nfc#print-queue" className="ac-pill">
              Print Queue ({d.printQueueCount})
            </Link>
            <Link href="/admin" className="ac-pill">
              Orders &amp; Sales
            </Link>
            <button onClick={load} className="ac-pill">
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {error && (
          <div
            className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm px-4 py-3"
            role="alert"
          >
            Could not load profiles: {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
          {[
            {
              label: 'Total Sales Revenue',
              value: formatMoney(d.revenue),
              sub:
                d.real.length === 0
                  ? 'No real sales yet (demos excluded)'
                  : `Average order ${formatMoney(d.avgOrder)} (real orders only)`,
              icon: 'fa-wallet',
              tone: '#D4AF37',
            },
            {
              label: 'This Month',
              value: formatMoney(d.monthRevenue),
              sub: `${d.monthOrders} paid real order${d.monthOrders === 1 ? '' : 's'} this month`,
              icon: 'fa-calendar-check',
              tone: '#00D632',
            },
            {
              label: 'Cards To Print',
              value: String(d.toPrint),
              sub: `${d.printing} printing now · Paid + Pending real orders`,
              icon: 'fa-print',
              tone: '#FFC21C',
            },
            {
              label: 'Awaiting Payment',
              value: String(d.awaitingPay),
              sub: d.failedPay ? `${d.failedPay} failed` : 'No failed payments',
              icon: 'fa-hourglass-half',
              tone: '#007DFE',
            },
          ].map((c) => (
            <div key={c.label} className="ac-stat">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">
                  {c.label}
                </p>
                <span
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[13px] shrink-0"
                  style={{ background: `${c.tone}1F`, color: c.tone }}
                >
                  <i className={`fa-solid ${c.icon}`} aria-hidden="true" />
                </span>
              </div>
              <p className="ac-title text-[28px] font-bold text-white mt-2 leading-none">{c.value}</p>
              <p className="text-[11px] text-[#A1A1A1] mt-2">{c.sub}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
          {/* Actionable Needs your attention */}
          <section className="xl:col-span-2 bg-[#121214] border border-[#1E1E1E] rounded-2xl p-5">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="ac-title text-lg font-bold">Needs your attention</h2>
                <p className="text-[11px] text-[#A1A1A1] mt-0.5">
                  Click any order alert or incomplete profile to fix missing info or send a reminder
                </p>
              </div>
              <Link href="/admin/profiles" className="ac-mini ac-mini-gold !inline-flex items-center">
                All Profiles →
              </Link>
            </div>

            <AdminSearchFilterBar
              compact
              value={filters}
              onChange={setFilters}
              onClear={() => setFilters(DEFAULT_ADMIN_FILTERS)}
              shownCount={d.incompleteProfiles.length}
              totalCount={d.allIncompleteCount}
              itemLabel="incomplete profiles"
            />

            {!hasAttention ? (
              hasActiveAdminFilters(filters) ? (
                <AdminEmptyFilterState
                  message="No items match your search."
                  hasActiveFilters={true}
                  onClear={() => setFilters(DEFAULT_ADMIN_FILTERS)}
                />
              ) : (
                <p className="rounded-xl border border-dashed border-[#2A2A2A] p-6 text-center text-sm text-[#A1A1A1]">
                  <i className="fa-solid fa-circle-check text-[#00D632] mr-2" aria-hidden="true" />
                  All caught up — no pending actions or incomplete profiles.
                </p>
              )
            ) : (
              <div className="space-y-4">
                {d.pendingVerifications.length > 0 && (
                  <div>
                    <p className="text-[10px] uppercase tracking-[1.5px] text-[#FFC21C] font-bold mb-2">
                      New payment to verify ({d.pendingVerifications.length})
                    </p>
                    <ul className="space-y-2.5">
                      {d.pendingVerifications.map((p) => {
                        const plan = getPlanInfo(p)
                        const receipt = String(p.payment_receipt_url || p.receipt_url || '').trim()
                        const busy = payActionBusy === p.username
                        return (
                          <li
                            key={p.username}
                            className="rounded-xl bg-[#0A0A0A] border border-[#D4AF37]/35 p-3.5 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[13px] font-bold text-white">
                                    {getDisplayName(p)}
                                  </span>
                                  <Link
                                    href={`/admin/profiles?profile=${encodeURIComponent(p.username)}`}
                                    className="text-[11px] text-[#D4AF37] hover:underline"
                                  >
                                    /{p.username}
                                  </Link>
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#FFC21C] font-bold">
                                    {plan.label} · {formatMoney(plan.amount)}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#A1A1A1] mt-1">
                                  Method:{' '}
                                  <b className="text-white uppercase">
                                    {String(p.payment_method || 'gcash')}
                                  </b>{' '}
                                  · Ref:{' '}
                                  <b className="font-mono text-[#FFC21C]">
                                    {String(p.payment_reference || 'Not provided')}
                                  </b>{' '}
                                  · Submitted{' '}
                                  {formatDateTime(p.payment_submitted_at || p.created_at)}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {receipt && (
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenReceipt(receipt)}
                                    className="ac-mini !inline-flex items-center"
                                  >
                                    <i className="fa-solid fa-receipt mr-1.5" aria-hidden="true" />
                                    Receipt
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleAskResend(p)}
                                  disabled={busy}
                                  className="ac-mini ac-mini-red disabled:opacity-50"
                                >
                                  Reject
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleMarkPaid(p)}
                                  disabled={busy}
                                  className="ac-mini ac-mini-gold disabled:opacity-50"
                                >
                                  {busy ? 'Saving...' : 'Approve'}
                                </button>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}

                {orderAlerts.length > 0 && (
                  <ul className="space-y-2">
                    {orderAlerts.map((t) => (
                      <li key={t.text}>
                        <Link
                          href={t.href}
                          className="flex items-center gap-3 rounded-xl bg-[#0A0A0A] border border-[#1E1E1E] hover:border-[#D4AF37]/50 px-3 py-2.5 transition"
                        >
                          <span
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[12px] shrink-0"
                            style={{ background: `${t.tone}1F`, color: t.tone }}
                          >
                            <i className={`fa-solid ${t.icon}`} aria-hidden="true" />
                          </span>
                          <p className="text-[13px] flex-1">
                            <b className="text-white">{t.n}</b>{' '}
                            <span className="text-[#A1A1A1]">{t.text}</span>
                          </p>
                          <span className="ac-mini ac-mini-gold !inline-flex items-center">
                            {t.cta} →
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

                {d.incompleteProfiles.length > 0 && (
                  <div>
                    <p className="text-[10px] uppercase tracking-[1.5px] text-[#D4AF37] font-bold mb-2">
                      Incomplete Client Profiles ({d.incompleteProfiles.length})
                    </p>
                    <ul className="space-y-2">
                      {d.incompleteProfiles.map(({ profile, checklist }) => (
                        <li key={profile.username}>
                          <Link
                            href={`/admin/profiles?profile=${encodeURIComponent(profile.username)}`}
                            className="flex flex-wrap items-center gap-3 rounded-xl bg-[#0A0A0A] border border-[#1E1E1E] hover:border-[#D4AF37]/60 px-3.5 py-3 transition group"
                          >
                            <span className="w-8 h-8 rounded-full bg-[#FFC21C]/15 text-[#FFC21C] flex items-center justify-center text-[12px] font-bold shrink-0">
                              {checklist.completedCount}/{checklist.totalCount}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] font-bold text-white group-hover:text-[#D4AF37] transition">
                                  {getDisplayName(profile)}
                                </span>
                                <span className="text-[11px] text-[#A1A1A1]">/{profile.username}</span>
                                {isFoundersClubMember(profile, foundersSet) && <FoundersBadge />}
                                {isDemoProfile(profile) && (
                                  <span
                                    className="demo-badge text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                                    style={DEMO_BADGE_STYLE}
                                  >
                                    DEMO
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                {checklist.missingLabels.map((missing) => (
                                  <span
                                    key={missing}
                                    className="text-[10px] px-2 py-0.5 rounded-full bg-[#1E1E20] border border-[#2A2A2A] text-[#FFC21C]"
                                  >
                                    Missing: {missing}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <span className="ac-mini ac-mini-gold !inline-flex items-center shrink-0">
                              Open profile →
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Fulfillment pipeline + reviews */}
          <section className="bg-[#121214] border border-[#1E1E1E] rounded-2xl p-5">
            <h2 className="ac-title text-lg font-bold">Fulfillment pipeline</h2>
            <p className="text-[11px] text-[#A1A1A1] mt-0.5 mb-4">
              {d.visible.length} {showDemos ? 'active orders (incl. demos)' : 'active real orders'}
            </p>
            <div className="space-y-3">
              {FULFILLMENT_STAGES.map((f) => (
                <Link key={f} href={`/admin?ful=${f}`} className="block group">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="uppercase tracking-[1.2px] text-[#A1A1A1] group-hover:text-[#D4AF37] font-bold transition">
                      {f}
                    </span>
                    <b>{d.byFul[f]}</b>
                  </div>
                  <div className="h-2 rounded-full bg-[#1E1E20] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D4AF37] transition-all duration-300"
                      style={{
                        width: `${d.visible.length ? (d.byFul[f] / d.visible.length) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </Link>
              ))}
            </div>
            {!showDemos && demoCount > 0 && (
              <p className="text-[10px] text-[#6B7280] mt-3">
                {demoCount} demo account{demoCount === 1 ? '' : 's'} hidden (Show demos is OFF)
              </p>
            )}
            <div className="mt-5 pt-4 border-t border-[#1E1E1E] flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">
                  Reviews
                </p>
                <p className="ac-title text-xl font-bold mt-0.5">
                  {reviews.length ? reviewAvg : '-'}{' '}
                  <span className="text-[#D4AF37] text-base">★</span>{' '}
                  <span className="text-[11px] text-[#A1A1A1] font-normal">({reviews.length})</span>
                </p>
              </div>
              <a
                href="/reviews"
                target="_blank"
                rel="noopener noreferrer"
                className="ac-mini ac-mini-gold !inline-flex items-center"
              >
                View page →
              </a>
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {/* Revenue chart */}
          <section className="bg-[#121214] border border-[#1E1E1E] rounded-2xl p-5">
            <h2 className="ac-title text-lg font-bold">Revenue - last 6 months</h2>
            <p className="text-[11px] text-[#A1A1A1] mt-0.5 mb-4">
              Paid real orders only (demos excluded), by signup month
            </p>
            <div className="flex items-end gap-3 h-40" role="img" aria-label="Revenue by month">
              {d.months.map((m) => (
                <div
                  key={m.label}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                  title={`${m.label}: ${formatMoney(m.revenue)} (${m.orders} orders)`}
                >
                  <span className="text-[9px] text-[#A1A1A1]">
                    {m.revenue ? '₱' + m.revenue.toLocaleString('en-PH') : ''}
                  </span>
                  <div
                    className="w-full rounded-t-md bg-gradient-to-t from-[#D4AF37]/40 to-[#FFC21C]"
                    style={{
                      height: `${Math.max(m.revenue ? 6 : 2, (m.revenue / maxRev) * 100)}%`,
                      opacity: m.revenue ? 1 : 0.25,
                    }}
                  />
                  <span className="text-[10px] uppercase tracking-[1px] text-[#A1A1A1]">
                    {m.label}
                  </span>
                </div>
              ))}
            </div>
            {!hasRevenue && (
              <p className="text-[11px] text-[#A1A1A1] text-center mt-3">No real revenue yet</p>
            )}
          </section>

          {/* Recent orders */}
          <section className="xl:col-span-2 bg-[#121214] border border-[#1E1E1E] rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="ac-title text-lg font-bold">Recent orders</h2>
                <p className="text-[11px] text-[#A1A1A1] mt-0.5">
                  {showDemos
                    ? 'Newest 5 profiles (demos tagged — excluded from sales)'
                    : 'Your 5 newest real client orders (demos hidden)'}
                </p>
              </div>
              <Link href="/admin" className="ac-mini ac-mini-gold !inline-flex items-center">
                All orders →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="admin-table ac-orders">
                <thead>
                  <tr>
                    <th scope="col">Order #</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Payment</th>
                    <th scope="col">Fulfillment</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="text-center text-gray-500 !py-8">
                        Loading...
                      </td>
                    </tr>
                  ) : d.recent.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center !py-8">
                        <p className="text-white font-bold">No real orders yet</p>
                        <p className="text-[11px] text-[#A1A1A1] mt-1">
                          {demoCount} demo account{demoCount === 1 ? '' : 's'} hidden while Show
                          demos is OFF
                        </p>
                      </td>
                    </tr>
                  ) : (
                    d.recent.map((p) => {
                      const demoRow = isDemoProfile(p)
                      const pay = getPaymentStatus(p)
                      const ful = getFulfillmentStatus(p)
                      const status = getOrderLifecycleStatus(p)
                      const payLabel =
                        status === 'rejected'
                          ? 'REJECTED'
                          : status === 'fulfilled'
                            ? 'FULFILLED'
                            : pay.toUpperCase()
                      const badgeCls =
                        status === 'fulfilled'
                          ? 'ac-pay-paid'
                          : `ac-pay-${pay}`
                      return (
                        <tr key={p.username} className="ac-row">
                          <td>
                            <p className="font-bold text-[#D4AF37] text-[12px] whitespace-nowrap">
                              {getOrderNumber(p)}
                              {demoRow && (
                                <span
                                  className="demo-badge ml-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full align-middle"
                                  style={DEMO_BADGE_STYLE}
                                >
                                  DEMO
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-[#A1A1A1]">
                              {formatShortDate(p.created_at)}
                            </p>
                          </td>
                          <td>
                            <p className="font-bold">{getDisplayName(p)}</p>
                            <Link
                              href={`/admin/profiles?profile=${encodeURIComponent(p.username)}`}
                              className="text-[11px] text-[#D4AF37] hover:underline"
                            >
                              /{p.username} →
                            </Link>
                          </td>
                          <td
                            className={`font-bold whitespace-nowrap ${demoRow ? 'text-[#A1A1A1]' : ''}`}
                          >
                            {formatMoney(getPlanAmount(p))}
                          </td>
                          <td>
                            {demoRow ? (
                              <>
                                {badge(badgeCls, `DEMO (${payLabel})`, DEMO_PAY_STYLE)}
                                <p className="text-[10px] text-[#A1A1A1] mt-1 whitespace-nowrap">
                                  Demo — not in sales
                                </p>
                              </>
                            ) : (
                              <>
                                {badge(badgeCls, payLabel)}
                                {status === 'rejected' && p.payment_note && (
                                  <p
                                    className="text-[10px] text-red-300 mt-1 max-w-[180px] truncate"
                                    title={String(p.payment_note)}
                                  >
                                    {String(p.payment_note)}
                                  </p>
                                )}
                              </>
                            )}
                          </td>
                          <td>
                            {badge(
                              `ac-ful-${ful}`,
                              ful === 'completed' ? 'FULFILLED' : ful.toUpperCase()
                            )}
                            {p.courier && (
                              <p className="text-[10px] text-[#A1A1A1] mt-1 whitespace-nowrap">
                                {p.courier}
                                {p.tracking_number ? ` · ${p.tracking_number}` : ''}
                              </p>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap gap-2 mt-6">
          <button
            type="button"
            onClick={() => setSingleOrderOpen(true)}
            className="h-11 px-5 inline-flex items-center rounded-xl bg-[#FFC21C] text-black font-bold text-sm shadow-[0_8px_28px_rgba(255,194,28,0.35)] hover:brightness-105"
          >
            <i className="fa-solid fa-plus mr-2" aria-hidden="true" />
            New client profile
          </button>
          <button
            type="button"
            onClick={() => setBulkOrderOpen(true)}
            className="ac-pill !h-11 !px-5 !rounded-xl"
          >
            <i className="fa-solid fa-users mr-2 text-[#D4AF37]" aria-hidden="true" />
            Bulk Team Orders
          </button>
          <Link href="/admin/profiles" className="ac-pill !h-11 !px-5 !rounded-xl">
            Business Profiles
          </Link>
        </div>
      </div>

      <AdminSingleOrderModal
        open={singleOrderOpen}
        onClose={() => setSingleOrderOpen(false)}
        cards={cards}
        existingUsernames={existingUsernamesSet}
        onCreated={({ profile, assignedCard, created }) => {
          setProfiles((list) => [profile as AdminProfileRow, ...list])
          if (assignedCard) {
            setCards((list) => list.map((c) => (c.id === assignedCard.id ? assignedCard : c)))
          }
          showToast(`Created /${created.username}!`)
        }}
      />

      <AdminBulkTeamModal
        open={bulkOrderOpen}
        onClose={() => setBulkOrderOpen(false)}
        cards={cards}
        existingUsernames={existingUsernamesSet}
        onCreated={({ profiles: newProfiles, assignedCards, created }) => {
          if (newProfiles.length > 0) {
            setProfiles((list) => [...(newProfiles as AdminProfileRow[]), ...list])
          }
          if (assignedCards.length > 0) {
            const assignedMap = new Map(assignedCards.map((c) => [c.id, c]))
            setCards((list) => list.map((c) => assignedMap.get(c.id) || c))
          }
          showToast(
            `Created ${created.length} team profile${created.length === 1 ? '' : 's'}!`
          )
        }}
      />

      {toast && (
        <div className="success-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
