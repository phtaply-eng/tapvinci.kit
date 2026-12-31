'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAdmin } from '@/components/admin/AdminContext'
import AdminProfileEditModal from '@/components/admin/AdminProfileEditModal'
import AdminSearchFilterBar, { FoundersBadge } from '@/components/admin/AdminSearchFilterBar'
import BusinessProfilesSection from '@/components/admin/BusinessProfilesSection'
import AdminAddReviewModal from '@/components/admin/AdminAddReviewModal'
import {
  TapVinciQR,
  buildQrPrintMarkup,
  downloadTapVinciQrPng,
  renderTapVinciQrPngBlob,
} from '@/components/admin/TapVinciQR'
import {
  deleteReviewAction,
  generateCardAction,
  listAdminDashboardDataAction,
  listUnclaimedCardsAction,
  saveAdminPaymentSettingsAction,
  toggleNfcProgrammedAction,
  toggleReviewApprovalAction,
  toggleReviewCommentAction,
  unclaimAndDeleteTestProfileAction,
  unclaimCardAction,
  updateOrderAction,
} from '../actions'
import {
  DEFAULT_ADMIN_FILTERS,
  SITE_URL,
  findCardForProfile,
  formatMoney,
  formatShortDate,
  getDisplayName,
  getFoundersClubSet,
  getFulfillmentStatus,
  getPaymentStatus,
  getPlanAmount,
  getPlanTier,
  hasActiveAdminFilters,
  isCardToPrint,
  isDemoProfile,
  isFoundersClubMember,
  isInPrintQueue,
  matchesAdminFilters,
  parseValidDate,
  type AdminCardRow,
  type AdminFilterState,
  type AdminProfileRow,
} from '@/lib/admin-helpers'

const DEMO = (process.env.NEXT_PUBLIC_DEMO_USERNAME || 'shuashushu').toLowerCase()
const PKG = { card: { label: 'Card + Digital', price: 799 }, digital: { label: 'Digital Only', price: 399 } } as const
const THEMES: Record<string, string> = {
  gold: 'Black Gold',
  purple: 'Midnight Purple',
  blue: 'Ocean Blue',
  green: 'Forest Green',
  pink: 'Sunset Pink',
  orange: 'Sunrise Orange',
}

type Review = {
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
type SP = {
  profiles: AdminProfileRow[]
  cards: AdminCardRow[]
  reviews: Review[]
  loading: boolean
  reload: () => void
  toast: (m: string) => void
  onProfileUpdated: (p: AdminProfileRow) => void
}

const nameOf = (p: AdminProfileRow) => getDisplayName(p)
const pkgOf = (p: AdminProfileRow) => getPlanTier(p)
const payOf = (p: AdminProfileRow) => getPaymentStatus(p)
const themeOf = (p: AdminProfileRow) => {
  const id = ((typeof p.theme === 'object' && p.theme ? p.theme.pack : p.theme) || 'gold').toString()
  return THEMES[id] || id
}
const money = (n: number) => formatMoney(n)
const dateOf = (v?: string | null) => parseValidDate(v)
const dateText = (v?: string | null) => formatShortDate(v)
const qrSrc = (url: string, size: number) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=${size > 300 ? 10 : 0}&format=png&data=${encodeURIComponent(url)}`
const esc = (v: unknown) =>
  (v ?? '').toString().replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

function printStand(title: string, sub: string, url: string, svg: SVGSVGElement | null) {
  const w = window.open('', '_blank')
  if (!w) return false
  const origin = typeof window !== 'undefined' ? window.location.origin : SITE_URL
  const qrHtml = svg
    ? `<div style="margin:28px auto 10px;display:flex;justify-content:center;">${buildQrPrintMarkup(svg, 340, origin)}</div>`
    : `<img src="${qrSrc(url, 600)}" alt="QR code">`
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,sans-serif;text-align:center;margin:0;padding:48px 24px;color:#111}
h1{font-size:30px;margin:0 0 6px}p{color:#555;margin:6px 0}img{width:340px;height:340px;margin:28px auto 10px;display:block}.g{color:#9a7b1e}small{color:#888}</style></head>
<body><h1>${esc(title)}</h1><p>${esc(sub)}</p>${qrHtml}<small>${esc(url)}</small><p class="g"><b>Tap</b>Vinci &bull; Philippines</p></body></html>`)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 700)
  return true
}

const copy = (text: string, toast: SP['toast']) =>
  navigator.clipboard.writeText(text).then(() => toast('Copied!'), () => toast('Copy failed'))

function Card({ title, sub, children, right }: { title: string; sub?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="ac-title text-lg font-bold">{title}</h2>
          {sub && <p className="text-[11px] text-[#A1A1A1] mt-0.5">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="ac-stat">
      <p className="text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">{label}</p>
      <p className="ac-title text-[28px] font-bold text-white mt-2 leading-none">{value}</p>
      {sub && <p className="text-[11px] text-[#A1A1A1] mt-2">{sub}</p>}
    </div>
  )
}

const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">{children}</div>
const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-xl border border-dashed border-[#2A2A2A] p-6 text-center text-sm text-[#A1A1A1]">{children}</p>
const Note = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl bg-[#0A0A0A] border border-[#D4AF37]/25 px-4 py-3 text-[12px] text-[#A1A1A1] mb-6">
    <i className="fa-solid fa-circle-info text-[#D4AF37] mr-2" aria-hidden="true" />
    {children}
  </p>
)
const Bar = ({ pct }: { pct: number }) => (
  <div className="h-2 rounded-full bg-[#1E1E20] overflow-hidden">
    <div className="h-full rounded-full bg-[#D4AF37]" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
  </div>
)
const active = (profiles: AdminProfileRow[]) => profiles.filter((p) => p.is_active !== false)

// ---------------- NFC Cards & URLs (+ Print Queue & Print Sheet) ----------------
function CardsSection({ profiles, cards, loading, reload, toast, onProfileUpdated }: SP) {
  const router = useRouter()
  const { showDemos } = useAdmin()
  const [q, setQ] = useState('')
  const [pqFilters, setPqFilters] = useState<AdminFilterState>(DEFAULT_ADMIN_FILTERS)
  const [genBusy, setGenBusy] = useState(false)
  const [qrCard, setQrCard] = useState<string | null>(null)
  const [genError, setGenError] = useState('')
  const [inventory, setInventory] = useState<{ id: string; card_code: string; created_at: string | null; is_nfc_programmed: boolean | null }[]>([])
  const [invLoading, setInvLoading] = useState(true)
  const [invError, setInvError] = useState('')
  const [nfcBusy, setNfcBusy] = useState<string | null>(null)
  const [queueBusy, setQueueBusy] = useState<string | null>(null)
  const [unclaimModal, setUnclaimModal] = useState<{
    card: AdminCardRow
    linkedProfile: AdminProfileRow | null
    mode: 'unclaim_only' | 'unclaim_and_delete'
    isPaidReal: boolean
    step: 1 | 2
    typedUsername: string
  } | null>(null)
  const [unclaimBusy, setUnclaimBusy] = useState(false)
  const qrSvgRef = useRef<SVGSVGElement | null>(null)
  const [imgCopied, setImgCopied] = useState(false)
  const [imgBusy, setImgBusy] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const visibleActive = useMemo(
    () => active(profiles).filter((p) => (showDemos ? true : !isDemoProfile(p))),
    [profiles, showDemos]
  )

  const foundersSet = useMemo(() => getFoundersClubSet(profiles), [profiles])

  // Print Queue: real orders ONLY (demos never enter Print Queue, even when Show demos is ON).
  const basePrintQueue = useMemo(() => active(profiles).filter(isInPrintQueue), [profiles])
  const printQueue = useMemo(
    () => basePrintQueue.filter((p) => matchesAdminFilters(p, cards, pqFilters, foundersSet)),
    [basePrintQueue, cards, pqFilters, foundersSet]
  )
  const pendingToPrintCount = useMemo(() => printQueue.filter(isCardToPrint).length, [printQueue])

  const rows = useMemo(
    () =>
      visibleActive.filter((p) =>
        [p.username, nameOf(p)].some((v) => v.toLowerCase().includes(q.trim().toLowerCase()))
      ),
    [visibleActive, q]
  )
  const claimedCards = useMemo(() => {
    const profileById = new Map<string, AdminProfileRow>()
    for (const p of profiles) {
      if (p.id) profileById.set(String(p.id), p)
      if (p.owner_id) profileById.set(String(p.owner_id), p)
    }
    return cards
      .filter((c) => Boolean(c.claimed_by || c.profile_id || String(c.status || '').toLowerCase() === 'claimed'))
      .map((c) => {
        const linkedProfile =
          (c.profile_id && profileById.get(String(c.profile_id))) ||
          (c.claimed_by && profileById.get(String(c.claimed_by))) ||
          null
        return { card: c, linkedProfile }
      })
      .filter(({ linkedProfile }) => (showDemos ? true : !linkedProfile || !isDemoProfile(linkedProfile)))
  }, [cards, profiles, showDemos])

  const openUnclaimDialog = (
    card: AdminCardRow,
    linkedProfile: AdminProfileRow | null,
    mode: 'unclaim_only' | 'unclaim_and_delete'
  ) => {
    if (linkedProfile && isDemoProfile(linkedProfile)) {
      toast('Demo accounts (tapvinci, shuashushu) stay protected.')
      return
    }
    const isPaidReal = Boolean(
      linkedProfile && !isDemoProfile(linkedProfile) && getPaymentStatus(linkedProfile) === 'paid'
    )
    setUnclaimModal({
      card,
      linkedProfile,
      mode,
      isPaidReal,
      step: 1,
      typedUsername: '',
    })
  }

  const executeUnclaimModal = async () => {
    if (!unclaimModal || unclaimBusy) return
    const { card, linkedProfile, mode, isPaidReal, step, typedUsername } = unclaimModal

    if (mode === 'unclaim_and_delete' && isPaidReal && step === 1) {
      setUnclaimModal({ ...unclaimModal, step: 2 })
      return
    }
    if (mode === 'unclaim_and_delete' && isPaidReal && step === 2) {
      const targetUser = String(linkedProfile?.username || '').trim().toLowerCase()
      if (!targetUser || typedUsername.trim().toLowerCase() !== targetUser) {
        toast(`Type "${targetUser}" to confirm deleting a paid profile.`)
        return
      }
    }

    setUnclaimBusy(true)
    try {
      if (mode === 'unclaim_only') {
        const res = await unclaimCardAction(card.id)
        if (!res.ok) {
          toast(res.error)
          return
        }
        toast(`Card ${res.cardCode} unclaimed and returned to Pre-Sale Inventory`)
      } else {
        const res = await unclaimAndDeleteTestProfileAction(
          card.id,
          linkedProfile?.id ? String(linkedProfile.id) : null
        )
        if (!res.ok) {
          toast(res.error)
          return
        }
        toast(
          res.deletedUsername
            ? `Unclaimed ${res.cardCode} and deleted /${res.deletedUsername}`
            : `Unclaimed ${res.cardCode}`
        )
      }
      setUnclaimModal(null)
      await loadInventory()
      reload()
      router.refresh()
    } catch {
      toast('Could not reach the server. Please try again.')
    } finally {
      setUnclaimBusy(false)
    }
  }

  const cardOrders = visibleActive.filter((p) => pkgOf(p) === 'card').length
  const cardUrl = qrCard ? `${SITE_URL}/c/${qrCard}` : ''

  const loadInventory = useCallback(async () => {
    setInvLoading(true)
    setInvError('')
    try {
      const result = await listUnclaimedCardsAction()
      if (result.ok) setInventory(result.cards)
      else setInvError(result.error)
    } catch {
      setInvError('Could not load the pre-sale inventory.')
    } finally {
      setInvLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadInventory()
  }, [loadInventory])

  useEffect(() => () => { if (copiedTimer.current) clearTimeout(copiedTimer.current) }, [])

  async function copyQrImage() {
    const svg = qrSvgRef.current
    if (!svg) {
      toast('The QR code is not ready yet.')
      return
    }
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      toast('Copying images is not supported in this browser. Use Print QR to save it.')
      return
    }

    setImgBusy(true)
    try {
      const png = renderTapVinciQrPngBlob(svg)
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      setImgCopied(true)
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
      copiedTimer.current = setTimeout(() => setImgCopied(false), 2000)
      toast('QR image copied')
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown error'
      toast(
        /denied|not allowed|permission/i.test(detail)
          ? 'Clipboard permission denied. Allow clipboard access and try again.'
          : 'Could not copy the QR image. Use Print QR to save it instead.'
      )
    } finally {
      setImgBusy(false)
    }
  }

  async function generateCard() {
    setGenBusy(true)
    setGenError('')
    try {
      const result = await generateCardAction()
      if (!result.ok) {
        setGenError(result.error)
        toast('Could not generate card: ' + result.error)
        return
      }
      setQrCard(result.cardCode)
      await loadInventory()
      toast(`New card ready: ${result.cardCode}`)
    } catch {
      setGenError('Could not reach the server. Please try again.')
    } finally {
      setGenBusy(false)
    }
  }

  async function toggleNfc(cardId: string, isProgrammed: boolean) {
    setNfcBusy(cardId)
    try {
      const result = await toggleNfcProgrammedAction(cardId, isProgrammed)
      if (!result.ok) {
        toast('Could not update NFC status: ' + result.error)
        return
      }
      await loadInventory()
      router.refresh()
      toast(isProgrammed ? 'Marked as programmed' : 'Marked as not programmed')
    } catch {
      toast('Could not reach the server. Please try again.')
    } finally {
      setNfcBusy(null)
    }
  }

  async function markQueuePrinting(p: AdminProfileRow) {
    const profileId = String(p.id || '').trim()
    if (!profileId) return toast('Missing profile id')
    setQueueBusy(p.username)
    const result = await updateOrderAction(profileId, {
      fulfillment: 'printing',
      fulfilled_at: new Date().toISOString(),
    }).catch(() => ({ ok: false as const, error: 'Could not update status.' }))
    setQueueBusy(null)
    if (!result.ok) return toast(result.error)
    onProfileUpdated(result.profile as AdminProfileRow)
    toast(`${p.username} marked as Printing`)
  }

  function openPrintSheet() {
    if (printQueue.length === 0) {
      toast('No cards in the Print Queue')
      return
    }
    const w = window.open('', '_blank')
    if (!w) {
      toast('Allow pop-ups to open the Print Sheet')
      return
    }

    const cardsHtml = printQueue
      .map((p) => {
        const linked = findCardForProfile(p, cards)
        const cardCode = linked?.card_code || 'UNASSIGNED'
        const profileUrl = `${SITE_URL}/${p.username}`
        const svgEl = document.querySelector(`[data-pq-qr="${CSS.escape(p.username)}"]`) as SVGSVGElement | null
        const origin = typeof window !== 'undefined' ? window.location.origin : SITE_URL
        const svgMarkup = svgEl
          ? buildQrPrintMarkup(svgEl, 132, origin)
          : `<img src="${qrSrc(profileUrl, 240)}" width="132" height="132" alt="QR" />`
        const hasDelivery = Boolean(
          p.delivery_name || p.delivery_phone || p.delivery_address || p.delivery_courier || p.delivery_note
        )
        const deliveryHtml = hasDelivery
          ? `<div class="del">
              <b>${esc(p.delivery_courier || 'Delivery')}</b>: ${esc(p.delivery_name || nameOf(p))} (${esc(p.delivery_phone || p.phone || '-')})<br/>
              ${esc(p.delivery_address || '')}${p.delivery_note ? `<br/><i>Note: ${esc(p.delivery_note)}</i>` : ''}
            </div>`
          : ''
        return `
          <div class="card">
            <div class="qr">${svgMarkup}</div>
            <div class="meta">
              <div class="code">${esc(cardCode)}</div>
              <div class="name">${esc(nameOf(p))}</div>
              <div class="user">@${esc(p.username)}</div>
              <div class="url">${esc(profileUrl)}</div>
              ${deliveryHtml}
              <div class="status">${esc(getFulfillmentStatus(p).toUpperCase())}</div>
            </div>
          </div>
        `
      })
      .join('')

    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>TapVinci Print Sheet</title>
<style>
  *{box-sizing:border-box}
  body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;margin:0;padding:28px}
  .head{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:20px}
  .head h1{margin:0;font-size:20px}
  .head p{margin:4px 0 0;font-size:12px;color:#555}
  .btn{background:#111;color:#D4AF37;border:none;padding:10px 18px;border-radius:8px;font-weight:700;cursor:pointer}
  .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  .card{border:1px dashed #bbb;border-radius:12px;padding:14px;display:flex;gap:14px;align-items:center;break-inside:avoid}
  .qr{width:132px;height:132px;flex:none;display:grid;place-items:center;border:1px solid #eee;border-radius:8px;padding:4px}
  .meta{min-width:0;flex:1}
  .code{font-size:12px;font-weight:700;letter-spacing:1.8px;color:#9a7b1e;margin-bottom:4px}
  .name{font-size:16px;font-weight:700;margin-bottom:2px}
  .user{font-size:12px;color:#333;margin-bottom:6px}
  .url{font-size:10px;color:#666;word-break:break-all;margin-bottom:6px}
  .del{font-size:10px;color:#222;line-height:1.35;margin-bottom:8px;padding-top:4px;border-top:1px dashed #ddd}
  .status{display:inline-block;font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;background:#f4f4f5;color:#111}
  @media print{.btn{display:none}body{padding:12px}}
</style></head><body>
  <div class="head">
    <div>
      <h1>TapVinci NFC Print Sheet</h1>
      <p>${printQueue.length} real card${printQueue.length === 1 ? '' : 's'} queued · Generated ${esc(new Date().toLocaleString())}</p>
    </div>
    <button class="btn" onclick="window.print()">Print Sheet</button>
  </div>
  <div class="grid">${cardsHtml}</div>
</body></html>`)
    w.document.close()
    w.focus()
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="ac-title text-lg font-bold">Pre-sale NFC cards</h2>
          <p className="text-[11px] text-[#A1A1A1] mt-0.5">
            Print queue for paid real orders, client NFC URLs, and blank pre-sale inventory.
          </p>
        </div>
        <button
          type="button"
          onClick={generateCard}
          disabled={genBusy}
          className="h-11 px-5 rounded-xl bg-[#E8C766] hover:bg-[#D4AF37] text-black font-bold text-sm transition disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <i className={`fa-solid ${genBusy ? 'fa-spinner fa-spin' : 'fa-plus'} mr-2`} aria-hidden="true" />
          {genBusy ? 'Generating...' : 'Generate New Card'}
        </button>
      </div>

      <Grid>
        <Stat label="Cards to Print" value={String(pendingToPrintCount)} sub="Real Paid + Pending orders" />
        <Stat label="Active Print Queue" value={String(printQueue.length)} sub="Pending + Printing (no demos)" />
        <Stat label="NFC Orders" value={String(cardOrders)} sub="Card + Digital profiles" />
        <Stat
          label="Payment QR Ready"
          value={String(visibleActive.filter((p) => p.gcash_qr_url || p.maya_qr_url).length)}
          sub="GCash / Maya uploaded"
        />
      </Grid>

      {/* Print Queue Section */}
      <section id="print-queue" className="mb-8 bg-[#1A1A1D]/80 backdrop-blur-xl border border-[#D4AF37]/30 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#1E1E1E] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="ac-title text-lg font-bold text-[#D4AF37]">Print Queue (Real Orders Only)</h2>
              <p className="text-[11px] text-[#A1A1A1] mt-0.5">
                Paid real orders with fulfillment Pending or Printing. Demo orders never enter the Print Queue.
              </p>
            </div>
            <button
              type="button"
              onClick={openPrintSheet}
              disabled={printQueue.length === 0}
              className="h-10 px-4 rounded-xl bg-[#E8C766] hover:bg-[#D4AF37] text-black font-bold text-xs transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <i className="fa-solid fa-print mr-2" aria-hidden="true" />
              Print Sheet ({printQueue.length})
            </button>
          </div>
          <AdminSearchFilterBar
            compact
            value={pqFilters}
            onChange={setPqFilters}
            onClear={() => setPqFilters(DEFAULT_ADMIN_FILTERS)}
            shownCount={printQueue.length}
            totalCount={basePrintQueue.length}
            itemLabel="queued cards"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="admin-table ac-orders">
            <thead>
              <tr>
                <th>Card Code</th>
                <th>Customer Name</th>
                <th>Username</th>
                <th>Profile URL</th>
                <th>QR Code</th>
                <th>Delivery Details</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500 !py-8">
                    Loading...
                  </td>
                </tr>
              ) : printQueue.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500 !py-8">
                    <div className="space-y-3">
                      <p>
                        {basePrintQueue.length > 0 && hasActiveAdminFilters(pqFilters)
                          ? 'No queued cards match your search.'
                          : 'Print Queue is empty — no real Paid orders are currently Pending or Printing.'}
                      </p>
                      {hasActiveAdminFilters(pqFilters) && (
                        <button
                          type="button"
                          onClick={() => setPqFilters(DEFAULT_ADMIN_FILTERS)}
                          className="ac-mini ac-mini-gold"
                        >
                          Clear filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                printQueue.map((p) => {
                  const linked = findCardForProfile(p, cards)
                  const profileUrl = `${SITE_URL}/${p.username}`
                  const ful = getFulfillmentStatus(p)
                  return (
                    <tr key={p.username} className="ac-row">
                      <td>
                        <span className="font-bold text-[#D4AF37] tracking-[1.5px]">
                          {linked?.card_code || 'Unassigned'}
                        </span>
                      </td>
                      <td>
                        <p className="font-bold text-white">{nameOf(p)}</p>
                        {isFoundersClubMember(p, foundersSet) && <FoundersBadge />}
                      </td>
                      <td className="text-[#A1A1A1]">/{p.username}</td>
                      <td>
                        <a
                          href={profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#D4AF37] hover:underline break-all text-xs"
                        >
                          {profileUrl}
                        </a>
                      </td>
                      <td>
                        <div className="inline-flex rounded bg-white p-1">
                          <TapVinciQR value={profileUrl} size={48} dataPqQr={p.username} />
                        </div>
                      </td>
                      <td>
                        {p.delivery_name || p.delivery_phone || p.delivery_address || p.delivery_courier ? (
                          <div className="space-y-1 max-w-[260px] text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-white">
                                {p.delivery_name || nameOf(p)}
                              </span>
                              {p.delivery_courier && (
                                <span className="rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/15 px-2 py-0.5 text-[9px] font-bold text-[#E8C766]">
                                  {p.delivery_courier}
                                </span>
                              )}
                            </div>
                            {p.delivery_phone && (
                              <p className="text-[#D4AF37] font-mono text-[11px]">{p.delivery_phone}</p>
                            )}
                            {p.delivery_address && (
                              <p className="text-[#A1A1A1] leading-snug break-words">{p.delivery_address}</p>
                            )}
                            {p.delivery_note && (
                              <p className="text-[10px] text-zinc-400 italic break-words">
                                Note: {p.delivery_note}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                copy(
                                  [
                                    p.delivery_name ? `Receiver: ${p.delivery_name}` : '',
                                    p.delivery_phone ? `Phone: ${p.delivery_phone}` : '',
                                    p.delivery_courier ? `Courier: ${p.delivery_courier}` : '',
                                    p.delivery_address ? `Address: ${p.delivery_address}` : '',
                                    p.delivery_note ? `Note: ${p.delivery_note}` : '',
                                  ]
                                    .filter(Boolean)
                                    .join('\n'),
                                  toast
                                )
                              }
                              className="ac-mini !text-[10px]"
                            >
                              <i className="fa-regular fa-copy mr-1" aria-hidden="true" />
                              Copy shipping
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-0.5 text-[11px] text-[#6B7280]">
                            <p>No delivery details</p>
                            {p.phone && <p className="text-[#A1A1A1]">{p.phone}</p>}
                          </div>
                        )}
                        {(p.courier || p.tracking_number) && (
                          <p className="mt-1 text-[10px] text-[#D4AF37]">
                            <i className="fa-solid fa-truck mr-1 text-[9px]" aria-hidden="true" />
                            {p.courier || 'Courier'}
                            {p.tracking_number ? ` · ${p.tracking_number}` : ''}
                          </p>
                        )}
                      </td>
                      <td>
                        <span className={`ac-badge ac-ful-${ful} !cursor-default`}>
                          {ful.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => copy(profileUrl, toast)}
                            title="Copy URL"
                            className="ac-icon"
                          >
                            <i className="fa-regular fa-copy" />
                          </button>
                          {ful === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void markQueuePrinting(p)}
                              disabled={queueBusy === p.username}
                              className="ac-mini ac-mini-gold"
                            >
                              {queueBusy === p.username ? 'Saving...' : 'Mark as Printing'}
                            </button>
                          )}
                          <Link href={`/admin?ful=${ful}`} className="ac-mini !inline-flex items-center">
                            Manage in Orders →
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Note>
        To program a card: open any NFC writer app (for example NFC Tools), choose Write → URL,
        paste the link below, and hold the card to the phone. The QR is the same link, for the back
        of the card.
      </Note>

      {genError && (
        <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm px-4 py-3" role="alert">
          Could not generate a card: {genError}
        </p>
      )}

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search username or name..."
        aria-label="Search URLs"
        className="w-full max-w-md h-11 bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 focus:border-[#D4AF37] outline-none rounded-xl px-4 text-sm mb-4"
      />
      <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table ac-orders">
            <thead>
              <tr>
                <th>Client</th>
                <th>NFC URL</th>
                <th>Package</th>
                <th>QR</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center text-gray-500 !py-8">
                    Loading...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-gray-500 !py-8">
                    No URLs match.
                  </td>
                </tr>
              ) : (
                rows.map((p) => {
                  const url = `${SITE_URL}/${p.username}`
                  const linked = findCardForProfile(p, cards)
                  const isDemo = isDemoProfile(p)
                  return (
                    <tr key={p.username} className="ac-row">
                      <td>
                        <p className="font-bold">
                          {nameOf(p)}
                          {isDemo && (
                            <span className="ml-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#FFC21C]/20 text-[#FFC21C]">
                              DEMO
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#A1A1A1]">{p.email || '-'}</p>
                        {linked && (
                          <p className="mt-1 text-[10px] font-bold tracking-[1px] text-[#D4AF37]">
                            Card: {linked.card_code}{' '}
                            <span className={linked.is_nfc_programmed ? 'text-[#00D632]' : 'text-[#A1A1A1]'}>
                              ({linked.is_nfc_programmed ? 'Programmed' : 'Not Programmed'})
                            </span>
                          </p>
                        )}
                      </td>
                      <td>
                        <Link
                          href={`/${p.username}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#D4AF37] font-semibold hover:underline"
                        >
                          /{p.username}
                        </Link>
                        <p className="text-[10px] text-[#6B7280] break-all max-w-[240px]">{url}</p>
                      </td>
                      <td className="text-[12px] whitespace-nowrap">{PKG[pkgOf(p)].label}</td>
                      <td>
                        <div className="inline-flex rounded bg-white p-0.5">
                          <TapVinciQR value={url} size={48} dataClientQr={p.username} />
                        </div>
                      </td>
                      <td>
                        <div className="flex gap-1.5 flex-wrap items-center">
                          <button onClick={() => copy(url, toast)} title="Copy URL" aria-label="Copy URL" className="ac-icon">
                            <i className="fa-regular fa-copy" />
                          </button>
                          <button
                            onClick={() => window.open(url, '_blank', 'noopener')}
                            title="Open"
                            aria-label="Open"
                            className="ac-icon ac-icon-open"
                          >
                            <i className="fa-solid fa-arrow-up-right-from-square" />
                          </button>
                          <button
                            onClick={() => {
                              const svgEl = document.querySelector(
                                `[data-client-qr="${CSS.escape(p.username)}"]`
                              ) as SVGSVGElement | null
                              void downloadTapVinciQrPng(svgEl, `${p.username}-tapvinci-qr.png`, toast)
                            }}
                            title="Download QR"
                            aria-label="Download QR"
                            className="ac-icon ac-icon-gold"
                          >
                            <i className="fa-solid fa-download" />
                          </button>
                          {linked && !isDemo && (
                            <>
                              <button
                                type="button"
                                onClick={() => openUnclaimDialog(linked, p, 'unclaim_only')}
                                className="ac-mini ac-mini-gold"
                                title="Reset card to Unclaimed without deleting this profile"
                              >
                                Unclaim Only
                              </button>
                              <button
                                type="button"
                                onClick={() => openUnclaimDialog(linked, p, 'unclaim_and_delete')}
                                className="ac-mini ac-mini-red"
                                title="Reset card to Unclaimed and delete test profile"
                              >
                                Unclaim + Delete Test
                              </button>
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

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="ac-title text-lg font-bold">Claimed Physical Cards (Reuse / Unclaim)</h2>
            <p className="text-[11px] text-[#A1A1A1] mt-0.5">
              Reset a physical card back to Pre-Sale Inventory without changing its card code, URL, or NFC chip programming.
            </p>
          </div>
          <span className="text-xs text-[#A1A1A1]">{claimedCards.length} claimed</span>
        </div>

        <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mb-8">
          <div className="overflow-x-auto">
            <table className="admin-table ac-orders">
              <thead>
                <tr>
                  <th>Card Code</th>
                  <th>Linked Client</th>
                  <th>Card URL</th>
                  <th>NFC Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="text-center text-gray-500 !py-8">
                      Loading...
                    </td>
                  </tr>
                ) : claimedCards.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center text-gray-500 !py-8">
                      No claimed physical cards right now.
                    </td>
                  </tr>
                ) : (
                  claimedCards.map(({ card: c, linkedProfile }) => {
                    const cardLinkUrl = `${SITE_URL}/c/${c.card_code}`
                    const isDemo = Boolean(linkedProfile && isDemoProfile(linkedProfile))
                    return (
                      <tr key={c.id} className="ac-row">
                        <td>
                          <p className="font-bold text-[#D4AF37] tracking-[1.5px]">{c.card_code}</p>
                        </td>
                        <td>
                          {linkedProfile ? (
                            <div>
                              <p className="font-semibold text-white">
                                {nameOf(linkedProfile)}
                                {isDemo && (
                                  <span className="ml-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#FFC21C]/20 text-[#FFC21C]">
                                    DEMO
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-[#A1A1A1]">/{linkedProfile.username}</p>
                            </div>
                          ) : (
                            <span className="text-xs text-[#A1A1A1]">Profile deleted / orphaned</span>
                          )}
                        </td>
                        <td>
                          <Link
                            href={`/c/${c.card_code}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#D4AF37] font-semibold hover:underline break-all text-xs"
                          >
                            {cardLinkUrl}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap">
                          <span
                            className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-[11px] font-bold ${
                              c.is_nfc_programmed
                                ? 'border-[#00D632]/50 bg-[#00D632]/10 text-[#00D632]'
                                : 'border-white/10 bg-white/5 text-[#A1A1A1]'
                            }`}
                          >
                            <i
                              className={`fa-solid ${c.is_nfc_programmed ? 'fa-circle-check' : 'fa-circle'} mr-1.5 text-[9px]`}
                              aria-hidden="true"
                            />
                            {c.is_nfc_programmed ? 'Programmed' : 'Not Programmed'}
                          </span>
                        </td>
                        <td>
                          {isDemo ? (
                            <span className="text-[11px] text-[#A1A1A1]">Demo protected</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => openUnclaimDialog(c, linkedProfile, 'unclaim_only')}
                                className="ac-mini ac-mini-gold"
                              >
                                Unclaim Only
                              </button>
                              <button
                                type="button"
                                onClick={() => openUnclaimDialog(c, linkedProfile, 'unclaim_and_delete')}
                                className="ac-mini ac-mini-red"
                              >
                                Unclaim + Delete Test
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="ac-title text-lg font-bold">Pre-Sale Inventory (Unclaimed)</h2>
            <p className="text-[11px] text-[#A1A1A1] mt-0.5">
              Blank cards with status SHIPPED and no owner. Generate, print and keep track of them here.
            </p>
          </div>
          <button onClick={loadInventory} disabled={invLoading} className="ac-pill" type="button">
            {invLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {invError && (
          <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm px-4 py-3" role="alert">
            Could not load the pre-sale inventory: {invError}
          </p>
        )}

        <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="admin-table ac-orders">
              <thead>
                <tr>
                  <th>Card Code</th>
                  <th>Card URL</th>
                  <th>Created</th>
                  <th>NFC Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invLoading ? (
                  <tr>
                    <td colSpan={5} className="text-center text-gray-500 !py-8">
                      Loading...
                    </td>
                  </tr>
                ) : inventory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center text-gray-500 !py-8">
                      No unclaimed cards. Click Generate New Card to add one.
                    </td>
                  </tr>
                ) : (
                  inventory.map((c) => {
                    const url = `${SITE_URL}/c/${c.card_code}`
                    const busy = nfcBusy === c.id
                    return (
                      <tr key={c.id} className="ac-row">
                        <td>
                          <p className="font-bold text-[#D4AF37] tracking-[1.5px]">{c.card_code}</p>
                        </td>
                        <td>
                          <Link
                            href={`/c/${c.card_code}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#D4AF37] font-semibold hover:underline break-all"
                          >
                            {url}
                          </Link>
                        </td>
                        <td className="text-[#A1A1A1] whitespace-nowrap">{dateText(c.created_at)}</td>
                        <td className="whitespace-nowrap">
                          {c.is_nfc_programmed ? (
                            <button
                              type="button"
                              onClick={() => toggleNfc(c.id, false)}
                              disabled={busy}
                              title="Programmed — click to mark as not programmed"
                              aria-label={`${c.card_code} is programmed; click to mark as not programmed`}
                              aria-pressed
                              className="inline-flex h-7 items-center rounded-lg border border-[#00D632]/50 bg-[#00D632]/10 px-3 text-[11px] font-bold text-[#00D632] transition hover:border-[#00D632] hover:bg-[#00D632]/20 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-circle-check'} mr-1.5`} aria-hidden="true" />
                              Programmed (✓)
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleNfc(c.id, true)}
                              disabled={busy}
                              title="Mark this card as written to an NFC chip"
                              aria-label={`Mark ${c.card_code} as programmed`}
                              aria-pressed={false}
                              className="ac-mini inline-flex items-center !text-[#A1A1A1] hover:!text-white disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-circle'} mr-1.5 text-[8px]`} aria-hidden="true" />
                              {busy ? 'Saving...' : 'Not Programmed'}
                            </button>
                          )}
                        </td>
                        <td>
                          <div className="flex gap-1.5 flex-wrap">
                            <button onClick={() => setQrCard(c.card_code)} className="ac-mini ac-mini-gold" type="button">
                              <i className="fa-solid fa-qrcode mr-1.5" aria-hidden="true" />
                              View / Print QR
                            </button>
                            <button onClick={() => copy(url, toast)} title="Copy URL" aria-label="Copy URL" className="ac-icon">
                              <i className="fa-regular fa-copy" />
                            </button>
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
      </div>

      {qrCard && (
        <div className="admin-qr-modal" onClick={() => setQrCard(null)} role="dialog" aria-modal="true" aria-label={`QR code for ${qrCard}`}>
          <div className="admin-qr-card" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div className="text-left">
                <h3 className="text-white font-bold text-lg">Pre-Sale Card QR</h3>
                <p className="text-[11px] text-[#A1A1A1]">Scan or print for the back of the card.</p>
              </div>
              <button
                onClick={() => setQrCard(null)}
                aria-label="Dismiss"
                type="button"
                className="w-8 h-8 bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-full flex items-center justify-center text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="admin-qr-print">
              <div className="admin-qr-white-box">
                <TapVinciQR ref={qrSvgRef} value={cardUrl} size={228} />
              </div>
              <p className="admin-qr-caption text-[12px] font-bold text-white mt-3 tracking-[2px]">{qrCard}</p>
              <p className="admin-qr-caption text-[11px] text-[#A1A1A1] mt-1 break-all max-w-[300px] mx-auto">{cardUrl}</p>
            </div>

            <p className="text-[10px] text-[#6B7280] mt-2">Status: SHIPPED • Unclaimed • TapVinci NFC card</p>

            <div className="grid grid-cols-3 gap-2 mt-5">
              <button
                onClick={() => copy(qrCard, toast)}
                className="h-11 bg-[#1A1A1D]/80 backdrop-blur-xl text-white rounded-xl text-[12px] font-semibold border border-white/10 hover:border-[#D4AF37]/50"
                type="button"
              >
                <i className="fa-regular fa-copy mr-1.5" aria-hidden="true" />
                Copy Code
              </button>
              <button
                onClick={() => copy(cardUrl, toast)}
                className="h-11 bg-[#1A1A1D]/80 backdrop-blur-xl text-white rounded-xl text-[12px] font-semibold border border-white/10 hover:border-[#D4AF37]/50"
                type="button"
              >
                <i className="fa-solid fa-link mr-1.5" aria-hidden="true" />
                Copy URL
              </button>
              <button
                onClick={copyQrImage}
                disabled={imgBusy}
                aria-label="Copy QR code image to clipboard"
                className={`h-11 rounded-xl text-[12px] font-semibold border transition disabled:opacity-60 disabled:cursor-not-allowed ${
                  imgCopied
                    ? 'bg-[#00D632]/15 border-[#00D632]/60 text-[#00D632]'
                    : 'bg-[#1A1A1D]/80 backdrop-blur-xl text-white border-white/10 hover:border-[#D4AF37]/50'
                }`}
                type="button"
              >
                <i className={`fa-solid ${imgBusy ? 'fa-spinner fa-spin' : imgCopied ? 'fa-check' : 'fa-image'} mr-1.5`} aria-hidden="true" />
                {imgBusy ? 'Copying...' : imgCopied ? 'Copied!' : 'Copy Image'}
              </button>
            </div>
            <button onClick={() => window.print()} className="w-full h-11 mt-3 bg-[#E8C766] hover:bg-[#D4AF37] text-black rounded-xl text-sm font-bold" type="button">
              <i className="fa-solid fa-print mr-2" aria-hidden="true" />
              Print QR
            </button>
          </div>
        </div>
      )}

      {unclaimModal && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm card unclaim"
          onClick={() => {
            if (!unclaimBusy) setUnclaimModal(null)
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121215] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                  {unclaimModal.mode === 'unclaim_only'
                    ? 'Reset Physical Card'
                    : unclaimModal.step === 2
                      ? 'Second Confirmation Required'
                      : 'Unclaim + Delete Test Profile'}
                </p>
                <h3 className="text-lg font-bold text-white mt-1">
                  Card {unclaimModal.card.card_code}
                </h3>
              </div>
              <button
                type="button"
                disabled={unclaimBusy}
                onClick={() => setUnclaimModal(null)}
                className="h-8 w-8 rounded-full border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
                aria-label="Close confirmation"
              >
                ✕
              </button>
            </div>

            {unclaimModal.mode === 'unclaim_only' ? (
              <div className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                <p>
                  This will unlink <b className="text-white">{unclaimModal.card.card_code}</b> from{' '}
                  <b className="text-white">
                    {unclaimModal.linkedProfile ? `/${unclaimModal.linkedProfile.username}` : 'its current owner'}
                  </b>{' '}
                  and put it back in <b className="text-[#E8C766]">Pre-Sale Inventory (Unclaimed)</b>.
                </p>
                <ul className="list-disc list-inside text-zinc-400 space-y-1">
                  <li>Same card code and NFC URL (<code className="text-zinc-200">/c/{unclaimModal.card.card_code}</code>) stay unchanged.</li>
                  <li>NFC status ({unclaimModal.card.is_nfc_programmed ? 'Programmed' : 'Not Programmed'}) is kept.</li>
                  <li>No NFC reprogramming needed — tapping the physical card will show &ldquo;Claim your card&rdquo; again.</li>
                  <li>The existing profile row will NOT be deleted.</li>
                </ul>
              </div>
            ) : unclaimModal.step === 1 ? (
              <div className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                <p>
                  This will unclaim <b className="text-white">{unclaimModal.card.card_code}</b> (returning it to Pre-Sale Inventory with NFC status kept) AND{' '}
                  <b className="text-red-300">permanently delete</b> profile{' '}
                  <b className="text-white">
                    {unclaimModal.linkedProfile ? `/${unclaimModal.linkedProfile.username}` : '(none)'}
                  </b>
                  .
                </p>
                {unclaimModal.isPaidReal && (
                  <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-red-200 font-semibold">
                    Warning: This profile is marked as PAID. Only delete test/sample accounts — continuing will ask you for a second confirmation.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3 text-xs text-zinc-300">
                <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-red-200">
                  Final check before deleting paid profile{' '}
                  <b className="text-white">/{unclaimModal.linkedProfile?.username}</b>. Type the username below to confirm.
                </p>
                <input
                  type="text"
                  value={unclaimModal.typedUsername}
                  onChange={(e) =>
                    setUnclaimModal((prev) =>
                      prev ? { ...prev, typedUsername: e.target.value } : prev
                    )
                  }
                  placeholder={String(unclaimModal.linkedProfile?.username || '')}
                  className="h-10 w-full rounded-xl border border-red-500/40 bg-[#0A0A0C] px-3 text-sm text-white outline-none focus:border-red-400"
                />
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={unclaimBusy}
                onClick={() => setUnclaimModal(null)}
                className="ac-mini !h-9 !px-4"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={unclaimBusy}
                onClick={() => void executeUnclaimModal()}
                className={`!h-9 rounded-xl px-4 text-xs font-bold transition disabled:opacity-50 ${
                  unclaimModal.mode === 'unclaim_only'
                    ? 'bg-[#E8C766] text-black hover:bg-[#D4AF37]'
                    : 'bg-red-600 text-white hover:bg-red-500'
                }`}
              >
                {unclaimBusy
                  ? 'Working...'
                  : unclaimModal.mode === 'unclaim_only'
                    ? 'Confirm Unclaim Card'
                    : unclaimModal.isPaidReal && unclaimModal.step === 1
                      ? 'Continue (Paid Profile Warning)'
                      : 'Confirm Unclaim & Delete Profile'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ---------------- Review Stands & QRs ----------------
function ReviewStandsSection({ toast }: SP) {
  const [url, setUrl] = useState(`${SITE_URL}/reviews`)
  const [title, setTitle] = useState('Loved your TapVinci card?')
  const reviewQrSvgRef = useRef<SVGSVGElement | null>(null)
  const ok = /^https?:\/\//i.test(url.trim())
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card title="Review stand QR" sub="Customers scan this and land on the page you choose">
        <label className="block text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">
          Link the QR opens
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="w-full mt-1 h-11 bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-xl px-3 text-sm normal-case tracking-normal text-white"
          />
        </label>
        <p className="text-[11px] text-[#6B7280] mt-1 mb-4">
          Default is your TapVinci reviews page. Paste a Google review link here to send people there instead.
        </p>
        <label className="block text-[10px] uppercase tracking-[1.5px] text-[#A1A1A1] font-bold">
          Stand headline
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={60}
            className="w-full mt-1 h-11 bg-[#0A0A0A] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none rounded-xl px-3 text-sm normal-case tracking-normal text-white"
          />
        </label>
        <div className="grid grid-cols-3 gap-2 mt-5">
          <button disabled={!ok} onClick={() => copy(url.trim(), toast)} className="ac-mini !h-10 disabled:opacity-40">
            Copy link
          </button>
          <button
            disabled={!ok}
            onClick={() => void downloadTapVinciQrPng(reviewQrSvgRef.current, 'tapvinci-review-qr.png', toast)}
            className="ac-mini ac-mini-gold !h-10 disabled:opacity-40"
          >
            Download QR
          </button>
          <button
            disabled={!ok}
            onClick={() => {
              if (!printStand(title || 'Leave a review', 'Scan to leave a quick review', url.trim(), reviewQrSvgRef.current))
                toast('Allow pop-ups to print')
            }}
            className="ac-mini ac-mini-gold !h-10 disabled:opacity-40"
          >
            Print stand
          </button>
        </div>
        {!ok && <p className="text-[11px] text-red-300 mt-2">Enter a full link starting with https://</p>}
      </Card>
      <Card title="Preview" sub="What the printed stand shows">
        <div className="mx-auto max-w-[300px] rounded-2xl bg-white text-black p-6 text-center">
          <p className="font-bold text-lg leading-tight">{title || 'Leave a review'}</p>
          <p className="text-[12px] text-neutral-500 mt-1">Scan to leave a quick review</p>
          {ok ? (
            <div className="mt-4 flex justify-center">
              <TapVinciQR ref={reviewQrSvgRef} value={url.trim()} size={220} />
            </div>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-sm text-neutral-400">Enter a link</div>
          )}
          <p className="text-[11px] mt-3 text-[#9a7b1e]">
            <b>Tap</b>Vinci • Philippines
          </p>
        </div>
      </Card>
    </div>
  )
}

// ---------------- Live Test Demos ----------------
function DemosSection({ profiles, loading, reload, toast }: SP) {
  const { showDemos } = useAdmin()
  const [editTarget, setEditTarget] = useState<AdminProfileRow | null>(null)
  const founderDemo = profiles.find((p) => p.username.toLowerCase() === 'shuashushu') || profiles.find((p) => p.username.toLowerCase() === DEMO)
  const brandDemo = profiles.find((p) => p.username.toLowerCase() === 'tapvinci')
  const demoCards = [
    { key: 'founder', title: 'Founder Demo (/shuashushu)', sub: 'Opened by View Demo on the homepage', row: founderDemo },
    { key: 'brand', title: 'Brand & Admin Demo (/tapvinci)', sub: 'Brand showcase profile', row: brandDemo },
  ]
  const list = active(profiles).filter((p) => (showDemos ? true : !isDemoProfile(p)))

  return (
    <>
      <Note>
        Both <b className="text-white">/shuashushu</b> (Founder demo) and <b className="text-white">/tapvinci</b> (Brand demo) stay live and viewable here while excluded from real sales and Print Queue when Show demos is OFF.
      </Note>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        {demoCards.map((item) => (
          <Card key={item.key} title={item.title} sub={item.sub}>
            {item.row ? (
              <div className="flex flex-wrap items-center gap-4">
                <div className="rounded-xl bg-white p-1.5 shrink-0">
                  <TapVinciQR value={`${SITE_URL}/${item.row.username}`} size={120} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-white">{nameOf(item.row)}</p>
                  <p className="text-[11px] text-[#6B7280] break-all mt-0.5">
                    {SITE_URL}/{item.row.username}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <a
                      href={`/${item.row.username}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ac-mini ac-mini-gold !inline-flex items-center"
                    >
                      Open demo →
                    </a>
                    <button
                      type="button"
                      onClick={() => setEditTarget(item.row!)}
                      className="ac-mini"
                    >
                      Edit
                    </button>
                    <button onClick={() => copy(`${SITE_URL}/${item.row!.username}`, toast)} className="ac-mini">
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <Empty>{loading ? 'Loading...' : 'Demo profile not found yet.'}</Empty>
            )}
          </Card>
        ))}
      </div>
      <Card
        title={showDemos ? 'Test any live profile' : 'Test real client profiles'}
        sub={`${list.length} profile${list.length === 1 ? '' : 's'}`}
      >
        {list.length === 0 ? (
          <Empty>No real client profiles yet (toggle Show demos ON above to include demo profiles).</Empty>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {list.map((p) => (
              <li key={p.username} className="flex items-center gap-3 rounded-xl bg-[#0A0A0A] border border-[#1E1E1E] p-2.5">
                <div className="rounded bg-white p-0.5 shrink-0">
                  <TapVinciQR value={`${SITE_URL}/${p.username}`} size={44} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold truncate">{nameOf(p)}</p>
                  <p className="text-[11px] text-[#A1A1A1] truncate">
                    /{p.username} • {themeOf(p)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditTarget(p)}
                    className="ac-icon ac-icon-blue"
                    aria-label={`Edit ${p.username}`}
                    title={`Edit ${p.username}`}
                  >
                    <i className="fa-solid fa-pen" />
                  </button>
                  <a
                    href={`/${p.username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ac-icon ac-icon-open shrink-0"
                    aria-label={`Open ${p.username}`}
                  >
                    <i className="fa-solid fa-arrow-up-right-from-square" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <AdminProfileEditModal
        profile={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={reload}
        toast={toast}
      />
    </>
  )
}

// ---------------- User Feedbacks ----------------
function FeedbacksSection({ profiles, reviews, loading, reload, toast, onProfileUpdated }: SP) {
  const [q, setQ] = useState('')
  const [star, setStar] = useState(0)
  const [targetFilter, setTargetFilter] = useState<'all' | 'site' | string>('all')
  const [addOpen, setAddOpen] = useState(false)
  const [togglingShowReviews, setTogglingShowReviews] = useState(false)

  const selectedProfile = useMemo(
    () =>
      targetFilter !== 'all' && targetFilter !== 'site'
        ? profiles.find((p) => p.username.toLowerCase() === targetFilter.toLowerCase()) || null
        : null,
    [profiles, targetFilter]
  )

  const avg = reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : 0
  const rows = useMemo(
    () =>
      reviews.filter((r) => {
        const revUser = (r.profile_username || '').trim().toLowerCase()
        const targetOk =
          targetFilter === 'all'
            ? true
            : targetFilter === 'site'
              ? !revUser
              : revUser === targetFilter.toLowerCase()
        const starOk = !star || r.rating === star
        const queryOk = [r.name, r.comment, r.profile_username].some((v) =>
          (v || '').toLowerCase().includes(q.trim().toLowerCase())
        )
        return targetOk && starOk && queryOk
      }),
    [reviews, q, star, targetFilter]
  )
  const del = async (id: string) => {
    if (!confirm('Delete this review? This cannot be undone.')) return
    const result = await deleteReviewAction(id)
    if (!result.ok) return toast('Delete failed: ' + result.error)
    toast('Review deleted')
    reload()
  }
  const hide = async (r: Review) => {
    const nextApproved = r.approved === false
    const result = await toggleReviewApprovalAction(r.id, nextApproved)
    if (!result.ok) return toast('Failed: ' + result.error)
    toast(nextApproved ? 'Review approved and public' : 'Review hidden from public')
    reload()
  }
  const toggleComment = async (r: Review) => {
    const nextHide = r.hide_comment !== true
    const result = await toggleReviewCommentAction(r.id, nextHide)
    if (!result.ok) return toast('Failed: ' + result.error)
    toast(nextHide ? 'Comment hidden (stars kept visible)' : 'Review comment visible again')
    reload()
  }
  const handleToggleProfileReviews = async () => {
    if (!selectedProfile?.id || togglingShowReviews) return
    const nextShow = selectedProfile.show_reviews === false
    setTogglingShowReviews(true)
    const res = await updateOrderAction(selectedProfile.id, { show_reviews: nextShow })
    setTogglingShowReviews(false)
    if (!res.ok) return toast('Could not update profile: ' + res.error)
    onProfileUpdated(res.profile as AdminProfileRow)
    toast(nextShow ? `Reviews enabled on /${selectedProfile.username}` : `Reviews hidden on /${selectedProfile.username}`)
  }
  const handleToggleProfileComments = async () => {
    if (!selectedProfile?.id || togglingShowReviews) return
    const nextShowComments = selectedProfile.show_review_comments === false
    setTogglingShowReviews(true)
    const res = await updateOrderAction(selectedProfile.id, { show_review_comments: nextShowComments })
    setTogglingShowReviews(false)
    if (!res.ok) return toast('Could not update profile: ' + res.error)
    onProfileUpdated(res.profile as AdminProfileRow)
    toast(
      nextShowComments
        ? `Review comments visible on /${selectedProfile.username}`
        : `All review comments hidden (stars kept) on /${selectedProfile.username}`
    )
  }

  return (
    <>
      <Grid>
        <Stat label="Total Reviews" value={String(reviews.length)} />
        <Stat label="Average Rating" value={reviews.length ? `${avg} ★` : '-'} />
        <Stat label="Five Stars" value={String(reviews.filter((r) => r.rating === 5).length)} />
        <Stat label="Hidden / Pending" value={String(reviews.filter((r) => r.approved === false).length)} sub="Not shown publicly" />
      </Grid>
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, comment, or @username..."
          aria-label="Search reviews"
          className="flex-1 min-w-[200px] h-11 bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 focus:border-[#D4AF37] outline-none rounded-xl px-4 text-sm"
        />
        <select
          value={targetFilter}
          onChange={(e) => setTargetFilter(e.target.value)}
          aria-label="Filter by profile"
          className="ac-select h-11 px-3 rounded-xl max-w-[220px]"
        >
          <option value="all">All targets</option>
          <option value="site">TapVinci Site (/reviews)</option>
          {[...profiles]
            .sort((a, b) => a.username.localeCompare(b.username))
            .map((p) => (
              <option key={p.username} value={p.username}>
                /{p.username}
              </option>
            ))}
        </select>
        <select value={star} onChange={(e) => setStar(Number(e.target.value))} aria-label="Filter by rating" className="ac-select h-11 px-3 rounded-xl">
          <option value={0}>All ratings</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} stars
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="ac-mini ac-mini-gold !h-11 !px-4"
        >
          + Add Review
        </button>
        <a href="/reviews" target="_blank" rel="noopener noreferrer" className="ac-pill !h-11">
          View /reviews →
        </a>
      </div>

      {selectedProfile && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/30 bg-[#1A1A1D]/80 px-4 py-3">
          <div className="text-xs">
            <span className="font-bold text-white">/{selectedProfile.username}</span>{' '}
            <span className="text-[#A1A1A1]">
              · Public 5-star reviews section is currently{' '}
              <b className={selectedProfile.show_reviews === false ? 'text-amber-400' : 'text-emerald-400'}>
                {selectedProfile.show_reviews === false ? 'HIDDEN' : 'VISIBLE'}
              </b>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={togglingShowReviews}
              onClick={() => void handleToggleProfileReviews()}
              className="ac-mini ac-mini-gold !h-8"
            >
              {togglingShowReviews
                ? 'Saving...'
                : selectedProfile.show_reviews === false
                  ? 'Show Reviews on Card'
                  : 'Hide Reviews on Card'}
            </button>
            <button
              type="button"
              disabled={togglingShowReviews}
              onClick={() => void handleToggleProfileComments()}
              className="ac-mini !h-8"
            >
              {selectedProfile.show_review_comments === false
                ? 'Show Comments (Stars + Text)'
                : 'Hide All Comments (Stars Only)'}
            </button>
            <a
              href={`/${selectedProfile.username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ac-mini !h-8 !inline-flex items-center"
            >
              Open /{selectedProfile.username} →
            </a>
          </div>
        </div>
      )}

      <div className="bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table ac-orders">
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
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500 !py-8">
                    Loading...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500 !py-8">
                    {reviews.length ? 'No reviews match.' : 'No reviews yet. Share the Review Stand QR or click + Add Review.'}
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="ac-row">
                    <td className="font-bold">
                      {r.name}
                      {r.approved === false && (
                        <span className="ml-2 text-[9px] font-semibold bg-[#f59e0b]/20 text-[#f59e0b] px-1.5 py-0.5 rounded align-middle">
                          PENDING / HIDDEN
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
                        <a
                          href={`/${r.profile_username}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#E8C766] hover:bg-[#D4AF37]/20"
                        >
                          /{r.profile_username}
                        </a>
                      ) : (
                        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] text-[#A1A1A1]">
                          TapVinci Site
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="text-[#D4AF37]">{'★'.repeat(r.rating)}</span>
                      <span className="text-[#2A2A2A]">{'★'.repeat(Math.max(0, 5 - r.rating))}</span>
                    </td>
                    <td className="text-gray-300 max-w-md">
                      <p className={`line-clamp-2 ${r.hide_comment ? 'opacity-50 italic' : ''}`} title={r.comment}>
                        {r.comment}
                      </p>
                    </td>
                    <td className="text-[#A1A1A1] whitespace-nowrap">{dateText(r.created_at)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => hide(r)} className="ac-mini">
                          {r.approved === false ? 'Approve / Show' : 'Hide Review'}
                        </button>
                        <button onClick={() => void toggleComment(r)} className="ac-mini ac-mini-gold">
                          {r.hide_comment ? 'Show Comment' : 'Hide Comment'}
                        </button>
                        <button onClick={() => del(r.id)} className="ac-mini ac-mini-red">
                          Delete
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
      <AdminAddReviewModal
        isOpen={addOpen}
        profiles={profiles}
        initialTarget={targetFilter !== 'all' && targetFilter !== 'site' ? targetFilter : ''}
        onClose={() => setAddOpen(false)}
        onCreated={reload}
        toast={toast}
      />
    </>
  )
}

// ---------------- Scan Analytics ----------------
function AnalyticsSection({ profiles }: SP) {
  const { showDemos } = useAdmin()
  const act = active(profiles).filter((p) => (showDemos ? true : !isDemoProfile(p)))
  const now = new Date()
  const months = Array.from({ length: 6 }, (_, i) => {
    const t = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
    return {
      label: t.toLocaleDateString('en-US', { month: 'short' }),
      n: act.filter((p) => {
        const d = dateOf(p.created_at)
        return !!d && d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth()
      }).length,
    }
  })
  const max = Math.max(1, ...months.map((m) => m.n))
  const themes = Object.entries(
    act.reduce<Record<string, number>>((acc, p) => {
      const t = themeOf(p)
      acc[t] = (acc[t] || 0) + 1
      return acc
    }, {})
  ).sort((a, b) => b[1] - a[1])
  const pct = (n: number) => (act.length ? Math.round((n / act.length) * 100) : 0)

  return (
    <>
      <Note>
        Showing analytics for {act.length} {showDemos ? 'active profiles (including demos)' : 'real client profiles (demos excluded)'}.
      </Note>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card title="New clients - last 6 months">
          <div className="flex items-end gap-3 h-40" role="img" aria-label="New clients by month">
            {months.map((m) => (
              <div key={m.label} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                <span className="text-[10px] text-[#A1A1A1]">{m.n || ''}</span>
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-[#D4AF37]/40 to-[#FFC21C]"
                  style={{ height: `${Math.max(m.n ? 6 : 2, (m.n / max) * 100)}%`, opacity: m.n ? 1 : 0.25 }}
                />
                <span className="text-[10px] uppercase tracking-[1px] text-[#A1A1A1]">{m.label}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Themes in use" sub={`${act.length} live profiles`}>
          {themes.length === 0 ? (
            <Empty>No profiles yet.</Empty>
          ) : (
            <div className="space-y-3">
              {themes.map(([t, n]) => (
                <div key={t}>
                  <div className="flex justify-between text-[12px] mb-1">
                    <span>{t}</span>
                    <b>{n}</b>
                  </div>
                  <Bar pct={pct(n)} />
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title="Profile completeness">
          <div className="space-y-3">
            {[
              ['Has payment QR', act.filter((p) => p.gcash_qr_url || p.maya_qr_url).length],
              ['Has email', act.filter((p) => p.email).length],
              ['Has phone', act.filter((p) => p.phone).length],
              ['Has profile photo', act.filter((p) => p.hero_image || p.avatar_url).length],
            ].map(([l, n]) => (
              <div key={l as string}>
                <div className="flex justify-between text-[12px] mb-1">
                  <span>{l}</span>
                  <b>{pct(n as number)}%</b>
                </div>
                <Bar pct={pct(n as number)} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  )
}

// ---------------- Content CMS ----------------
function CmsSection({ profiles, loading, reload, toast }: SP) {
  const { showDemos } = useAdmin()
  const [editTarget, setEditTarget] = useState<AdminProfileRow | null>(null)
  const list = profiles.filter((p) => (showDemos ? true : !isDemoProfile(p)))

  return (
    <>
      <Note>
        Edit any client&apos;s page content (name, bio, about, stats, verified badge, photos, gallery, socials, theme, payment QR) directly here as Admin — no customer Gmail login required.
      </Note>
      <Card title="Edit client page content" sub={`${list.length} profiles`}>
        {loading ? (
          <Empty>Loading...</Empty>
        ) : list.length === 0 ? (
          <Empty>No real client profiles yet.</Empty>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {list.map((p) => (
              <li key={p.username} className="flex items-center gap-3 rounded-xl bg-[#0A0A0A] border border-[#1E1E1E] px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold truncate">
                    {nameOf(p)}
                    {isDemoProfile(p) && (
                      <span className="ml-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#FFC21C]/20 text-[#FFC21C]">
                        DEMO
                      </span>
                    )}
                    {p.is_active === false && <span className="ml-2 text-[9px] text-[#f59e0b]">HIDDEN</span>}
                  </p>
                  <p className="text-[11px] text-[#A1A1A1] truncate">
                    /{p.username} • {p.bio ? 'Has bio' : 'No bio yet'} • {Array.isArray(p.gallery) ? p.gallery.length : 0} photos
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditTarget(p)}
                  className="ac-mini ac-mini-gold !inline-flex items-center"
                >
                  Edit content →
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <AdminProfileEditModal
        profile={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={reload}
        toast={toast}
      />
    </>
  )
}

// ---------------- Packages & Pricing ----------------
function PricingSection({ profiles, toast }: SP) {
  // Always exclude demos from revenue counts.
  const act = active(profiles).filter((p) => !isDemoProfile(p) && payOf(p) === 'paid')
  const rows = (Object.keys(PKG) as (keyof typeof PKG)[]).map((k) => {
    const planRows = act.filter((p) => pkgOf(p) === k)
    return { k, ...PKG[k], n: planRows.length, revenue: planRows.reduce((sum, p) => sum + getPlanAmount(p), 0) }
  })
  const total = rows.reduce((s, r) => s + r.revenue, 0)

  const [gcashName, setGcashName] = useState('')
  const [gcashNumber, setGcashNumber] = useState('')
  const [gcashQrUrl, setGcashQrUrl] = useState<string | null>(null)
  const [gcashFile, setGcashFile] = useState<File | null>(null)
  const [gcashPreview, setGcashPreview] = useState<string | null>(null)
  const [removeGcashQr, setRemoveGcashQr] = useState(false)

  const [mayaName, setMayaName] = useState('')
  const [mayaNumber, setMayaNumber] = useState('')
  const [mayaQrUrl, setMayaQrUrl] = useState<string | null>(null)
  const [mayaFile, setMayaFile] = useState<File | null>(null)
  const [mayaPreview, setMayaPreview] = useState<string | null>(null)
  const [removeMayaQr, setRemoveMayaQr] = useState(false)

  const [payCfgLoading, setPayCfgLoading] = useState(true)
  const [payCfgSaving, setPayCfgSaving] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/payment-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!alive || !data) return
        setGcashName(String(data.gcash?.accountName || ''))
        setGcashNumber(String(data.gcash?.accountNumber || ''))
        setGcashQrUrl(data.gcash?.qrSrc || null)
        setMayaName(String(data.maya?.accountName || ''))
        setMayaNumber(String(data.maya?.accountNumber || ''))
        setMayaQrUrl(data.maya?.qrSrc || null)
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setPayCfgLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!gcashPreview) return
    return () => URL.revokeObjectURL(gcashPreview)
  }, [gcashPreview])

  useEffect(() => {
    if (!mayaPreview) return
    return () => URL.revokeObjectURL(mayaPreview)
  }, [mayaPreview])

  const handleSavePaymentConfig = async () => {
    setPayCfgSaving(true)
    try {
      const fd = new FormData()
      fd.set('gcash_name', gcashName.trim())
      fd.set('gcash_number', gcashNumber.trim())
      fd.set('maya_name', mayaName.trim())
      fd.set('maya_number', mayaNumber.trim())
      if (removeGcashQr) fd.set('remove_gcash_qr', '1')
      if (removeMayaQr) fd.set('remove_maya_qr', '1')
      if (gcashFile) fd.set('gcash_qr_file', gcashFile)
      if (mayaFile) fd.set('maya_qr_file', mayaFile)

      const res = await saveAdminPaymentSettingsAction(fd)
      if (!res.ok) {
        toast(res.error)
        return
      }
      setGcashQrUrl(res.config.gcash.qrSrc)
      setGcashName(res.config.gcash.accountName || '')
      setGcashNumber(res.config.gcash.accountNumber || '')
      setMayaQrUrl(res.config.maya.qrSrc)
      setMayaName(res.config.maya.accountName || '')
      setMayaNumber(res.config.maya.accountNumber || '')
      setGcashFile(null)
      setMayaFile(null)
      setGcashPreview(null)
      setMayaPreview(null)
      setRemoveGcashQr(false)
      setRemoveMayaQr(false)
      toast('GCash & Maya payment details saved!')
    } catch {
      toast('Could not save payment details.')
    } finally {
      setPayCfgSaving(false)
    }
  }

  return (
    <>
      <Note>
        Prices are read-only here (synced with components/Pricing.tsx). Paid order counts &amp; revenue exclude demo accounts.
      </Note>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {rows.map((r) => (
          <Card key={r.k} title={r.label} sub={r.k === 'card' ? 'Black or white NFC card + landing page' : 'Landing page only'}>
            <p className="ac-title text-[34px] font-bold">
              {money(r.price)} <span className="text-[12px] font-normal text-[#A1A1A1]">one-time</span>
            </p>
            <div className="grid grid-cols-2 gap-3 mt-4 text-[12px]">
              <div>
                <p className="text-[#A1A1A1] uppercase tracking-[1.2px] text-[10px] font-bold">Paid real orders</p>
                <p className="text-white font-bold text-lg">{r.n}</p>
              </div>
              <div>
                <p className="text-[#A1A1A1] uppercase tracking-[1.2px] text-[10px] font-bold">Revenue</p>
                <p className="text-white font-bold text-lg">{money(r.revenue)}</p>
              </div>
            </div>
            <div className="mt-3">
              <Bar pct={total ? (r.revenue / total) * 100 : 0} />
              <p className="text-[10px] text-[#A1A1A1] mt-1">{total ? Math.round((r.revenue / total) * 100) : 0}% of revenue</p>
            </div>
          </Card>
        ))}
      </div>

      <Card
        title="TapVinci Payment QR & Numbers (Payment Modal)"
        sub="Customers see this GCash / Maya QR and number inside Activate Your Profile"
      >
        {payCfgLoading ? (
          <p className="text-sm text-[#A1A1A1] py-4">Loading current payment settings...</p>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* GCash */}
              <div className="rounded-xl border border-white/10 bg-[#0A0A0C] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#007DFE] text-[11px] font-extrabold text-white">
                      G
                    </span>
                    GCash Account
                  </span>
                  {(gcashPreview || gcashQrUrl) && !removeGcashQr && (
                    <button
                      type="button"
                      onClick={() => {
                        setGcashFile(null)
                        setGcashPreview(null)
                        setRemoveGcashQr(true)
                      }}
                      className="text-[11px] text-red-400 hover:text-red-300"
                    >
                      Remove QR
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <div className="h-24 w-24 shrink-0 rounded-xl border border-white/15 bg-white/5 flex items-center justify-center overflow-hidden p-1">
                    {!removeGcashQr && (gcashPreview || gcashQrUrl) ? (
                      <img
                        src={gcashPreview || gcashQrUrl || ''}
                        alt="TapVinci GCash QR"
                        className="h-full w-full object-contain rounded-lg bg-white"
                      />
                    ) : (
                      <span className="text-[10px] text-zinc-500 text-center px-1">No GCash QR</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-2 text-xs font-semibold text-[#E8C766] hover:bg-[#D4AF37]/20">
                      <i className="fa-solid fa-upload" aria-hidden="true" />
                      {gcashFile ? 'Change Image' : 'Upload GCash QR'}
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null
                          if (!f) return
                          setGcashFile(f)
                          setGcashPreview(URL.createObjectURL(f))
                          setRemoveGcashQr(false)
                        }}
                      />
                    </label>
                    <p className="text-[10px] text-zinc-500">PNG, JPG, WEBP · max 5 MB</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <label className="block text-[10px] font-bold uppercase tracking-[1.3px] text-[#A1A1A1]">
                    GCash Account Name
                    <input
                      type="text"
                      value={gcashName}
                      onChange={(e) => setGcashName(e.target.value)}
                      placeholder="e.g. Shua Vallinas"
                      className="mt-1 h-10 w-full rounded-xl border border-[#2A2A2A] bg-[#111114] px-3 text-sm normal-case tracking-normal text-white outline-none focus:border-[#D4AF37]"
                    />
                  </label>
                  <label className="block text-[10px] font-bold uppercase tracking-[1.3px] text-[#A1A1A1]">
                    GCash Mobile Number
                    <input
                      type="text"
                      value={gcashNumber}
                      onChange={(e) => setGcashNumber(e.target.value)}
                      placeholder="e.g. 0908 327 4971"
                      className="mt-1 h-10 w-full rounded-xl border border-[#2A2A2A] bg-[#111114] px-3 text-sm normal-case tracking-normal text-white outline-none focus:border-[#D4AF37]"
                    />
                  </label>
                </div>
              </div>

              {/* Maya */}
              <div className="rounded-xl border border-white/10 bg-[#0A0A0C] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#00D632] text-[11px] font-extrabold text-black">
                      M
                    </span>
                    Maya Account
                  </span>
                  {(mayaPreview || mayaQrUrl) && !removeMayaQr && (
                    <button
                      type="button"
                      onClick={() => {
                        setMayaFile(null)
                        setMayaPreview(null)
                        setRemoveMayaQr(true)
                      }}
                      className="text-[11px] text-red-400 hover:text-red-300"
                    >
                      Remove QR
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <div className="h-24 w-24 shrink-0 rounded-xl border border-white/15 bg-white/5 flex items-center justify-center overflow-hidden p-1">
                    {!removeMayaQr && (mayaPreview || mayaQrUrl) ? (
                      <img
                        src={mayaPreview || mayaQrUrl || ''}
                        alt="TapVinci Maya QR"
                        className="h-full w-full object-contain rounded-lg bg-white"
                      />
                    ) : (
                      <span className="text-[10px] text-zinc-500 text-center px-1">No Maya QR</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-2 text-xs font-semibold text-[#E8C766] hover:bg-[#D4AF37]/20">
                      <i className="fa-solid fa-upload" aria-hidden="true" />
                      {mayaFile ? 'Change Image' : 'Upload Maya QR'}
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null
                          if (!f) return
                          setMayaFile(f)
                          setMayaPreview(URL.createObjectURL(f))
                          setRemoveMayaQr(false)
                        }}
                      />
                    </label>
                    <p className="text-[10px] text-zinc-500">PNG, JPG, WEBP · max 5 MB</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <label className="block text-[10px] font-bold uppercase tracking-[1.3px] text-[#A1A1A1]">
                    Maya Account Name
                    <input
                      type="text"
                      value={mayaName}
                      onChange={(e) => setMayaName(e.target.value)}
                      placeholder="e.g. Shua Vallinas"
                      className="mt-1 h-10 w-full rounded-xl border border-[#2A2A2A] bg-[#111114] px-3 text-sm normal-case tracking-normal text-white outline-none focus:border-[#D4AF37]"
                    />
                  </label>
                  <label className="block text-[10px] font-bold uppercase tracking-[1.3px] text-[#A1A1A1]">
                    Maya Mobile Number
                    <input
                      type="text"
                      value={mayaNumber}
                      onChange={(e) => setMayaNumber(e.target.value)}
                      placeholder="e.g. 0908 327 4971"
                      className="mt-1 h-10 w-full rounded-xl border border-[#2A2A2A] bg-[#111114] px-3 text-sm normal-case tracking-normal text-white outline-none focus:border-[#D4AF37]"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-[#A1A1A1]">
                If no QR is uploaded yet, customers see your account name + &ldquo;Pay to this number&rdquo; in Payment Modal.
              </p>
              <button
                type="button"
                disabled={payCfgSaving}
                onClick={() => void handleSavePaymentConfig()}
                className="h-10 rounded-xl bg-[#E8C766] hover:bg-[#D4AF37] px-5 text-xs font-bold text-black transition disabled:opacity-50"
              >
                {payCfgSaving ? 'Saving...' : 'Save Payment Details'}
              </button>
            </div>
          </div>
        )}
      </Card>
    </>
  )
}

// ---------------- Admin Account ----------------
function AccountSection({ toast }: SP) {
  const { logout } = useAdmin()
  const [pwSet, setPwSet] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    fetch('/api/admin/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { pwSet: false }))
      .then((data) => {
        if (alive) setPwSet(!!data?.pwSet)
      })
      .catch(() => {
        if (alive) setPwSet(false)
      })
    return () => {
      alive = false
    }
  }, [])
  const items: [string, boolean, string][] = [
    [
      'Admin password configured',
      pwSet === true,
      pwSet === null ? 'Checking...' : pwSet ? 'ADMIN_PASSWORD is set on the server' : 'Set ADMIN_PASSWORD in .env.local and Vercel',
    ],
    [
      'Site URL',
      !!process.env.NEXT_PUBLIC_SITE_URL,
      process.env.NEXT_PUBLIC_SITE_URL ? SITE_URL : `Using default ${SITE_URL} - set NEXT_PUBLIC_SITE_URL to change`,
    ],
    ['Demo profile', true, `View Demo opens /${DEMO}`],
  ]
  const handleLogout = async () => {
    toast('Logged out')
    await logout()
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card title="Account & settings" sub="Read from your environment variables">
        <ul className="space-y-2">
          {items.map(([l, ok, d]) => (
            <li key={l} className="flex items-start gap-3 rounded-xl bg-[#0A0A0A] border border-[#1E1E1E] px-3 py-2.5">
              <span className={ok ? 'text-[#00D632]' : 'text-[#FFC21C]'}>
                <i className={`fa-solid ${ok ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[13px] font-semibold">{l}</p>
                <p className="text-[11px] text-[#A1A1A1] break-all">{d}</p>
              </div>
            </li>
          ))}
        </ul>
        <button onClick={() => void handleLogout()} className="ac-mini ac-mini-red !h-10 mt-4">
          Safe Logout
        </button>
      </Card>
      <Card title="Admin Access Control">
        <p className="text-[13px] text-[#A1A1A1] leading-relaxed">
          Admin routes (<code className="text-white">/admin/*</code>) are protected by Supabase Auth middleware checking <b className="text-white">profiles.is_admin</b>, and server actions re-verify admin privileges on every write.
        </p>
      </Card>
    </div>
  )
}

function ProfilesSectionWrapper(props: SP) {
  return (
    <Suspense fallback={<div className="text-sm text-gray-500 py-8">Loading profiles...</div>}>
      <BusinessProfilesSection
        profiles={props.profiles}
        cards={props.cards}
        loading={props.loading}
        reload={props.reload}
        toast={props.toast}
        onProfileUpdated={props.onProfileUpdated}
      />
    </Suspense>
  )
}

const CARDS_SECTION = {
  title: 'NFC Cards & URLs',
  sub: 'Real-order Print Queue, printable sheet, client URLs, and pre-sale inventory',
  View: CardsSection,
}
const PRICING_SECTION = {
  title: 'Packages & Pricing',
  sub: 'Package prices with real orders and revenue per package',
  View: PricingSection,
}

const SECTIONS: Record<string, { title: string; sub: string; View: (p: SP) => JSX.Element }> = {
  nfc: CARDS_SECTION,
  cards: CARDS_SECTION,
  profiles: {
    title: 'Business Profiles',
    sub: '7-step onboarding checklists, missing info fixes, and client reminders',
    View: ProfilesSectionWrapper,
  },
  'review-stands': {
    title: 'Review Stands & QRs',
    sub: 'Printable QR stands that send customers to leave a review',
    View: ReviewStandsSection,
  },
  demos: {
    title: 'Live Test Demos',
    sub: 'Open or scan any profile to test what customers see',
    View: DemosSection,
  },
  feedbacks: {
    title: 'User Feedbacks',
    sub: 'Read, hide or delete customer reviews',
    View: FeedbacksSection,
  },
  analytics: {
    title: 'Scan Analytics',
    sub: 'Growth and profile insights from your current data',
    View: AnalyticsSection,
  },
  cms: {
    title: 'Content CMS',
    sub: 'Jump straight into editing any client page',
    View: CmsSection,
  },
  packages: PRICING_SECTION,
  pricing: PRICING_SECTION,
  account: {
    title: 'Admin Account',
    sub: 'Access, environment status and security',
    View: AccountSection,
  },
}

export default function AdminSection({ params }: { params: { section: string } }) {
  const { authed, authChecked } = useAdmin()
  const [profiles, setProfiles] = useState<AdminProfileRow[]>([])
  const [cards, setCards] = useState<AdminCardRow[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const toast = useCallback((m: string) => {
    setMsg(m)
    setTimeout(() => setMsg(''), 2200)
  }, [])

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

  const handleProfileUpdated = useCallback((updated: AdminProfileRow) => {
    setProfiles((list) =>
      list.map((row) =>
        (row.id && updated.id && row.id === updated.id) || row.username === updated.username
          ? { ...row, ...updated }
          : row
      )
    )
  }, [])

  if (!authChecked) return <div className="min-h-screen bg-[#050505]" />
  if (!authed) return <div className="min-h-screen bg-[#050505]" />

  const sec = SECTIONS[params.section]
  if (!sec) {
    return (
      <div className="min-h-screen bg-[#050505] text-white p-8">
        <h1 className="ac-title text-2xl font-bold">Section not found</h1>
        <Link href="/admin/overview" className="text-[#D4AF37] underline text-sm">
          Back to Overview
        </Link>
      </div>
    )
  }
  const View = sec.View
  return (
    <div className="min-h-screen bg-[#050505] text-white p-4 md:p-8">
      <div className="max-w-[1400px] mx-auto">
        <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
          <div>
            <h1 className="ac-title text-2xl md:text-[28px] font-bold">{sec.title}</h1>
            <p className="text-[12px] text-[#A1A1A1] mt-1">{sec.sub}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/overview" className="ac-pill">
              Overview
            </Link>
            <Link href="/admin" className="ac-pill">
              Orders &amp; Sales
            </Link>
            <button onClick={() => void load()} className="ac-pill">
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>
        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm px-4 py-3" role="alert">
            Could not load profiles: {error}
          </div>
        )}
        <View
          profiles={profiles}
          cards={cards}
          reviews={reviews}
          loading={loading}
          reload={load}
          toast={toast}
          onProfileUpdated={handleProfileUpdated}
        />
      </div>
      {msg && (
        <div className="success-toast" role="status">
          {msg}
        </div>
      )}
    </div>
  )
}
