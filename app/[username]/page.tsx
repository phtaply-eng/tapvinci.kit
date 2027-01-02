import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { createClient } from '../../lib/supabase-server'
import { createSupabaseAdmin } from '../../lib/supabase-admin'
import TaplyTemplate from '../../components/TaplyTemplate'
import { isProfileOwner } from '../../lib/profile-ownership'
import { claimProfileByVerifiedEmail } from '../../lib/claim-by-email'
import { isDemoProfile } from '../../lib/admin-helpers'
import type { Profile, ProfileReview } from '../../lib/types'
import ViewTracker from '../../components/ViewTracker'
import TapTracker from '../../components/TapTracker'
import IntroWrapper from '../../components/IntroWrapper'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type ProfileRow = Profile & {
  maps_link?: string | null
  gcash_qr_url?: string | null
  gcash_qr?: string | null
  maya_qr_url?: string | null
  maya_qr?: string | null
  is_demo?: boolean | null
  payment_status?: string | null
  payment_note?: string | null
  deactivated_at?: string | null
}

// Public-only columns for anon fallback (excludes non-existent `business` and
// all sensitive/restricted columns: email, owner_id, payment_reference,
// delivery_address, delivery_phone, receipt URLs, is_admin, role).
const PUBLIC_FULL_COLUMNS = [
  'id',
  'username',
  'name',
  'title',
  'bio',
  'about',
  'hero_image',
  'avatar_url',
  'photoFocus',
  'phone',
  'address',
  'mapsLink',
  'accent_color',
  'theme',
  'galleryTitle',
  'gallerySubtitle',
  'gallery',
  'socials',
  'socials_visible',
  'custom_links',
  'spotify_url',
  'youtube_url',
  'school',
  'course',
  'year_level',
  'show_phone',
  'show_email',
  'show_address',
  'show_school',
  'show_year_level',
  'show_course',
  'show_bio',
  'show_about',
  'show_spotify',
  'show_youtube',
  'show_verified_badge',
  'show_stats',
  'show_exchange_contact',
  'status_text',
  'status_tone',
  'show_status',
  'show_views',
  'show_reviews',
  'show_review_comments',
  'taps',
  'streak',
  'views',
  'gcash_qr_url',
  'maya_qr_url',
  'is_active',
  'is_demo',
  'payment_status',
  'deactivated_at',
  'created_at',
] as const

const PUBLIC_CORE_COLUMNS = [
  'id',
  'username',
  'name',
  'title',
  'bio',
  'about',
  'hero_image',
  'phone',
  'address',
  'accent_color',
  'theme',
  'gallery',
  'socials',
  'socials_visible',
  'custom_links',
  'spotify_url',
  'youtube_url',
  'school',
  'course',
  'year_level',
  'show_phone',
  'show_email',
  'show_address',
  'show_school',
  'show_year_level',
  'show_course',
  'show_bio',
  'show_about',
  'show_spotify',
  'show_youtube',
  'show_verified_badge',
  'show_stats',
  'taps',
  'streak',
  'views',
  'gcash_qr_url',
  'maya_qr_url',
  'is_active',
  'is_demo',
  'payment_status',
  'deactivated_at',
] as const

const PUBLIC_MINIMAL_COLUMNS = [
  'id',
  'username',
  'name',
  'title',
  'bio',
  'about',
  'hero_image',
  'phone',
  'address',
  'accent_color',
  'theme',
  'gallery',
  'socials',
  'socials_visible',
  'taps',
  'streak',
  'views',
  'is_active',
  'is_demo',
  'payment_status',
  'deactivated_at',
] as const

function extractMissingColumn(message: string): string | null {
  const m1 = /column\s+(?:profiles\.)?["']?([a-zA-Z0-9_]+)["']?\s+does not exist/i.exec(message)
  if (m1?.[1]) return m1[1]
  const m2 = /Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i.exec(message)
  if (m2?.[1]) return m2[1]
  return null
}

async function queryAnonProfile(clean: string): Promise<ProfileRow | null> {
  const tiers: readonly (readonly string[])[] = [
    PUBLIC_FULL_COLUMNS,
    PUBLIC_CORE_COLUMNS,
    PUBLIC_MINIMAL_COLUMNS,
  ]

  for (const baseCols of tiers) {
    let cols = [...baseCols]
    for (let attempt = 0; attempt < 6 && cols.length > 0; attempt += 1) {
      const selectExpr = cols.join(', ')
      const exact = await supabase
        .from('profiles')
        .select(selectExpr)
        .eq('username', clean)
        .maybeSingle()

      if (!exact.error) {
        if (exact.data) return exact.data as unknown as ProfileRow
        if (!/[%_]/.test(clean)) {
          const ci = await supabase
            .from('profiles')
            .select(selectExpr)
            .ilike('username', clean)
            .limit(1)
          if (!ci.error && ci.data?.[0]) {
            return ci.data[0] as unknown as ProfileRow
          }
        }
        return null
      }

      const missingCol = extractMissingColumn(exact.error.message || '')
      if (missingCol && cols.some((c) => c.toLowerCase() === missingCol.toLowerCase())) {
        cols = cols.filter((c) => c.toLowerCase() !== missingCol.toLowerCase())
        continue
      }

      // Column permission error (42501) or schema mismatch: fall through to next tier.
      console.error('[ProfilePage] anon fallback query error:', exact.error.message)
      break
    }
  }

  return null
}

async function getRawProfile(username: string): Promise<ProfileRow | null> {
  const clean = decodeURIComponent(username).trim().toLowerCase()
  if (!clean) return null

  let adminErrored = false
  try {
    const admin = createSupabaseAdmin()
    const exact = await admin
      .from('profiles')
      .select('*')
      .eq('username', clean)
      .maybeSingle()

    if (!exact.error) {
      if (exact.data) return exact.data as ProfileRow
      if (!/[%_]/.test(clean)) {
        const ci = await admin
          .from('profiles')
          .select('*')
          .ilike('username', clean)
          .limit(1)
        if (!ci.error && ci.data?.[0]) return ci.data[0] as ProfileRow
      }
      return null
    }

    adminErrored = true
    console.error('[ProfilePage] service-role lookup failed:', exact.error.message)
  } catch (err) {
    adminErrored = true
    console.error(
      '[ProfilePage] createSupabaseAdmin unavailable:',
      err instanceof Error ? err.message : 'unknown error'
    )
  }

  if (adminErrored) {
    try {
      const supabaseServer = createClient()
      const {
        data: { user },
      } = await supabaseServer.auth.getUser()
      if (user) {
        const ownRes = await supabaseServer
          .from('profiles')
          .select('*')
          .eq('username', clean)
          .maybeSingle()
        if (!ownRes.error && ownRes.data) {
          return ownRes.data as ProfileRow
        }
      }
    } catch {
      // Ignore SSR auth error and continue to anon lookup.
    }
  }

  return queryAnonProfile(clean)
}

function sanitizePublicProfile(row: ProfileRow, isOwner: boolean): ProfileRow {
  return {
    id: row.id,
    owner_id: isOwner ? row.owner_id : undefined,
    username: row.username,
    name: row.name,
    title: row.title,
    bio: row.bio,
    about: row.about,
    hero_image: row.hero_image,
    avatar_url: row.avatar_url,
    photoFocus: row.photoFocus,
    phone: row.phone,
    email: row.email,
    address: row.show_address === false && !isOwner ? undefined : row.address,
    mapsLink: row.mapsLink ?? row.maps_link ?? undefined,
    accent_color: row.accent_color,
    theme: row.theme,
    galleryTitle: row.galleryTitle,
    gallerySubtitle: row.gallerySubtitle,
    gallery: row.gallery,
    socials: row.socials,
    socials_visible: row.socials_visible,
    custom_links: row.custom_links,
    spotify_url: row.spotify_url,
    youtube_url: row.youtube_url,
    school: row.school,
    course: row.course,
    year_level: row.year_level,
    show_phone: row.show_phone,
    show_email: row.show_email,
    show_address: row.show_address,
    show_school: row.show_school,
    show_year_level: row.show_year_level,
    show_course: row.show_course,
    show_bio: row.show_bio,
    show_about: row.show_about,
    show_spotify: row.show_spotify,
    show_youtube: row.show_youtube,
    show_verified_badge: row.show_verified_badge,
    show_stats: row.show_stats,
    show_exchange_contact: row.show_exchange_contact,
    status_text: row.status_text,
    status_tone: row.status_tone,
    show_status: row.show_status,
    show_views: row.show_views,
    show_reviews: row.show_reviews,
    show_review_comments: row.show_review_comments,
    taps: row.taps,
    streak: row.streak,
    tap_count: row.tap_count,
    streak_count: row.streak_count,
    views: row.views,
    gcash_qr_url: row.gcash_qr_url ?? row.gcash_qr ?? undefined,
    maya_qr_url: row.maya_qr_url ?? row.maya_qr ?? undefined,
    is_active: row.is_active,
    created_at: row.created_at,
  }
}

function getProfilePublicState(row: ProfileRow): 'public' | 'pending' | 'rejected' | 'blocked' {
  if (row.deactivated_at) return 'blocked'
  if (isDemoProfile(row)) return 'public'
  const pay = String(row.payment_status || '').trim().toLowerCase()
  if (pay === 'pending') return 'pending'
  if (pay === 'failed' || pay === 'rejected' || (pay === 'unpaid' && Boolean(row.payment_note))) {
    return 'rejected'
  }
  if (row.is_active === false || pay === 'unpaid') return 'blocked'
  return 'public'
}

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')

function buildMessengerFastLaneUrl(username: string): string {
  const base = (process.env.NEXT_PUBLIC_MESSENGER_LINK || 'https://m.me/tapvinci').trim()
  const prefill = `Hi TapVinci, I just paid for ${username}, please check my proof fast!`
  try {
    const parsed = new URL(base)
    parsed.searchParams.set('text', prefill)
    return parsed.toString()
  } catch {
    const sep = base.includes('?') ? '&' : '?'
    return `${base}${sep}text=${encodeURIComponent(prefill)}`
  }
}

export async function generateMetadata({ params }: { params: { username: string } }): Promise<Metadata> {
  const p = await getRawProfile(params.username)
  if (!p) {
    return {
      title: 'Profile Not Found — TapVinci',
      description: 'This TapVinci profile does not exist yet.',
      robots: { index: false, follow: false },
    }
  }
  const state = getProfilePublicState(p)
  if (state === 'pending') {
    return {
      title: 'Your TapVinci is being reviewed — TapVinci',
      description: 'We got your payment. We are checking your receipt.',
      robots: { index: false, follow: false },
    }
  }
  if (state === 'rejected') {
    return {
      title: 'Payment Not Approved — TapVinci',
      description: 'This TapVinci profile is not available right now.',
      robots: { index: false, follow: false },
    }
  }
  if (state === 'blocked') {
    return {
      title: 'Profile Not Found — TapVinci',
      description: 'This TapVinci digital business card profile is unavailable.',
      robots: { index: false, follow: false },
    }
  }

  const handle = String(p.username || params.username).trim()
  const displayName = String(p.name || '').trim() || handle
  const pageTitle = `${displayName} (@${handle}) — TapVinci`
  const description = String(
    p.bio || p.title || p.about || `${displayName} (@${handle}) on TapVinci — NFC Digital Business Card`
  )
    .trim()
    .slice(0, 160)
  const ogImage = p.hero_image || p.avatar_url || '/logo.png'
  const canonicalPath = `/${encodeURIComponent(handle)}`

  return {
    title: pageTitle,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'profile',
      url: `${SITE_URL}${canonicalPath}`,
      title: pageTitle,
      description,
      siteName: 'TapVinci',
      locale: 'en_PH',
      images: [
        {
          url: ogImage,
          alt: `${displayName} (@${handle}) — TapVinci`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description,
      images: [ogImage],
    },
  }
}

export default async function UserPage({ params }: { params: { username: string } }) {
  const profile = await getRawProfile(params.username)
  if (!profile) notFound()

  const publicState = getProfilePublicState(profile)
  if (publicState === 'blocked') notFound()

  // Server-side ownership check so public, pending, and rejected views know
  // whether the signed-in visitor owns this profile.
  let isOwner = false
  try {
    const supabaseServer = createClient()
    const {
      data: { user },
    } = await supabaseServer.auth.getUser()

    if (user) {
      if (profile.owner_id == null) {
        const claimedId = await claimProfileByVerifiedEmail(user)
        if (claimedId && claimedId === profile.id) {
          profile.owner_id = user.id
        }
      }

      // Strict ownership: the signed-in account must be the profile itself or
      // its recorded owner. A session alone must never unlock editing.
      isOwner = isProfileOwner(user.id, profile, user.email)
    }
  } catch {
    // A failed session read must never break the profile page.
    isOwner = false
  }

  const handle = String(profile.username || params.username).trim().toLowerCase()
  const messengerHref = buildMessengerFastLaneUrl(handle)

  if (publicState === 'pending') {
    return (
      <main className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-[#2A2A2A] bg-[#121214] p-8 text-center space-y-6 shadow-2xl">
          <div className="flex justify-center">
            <Image
              src="/logo.png"
              alt="TapVinci"
              width={150}
              height={38}
              className="h-8 w-auto object-contain"
              priority
            />
          </div>

          <div className="w-12 h-12 mx-auto rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] flex items-center justify-center">
            <i className="fa-solid fa-hourglass-half" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-white">
              Your TapVinci is being reviewed
            </h1>
            <p className="text-sm text-[#A1A1A1] leading-relaxed">
              We got your payment. We are checking your receipt.
            </p>
          </div>

          {/* 3-step verification progress */}
          <ol className="rounded-2xl border border-[#2A2A2A] bg-[#0A0A0C] p-4 space-y-3 text-left">
            <li className="flex items-center gap-3 text-xs font-semibold text-white">
              <span className="w-6 h-6 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#D4AF37] flex items-center justify-center shrink-0">
                <i className="fa-solid fa-check text-[10px]" aria-hidden="true" />
              </span>
              <span>Payment Received</span>
            </li>
            <li className="flex items-center gap-3 text-xs font-semibold text-[#D4AF37]">
              <span className="w-6 h-6 rounded-full bg-[#D4AF37] text-black flex items-center justify-center shrink-0">
                <i className="fa-solid fa-magnifying-glass text-[10px]" aria-hidden="true" />
              </span>
              <span>Under Review</span>
            </li>
            <li className="flex items-center gap-3 text-xs font-medium text-[#71717A]">
              <span className="w-6 h-6 rounded-full border border-[#2A2A2A] bg-[#121214] text-[#71717A] flex items-center justify-center shrink-0">
                <i className="fa-solid fa-bolt text-[10px]" aria-hidden="true" />
              </span>
              <span>Your Card Goes Live</span>
            </li>
          </ol>

          <div className="space-y-2.5 pt-1">
            <Link
              href="/dashboard"
              className="w-full inline-flex h-11 px-5 items-center justify-center rounded-full bg-[#D4AF37] text-xs font-bold text-black hover:bg-[#E8C766] transition"
            >
              Go to My Dashboard
            </Link>
            <a
              href={messengerHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex h-11 px-5 items-center justify-center gap-2 rounded-full border border-[#D4AF37]/45 bg-transparent text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/10 transition"
            >
              <i className="fa-brands fa-facebook-messenger text-sm" aria-hidden="true" />
              Need it faster? Message us on Messenger
            </a>
          </div>
        </div>
      </main>
    )
  }

  if (publicState === 'rejected') {
    const ownerReason =
      String(profile.payment_note || '').trim() ||
      'Payment proof could not be verified. Please check your reference and resend.'

    return (
      <main className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-[#2A2A2A] bg-[#121214] p-8 text-center space-y-6 shadow-2xl">
          <div className="flex justify-center">
            <Image
              src="/logo.png"
              alt="TapVinci"
              width={150}
              height={38}
              className="h-8 w-auto object-contain"
              priority
            />
          </div>

          <div className="w-12 h-12 mx-auto rounded-full bg-red-500/15 border border-red-500/40 text-red-400 flex items-center justify-center">
            <i className="fa-solid fa-circle-exclamation" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-white">Payment Not Approved</h1>
            {isOwner ? (
              <p className="text-sm text-[#FCA5A5] leading-relaxed rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
                Reason: {ownerReason}
              </p>
            ) : (
              <p className="text-sm text-[#A1A1A1] leading-relaxed">
                This profile is not available right now.
              </p>
            )}
          </div>

          <div className="space-y-2.5 pt-1">
            <Link
              href="/dashboard"
              className="w-full inline-flex h-11 px-5 items-center justify-center rounded-full bg-[#D4AF37] text-xs font-bold text-black hover:bg-[#E8C766] transition"
            >
              Fix Payment in Dashboard
            </Link>
            <a
              href={messengerHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex h-11 px-5 items-center justify-center gap-2 rounded-full border border-[#D4AF37]/45 bg-transparent text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/10 transition"
            >
              <i className="fa-brands fa-facebook-messenger text-sm" aria-hidden="true" />
              Need it faster? Message us on Messenger
            </a>
          </div>
        </div>
      </main>
    )
  }

  const safeProfile = sanitizePublicProfile(profile, isOwner)
  const hideAllComments = safeProfile.show_review_comments === false
  const profileReviews =
    safeProfile.show_reviews === false
      ? []
      : await getApprovedProfileReviews(safeProfile.username, safeProfile.id, hideAllComments)

  return (
    <IntroWrapper>
      <ViewTracker username={params.username} />
      <TapTracker username={params.username} />

      <TaplyTemplate profile={safeProfile} isOwner={isOwner} reviews={profileReviews} />
    </IntroWrapper>
  )
}

async function getApprovedProfileReviews(
  username: string,
  profileId?: string | null,
  hideAllComments = false
): Promise<ProfileReview[]> {
  const clean = String(username || '').trim().toLowerCase()
  if (!clean && !profileId) return []

  const runQuery = async (
    client: ReturnType<typeof createSupabaseAdmin> | typeof supabase,
    includeHideComment = true
  ) => {
    const selectCols = includeHideComment
      ? 'id, name, rating, comment, created_at, approved, hide_comment, profile_id, profile_username'
      : 'id, name, rating, comment, created_at, approved, profile_id, profile_username'
    const query = client
      .from('reviews')
      .select(selectCols)
      .eq('approved', true)
      .order('created_at', { ascending: false })
      .limit(30)

    if (clean) {
      return await query.ilike('profile_username', clean)
    }
    return await query.eq('profile_id', profileId as string)
  }

  const sanitizeReviews = (rows: ProfileReview[]): ProfileReview[] =>
    rows.map((rev) => {
      const stripComment = hideAllComments || rev.hide_comment === true
      return {
        ...rev,
        hide_comment: stripComment,
        comment: stripComment ? '' : String(rev.comment || ''),
      }
    })

  try {
    const admin = createSupabaseAdmin()
    let res = await runQuery(admin, true)
    if (res.error && /hide_comment/i.test(res.error.message || '')) {
      res = await runQuery(admin, false)
    }
    if (!res.error) return sanitizeReviews((res.data || []) as unknown as ProfileReview[])
    if (/profile_username|profile_id/i.test(res.error.message || '')) return []
  } catch {
    // Fall back to public anon read policy (approved = true) when admin client is unavailable.
  }

  try {
    let res = await runQuery(supabase, true)
    if (res.error && /hide_comment/i.test(res.error.message || '')) {
      res = await runQuery(supabase, false)
    }
    if (!res.error) return sanitizeReviews((res.data || []) as unknown as ProfileReview[])
  } catch {}

  return []
}
