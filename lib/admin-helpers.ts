import { DEFAULT_SOCIALS } from './profile-config'

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')

export const DEMO_USERNAMES = ['tapvinci', 'shuashushu', 'shua'] as const

export type FulfillmentStatus = 'pending' | 'printing' | 'shipped' | 'completed'
export type RawFulfillmentStatus = FulfillmentStatus | 'vip'
export type PaymentStatus = 'paid' | 'pending' | 'failed'
export type PlanTier = 'digital' | 'card'

export const FULFILLMENT_STAGES: readonly FulfillmentStatus[] = [
  'pending',
  'printing',
  'shipped',
  'completed',
] as const

export const PLAN_META = {
  digital: { label: 'Digital Only', price: 399, note: 'Landing page only' },
  card: { label: 'Card + Digital', price: 799, note: 'Includes NFC card' },
} as const

export const LEGACY_CARD_PRICE = 899

export type AdminProfileRow = {
  id?: string | null
  owner_id?: string | null
  username: string
  name?: string | null
  business?: string | null
  title?: string | null
  bio?: string | null
  about?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  mapsLink?: string | null
  maps_link?: string | null
  hero_image?: string | null
  avatar_url?: string | null
  gallery?: unknown[] | null
  theme?: string | { pack?: string } | null
  accent_color?: string | null
  spotify_url?: string | null
  youtube_url?: string | null
  show_youtube?: boolean | null
  show_verified_badge?: boolean | null
  socials?: Record<string, unknown> | null
  socials_visible?: Record<string, boolean> | null
  gcash_qr_url?: string | null
  maya_qr_url?: string | null
  receipt_url?: string | null
  is_active?: boolean | null
  is_demo?: boolean | null
  is_admin?: boolean | null
  role?: string | null
  package?: string | null
  plan_tier?: string | null
  plan_amount?: number | string | null
  payment_method?: string | null
  payment_status?: string | null
  payment_reference?: string | null
  payment_receipt_url?: string | null
  payment_submitted_at?: string | null
  payment_note?: string | null
  paid_at?: string | null
  fulfillment?: string | null
  fulfilled_at?: string | null
  courier?: string | null
  tracking_number?: string | null
  card_code?: string | null
  delivery_name?: string | null
  delivery_phone?: string | null
  delivery_address?: string | null
  delivery_courier?: string | null
  delivery_note?: string | null
  deactivated_at?: string | null
  views?: number | null
  taps?: number | null
  tap_count?: number | null
  streak?: number | null
  streak_count?: number | null
  created_at?: string | null
  [key: string]: unknown
}

export type AdminCardRow = {
  id: string
  card_code: string
  status: string | null
  claimed_by: string | null
  profile_id: string | null
  claimed_at?: string | null
  is_nfc_programmed?: boolean | null
  created_at?: string | null
}

export type OnboardingCheckItem = {
  key:
    | 'profile_created'
    | 'photo_uploaded'
    | 'socials_added'
    | 'qr_uploaded'
    | 'email_added'
    | 'card_claimed'
    | 'card_shipped'
  label: string
  done: boolean
  detail?: string
}

export type OnboardingSummary = {
  items: OnboardingCheckItem[]
  completedCount: number
  totalCount: number
  percent: number
  isComplete: boolean
  missingLabels: string[]
  linkedCard: AdminCardRow | null
}

/**
 * Both `tapvinci` (brand + admin) and `shuashushu` (founder personal demo) plus
 * any explicit `is_demo`, `is_admin`, or `role === 'admin'` profile are demos
 * and must never be counted as real revenue, Print Queue, or real pipeline.
 */
export function isDemoProfile(p: AdminProfileRow): boolean {
  const username = String(p.username || '').trim().toLowerCase()
  const role = String(p.role || '').trim().toLowerCase()
  return (
    p.is_demo === true ||
    p.is_admin === true ||
    role === 'admin' ||
    (DEMO_USERNAMES as readonly string[]).includes(username)
  )
}

export function getDisplayName(p: AdminProfileRow): string {
  return String(p.name || p.business || p.username || '').trim()
}

export function getPlanTier(p: AdminProfileRow): PlanTier {
  const tier = String(p.plan_tier || '').trim().toLowerCase()
  if (tier === 'digital' || tier === 'digital_only') return 'digital'
  if (tier === 'card' || tier === 'card_digital') return 'card'
  return p.package === 'digital' ? 'digital' : 'card'
}

export function getPlanAmount(p: AdminProfileRow): number {
  const stored = Number(p.plan_amount)
  if (Number.isFinite(stored) && stored > 0) return stored
  if (!p.plan_tier && p.package !== 'digital') return LEGACY_CARD_PRICE
  return PLAN_META[getPlanTier(p)].price
}

export function getPlanInfo(p: AdminProfileRow) {
  const tier = getPlanTier(p)
  return {
    tier,
    label: PLAN_META[tier].label,
    note: PLAN_META[tier].note,
    amount: getPlanAmount(p),
  }
}

export function getPaymentStatus(p: AdminProfileRow): PaymentStatus {
  const raw = String(p.payment_status || '').trim().toLowerCase()
  if (raw === 'pending') return 'pending'
  if (raw === 'failed' || raw === 'unpaid' || raw === 'rejected') return 'failed'
  return 'paid'
}

export type OrderLifecycleStatus = 'pending' | 'paid' | 'rejected' | 'fulfilled'

export function isOrderRejected(p: AdminProfileRow): boolean {
  const raw = String(p.payment_status || '').trim().toLowerCase()
  if (raw === 'rejected' || raw === 'failed') return true
  return raw === 'unpaid' && Boolean(String(p.payment_note || '').trim())
}

export function getOrderLifecycleStatus(p: AdminProfileRow): OrderLifecycleStatus {
  const pay = getPaymentStatus(p)
  if (pay === 'pending') return 'pending'
  if (pay === 'failed') return 'rejected'
  if (getFulfillmentStatus(p) === 'completed') return 'fulfilled'
  return 'paid'
}

export function sortPendingOrdersFirst(a: AdminProfileRow, b: AdminProfileRow): number {
  const aPending = getPaymentStatus(a) === 'pending' ? 0 : 1
  const bPending = getPaymentStatus(b) === 'pending' ? 0 : 1
  if (aPending !== bPending) return aPending - bPending
  const ta = parseValidDate(a.payment_submitted_at || a.created_at)?.getTime() ?? 0
  const tb = parseValidDate(b.payment_submitted_at || b.created_at)?.getTime() ?? 0
  return tb - ta
}

export type PlanFilter = 'all' | 'digital' | 'card' | 'founders'
export type PaymentFilter = 'all' | 'paid' | 'pending' | 'unpaid'
export type FulfillmentFilter = 'all' | FulfillmentStatus

export type AdminFilterState = {
  query: string
  plan: PlanFilter
  payment: PaymentFilter
  fulfillment: FulfillmentFilter
}

export const DEFAULT_ADMIN_FILTERS: AdminFilterState = {
  query: '',
  plan: 'all',
  payment: 'all',
  fulfillment: 'all',
}

export function hasActiveAdminFilters(filters: AdminFilterState): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.plan !== 'all' ||
    filters.payment !== 'all' ||
    filters.fulfillment !== 'all'
  )
}

export const FOUNDERS_CLUB_LIMIT = 200

/**
 * Founders Club = first 200 real paid customers (both Digital Only and Card + Digital),
 * ordered by created_at oldest first. Demo profiles (`tapvinci`, `shuashushu`, etc.)
 * are excluded from the count.
 */
export function getFoundersClubSet(profiles: AdminProfileRow[]): Set<string> {
  const realPaid = profiles
    .filter(
      (p) =>
        p.is_active !== false &&
        !isDemoProfile(p) &&
        getPaymentStatus(p) === 'paid'
    )
    .sort((a, b) => {
      const ta = parseValidDate(a.created_at)?.getTime() ?? Number.MAX_SAFE_INTEGER
      const tb = parseValidDate(b.created_at)?.getTime() ?? Number.MAX_SAFE_INTEGER
      if (ta !== tb) return ta - tb
      return String(a.username || '').toLowerCase().localeCompare(String(b.username || '').toLowerCase())
    })
    .slice(0, FOUNDERS_CLUB_LIMIT)

  return new Set(
    realPaid.map((p) => String(p.username || '').trim().toLowerCase()).filter(Boolean)
  )
}

export function isFoundersClubMember(
  p: AdminProfileRow,
  foundersSet: Set<string>
): boolean {
  if (isDemoProfile(p)) return false
  const username = String(p.username || '').trim().toLowerCase()
  return username !== '' && foundersSet.has(username)
}

export function matchesAdminSearch(
  profile: AdminProfileRow,
  cards: AdminCardRow[],
  query: string
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const linkedCard = findCardForProfile(profile, cards)
  return [
    getDisplayName(profile),
    profile.name,
    profile.business,
    profile.username,
    profile.email,
    linkedCard?.card_code,
  ].some((val) => String(val || '').toLowerCase().includes(q))
}

export function matchesAdminFilters(
  profile: AdminProfileRow,
  cards: AdminCardRow[],
  filters: AdminFilterState,
  foundersSet: Set<string>
): boolean {
  if (!matchesAdminSearch(profile, cards, filters.query)) return false

  if (filters.plan === 'digital' && getPlanTier(profile) !== 'digital') return false
  if (filters.plan === 'card' && getPlanTier(profile) !== 'card') return false
  if (filters.plan === 'founders' && !isFoundersClubMember(profile, foundersSet)) return false

  if (filters.payment === 'paid' && getPaymentStatus(profile) !== 'paid') return false
  if (filters.payment === 'pending' && getPaymentStatus(profile) !== 'pending') return false
  if (filters.payment === 'unpaid') {
    const raw = String(profile.payment_status || '').trim().toLowerCase()
    if (raw !== 'unpaid' && getPaymentStatus(profile) !== 'failed') return false
  }

  if (filters.fulfillment !== 'all' && getFulfillmentStatus(profile) !== filters.fulfillment) {
    return false
  }

  return true
}

/**
 * Single source of truth for Order fulfillment status across Overview,
 * Orders & Sales, Print Queue, and Business Profiles.
 */
export function getFulfillmentStatus(p: AdminProfileRow): FulfillmentStatus {
  const raw = String(p.fulfillment || '').trim().toLowerCase()
  if (raw === 'printing' || raw === 'shipped' || raw === 'completed') return raw
  return 'pending'
}

export function getRawFulfillmentStatus(p: AdminProfileRow): RawFulfillmentStatus {
  const raw = String(p.fulfillment || '').trim().toLowerCase()
  if (raw === 'vip') return 'vip'
  return getFulfillmentStatus(p)
}

export function isSoftDeletedProfile(p: AdminProfileRow): boolean {
  return p.is_active === false && Boolean(p.deactivated_at)
}

export function isPendingVerification(p: AdminProfileRow): boolean {
  return !isDemoProfile(p) && !isSoftDeletedProfile(p) && getPaymentStatus(p) === 'pending'
}

/**
 * Cards to Print = count of active real Card + Digital orders where Payment is Paid
 * and Fulfillment is Pending. Digital Only orders never enter the card Print Queue.
 */
export function isCardToPrint(p: AdminProfileRow): boolean {
  return (
    p.is_active !== false &&
    !isDemoProfile(p) &&
    getPlanTier(p) === 'card' &&
    getPaymentStatus(p) === 'paid' &&
    getFulfillmentStatus(p) === 'pending'
  )
}

/**
 * Print Queue = active real Card + Digital orders where Payment is Paid and Fulfillment is
 * Pending or Printing. Demo orders and Digital Only orders never enter the Print Queue.
 */
export function isInPrintQueue(p: AdminProfileRow): boolean {
  if (p.is_active === false || isDemoProfile(p)) return false
  if (getPlanTier(p) !== 'card') return false
  if (getPaymentStatus(p) !== 'paid') return false
  const ful = getFulfillmentStatus(p)
  return ful === 'pending' || ful === 'printing'
}

const BARE_SOCIAL_PREFIXES = new Set([
  ...Object.values(DEFAULT_SOCIALS)
    .map((v) => v.trim().toLowerCase().replace(/\/+$/, ''))
    .filter(Boolean),
  'https://facebook.com',
  'https://instagram.com',
  'https://www.tiktok.com',
  'https://tiktok.com',
  'https://tiktok.com/@',
  'https://m.me',
  'https://linkedin.com/in',
  'https://youtube.com',
  'https://wa.me',
])

export function extractSocialUrl(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object' && typeof (value as { url?: unknown }).url === 'string') {
    return (value as { url: string }).url.trim()
  }
  return ''
}

export function hasRealSocialLink(socials: unknown): boolean {
  if (!socials || typeof socials !== 'object') return false
  for (const val of Object.values(socials as Record<string, unknown>)) {
    const raw = extractSocialUrl(val)
    if (!raw) continue
    const normalized = raw.toLowerCase().replace(/\/+$/, '')
    if (!BARE_SOCIAL_PREFIXES.has(normalized)) return true
  }
  return false
}

export function findCardForProfile(
  profile: AdminProfileRow,
  cards: AdminCardRow[]
): AdminCardRow | null {
  const pid = String(profile.id || '').trim()
  const oid = String(profile.owner_id || '').trim()
  if (!pid && !oid) return null

  return (
    cards.find((c) => {
      if (pid && c.profile_id && c.profile_id === pid) return true
      if (c.claimed_by && ((pid && c.claimed_by === pid) || (oid && c.claimed_by === oid))) {
        return true
      }
      return false
    }) || null
  )
}

export function getOnboardingChecklist(
  profile: AdminProfileRow,
  cards: AdminCardRow[]
): OnboardingSummary {
  const linkedCard = findCardForProfile(profile, cards)
  const ful = getFulfillmentStatus(profile)

  const hasPhoto = Boolean((profile.hero_image || profile.avatar_url || '').toString().trim())
  const hasSocials = hasRealSocialLink(profile.socials)
  const hasQr = Boolean((profile.gcash_qr_url || profile.maya_qr_url || '').toString().trim())
  const hasEmail = Boolean((profile.email || '').toString().trim())
  const isCardClaimed = Boolean(
    linkedCard && (linkedCard.claimed_by || String(linkedCard.status || '').toLowerCase() === 'claimed')
  )
  const isCardShipped = ful === 'shipped' || ful === 'completed'

  const items: OnboardingCheckItem[] = [
    {
      key: 'profile_created',
      label: 'Profile created',
      done: Boolean(String(profile.username || '').trim()),
      detail: profile.username ? `/${profile.username}` : undefined,
    },
    {
      key: 'photo_uploaded',
      label: 'Photo uploaded',
      done: hasPhoto,
    },
    {
      key: 'socials_added',
      label: 'Social links added',
      done: hasSocials,
    },
    {
      key: 'qr_uploaded',
      label: 'GCash / Maya QR uploaded',
      done: hasQr,
    },
    {
      key: 'email_added',
      label: 'Email added',
      done: hasEmail,
      detail: hasEmail ? String(profile.email) : undefined,
    },
    {
      key: 'card_claimed',
      label: 'Card claimed',
      done: isCardClaimed,
      detail: linkedCard?.card_code || undefined,
    },
    {
      key: 'card_shipped',
      label: 'Card shipped',
      done: isCardShipped,
      detail: profile.courier
        ? `${profile.courier}${profile.tracking_number ? ` · ${profile.tracking_number}` : ''}`
        : undefined,
    },
  ]

  const completedCount = items.filter((item) => item.done).length
  const totalCount = items.length
  const percent = Math.round((completedCount / totalCount) * 100)
  const missingLabels = items.filter((item) => !item.done).map((item) => item.label)

  return {
    items,
    completedCount,
    totalCount,
    percent,
    isComplete: completedCount === totalCount,
    missingLabels,
    linkedCard,
  }
}

export function buildReminderMessage(
  profile: AdminProfileRow,
  checklist: OnboardingSummary
): string {
  const clientName = getDisplayName(profile) || profile.username
  const profileUrl = `${SITE_URL}/${profile.username}`
  const editUrl = `${SITE_URL}/dashboard?edit=${encodeURIComponent(profile.username)}`
  const missingText =
    checklist.missingLabels.length > 0
      ? checklist.missingLabels.map((label) => `- ${label}`).join('\n')
      : '- Final review of your profile details'

  return [
    `Hi ${clientName}!`,
    '',
    `Your TapVinci profile is live at: ${profileUrl}`,
    '',
    `To complete your setup (${checklist.completedCount} of ${checklist.totalCount} done), we just need:`,
    missingText,
    '',
    `You can update your profile anytime here: ${editUrl}`,
    'Reply here if you need any help — thank you for choosing TapVinci!',
  ].join('\n')
}

export function getMessengerUrl(profile: AdminProfileRow): string {
  const raw = extractSocialUrl(profile.socials?.messenger)
  if (raw && /^https?:\/\//i.test(raw) && !BARE_SOCIAL_PREFIXES.has(raw.toLowerCase().replace(/\/+$/, ''))) {
    return raw
  }
  return 'https://m.me/'
}

export function getOrderNumber(p: AdminProfileRow): string {
  let h = 0
  const s = `${p.username}|${p.created_at || ''}`
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0
  }
  return `TV-${String(p.username || '').toUpperCase()}-${String(h % 1000000).padStart(6, '0')}`
}

export function formatMoney(n: number): string {
  return '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function parseValidDate(v?: string | null): Date | null {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatShortDate(v?: string | null): string {
  const d = parseValidDate(v)
  return d ? d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '-'
}

export function formatDateTime(v?: string | null): string {
  const d = parseValidDate(v)
  if (!d) return '-'
  const day = d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return `${day} ${time}`
}
