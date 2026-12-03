import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { createClient } from '../../lib/supabase-server'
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
  is_demo?: boolean | null
  payment_status?: string | null
  deactivated_at?: string | null
}

async function getRawProfile(username: string): Promise<ProfileRow | null> {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username.toLowerCase())
    .maybeSingle()
  if (!data) return null
  return data as ProfileRow
}

function getProfilePublicState(row: ProfileRow): 'public' | 'pending' | 'blocked' {
  if (row.deactivated_at) return 'blocked'
  if (isDemoProfile(row)) return 'public'
  const pay = String(row.payment_status || '').trim().toLowerCase()
  if (pay === 'pending') return 'pending'
  if (row.is_active === false || pay === 'unpaid' || pay === 'failed') return 'blocked'
  return 'public'
}

export async function generateMetadata({ params }: { params: { username: string } }): Promise<Metadata> {
  const p = await getRawProfile(params.username)
  if (!p) return { title: 'Not found — TapVinci' }
  const state = getProfilePublicState(p)
  if (state === 'pending') return { title: 'Pending Verification — TapVinci' }
  if (state === 'blocked') return { title: 'Not found — TapVinci' }
  return {
    title: `${p.name} — TapVinci`,
    description: p.bio || p.title || 'Digital card',
    openGraph: { title: p.name, description: p.bio || p.title || undefined, images: p.hero_image ? [p.hero_image] : undefined },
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

  return (
    <IntroWrapper>
      <ViewTracker username={params.username} />
      <TapTracker username={params.username} />

      <TaplyTemplate profile={profile} isOwner={isOwner} />
    </IntroWrapper>
  )
}
