import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { createClient } from '../../lib/supabase-server'
import { createSupabaseAdmin } from '../../lib/supabase-admin'
import TaplyTemplate from '../../components/TaplyTemplate'
import { isProfileOwner } from '../../lib/profile-ownership'
import { isDemoProfile } from '../../lib/admin-helpers'
import type { Profile } from '../../lib/types'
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
  'spotify_url',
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
  'show_stats',
  'show_views',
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
  'spotify_url',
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
  const allowEmail = isOwner || row.show_email !== false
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
    phone: row.show_phone === false && !isOwner ? undefined : row.phone,
    email: allowEmail ? row.email : undefined,
    address: row.show_address === false && !isOwner ? undefined : row.address,
    mapsLink: row.mapsLink ?? row.maps_link ?? undefined,
    accent_color: row.accent_color,
    theme: row.theme,
    galleryTitle: row.galleryTitle,
    gallerySubtitle: row.gallerySubtitle,
    gallery: row.gallery,
    socials: row.socials,
    socials_visible: row.socials_visible,
    spotify_url: row.spotify_url,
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
    show_stats: row.show_stats,
    show_views: row.show_views,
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

function getProfilePublicState(row: ProfileRow): 'public' | 'pending' | 'blocked' {
  if (row.deactivated_at) return 'blocked'
  if (isDemoProfile(row)) return 'public'
  const pay = String(row.payment_status || '').trim().toLowerCase()
  if (pay === 'pending') return 'pending'
  if (row.is_active === false || pay === 'unpaid' || pay === 'failed' || pay === 'rejected') return 'blocked'
  return 'public'
}

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')

export async function generateMetadata({ params }: { params: { username: string } }): Promise<Metadata> {
  const p = await getRawProfile(params.username)
  if (!p) {
    return {
      title: 'Profile Not Found — TapVinci',
      description: 'This TapVinci digital business card profile could not be found.',
      robots: { index: false, follow: false },
    }
  }
  const state = getProfilePublicState(p)
  if (state === 'pending') {
    return {
      title: 'Pending Verification — TapVinci',
      description: 'This TapVinci profile is currently pending verification.',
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

  if (publicState === 'pending') {
    return (
      <main className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-[#2A2A2A] bg-[#121214] p-8 text-center space-y-5 shadow-2xl">
          <div className="flex justify-center">
            <Image
              src="/logo.png"
              alt="TapVinci"
              width={140}
              height={36}
              className="h-8 w-auto object-contain"
              priority
            />
          </div>
          <div className="w-12 h-12 mx-auto rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] flex items-center justify-center">
            <i className="fa-solid fa-hourglass-half" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-white">Pending Verification</h1>
          <p className="text-sm text-[#A1A1A1] leading-relaxed">
            This profile is not yet active, payment pending verification.
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex h-10 px-5 items-center justify-center rounded-full border border-[#D4AF37]/45 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition"
            >
              Back to TapVinci
            </Link>
          </div>
        </div>
      </main>
    )
  }

  // Server-side ownership check so the public profile can show owner-only
  // controls (e.g. Reset views) as soon as the page renders.
  let isOwner = false
  try {
    const supabaseServer = createClient()
    const {
      data: { user },
    } = await supabaseServer.auth.getUser()

    if (user) {
      // Strict ownership: the signed-in account must be the profile itself or
      // its recorded owner. A session alone must never unlock editing.
      isOwner = isProfileOwner(user.id, profile, user.email)
    }
  } catch {
    // A failed session read must never break the public profile.
    isOwner = false
  }

  const safeProfile = sanitizePublicProfile(profile, isOwner)

  return (
    <IntroWrapper>
      <ViewTracker username={params.username} />
      <TapTracker username={params.username} />

      <TaplyTemplate profile={safeProfile} isOwner={isOwner} />
    </IntroWrapper>
  )
}
