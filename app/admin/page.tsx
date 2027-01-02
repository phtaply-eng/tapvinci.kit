'use client'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import NextImage from 'next/image'
import { useRouter } from 'next/navigation'
import { RotateCcw } from 'lucide-react'
import { useAdmin } from '@/components/admin/AdminContext'
import AdminProfileEditModal from '@/components/admin/AdminProfileEditModal'
import AdminSearchFilterBar, { FoundersBadge } from '@/components/admin/AdminSearchFilterBar'
import AdminAddReviewModal from '@/components/admin/AdminAddReviewModal'
import { AdminSingleOrderModal, AdminBulkTeamModal } from '@/components/admin/AdminOrderModals'
import { TapVinciQR, downloadTapVinciQrPng } from '@/components/admin/TapVinciQR'
import {
  DEFAULT_ADMIN_FILTERS,
  FULFILLMENT_STAGES,
  PLAN_META as SHARED_PLAN_META,
  formatDateTime as sharedFormatDateTime,
  formatMoney,
  getFoundersClubSet,
  getFulfillmentStatus,
  getOrderLifecycleStatus,
  getOrderNumber,
  getOnboardingChecklist,
  getPaymentStatus,
  getPlanInfo,
  getRawFulfillmentStatus,
  hasActiveAdminFilters,
  isCardToPrint,
  isDemoProfile,
  isFoundersClubMember,
  isSoftDeletedProfile,
  matchesAdminFilters,
  sortPendingOrdersFirst,
  type AdminCardRow,
  type AdminFilterState,
} from '@/lib/admin-helpers'
import {
  approveOrderAction,
  createDemoAccountAction,
  deleteReviewAction,
  deleteUserAction,
  getSignedReceiptUrlAction,
  listAdminDashboardDataAction,
  rejectOrderAction,
  resetViewsAsAdmin,
  toggleReviewApprovalAction,
  toggleReviewCommentAction,
  toggleVipAction,
  updateOrderAction,
} from './actions'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')

const THEME_NAMES: Record<string, string> = {
  gold: 'Black Gold',
  purple: 'Midnight Purple',
  blue: 'Ocean Blue',
  green: 'Forest Green',
  pink: 'Sunset Pink',
  orange: 'Sunrise Orange',
}

type Row = {
  username: string
  name?: string | null
  business?: string | null
  phone?: string | null
  email?: string | null
  theme?: string | { pack?: string } | null
  created_at?: string | null
  gcash_qr_url?: string | null
  maya_qr_url?: string | null
  receipt_url?: string | null
  is_active?: boolean | null
  plan_tier?: string | null
  plan_amount?: number | string | null
  payment_method?: string | null
  [key: string]: any
}

type ReviewRow = {
  id: string
  name: string
  rating: number
  comment: string
  created_at?: string | null
  approved?: boolean | null
  hide_comment?: boolean | null
  profile_id?: string | null
  profile_username?: string | null
}

type SortKey = 'username' | 'name' | 'phone' | 'email' | 'theme' | 'created_at'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'username', label: 'Username' },
  { key: 'name', label: 'Name' },
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email' },
  { key: 'theme', label: 'Theme' },
]



function displayName(p: Row) {
  return (p.name || p.business || '').toString()
}

function themeLabel(p: Row) {
  const raw = typeof p.theme === 'object' && p.theme ? p.theme.pack : p.theme
  const id = (raw || 'gold').toString()
  return THEME_NAMES[id] || id
}

function parseDate(v?: string | null) {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

function formatDate(v?: string | null) {
  const d = parseDate(v)
  return d ? d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '-'
}

function csvCell(v: unknown) {
  const s = (v ?? '').toString().replace(/"/g, '""')
  return `"${s}"`
}

const ORDER_PREFIX = 'TV'
const PLAN_META = SHARED_PLAN_META
const PACKAGES = {
  card: { label: PLAN_META.card.label, price: PLAN_META.card.price, note: 'Includes NFC card' },
  digital: { label: PLAN_META.digital.label, price: PLAN_META.digital.price, note: 'Landing page only' },
} as const
type PackageId = keyof typeof PACKAGES
const PAY_OPTIONS = ['paid', 'pending', 'failed'] as const
type PayStatus = (typeof PAY_OPTIONS)[number]
const FUL_OPTIONS = ['pending', 'printing', 'shipped', 'completed', 'vip'] as const
type FulStatus = (typeof FUL_OPTIONS)[number]
const MISSING_COLS = /package|payment_status|paid_at|fulfillment|fulfilled_at|is_active|deactivated_at|plan_tier|plan_amount|payment_method|is_demo|courier|tracking_number/

const planTierOf = (p: Row): PackageId => getPlanInfo(p).tier
const amountOf = (p: Row) => getPlanInfo(p).amount
const planOf = (p: Row) => getPlanInfo(p)
const payOf = (p: Row): PayStatus => getPaymentStatus(p)
const fulOf = (p: Row): FulStatus => getRawFulfillmentStatus(p)
const pipelineFulOf = (p: Row) => getFulfillmentStatus(p)

const PROTECTED_USERNAMES = ['shua', 'tapvinci', 'shuashushu']
const isDemo = (p: Row) => isDemoProfile(p)
type DemoFilter = 'all' | 'real' | 'demo'
const DEMO_BADGE_STYLE = { background: 'rgba(255,194,28,0.2)', color: '#FFC21C' } as const
const VIP_FUL_STYLE = { background: 'rgba(255,194,28,0.2)', color: '#FFC21C', borderColor: 'rgba(255,194,28,0.35)' } as const
const DEMO_PAY_STYLE = { background: '#1E1E1E', color: '#A1A1A1', borderColor: '#2A2A2A' } as const

function orderNo(p: Row) {
  return getOrderNumber(p)
}

function money(n: number) {
  return formatMoney(n)
}

function formatDateTime(v?: string | null) {
  return sharedFormatDateTime(v)
}

function escapeHtml(v: unknown) {
  return (v ?? '').toString().replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}

function openInvoice(p: Row) {
  const plan = planOf(p)
  const pkg = PACKAGES[plan.tier]
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${escapeHtml(orderNo(p))}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#111;max-width:680px;margin:40px auto;padding:0 24px}h1{font-size:22px;margin:0}small{color:#666}
table{width:100%;border-collapse:collapse;margin-top:28px}td,th{padding:10px 8px;border-bottom:1px solid #ddd;text-align:left;font-size:14px}th{font-size:11px;text-transform:uppercase;color:#666}
.r{text-align:right}.tot{font-size:18px;font-weight:700}.gold{color:#9a7b1e}@media print{button{display:none}}</style></head><body>
<h1>Tap<span class="gold">Vinci</span> <small>INVOICE</small></h1><p><small>${escapeHtml(SITE_URL)} &bull; Philippines</small></p>
<p><b>Order #</b> ${escapeHtml(orderNo(p))}<br><b>Date</b> ${escapeHtml(formatDateTime(p.created_at))}<br><b>Payment</b> ${escapeHtml(payOf(p).toUpperCase())} &bull; GCash/Maya QR Ph</p>
<p><b>Bill to</b><br>${escapeHtml(displayName(p) || p.username)}<br>${escapeHtml(p.email || '')}<br>${escapeHtml(p.phone || '')}</p>
<table><tr><th>Item</th><th>Link</th><th class="r">Amount</th></tr>
<tr><td>${escapeHtml(plan.label)}<br><small>${escapeHtml(pkg.note)}</small></td><td>${escapeHtml(SITE_URL + '/' + p.username)}</td><td class="r">${escapeHtml(money(plan.amount))}</td></tr>
<tr><td colspan="2" class="r tot">Total</td><td class="r tot">${escapeHtml(money(plan.amount))}</td></tr></table>
<p><small>Thank you for choosing TapVinci.</small></p><button onclick="window.print()">Print / Save as PDF</button></body></html>`)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 400)
  return true
}

export default function AdminPage() {
  const router = useRouter()
  const { authed: isAuthed, authChecked: checked, showDemos, logout: adminLogout } = useAdmin()

  const [profiles, setProfiles] = useState<Row[]>([])
  const [cards, setCards] = useState<AdminCardRow[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('created_at')
  const [sortAsc, setSortAsc] = useState(false)
  const [toast, setToast] = useState('')

  const [reviews, setReviews] = useState<ReviewRow[]>([])
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [reviewsSearch, setReviewsSearch] = useState('')
  const [addReviewOpen, setAddReviewOpen] = useState(false)

  const [showQRModal, setShowQRModal] = useState(false)
  const [selectedProfile, setSelectedProfile] = useState<Row | null>(null)
  const [qrUrl, setQrUrl] = useState('')
  const modalQrSvgRef = useRef<SVGSVGElement | null>(null)

  const [receiptModal, setReceiptModal] = useState<{ isOpen: boolean, url: string, username: string } | null>(null)
  const [shipModalProfile, setShipModalProfile] = useState<Row | null>(null)
  const [shipCourier, setShipCourier] = useState('')
  const [shipTracking, setShipTracking] = useState('')
  const [shipBusy, setShipBusy] = useState(false)

  const [editingProfile, setEditingProfile] = useState<Row | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<Row | null>(null)
  const [deleteText, setDeleteText] = useState('')
  const [busyAction, setBusyAction] = useState(false)
  const [vipBusy, setVipBusy] = useState('')
  const [resetViewsBusy, setResetViewsBusy] = useState('')

  const [view, setView] = useState<'orders' | 'profiles'>('orders')
  const [orderFilters, setOrderFilters] = useState<AdminFilterState>(DEFAULT_ADMIN_FILTERS)
  const [showDeleted, setShowDeleted] = useState(false)
  const [vipFulOnly, setVipFulOnly] = useState(false)
  const [demoFilter, setDemoFilter] = useState<DemoFilter>('all')
  const [oSort, setOSort] = useState<'date' | 'amount'>('date')
  const [oAsc, setOAsc] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [genOpen, setGenOpen] = useState(false)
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

  const [demoOpen, setDemoOpen] = useState(false)
  const [demoName, setDemoName] = useState('')
  const [demoUsername, setDemoUsername] = useState('')
  const [demoBusy, setDemoBusy] = useState(false)
  const [demoError, setDemoError] = useState('')
  const [demoResult, setDemoResult] = useState<{ username: string; email: string; password: string } | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const payParam = params.get('pay')
    const fulParam = params.get('ful')
    if (payParam === 'deleted') {
      setShowDeleted(true)
    } else if (payParam === 'paid' || payParam === 'pending') {
      setOrderFilters((prev) => ({ ...prev, payment: payParam }))
    } else if (payParam === 'failed' || payParam === 'unpaid') {
      setOrderFilters((prev) => ({ ...prev, payment: 'unpaid' }))
    } else if (payParam === 'completed') {
      setOrderFilters((prev) => ({ ...prev, fulfillment: 'completed' }))
    }
    if (fulParam === 'vip') {
      setVipFulOnly(true)
    } else if (fulParam && (FULFILLMENT_STAGES as readonly string[]).includes(fulParam)) {
      setOrderFilters((prev) => ({ ...prev, fulfillment: fulParam as AdminFilterState['fulfillment'] }))
    }
  }, [])

  useEffect(() => {
    const onHash = () => setView(window.location.hash === '#profiles' ? 'profiles' : 'orders')
    onHash()
    window.addEventListener('hashchange', onHash)
    return () => { window.removeEventListener('hashchange', onHash) }
  }, [])

  useEffect(() => {
    if (!isAuthed) setProfiles([])
  }, [isAuthed])

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2000)
  }

  const fetchProfiles = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    const res = await listAdminDashboardDataAction().catch(() => ({
      ok: false as const,
      error: 'Could not load admin data',
    }))
    if (!res.ok) {
      setLoadError(res.error)
    } else {
      setProfiles((res.profiles as Row[]) || [])
      setCards(res.cards)
      setReviews((res.reviews as ReviewRow[]) || [])
    }
    setLoading(false)
  }, [])

  const fetchReviews = async () => {
    setReviewsLoading(true)
    const res = await listAdminDashboardDataAction().catch(() => ({
      ok: false as const,
      error: 'Could not load reviews',
    }))
    if (res.ok) setReviews((res.reviews as ReviewRow[]) || [])
    setReviewsLoading(false)
  }

  useEffect(() => {
    if (isAuthed) {
      fetchProfiles()
      fetchReviews()
    }
  }, [isAuthed, fetchProfiles])

  const logout = async () => {
    setProfiles([])
    await adminLogout()
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = profiles.filter((p) => {
      if (!showDemos && isDemo(p)) return false
      if (!q) return true
      return [p.username, displayName(p), p.email, p.phone].some((v) => (v || '').toString().toLowerCase().includes(q))
    })
    const dir = sortAsc ? 1 : -1
    return [...list].sort((a, b) => {
      if (sortKey === 'created_at') {
        return ((parseDate(a.created_at)?.getTime() || 0) - (parseDate(b.created_at)?.getTime() || 0)) * dir
      }
      const av = (sortKey === 'name' ? displayName(a) : sortKey === 'theme' ? themeLabel(a) : (a[sortKey] || '')).toString().toLowerCase()
      const bv = (sortKey === 'name' ? displayName(b) : sortKey === 'theme' ? themeLabel(b) : (b[sortKey] || '')).toString().toLowerCase()
      return av.localeCompare(bv) * dir
    })
  }, [profiles, search, sortKey, sortAsc, showDemos])

  const stats = useMemo(() => {
    const scoped = showDemos ? profiles : profiles.filter((p) => !isDemo(p))
    const now = new Date()
    const thisMonth = scoped.filter((p) => {
      const d = parseDate(p.created_at)
      return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    }).length
    const withQR = scoped.filter((p) => p.gcash_qr_url || p.maya_qr_url).length
    return { total: scoped.length, thisMonth, withQR }
  }, [profiles, showDemos])

  const reviewsStats = useMemo(() => {
    const total = reviews.length
    const avg = total > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / total : 0
    return { total, avg: Math.round(avg * 10) / 10, fiveStar: reviews.filter(r => r.rating === 5).length }
  }, [reviews])

  const filteredReviews = useMemo(() => {
    const q = reviewsSearch.trim().toLowerCase()
    if (!q) return reviews
    return reviews.filter(r => 
      r.name.toLowerCase().includes(q) || 
      r.comment.toLowerCase().includes(q) ||
      (r.profile_username || '').toLowerCase().includes(q) ||
      r.rating.toString().includes(q)
    )
  }, [reviews, reviewsSearch])

  const handleDeleteReview = async (id: string) => {
    if (!confirm('Delete this review? This cannot be undone.')) return
    const result = await deleteReviewAction(id)
    if (!result.ok) return showToast('Delete failed: ' + result.error)
    showToast('Review deleted')
    fetchReviews()
  }

  const handleToggleReviewApproval = async (r: ReviewRow) => {
    const nextApproved = r.approved === false
    const result = await toggleReviewApprovalAction(r.id, nextApproved)
    if (!result.ok) return showToast('Failed: ' + result.error)
    showToast(nextApproved ? 'Review approved and public' : 'Review hidden from public page')
    fetchReviews()
  }

  const handleToggleReviewComment = async (r: ReviewRow) => {
    const nextHide = r.hide_comment !== true
    const result = await toggleReviewCommentAction(r.id, nextHide)
    if (!result.ok) return showToast('Failed: ' + result.error)
    showToast(nextHide ? 'Comment hidden (stars kept visible)' : 'Review comment visible again')
    fetchReviews()
  }

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortAsc((v) => !v)
    else {
      setSortKey(key)
      setSortAsc(key !== 'created_at')
    }
  }

  const copyLink = async (username: string) => {
    try {
      await navigator.clipboard.writeText(`${SITE_URL}/${username}`)
      showToast('Link copied!')
    } catch {
      showToast('Copy failed')
    }
  }

  function handleGenerateQR(profile: Row) {
    setSelectedProfile(profile)
    setQrUrl(`${SITE_URL}/${encodeURIComponent(profile.username)}`)
    setShowQRModal(true)
  }

  const closeQR = () => setShowQRModal(false)

  useEffect(() => {
    if (!showQRModal) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowQRModal(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showQRModal])

  async function downloadQR() {
    if (!selectedProfile) return
    await downloadTapVinciQrPng(modalQrSvgRef.current, `${selectedProfile.username}-tapvinci-qr.png`, showToast)
  }

  function openDemoModal() {
    setDemoName('')
    setDemoUsername('')
    setDemoError('')
    setDemoResult(null)
    setDemoOpen(true)
  }

  function closeDemoModal() {
    if (demoBusy) return
    setDemoOpen(false)
  }

  async function handleCreateDemo(event: FormEvent) {
    event.preventDefault()
    if (demoBusy) return

    setDemoBusy(true)
    setDemoError('')
    setDemoResult(null)

    try {
      const formData = new FormData()
      formData.set('name', demoName)
      formData.set('username', demoUsername)

      const result = await createDemoAccountAction(formData)
      if (!result.ok) {
        setDemoError(result.error)
        return
      }

      setDemoResult({ username: result.username, email: result.email, password: result.password })
      showToast('Demo/VIP account created')
      fetchProfiles()
    } catch {
      setDemoError('Could not reach the server. Please try again.')
    } finally {
      setDemoBusy(false)
    }
  }

  function handleDeleteConfirm(profile: Row) {
    setDeleteText('')
    setDeleteConfirm(profile)
  }

  async function handleDelete(profile: Row) {
    if (PROTECTED_USERNAMES.includes((profile.username || '').toString().toLowerCase())) {
      return showToast(`${profile.username} is a protected VIP account - use Deactivate instead`)
    }
    const userId = (profile.id || '').toString().trim()
    if (!userId) {
      return showToast('This profile has no linked login account - use Deactivate instead')
    }
    setBusyAction(true)
    const username = profile.username

    // Server action handles cards -> profile -> auth user -> storage files.
    let result: Awaited<ReturnType<typeof deleteUserAction>>
    try {
      result = await deleteUserAction(userId)
    } catch {
      result = { ok: false, error: 'Could not reach the server. Please try again.' }
    }
    if (!result.ok) {
      setBusyAction(false)
      return showToast('Delete failed: ' + result.error)
    }

    const removed = result.removedFiles || 0
    setBusyAction(false)
    setDeleteConfirm(null)
    showToast(`Deleted ${username}${removed ? ` and ${removed} file${removed > 1 ? 's' : ''}` : ''}`)
    fetchProfiles()
  }

  async function handleSetActive(profile: Row, active: boolean) {
    const profileId = (profile.id || '').toString().trim()
    if (!profileId) return showToast('This profile has no linked login account')

    setBusyAction(true)
    let result: Awaited<ReturnType<typeof updateOrderAction>>
    try {
      result = await updateOrderAction(profileId, {
        is_active: active,
        deactivated_at: active ? null : new Date().toISOString(),
      })
    } catch {
      result = { ok: false, error: 'Could not reach the server. Please try again.' }
    }
    setBusyAction(false)
    if (!result.ok) {
      return showToast(/is_active|deactivated_at/.test(result.error) ? 'Run supabase-admin.sql in Supabase first' : 'Failed: ' + result.error)
    }
    setDeleteConfirm(null)
    showToast(active ? 'Reactivated - profile is live again' : 'Deactivated - profile hidden, data kept')
    fetchProfiles()
  }

  useEffect(() => {
    if (!deleteConfirm) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setDeleteConfirm(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [deleteConfirm])

  const activeProfiles = useMemo(() => profiles.filter((p) => p.is_active !== false), [profiles])
  const foundersSet = useMemo(() => getFoundersClubSet(profiles), [profiles])

  const realClients = useMemo(() => activeProfiles.filter((p) => !isDemo(p)), [activeProfiles])
  const demoCount = useMemo(() => activeProfiles.filter(isDemo).length, [activeProfiles])
  const effectiveDemoFilter: DemoFilter = showDemos ? demoFilter : 'real'

  const baseOrders = useMemo(() => {
    return profiles.filter((p) => {
      const deleted = isSoftDeletedProfile(p)
      if (showDeleted) {
        if (!deleted) return false
      } else {
        if (deleted) return false
      }
      if (!showDemos && isDemo(p)) return false
      if (effectiveDemoFilter === 'real' && isDemo(p)) return false
      if (effectiveDemoFilter === 'demo' && !isDemo(p)) return false
      return true
    })
  }, [profiles, showDeleted, showDemos, effectiveDemoFilter])

  const orders = useMemo(() => {
    const list = baseOrders.filter((p) => {
      if (vipFulOnly && fulOf(p) !== 'vip') return false
      return matchesAdminFilters(p, cards, orderFilters, foundersSet)
    })
    const dir = oAsc ? 1 : -1
    return list.sort((a, b) => {
      if (oSort === 'amount') return (amountOf(a) - amountOf(b)) * dir
      if (!oAsc) return sortPendingOrdersFirst(a, b)
      return ((parseDate(a.created_at)?.getTime() || 0) - (parseDate(b.created_at)?.getTime() || 0)) * dir
    })
  }, [baseOrders, vipFulOnly, cards, orderFilters, foundersSet, oSort, oAsc])

  // Stats & pipeline counts stay consistent with the filtered orders list
  // while always excluding demo accounts (`tapvinci`, `shuashushu`, etc.) from real revenue.
  const orderStats = useMemo(() => {
    const filteredReal = orders.filter((p) => !isDemo(p))
    const paidReal = filteredReal.filter((p) => payOf(p) === 'paid')
    const byFul: Record<FulStatus, number> = { pending: 0, printing: 0, shipped: 0, completed: 0, vip: 0 }
    orders.forEach((p) => {
      byFul[pipelineFulOf(p)] += 1
      if (fulOf(p) === 'vip') byFul.vip += 1
    })
    const deletedCount = showDemos
      ? profiles.length - activeProfiles.length
      : profiles.filter((p) => p.is_active === false && !isDemo(p)).length
    return {
      revenue: paidReal.reduce((sum, p) => sum + amountOf(p), 0),
      completed: paidReal.length,
      toPrint: filteredReal.filter(isCardToPrint).length,
      sessions: filteredReal.length,
      pendingPay: filteredReal.filter((p) => payOf(p) === 'pending').length,
      deleted: deletedCount,
      scopeCount: orders.length,
      byFul,
    }
  }, [orders, profiles, activeProfiles, showDemos])

  const clearOrderFilters = () => {
    setOrderFilters(DEFAULT_ADMIN_FILTERS)
    setVipFulOnly(false)
    setShowDeleted(false)
    if (showDemos) setDemoFilter('all')
  }

  const selectedList = useMemo(() => orders.filter((p) => selected.has(p.username)), [orders, selected])
  const allVisibleSelected = orders.length > 0 && selectedList.length === orders.length

  const toggleOrderSort = (key: 'date' | 'amount') => {
    if (key === oSort) setOAsc((v) => !v)
    else { setOSort(key); setOAsc(false) }
  }
  const toggleSelected = (username: string) =>
    setSelected((prev) => { const next = new Set(prev); if (next.has(username)) next.delete(username); else next.add(username); return next })

  async function updateOrder(profile: Row, patch: Record<string, unknown>, okMsg?: string) {
    const profileId = (profile.id || '').toString().trim()
    if (!profileId) return showToast('This profile has no linked login account')

    let result: Awaited<ReturnType<typeof updateOrderAction>>
    try {
      result = await updateOrderAction(profileId, patch)
    } catch {
      result = { ok: false, error: 'Could not reach the server. Please try again.' }
    }

    if (!result.ok) {
      return showToast(MISSING_COLS.test(result.error) ? 'Run supabase-orders.sql and supabase-plan-tier.sql in Supabase first' : 'Failed: ' + result.error)
    }

    setProfiles((list) => list.map((r) => (r.id === profileId ? { ...r, ...(result.profile as Row) } : r)))
    if (okMsg) showToast(okMsg)
  }
  
  const setPayment = (p: Row, v: PayStatus) => updateOrder(p, { payment_status: v, paid_at: v === 'paid' ? new Date().toISOString() : null }, `Payment: ${v.toUpperCase()}`)
  // Fulfillment VIP = also sets is_demo, so it stays excluded from sales. Other stages leave is_demo alone.
  const setFulfillment = (p: Row, v: FulStatus) => {
    if (v === 'shipped') {
      setShipModalProfile(p)
      setShipCourier((p.courier || '').toString())
      setShipTracking((p.tracking_number || '').toString())
      return
    }
    return updateOrder(
      p,
      v === 'vip'
        ? { fulfillment: 'vip', is_demo: true, fulfilled_at: new Date().toISOString() }
        : { fulfillment: v, fulfilled_at: new Date().toISOString() },
      `Fulfillment: ${v.toUpperCase()}`
    )
  }

  async function handleConfirmShipped(e: FormEvent) {
    e.preventDefault()
    if (!shipModalProfile || shipBusy) return
    const profileId = (shipModalProfile.id || '').toString().trim()
    if (!profileId) return showToast('This profile has no linked login account')

    setShipBusy(true)
    const patch: Record<string, unknown> = {
      fulfillment: 'shipped',
      fulfilled_at: new Date().toISOString(),
    }
    const cleanCourier = shipCourier.trim()
    const cleanTracking = shipTracking.trim()
    if (cleanCourier) patch.courier = cleanCourier
    if (cleanTracking) patch.tracking_number = cleanTracking

    let result: Awaited<ReturnType<typeof updateOrderAction>>
    try {
      result = await updateOrderAction(profileId, patch)
    } catch {
      result = { ok: false, error: 'Could not reach the server. Please try again.' }
    }
    setShipBusy(false)

    if (!result.ok) {
      return showToast(result.error)
    }

    setProfiles((list) =>
      list.map((r) => (r.id === profileId ? { ...r, ...(result.profile as Row) } : r))
    )
    setShipModalProfile(null)
    showToast('Marked as Shipped!')
  }
  const setPackage = (p: Row, v: PackageId) => updateOrder(p, { package: v, plan_tier: v, plan_amount: PLAN_META[v].price }, `Package: ${PACKAGES[v].label}`)
  // VIP = is_demo in DB. Handled by Payment Status dropdown + Mark as VIP button in Fulfillment column.
  const setDemo = (p: Row, v: boolean) => updateOrder(p, { is_demo: v, fulfillment: v ? 'vip' : (p.fulfillment === 'vip' ? 'pending' : p.fulfillment) }, v ? 'Set as VIP - excluded from sales' : 'Removed from VIP - now counts as real sale')

  // VIP/Admin toggle goes through the service-role server action so is_admin
  // and role are updated together. is_demo is mirrored for revenue exclusion.
  async function toggleVip(p: Row, next: boolean) {
    const userId = (p.id || '').toString().trim()
    if (!userId) return showToast('This profile has no linked login account')
    setVipBusy(p.username)
    let result: Awaited<ReturnType<typeof toggleVipAction>>
    try {
      result = await toggleVipAction(userId, next)
    } catch {
      result = { ok: false, error: 'Could not reach the server. Please try again.' }
    }
    setVipBusy('')
    if (!result.ok) return showToast('Failed: ' + result.error)
    setProfiles((list) => list.map((r) => (r.id === userId ? {
      ...r,
      is_admin: next,
      is_demo: next,
      role: next ? 'admin' : 'professional',
      fulfillment: next ? 'vip' : (r.fulfillment === 'vip' ? 'pending' : r.fulfillment),
    } : r)))
    router.refresh()
    showToast(next ? 'Marked as VIP - excluded from sales' : 'Removed VIP - now counts as a real sale')
  }

  // Admin-only: resets a profile's public view counter through the
  // service-role server action (requireAdmin is enforced there).
  async function resetViews(p: Row) {
    const profileId = (p.id || '').toString().trim()
    if (!profileId) return showToast('This profile has no linked record')
    if (!window.confirm(`Reset views for ${p.username}?`)) return

    setResetViewsBusy(p.username)
    let result: Awaited<ReturnType<typeof resetViewsAsAdmin>>
    try {
      result = await resetViewsAsAdmin(profileId)
    } catch {
      result = { ok: false, error: 'Could not reach the server. Please try again.' }
    }
    setResetViewsBusy('')
    if (!result.ok) return showToast('Failed: ' + result.error)

    setProfiles((list) => list.map((r) => (r.id === profileId ? { ...r, views: 0 } : r)))
    router.refresh()
    showToast(`Views reset to 0 for ${p.username}`)
  }

  // Payment dropdown handler - VIP is an option that flips is_demo, not payment_status
  const handlePaymentSelect = (p: Row, v: string) => {
    if (v === 'demo') return setDemo(p, true)
    if (isDemo(p)) return updateOrder(p, { is_demo: false, is_admin: false, role: 'professional', payment_status: v, paid_at: v === 'paid' ? new Date().toISOString() : null, fulfillment: p.fulfillment === 'vip' ? 'pending' : p.fulfillment }, `Payment: ${v.toUpperCase()} - removed from VIP`)
    return setPayment(p, v as PayStatus)
  }

  async function setSelectedActive(active: boolean) {
    if (selectedList.length === 0) return

    const targets = selectedList
      .map((p) => ({ id: (p.id || '').toString().trim() }))
      .filter((p) => p.id)
    if (targets.length === 0) return showToast('These profiles have no linked login accounts')

    setBusyAction(true)
    const deactivatedAt = active ? null : new Date().toISOString()
    const results = await Promise.all(
      targets.map(async ({ id }) => {
        try {
          return await updateOrderAction(id, { is_active: active, deactivated_at: deactivatedAt })
        } catch {
          return { ok: false as const, error: 'Could not reach the server. Please try again.' }
        }
      })
    )
    setBusyAction(false)

    const errors = results.filter((r): r is { ok: false; error: string } => !r.ok)
    if (errors.length > 0) {
      fetchProfiles()
      const firstError = errors[0].error
      return showToast(MISSING_COLS.test(firstError) ? 'Run supabase-admin.sql in Supabase first' : `Failed for ${errors.length} profile${errors.length > 1 ? 's' : ''}: ${firstError}`)
    }

    setSelected(new Set())
    showToast(active ? `Restored ${results.length} order${results.length > 1 ? 's' : ''}` : `Moved ${results.length} to Deleted History (profiles hidden, data kept)`)
    fetchProfiles()
  }

  const sendLink = (p: Row) => {
    if (!p.email) return showToast('This client has no email')
    const url = `${SITE_URL}/${p.username}`
    const body = `Hi ${displayName(p) || p.username},\n\nYour TapVinci profile is live: ${url}\n\nOrder ${orderNo(p)}\n\nThank you!`
    window.location.href = `mailto:${encodeURIComponent(p.email)}?subject=${encodeURIComponent('Your TapVinci link')}&body=${encodeURIComponent(body)}`
  }

  const exportCsv = () => {
    const ordersView = view === 'orders'
    const rows = ordersView ? orders : filtered
    const header = ['username', 'name', 'phone', 'email', 'theme', 'created_at', 'link', ...(ordersView ? ['order_no', 'plan_tier', 'plan', 'amount_php', 'payment_status', 'fulfillment'] : [])]
    const lines = rows.map((p) =>
      [p.username, displayName(p), p.phone, p.email, themeLabel(p), p.created_at, `${SITE_URL}/${p.username}`,
        ...(ordersView ? [orderNo(p), planOf(p).tier, planOf(p).label, amountOf(p), payOf(p), fulOf(p)] : [])].map(csvCell).join(',')
    )
    const blob = new Blob([[header.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `tapvinci-${ordersView ? 'orders' : 'clients'}-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    showToast(`Exported ${rows.length} ${ordersView ? 'orders' : 'clients'}`)
  }

  async function handleApprove(p: Row) {
    const profileId = (p.id || '').toString().trim()
    if (!profileId) return showToast('This profile has no linked login account')

    setBusyAction(true)
    const result = await approveOrderAction(profileId).catch(() => ({
      ok: false as const,
      error: 'Could not reach the server. Please try again.',
    }))
    setBusyAction(false)
    if (!result.ok) return showToast('Approve failed: ' + result.error)

    setProfiles((list) =>
      list.map((r) => (r.id === profileId ? { ...r, ...(result.profile as Row) } : r))
    )
    showToast('Approved & Activated')

    try {
      fetch('/api/send-approval-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: p.username,
          cardCode: result.cardCode ?? undefined,
        }),
        keepalive: true,
      }).catch(() => {})
    } catch {}
  }

  async function handleReject(p: Row) {
    const profileId = (p.id || '').toString().trim()
    if (!profileId) return showToast('This profile has no linked login account')

    const reason = window.prompt(
      `Reject payment for /${p.username}? Enter rejection reason to show customer & admin:`,
      String(p.payment_note || '').trim() ||
        'Payment proof could not be verified. Please check your reference and resend.'
    )
    if (reason === null) return

    setBusyAction(true)
    const result = await rejectOrderAction(profileId, reason).catch(() => ({
      ok: false as const,
      error: 'Could not reach the server. Please try again.',
    }))
    setBusyAction(false)
    if (!result.ok) return showToast('Reject failed: ' + result.error)

    setProfiles((list) =>
      list.map((r) => (r.id === profileId ? { ...r, ...(result.profile as Row) } : r))
    )
    showToast(`Rejected ${p.username} — profile kept inactive`)
  }

  if (!checked || !isAuthed) return <div className="min-h-screen bg-[#050505]" />

  return (
    <div className="min-h-screen bg-[#050505] text-white p-4 md:p-8">
      <div className="max-w-[1400px] mx-auto">
        {view === 'orders' ? (
        <>
          <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
            <div>
              <h1 className="ac-title text-2xl md:text-[28px] font-bold">Orders &amp; Sales Management Dashboard</h1>
              <p className="text-[12px] text-[#A1A1A1] mt-1">Real-time tracking of GCash / Maya checkout payments, NFC card fulfillment, and revenue</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/dashboard" className="ac-pill">Dashboard</Link>
              <button onClick={fetchProfiles} className="ac-pill">{loading ? 'Refreshing...' : 'Refresh'}</button>
              <button onClick={exportCsv} disabled={!orders.length} className="ac-pill disabled:opacity-40">Export CSV</button>
              <button onClick={logout} className="ac-pill">Log out</button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            {[
              { label: 'Total Sales Revenue', value: money(orderStats.revenue), sub: realClients.length === 0 ? 'No real sales yet - VIP accounts excluded' : 'Verified paid orders (VIP accounts excluded)', icon: 'fa-wallet', tone: '#D4AF37' },
              { label: 'Completed Purchases', value: String(orderStats.completed), sub: 'Active paid and provisioned sites', icon: 'fa-circle-check', tone: '#00D632' },
              { label: 'Total Checkout Sessions', value: String(orderStats.sessions), sub: 'Active orders & buy now sessions', icon: 'fa-cart-shopping', tone: '#007DFE' },
              { label: 'Awaiting Payment Verification', value: String(orderStats.pendingPay), sub: 'Pending manual receipt review', icon: 'fa-clock', tone: '#FFC21C' },
            ].map((c) => (
              <div key={c.label} className="ac-stat">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">{c.label}</p>
                  <span className="w-8 h-8 rounded-full flex items-center justify-center text-[13px] shrink-0" style={{ background: `${c.tone}1F`, color: c.tone }}><i className={`fa-solid ${c.icon}`} aria-hidden="true" /></span>
                </div>
                <p className="ac-title text-[28px] font-bold text-white mt-2 leading-none">{c.value}</p>
                <p className="text-[11px] text-[#A1A1A1] mt-2">{c.sub}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex flex-wrap gap-2">
              {showDemos && (
                <select value={demoFilter} onChange={(e) => setDemoFilter(e.target.value as DemoFilter)} aria-label="Filter real or demo accounts" className="ac-select h-10 px-3 rounded-xl text-xs">
                  <option value="all">All accounts</option>
                  <option value="real">Real Clients</option>
                  <option value="demo">VIP / Demo ({demoCount})</option>
                </select>
              )}
              <button
                type="button"
                onClick={() => setShowDeleted((v) => !v)}
                className={`ac-chip !h-10 !px-3.5 ${showDeleted ? 'on' : ''}`}
              >
                Deleted History <b>{orderStats.deleted}</b>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <button type="button" onClick={() => setGenOpen((v) => !v)} aria-expanded={genOpen} className="h-10 px-4 rounded-xl bg-[#FFC21C] text-black font-bold text-xs shadow-[0_8px_28px_rgba(255,194,28,0.35)] hover:brightness-105 transition">
                  <i className="fa-solid fa-plus mr-2" aria-hidden="true" />Generate Order <i className="fa-solid fa-chevron-down ml-2 text-[10px]" aria-hidden="true" />
                </button>
                {genOpen && (
                  <div className="absolute right-0 top-11 z-20 w-64 rounded-xl border border-[#2A2A2A] bg-[#121214] p-1.5 shadow-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        setGenOpen(false)
                        setSingleOrderOpen(true)
                      }}
                      className="w-full text-left rounded-lg px-3 py-2.5 text-sm hover:bg-[#1E1E20] transition"
                    >
                      Single order
                      <span className="block text-[10px] text-[#A1A1A1]">
                        Create one client profile
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGenOpen(false)
                        setBulkOrderOpen(true)
                      }}
                      className="w-full text-left rounded-lg px-3 py-2.5 text-sm hover:bg-[#1E1E20] transition"
                    >
                      Bulk team orders
                      <span className="block text-[10px] text-[#A1A1A1]">
                        Provision 5–150 team profiles via CSV
                      </span>
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={openDemoModal}
                className="h-10 px-4 rounded-xl border border-[#D4AF37]/60 text-[#D4AF37] font-bold text-xs hover:bg-[#D4AF37]/10 transition"
              >
                <i className="fa-solid fa-user-plus mr-2" aria-hidden="true" />Generate Demo/VIP
              </button>
            </div>
          </div>

          <AdminSearchFilterBar
            value={orderFilters}
            onChange={(next) => { setOrderFilters(next); setVipFulOnly(false) }}
            onClear={clearOrderFilters}
            shownCount={orders.length}
            totalCount={baseOrders.length}
            itemLabel="orders"
          />

          <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Fulfillment filter">
            {(['all', ...(showDemos ? FUL_OPTIONS : FULFILLMENT_STAGES)] as const).map((f) => {
              const isOn = f === 'vip' ? vipFulOnly : !vipFulOnly && orderFilters.fulfillment === f
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    if (f === 'vip') {
                      setVipFulOnly(true)
                      setOrderFilters((prev) => ({ ...prev, fulfillment: 'all' }))
                    } else {
                      setVipFulOnly(false)
                      setOrderFilters((prev) => ({ ...prev, fulfillment: f }))
                    }
                  }}
                  className={`ac-chip ${isOn ? 'on' : ''}`}
                >
                  {f === 'all' ? 'All stages' : f.toUpperCase()}<b>{f === 'all' ? orderStats.scopeCount : orderStats.byFul[f]}</b>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-4 text-[12px]">
            <label className="inline-flex items-center gap-2 text-[#A1A1A1]">
              <input type="checkbox" checked={allVisibleSelected} onChange={() => setSelected(allVisibleSelected ? new Set() : new Set(orders.map((p) => p.username)))} className="accent-[#D4AF37]" />
              Select All Visible
            </label>
            <button onClick={() => setSelected(new Set(orders.map((p) => p.username)))} className="ac-mini">Select All</button>
            <button onClick={() => setSelected(new Set())} className="ac-mini">Deselect</button>
            <span className="text-[#A1A1A1]">({selectedList.length} selected)</span>
            {showDeleted ? (
              <button onClick={() => setSelectedActive(true)} disabled={!selectedList.length || busyAction} className="ac-mini ac-mini-gold disabled:opacity-40">Restore Selected</button>
            ) : (
              <button onClick={() => setSelectedActive(false)} disabled={!selectedList.length || busyAction} className="ac-mini ac-mini-red disabled:opacity-40">Move Selected to Deleted History</button>
            )}
          </div>

          {loadError && (
            <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm px-4 py-3" role="alert">Could not load profiles: {loadError}</div>
          )}

          <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="admin-table ac-orders">
                <thead>
                  <tr>
                    <th scope="col" className="admin-th-sort" onClick={() => toggleOrderSort('date')}>Order #{oSort === 'date' ? (oAsc ? ' ▲' : ' ▼') : ''}</th>
                    <th scope="col">Customer Info</th>
                    <th scope="col">Website Link / Bulk</th>
                    <th scope="col" className="admin-th-sort" onClick={() => toggleOrderSort('amount')}>Amount{oSort === 'amount' ? (oAsc ? ' ▲' : ' ▼') : ''}</th>
                    <th scope="col">Payment Status</th>
                    <th scope="col">Fulfillment</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={7} className="text-center text-gray-500 !py-8">Loading...</td></tr>
                  ) : orders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-gray-500 !py-8">
                        <div className="space-y-3">
                          <p>
                            {hasActiveAdminFilters(orderFilters) || vipFulOnly
                              ? 'No orders match your search.'
                              : effectiveDemoFilter === 'real' && !showDeleted
                                ? 'No real orders yet. Demo accounts (tapvinci, shuashushu) are hidden.'
                                : profiles.length
                                  ? 'No orders match this filter.'
                                  : 'No orders yet.'}
                          </p>
                          {(hasActiveAdminFilters(orderFilters) || vipFulOnly || showDeleted) && (
                            <button type="button" onClick={clearOrderFilters} className="ac-mini ac-mini-gold">
                              Clear filters
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    orders.map((p) => {
                      const pay = payOf(p)
                      const ful = fulOf(p)
                      const stage = pipelineFulOf(p)
                      const plan = planOf(p)
                      const pkg = PACKAGES[plan.tier]
                      const checklist = getOnboardingChecklist(p, cards)
                      const url = `${SITE_URL}/${p.username}`
                      return (
                        <tr key={p.username} className="ac-row">
                          <td>
                            <div className="flex items-start gap-3">
                              <input type="checkbox" checked={selected.has(p.username)} onChange={() => toggleSelected(p.username)} aria-label={`Select ${p.username}`} className="mt-1 accent-[#D4AF37]" />
                              <div>
                                <p className="font-bold text-[#D4AF37] text-[12px] whitespace-nowrap">{orderNo(p)}{isDemo(p) && <span className="demo-badge ml-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full align-middle" style={DEMO_BADGE_STYLE}>VIP</span>}{p.is_active === false && <span className="ml-2 text-[9px] font-semibold bg-[#f59e0b]/20 text-[#f59e0b] px-1.5 py-0.5 rounded align-middle">DELETED</span>}</p>
                                <p className="text-[10px] text-[#A1A1A1] mt-0.5 whitespace-nowrap">{formatDateTime(p.created_at)} • Via {p.payment_method ? p.payment_method.toString().toUpperCase() : 'GCash/Maya'} QR Ph</p>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="ac-pop-wrap" tabIndex={0}>
                              <p className="font-bold text-white">{displayName(p) || '-'}</p>
                              <p className="text-[11px] text-[#A1A1A1]">{p.email || '-'}</p>
                              <p className="text-[11px] text-[#A1A1A1]"><i className="fa-solid fa-phone mr-1 text-[9px]" aria-hidden="true" />{p.phone || '-'}</p>
                              <div className="ac-pop" role="tooltip">
                                <p className="text-[9px] uppercase tracking-[1.5px] text-[#D4AF37] font-bold mb-1.5">
                                  Onboarding ({checklist.completedCount}/{checklist.totalCount})
                                </p>
                                {checklist.items.map((item) => (
                                  <p key={item.key} className="text-[11px] flex items-center gap-2">
                                    <span className={item.done ? 'text-[#00D632]' : 'text-[#FFC21C]'}>
                                      {item.done ? '✓' : '○'}
                                    </span>
                                    <span className="text-white/80">{item.label}</span>
                                  </p>
                                ))}
                              </div>
                            </div>
                          </td>
                          <td>
                            <Link href={`/${p.username}`} target="_blank" rel="noopener noreferrer" className="text-[#D4AF37] hover:underline text-[13px] font-semibold whitespace-nowrap">/{p.username} →</Link>
                            <p className="text-[10px] text-[#6B7280] mt-0.5 break-all max-w-[220px]">{url}</p>
                          </td>
                          <td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold text-white whitespace-nowrap">{money(plan.amount)}</p>
                              <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] font-bold ${plan.tier === 'card' ? 'border-[#D4AF37]/35 bg-[#D4AF37]/15 text-[#E8C766]' : 'border-white/10 bg-white/5 text-[#A1A1A1]'}`}>
                                {plan.label} · ₱{plan.amount}
                              </span>
                              {isFoundersClubMember(p, foundersSet) && <FoundersBadge />}
                            </div>
                            <select value={plan.tier} onChange={(e) => setPackage(p, e.target.value as PackageId)} aria-label="Package" className="ac-select ac-select-sm mt-1">
                              {(Object.keys(PACKAGES) as PackageId[]).map((k) => <option key={k} value={k}>{PACKAGES[k].label}</option>)}
                            </select>
                            <p className="text-[10px] text-[#A1A1A1] mt-0.5">{pkg.note}</p>
                          </td>
                          <td>
                            <select value={isDemo(p) ? 'demo' : pay} onChange={(e) => handlePaymentSelect(p, e.target.value)} aria-label="Payment status" className={`ac-badge ac-pay-${pay}`} style={isDemo(p) ? DEMO_PAY_STYLE : undefined}>
                              {PAY_OPTIONS.map((o) => <option key={o} value={o}>{o === 'failed' ? 'REJECTED' : o.toUpperCase()}</option>)}
                              <option value="demo">VIP</option>
                            </select>
                            <p className="text-[10px] text-[#A1A1A1] mt-1 whitespace-nowrap">
                              {isDemo(p)
                                ? 'VIP - not counted in sales'
                                : getOrderLifecycleStatus(p) === 'fulfilled'
                                  ? `Fulfilled · ${formatDateTime(p.fulfilled_at || p.paid_at || p.created_at)}`
                                  : pay === 'paid'
                                    ? formatDateTime(p.paid_at || p.created_at)
                                    : pay === 'pending'
                                      ? 'Pending verification'
                                      : 'Rejected (profile inactive)'}
                            </p>
                            {pay === 'failed' && p.payment_note && (
                              <p className="text-[10px] text-red-300 mt-0.5 max-w-[190px] truncate" title={String(p.payment_note)}>
                                Reason: {String(p.payment_note)}
                              </p>
                            )}
                          </td>
                          <td>
                            <select value={ful} onChange={(e) => setFulfillment(p, e.target.value as FulStatus)} aria-label="Fulfillment" className={`ac-badge ac-ful-${ful}`} style={ful === 'vip' ? VIP_FUL_STYLE : undefined}>
                              {FUL_OPTIONS.map((o) => <option key={o} value={o}>{o === 'completed' ? 'Fulfilled' : o.charAt(0).toUpperCase() + o.slice(1)}</option>)}
                            </select>
                            <p className="text-[10px] text-[#A1A1A1] mt-1 whitespace-nowrap">{p.fulfilled_at ? `Updated ${formatDateTime(p.fulfilled_at)}` : plan.tier === 'digital' ? 'No card to print' : 'Not started'}</p>
                            {(p.courier || p.tracking_number) && (
                              <p className="text-[10px] text-[#D4AF37] mt-0.5 whitespace-nowrap">
                                <i className="fa-solid fa-truck mr-1 text-[9px]" aria-hidden="true" />
                                {p.courier || 'Courier'}{p.tracking_number ? ` · ${p.tracking_number}` : ''}
                              </p>
                            )}
                            {/* VIP/Admin toggle - updates is_admin + role via server action. */}
                            <button
                              onClick={() => toggleVip(p, !isDemo(p))}
                              disabled={vipBusy === p.username}
                              title={isDemo(p) ? 'Remove VIP - this will count as a real sale again' : 'Mark as VIP - this will be excluded from Total Sales Revenue, same as DEMO'}
                              className={isDemo(p) ? 'ac-mini mt-1.5' : 'ac-mini ac-mini-gold mt-1.5'}
                            >
                              {vipBusy === p.username ? 'Saving...' : isDemo(p) ? 'Remove VIP' : 'Mark as VIP'}
                            </button>
                          </td>
                          <td>
                            <div className="flex gap-1.5 flex-wrap max-w-[280px]">
                              <button onClick={() => copyLink(p.username)} title="Copy link" aria-label="Copy link" className="ac-icon"><i className="fa-regular fa-copy" /></button>
                              <button onClick={() => window.open(`/${p.username}`, '_blank', 'noopener')} title="Open live profile" aria-label="Open live profile" className="ac-icon ac-icon-open"><i className="fa-solid fa-arrow-up-right-from-square" /></button>
                              <button onClick={() => setEditingProfile(p)} title="Edit client" aria-label="Edit client" className="ac-icon ac-icon-blue"><i className="fa-solid fa-pen" /></button>
                              <button onClick={() => resetViews(p)} disabled={resetViewsBusy === p.username} title="Reset view count" aria-label={`Reset views for ${p.username}`} className="ac-icon ac-icon-gold disabled:opacity-40">
                                <RotateCcw size={13} aria-hidden="true" />
                              </button>
                              <button onClick={() => handleDeleteConfirm(p)} title="Delete or deactivate client" aria-label="Delete client" className="ac-icon ac-icon-red"><i className="fa-solid fa-trash" /></button>
                              <button onClick={() => handleGenerateQR(p)} title="Generate QR" aria-label="Generate QR" className="ac-icon ac-icon-gold"><i className="fa-solid fa-qrcode" /></button>
                              
                              {(p.payment_receipt_url || p.receipt_url) && (
                                <button
                                  onClick={async () => {
                                    const rawUrl = String(p.payment_receipt_url || p.receipt_url)
                                    const res = await getSignedReceiptUrlAction(rawUrl).catch(() => null)
                                    setReceiptModal({ isOpen: true, url: res && res.ok ? res.url : rawUrl, username: p.username })
                                  }}
                                  title="View Private Payment Receipt"
                                  aria-label="View Private Payment Receipt"
                                  className="ac-icon"
                                  style={{ color: '#fbbf24', borderColor: 'rgba(251, 191, 36, 0.3)' }}
                                >
                                  <i className="fa-solid fa-receipt" />
                                </button>
                              )}

                              {!isDemo(p) && pay !== 'paid' && !isSoftDeletedProfile(p) && (
                                <>
                                  <button onClick={() => void handleApprove(p)} disabled={busyAction} className="ac-mini ac-mini-gold">
                                    Approve
                                  </button>
                                  <button onClick={() => void handleReject(p)} disabled={busyAction} className="ac-mini ac-mini-red">
                                    Reject
                                  </button>
                                </>
                              )}
                              
                              <button onClick={() => { if (!openInvoice(p)) showToast('Allow pop-ups to open the invoice') }} title="Download PDF invoice" aria-label="Download PDF invoice" className="ac-icon"><i className="fa-solid fa-file-pdf" /></button>
                              <button onClick={() => sendLink(p)} title="Send link by email" aria-label="Send link by email" className="ac-icon"><i className="fa-solid fa-paper-plane" /></button>
                              <Link href={`/admin/profiles?profile=${encodeURIComponent(p.username)}`} title="Business Profile & Checklist" aria-label="Business Profile & Checklist" className="ac-icon"><i className="fa-solid fa-list-check" /></Link>

                              {p.is_active === false ? (
                                <button onClick={() => handleSetActive(p, true)} className="ac-mini ac-mini-gold">Restore</button>
                              ) : (
                                <>
                                  {stage === 'pending' && (
                                    <button onClick={() => setFulfillment(p, 'printing')} disabled={busyAction} className="ac-mini ac-mini-gold">
                                      Mark as Printing
                                    </button>
                                  )}
                                  {stage === 'printing' && (
                                    <button onClick={() => setFulfillment(p, 'shipped')} disabled={busyAction} className="ac-mini ac-mini-gold">
                                      Mark as Shipped
                                    </button>
                                  )}
                                  {stage === 'shipped' && (
                                    <>
                                      <button onClick={() => setFulfillment(p, 'shipped')} disabled={busyAction} title="Edit courier or tracking number" className="ac-mini">
                                        Edit Shipping
                                      </button>
                                      <button onClick={() => setFulfillment(p, 'completed')} disabled={busyAction} className="ac-mini ac-mini-gold">
                                        Mark as Completed
                                      </button>
                                    </>
                                  )}
                                  {stage === 'completed' && (
                                    <span className="ac-mini inline-flex items-center gap-1.5 !border-[#00D632]/40 !text-[#00D632] cursor-default">
                                      <i className="fa-solid fa-check text-[9px]" aria-hidden="true" />Completed
                                    </span>
                                  )}
                                </>
                              )}

                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
        ) : (
        <>
        <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-bold">TapVinci Admin - All Clients</h1>
            <p className="text-sm text-gray-400 mt-1">{stats.total} total clients</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard" className="h-10 px-4 inline-flex items-center rounded-full bg-[#2A2A2A] text-sm hover:bg-[#333]">Dashboard</Link>
            <button onClick={fetchProfiles} className="h-10 px-4 rounded-full bg-[#2A2A2A] text-sm hover:bg-[#333]">Refresh</button>
            <button onClick={exportCsv} disabled={!filtered.length} className="h-10 px-4 rounded-full bg-[#2A2A2A] text-sm hover:bg-[#333] disabled:opacity-40">Export CSV</button>
            <button onClick={logout} className="h-10 px-4 rounded-full border border-[#2A2A2A] text-sm text-gray-400 hover:text-white">Log out</button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
            <p className="text-[11px] text-gray-400 uppercase tracking-widest">Total Clients</p>
            <p className="text-3xl font-bold text-[#D4AF37] mt-1">{stats.total}</p>
          </div>
          <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
            <p className="text-[11px] text-gray-400 uppercase tracking-widest">This Month</p>
            <p className="text-3xl font-bold mt-1">{stats.thisMonth}</p>
          </div>
          <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
            <p className="text-[11px] text-gray-400 uppercase tracking-widest">With Payment QR</p>
            <p className="text-3xl font-bold mt-1">{stats.withQR}</p>
          </div>
        </div>

        <input
          placeholder="Search Username, Name, Email, Phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md h-11 bg-[#1E1E20] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-xl px-3 text-sm mb-2"
        />
        <p className="text-[11px] text-gray-500 mb-4">Showing {filtered.length} of {profiles.length}. Click a column heading to sort.</p>

        {loadError && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm px-4 py-3" role="alert">
            Could not load profiles: {loadError}
          </div>
        )}

        <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  {COLUMNS.map((c) => (
                    <th key={c.key} className="admin-th-sort" onClick={() => toggleSort(c.key)} scope="col">
                      {c.label}{sortKey === c.key ? (sortAsc ? ' ▲' : ' ▼') : ''}
                    </th>
                  ))}
                  <th scope="col">View Profile</th>
                  <th className="admin-th-sort" onClick={() => toggleSort('created_at')} scope="col">
                    Date{sortKey === 'created_at' ? (sortAsc ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} className="text-center text-gray-500 !py-8">Loading...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={8} className="text-center text-gray-500 !py-8">{profiles.length ? 'No clients match your search.' : 'No clients yet.'}</td></tr>
                ) : (
                  filtered.map((profile) => (
                    <tr key={profile.username}>
                      <td className="font-bold text-[#D4AF37]">{profile.username}{profile.is_active === false && <span className="ml-2 text-[9px] font-semibold bg-[#f59e0b]/20 text-[#f59e0b] px-1.5 py-0.5 rounded align-middle">INACTIVE</span>}</td>
                      <td>{displayName(profile) || '-'}</td>
                      <td className="text-gray-400">{profile.phone || '-'}</td>
                      <td className="text-gray-400">{profile.email || '-'}</td>
                      <td><span className="text-[11px] bg-[#2A2A2A] px-2 py-1 rounded-full whitespace-nowrap">{themeLabel(profile)}</span></td>
                      <td>
                        <Link href={`/${profile.username}`} target="_blank" rel="noopener noreferrer" className="text-[#D4AF37] hover:underline text-xs whitespace-nowrap">
                          View → /{profile.username}
                        </Link>
                      </td>
                      <td className="text-gray-500 whitespace-nowrap">{formatDate(profile.created_at)}</td>
                      <td>
                        <div className="flex gap-2 flex-wrap">
                          <button onClick={() => copyLink(profile.username)} className="text-[11px] bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 text-white/80 hover:border-[#D4AF37]/50 hover:text-white px-2.5 py-1.5 rounded-lg whitespace-nowrap transition">Copy Link</button>
                          <button onClick={() => window.open(`/${profile.username}`, '_blank', 'noopener')} className="text-[11px] bg-[#E8C766] hover:bg-[#D4AF37] text-black font-semibold px-2.5 py-1.5 rounded-lg">Open</button>
                          <button onClick={() => setEditingProfile(profile)} title="Edit client" className="text-[11px] bg-[#1A1A1D]/80 backdrop-blur-xl border border-[#2563eb]/50 text-[#60a5fa] hover:bg-[#2563eb]/20 font-semibold px-2.5 py-1.5 rounded-lg transition">Edit</button>
                          <button onClick={() => handleDeleteConfirm(profile)} title="Delete or deactivate client" className="text-[11px] bg-[#1A1A1D]/80 backdrop-blur-xl border border-[#ef4444]/50 text-[#f87171] hover:bg-[#ef4444]/20 font-semibold px-2.5 py-1.5 rounded-lg transition">Delete</button>
                          <button onClick={() => handleGenerateQR(profile)} title="Generate QR" className="text-[11px] bg-[#1A1A1D]/80 backdrop-blur-xl border border-[#D4AF37]/50 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black font-semibold px-2.5 py-1.5 rounded-lg transition">
                            <i className="fa-solid fa-qrcode mr-1"></i>QR
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-12">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
            <div>
              <h2 className="text-2xl font-bold">TapVinci Reviews</h2>
              <p className="text-sm text-gray-400 mt-1">
                {reviewsStats.total} total • {reviewsStats.avg} avg rating • {reviewsStats.fiveStar} five-star • <span className="text-[#D4AF37]">Premium social proof</span>
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setAddReviewOpen(true)} className="h-10 px-4 rounded-full bg-[#E8C766] text-black font-bold text-sm hover:bg-[#D4AF37]">+ Add Review</button>
              <button onClick={fetchReviews} className="h-10 px-4 rounded-full bg-[#2A2A2A] text-sm hover:bg-[#333]">Refresh Reviews</button>
              <a href="/reviews" target="_blank" className="h-10 px-4 inline-flex items-center rounded-full border border-[#D4AF37]/40 text-[#D4AF37] text-sm hover:bg-[#D4AF37]/10">View /reviews →</a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
              <p className="text-[11px] text-gray-400 uppercase tracking-widest">Total Reviews</p>
              <p className="text-3xl font-bold text-[#D4AF37] mt-1">{reviewsStats.total}</p>
            </div>
            <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
              <p className="text-[11px] text-gray-400 uppercase tracking-widest">Average Rating</p>
              <p className="text-3xl font-bold mt-1">{reviewsStats.avg} <span className="text-[#D4AF37] text-xl">★</span></p>
            </div>
            <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
              <p className="text-[11px] text-gray-400 uppercase tracking-widest">Five Stars</p>
              <p className="text-3xl font-bold mt-1">{reviewsStats.fiveStar}</p>
            </div>
          </div>

          <input
            placeholder="Search reviews by name, comment, @username, rating..."
            value={reviewsSearch}
            onChange={(e) => setReviewsSearch(e.target.value)}
            className="w-full max-w-md h-11 bg-[#1E1E20] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-xl px-3 text-sm mb-2"
          />
          <p className="text-[11px] text-gray-500 mb-4">Showing {filteredReviews.length} of {reviews.length} reviews. Gold stars = premium.</p>

          <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Target</th>
                    <th>Rating</th>
                    <th>Comment</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reviewsLoading ? (
                    <tr><td colSpan={6} className="text-center text-gray-500 !py-8">Loading reviews...</td></tr>
                  ) : filteredReviews.length === 0 ? (
                    <tr><td colSpan={6} className="text-center text-gray-500 !py-8">{reviews.length ? 'No reviews match search.' : 'No reviews yet. Click + Add Review or share /reviews.'}</td></tr>
                  ) : (
                    filteredReviews.map((r) => (
                      <tr key={r.id}>
                        <td className="font-bold text-white">
                          {r.name}
                          {r.approved === false && (
                            <span className="ml-2 text-[9px] font-semibold bg-[#f59e0b]/20 text-[#f59e0b] px-1.5 py-0.5 rounded align-middle">
                              PENDING
                            </span>
                          )}
                          {r.hide_comment === true && (
                            <span className="ml-2 text-[9px] font-semibold bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#E8C766] px-1.5 py-0.5 rounded align-middle">
                              COMMENT HIDDEN (STARS ONLY)
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap">
                          {r.profile_username ? (
                            <a href={`/${r.profile_username}`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#E8C766] hover:bg-[#D4AF37]/20">
                              /{r.profile_username}
                            </a>
                          ) : (
                            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] text-gray-400">
                              TapVinci Site
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="text-[#D4AF37]">
                            {'★'.repeat(r.rating)}<span className="text-[#2A2A2A]">{'★'.repeat(5 - r.rating)}</span>
                          </span>
                          <span className="ml-2 text-xs text-gray-400">({r.rating})</span>
                        </td>
                        <td className={`text-gray-300 max-w-xs truncate ${r.hide_comment ? 'opacity-50 italic' : ''}`} title={r.comment}>{r.comment}</td>
                        <td className="text-gray-500 whitespace-nowrap">{formatDate(r.created_at)}</td>
                        <td>
                          <div className="flex flex-wrap gap-1.5">
                            <button onClick={() => handleToggleReviewApproval(r)} className="text-[11px] bg-[#1A1A1D]/80 backdrop-blur-xl border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37]/15 font-semibold px-2.5 py-1.5 rounded-lg transition">
                              {r.approved === false ? 'Approve' : 'Hide Review'}
                            </button>
                            <button onClick={() => void handleToggleReviewComment(r)} className="text-[11px] bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/15 text-zinc-200 hover:border-[#D4AF37]/50 font-semibold px-2.5 py-1.5 rounded-lg transition">
                              {r.hide_comment ? 'Show Comment' : 'Hide Comment'}
                            </button>
                            <button onClick={() => handleDeleteReview(r.id)} className="text-[11px] bg-[#1A1A1D]/80 backdrop-blur-xl border border-[#ef4444]/50 text-[#f87171] hover:bg-[#ef4444]/20 font-semibold px-2.5 py-1.5 rounded-lg transition">Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <AdminAddReviewModal
            isOpen={addReviewOpen}
            profiles={profiles}
            onClose={() => setAddReviewOpen(false)}
            onCreated={fetchReviews}
            toast={showToast}
          />
        </div>
        </>
        )}
      </div>

      <AdminProfileEditModal
        profile={editingProfile}
        onClose={() => setEditingProfile(null)}
        onSaved={() => {
          fetchProfiles()
          router.refresh()
        }}
        toast={showToast}
      />

      {deleteConfirm && (
        <div className="admin-delete-modal" onClick={() => !busyAction && setDeleteConfirm(null)} role="dialog" aria-modal="true" aria-label={`Delete ${deleteConfirm.username}`}>
          <div className="admin-delete-card" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 bg-[#ef4444]/20 rounded-full flex items-center justify-center mx-auto mb-4 text-[#ef4444] font-bold">!</div>
            <h3 className="text-white font-bold text-[16px]">Delete {deleteConfirm.username}?</h3>
            <p className="text-gray-400 text-[12px] mt-2">Their live link /{deleteConfirm.username} will stop working and their uploaded photos will be removed. This cannot be undone.</p>
            <div className="bg-[#1E1E20] rounded-[12px] p-3 mt-4 text-left text-[11px]">
              <p className="text-white">{displayName(deleteConfirm) || deleteConfirm.username}</p>
              <p className="text-gray-400">{deleteConfirm.email || '-'} • {deleteConfirm.phone || '-'}</p>
              <p className="text-gray-500 text-[10px] mt-1">Created: {formatDate(deleteConfirm.created_at)}</p>
            </div>
            {PROTECTED_USERNAMES.includes((deleteConfirm.username || '').toString().toLowerCase()) && (
              <p className="text-[11px] text-[#FFC21C] mt-3">Protected VIP account: permanent delete is blocked. Use Deactivate below if you need to hide it.</p>
            )}
            <label className="block text-left text-[10px] uppercase tracking-widest text-gray-500 mt-4">
              Type <span className="text-white font-bold normal-case tracking-normal">{deleteConfirm.username}</span> to confirm
              <input
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                autoComplete="off"
                className="w-full mt-1 h-10 bg-[#1E1E20] border border-[#2A2A2A] focus:border-[#ef4444] outline-none rounded-[10px] px-3 text-[13px] normal-case tracking-normal text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 mt-5">
              <button onClick={() => setDeleteConfirm(null)} disabled={busyAction} className="h-[44px] bg-[#1E1E20] border border-[#2A2A2A] rounded-[12px] text-white text-sm">Cancel</button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                disabled={busyAction || deleteText.trim().toLowerCase() !== deleteConfirm.username.toLowerCase()}
                className="h-[44px] bg-[#ef4444] hover:bg-[#dc2626] text-white rounded-[12px] font-bold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {busyAction ? 'Working...' : 'Delete Permanently'}
              </button>
            </div>
            <div className="mt-4 pt-4 border-t border-[#1E1E20]">
              <p className="text-[10px] text-gray-500">{deleteConfirm.is_active === false ? 'This profile is currently deactivated.' : 'Alternative: hide the profile but keep all data.'}</p>
              {deleteConfirm.is_active === false ? (
                <button onClick={() => handleSetActive(deleteConfirm, true)} disabled={busyAction} className="mt-2 text-[11px] text-[#22c55e] underline">Reactivate (make live again) →</button>
              ) : (
                <button onClick={() => handleSetActive(deleteConfirm, false)} disabled={busyAction} className="mt-2 text-[11px] text-[#f59e0b] underline">Deactivate (hide but keep data) →</button>
              )}
            </div>
          </div>
        </div>
      )}

      {demoOpen && (
        <div className="admin-delete-modal" onClick={closeDemoModal} role="dialog" aria-modal="true" aria-label="Generate Demo/VIP account">
          <div className="admin-delete-card" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 bg-[#D4AF37]/20 rounded-full flex items-center justify-center mx-auto mb-4 text-[#D4AF37]">
              <i className="fa-solid fa-user-plus" aria-hidden="true" />
            </div>
            <h3 className="text-white font-bold text-[16px]">Generate Demo/VIP account</h3>
            <p className="text-gray-400 text-[12px] mt-2">
              Creates a paid, active profile marked as VIP/demo. It stays out of real sales data.
            </p>

            {demoResult ? (
              <>
                <div className="bg-[#1E1E20] rounded-[12px] p-3 mt-4 text-left text-[11px] space-y-1">
                  <p className="text-white">Profile: <span className="text-[#D4AF37] font-bold">/{demoResult.username}</span></p>
                  <p className="text-gray-300 break-all">Email: {demoResult.email}</p>
                  <p className="text-gray-300 break-all">Password: {demoResult.password}</p>
                </div>
                <p className="text-[10px] text-gray-500 mt-2 text-left">
                  Share these credentials so the account can sign in later.
                </p>
                <button
                  type="button"
                  onClick={closeDemoModal}
                  className="mt-5 w-full h-[44px] bg-[#E8C766] hover:bg-[#D4AF37] text-black rounded-[12px] font-bold text-sm"
                >
                  Done
                </button>
              </>
            ) : (
              <form onSubmit={handleCreateDemo} className="mt-4 text-left">
                <label className="block text-[10px] uppercase tracking-widest text-gray-500">
                  Name
                  <input
                    value={demoName}
                    onChange={(e) => setDemoName(e.target.value)}
                    placeholder="Demo Client"
                    required
                    autoFocus
                    className="w-full mt-1 h-10 bg-[#1E1E20] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-[10px] px-3 text-[13px] normal-case tracking-normal text-white"
                  />
                </label>
                <label className="block text-[10px] uppercase tracking-widest text-gray-500 mt-3">
                  Username
                  <input
                    value={demoUsername}
                    onChange={(e) =>
                      setDemoUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))
                    }
                    placeholder="democlient"
                    required
                    autoComplete="off"
                    className="w-full mt-1 h-10 bg-[#1E1E20] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-[10px] px-3 text-[13px] normal-case tracking-normal text-white"
                  />
                </label>
                <p className="text-[10px] text-gray-500 mt-1">Letters, numbers, hyphens and underscores only.</p>

                {demoError && (
                  <p className="text-[11px] text-red-300 mt-3" role="alert">{demoError}</p>
                )}

                <div className="grid grid-cols-2 gap-3 mt-5">
                  <button
                    type="button"
                    onClick={closeDemoModal}
                    disabled={demoBusy}
                    className="h-[44px] bg-[#1E1E20] border border-[#2A2A2A] rounded-[12px] text-white text-sm disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={demoBusy || !demoName.trim() || !demoUsername.trim()}
                    className="h-[44px] bg-[#E8C766] hover:bg-[#D4AF37] text-black rounded-[12px] font-bold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {demoBusy ? 'Creating...' : 'Generate'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showQRModal && selectedProfile && (
        <div className="admin-qr-modal" onClick={closeQR} role="dialog" aria-modal="true" aria-label={`QR code for ${selectedProfile.username}`}>
          <div className="admin-qr-card" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-white font-bold text-lg">QR Code - {selectedProfile.username}</h3>
              <button onClick={closeQR} aria-label="Close" className="w-8 h-8 bg-[#1E1E20] rounded-full flex items-center justify-center text-gray-400 hover:text-white">✕</button>
            </div>

            <p className="text-xs text-gray-400 mb-3 break-all">{qrUrl}</p>

            <div className="admin-qr-print">
              <div className="admin-qr-white-box">
                <TapVinciQR ref={modalQrSvgRef} value={qrUrl} size={228} />
              </div>
              <p className="text-[11px] text-[#D4AF37] mt-3 uppercase tracking-widest admin-qr-caption">{displayName(selectedProfile) || selectedProfile.username} • {themeLabel(selectedProfile)}</p>
            </div>
            <p className="text-xs text-gray-500 mt-1">Scan to view profile • For NFC card printing</p>

            <div className="grid grid-cols-2 gap-3 mt-6">
              <button onClick={() => { navigator.clipboard.writeText(qrUrl).then(() => showToast('Link copied!'), () => showToast('Copy failed')) }} className="h-11 bg-[#2A2A2A] text-white rounded-xl text-sm border border-[#2A2A2A] hover:border-[#D4AF37]/50">
                Copy Link
              </button>
              <button onClick={downloadQR} className="h-11 bg-[#E8C766] text-black rounded-xl text-sm font-bold hover:bg-[#D4AF37]">
                Download QR
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <button onClick={() => window.open(qrUrl, '_blank', 'noopener')} className="h-11 bg-[#1E1E20] text-white rounded-xl text-sm border border-[#2A2A2A] hover:border-[#D4AF37]/50">
                View Profile →
              </button>
              <button onClick={() => window.print()} className="h-11 bg-[#1E1E20] text-white rounded-xl text-sm border border-[#2A2A2A] hover:border-[#D4AF37]/50">
                Print QR
              </button>
            </div>

            <div className="mt-4 pt-4 border-t border-[#1E1E20]">
              <p className="text-[11px] text-gray-500">Use this QR for:</p>
              <p className="text-[11px] text-gray-400 mt-1">• Printing on NFC cards • Stickers • Table tents • Client handout</p>
            </div>
          </div>
        </div>
      )}

      {receiptModal && (
        <div className="admin-qr-modal" onClick={() => setReceiptModal(null)} role="dialog" aria-modal="true">
          <div className="admin-qr-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '650px', width: '100%' }}>
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-white font-bold text-lg flex items-center gap-2"><i className="fa-solid fa-receipt text-[#D4AF37]"></i> Payment Receipt</h3>
                <p className="text-[11px] text-[#A1A1A1]">Client: {receiptModal.username}</p>
              </div>
              <button onClick={() => setReceiptModal(null)} className="w-8 h-8 bg-[#1E1E20] rounded-full flex items-center justify-center text-gray-400 hover:text-white">✕</button>
            </div>
            
            <div className="bg-white rounded-xl p-2 max-h-[60vh] overflow-auto flex justify-center border border-[#2A2A2A]">
              <NextImage
                src={receiptModal.url}
                alt="Payment Receipt"
                width={600}
                height={800}
                className="max-w-full h-auto object-contain"
                unoptimized
              />
            </div>
            
            <div className="mt-6 flex flex-wrap gap-3">
              <button onClick={() => window.open(receiptModal.url, '_blank', 'noopener,noreferrer')} className="flex-1 py-3 rounded-xl bg-[#2A2A2A] text-white font-bold text-sm hover:bg-[#333]">
                Open Full Image
              </button>
              <button onClick={() => {
                const p = profiles.find(x => x.username === receiptModal.username)
                setReceiptModal(null)
                if (p) void handleReject(p)
              }} className="flex-1 py-3 rounded-xl border border-[#ef4444]/40 bg-[#ef4444]/15 text-[#f87171] font-bold text-sm hover:bg-[#ef4444]/25">
                Reject
              </button>
              <button onClick={() => {
                const p = profiles.find(x => x.username === receiptModal.username)
                setReceiptModal(null)
                if (p) void handleApprove(p)
              }} className="flex-1 py-3 rounded-xl bg-[#E8C766] text-black font-bold text-sm hover:bg-[#D4AF37]">
                Approve &amp; Activate
              </button>
            </div>
          </div>
        </div>
      )}

      {shipModalProfile && (
        <div
          className="admin-delete-modal"
          onClick={() => !shipBusy && setShipModalProfile(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Mark ${shipModalProfile.username} as shipped`}
        >
          <div className="admin-delete-card" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 bg-[#a855f7]/20 rounded-full flex items-center justify-center mx-auto mb-4 text-[#c084fc]">
              <i className="fa-solid fa-truck" aria-hidden="true" />
            </div>
            <h3 className="text-white font-bold text-[16px]">Mark as Shipped</h3>
            <p className="text-gray-400 text-[12px] mt-1">
              {displayName(shipModalProfile) || shipModalProfile.username} (/{shipModalProfile.username})
            </p>
            <form onSubmit={handleConfirmShipped} className="mt-4 text-left space-y-3">
              <div>
                <label className="block text-[10px] uppercase tracking-widest text-gray-500">
                  Courier (optional)
                </label>
                <div className="flex flex-wrap gap-1.5 mt-1.5 mb-2">
                  {['Lalamove', 'J&T Express', 'LBC', 'Flash Express'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setShipCourier(c)}
                      className={`ac-mini ${shipCourier === c ? 'ac-mini-gold' : ''}`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <input
                  value={shipCourier}
                  onChange={(e) => setShipCourier(e.target.value)}
                  placeholder="e.g. Lalamove / J&T / LBC"
                  className="w-full h-10 bg-[#1E1E20] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-[10px] px-3 text-[13px] text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-widest text-gray-500">
                  Tracking Number (optional)
                </label>
                <input
                  value={shipTracking}
                  onChange={(e) => setShipTracking(e.target.value)}
                  placeholder="e.g. JTP1234567890"
                  className="w-full mt-1 h-10 bg-[#1E1E20] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-[10px] px-3 text-[13px] text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShipModalProfile(null)}
                  disabled={shipBusy}
                  className="h-[44px] bg-[#1E1E20] border border-[#2A2A2A] rounded-[12px] text-white text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={shipBusy}
                  className="h-[44px] bg-[#E8C766] hover:bg-[#D4AF37] text-black rounded-[12px] font-bold text-sm disabled:opacity-50"
                >
                  {shipBusy ? 'Saving...' : 'Confirm Shipped'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AdminSingleOrderModal
        open={singleOrderOpen}
        onClose={() => setSingleOrderOpen(false)}
        cards={cards}
        existingUsernames={existingUsernamesSet}
        onCreated={({ profile, assignedCard, created }) => {
          setProfiles((list) => [profile as Row, ...list])
          if (assignedCard) {
            setCards((list) => {
              const idx = list.findIndex((c) => c.id === assignedCard.id)
              if (idx >= 0) {
                return list.map((c) => (c.id === assignedCard.id ? assignedCard : c))
              }
              return [assignedCard, ...list]
            })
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
            setProfiles((list) => [...(newProfiles as Row[]), ...list])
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

      {toast && <div className="success-toast" role="status">{toast}</div>}
    </div>
  )
}