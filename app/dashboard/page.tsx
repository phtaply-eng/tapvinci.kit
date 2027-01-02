import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase-server'
import { ensureUserProfileExists } from '@/lib/ensure-profile'
import { findLinkedPhysicalCard } from '@/lib/claim-card'
import { claimProfileByVerifiedEmail } from '@/lib/claim-by-email'
import { pickPrimaryOwnedProfile } from '@/lib/profile-ownership'
import type { PlanTier } from '@/components/PaymentModal'
import DashboardClient from './DashboardClient'

export const dynamic = 'force-dynamic'

type DashboardPageProps = {
  searchParams: { [key: string]: string | string[] | undefined }
}

function buildReturnTo(searchParams: DashboardPageProps['searchParams']): string {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams || {})) {
    if (typeof value === 'string') qs.set(key, value)
    else if (Array.isArray(value)) {
      for (const item of value) qs.append(key, item)
    }
  }
  const serialized = qs.toString()
  return serialized ? `/dashboard?${serialized}` : '/dashboard'
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const supabase = createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  // Strict server-side login guard: never render Edit Profile or Save Profile when logged out.
  if (authError || !user) {
    const returnTo = buildReturnTo(searchParams)
    redirect(`/login?returnTo=${encodeURIComponent(returnTo)}`)
  }

  const pkgParam =
    typeof searchParams.package === 'string'
      ? searchParams.package.trim().toLowerCase()
      : ''
  const initialPlanTier: PlanTier =
    pkgParam === 'digital' || pkgParam === 'digital_only' ? 'digital' : 'card'

  const editParam =
    typeof searchParams.edit === 'string' ? searchParams.edit.trim().toLowerCase() : ''
  const claimedParam =
    typeof searchParams.claimed === 'string' ? searchParams.claimed.trim().toUpperCase() : ''
  const showDemoCode = searchParams.admin === 'true'

  // Check linked physical NFC card server-side across cards table + claimed param.
  let linkedCard = await findLinkedPhysicalCard({
    supabase,
    userId: user.id,
    cardCode: claimedParam || null,
  })

  let resolvedProfile: Record<string, any> | null = null

  if (editParam) {
    const { data: targetRow } = await supabase
      .from('profiles')
      .select('*')
      .eq('username', editParam)
      .maybeSingle()

    if (targetRow) {
      if (targetRow.id === user.id || targetRow.owner_id === user.id) {
        resolvedProfile = targetRow as Record<string, any>
      } else {
        const { data: myRows } = await supabase
          .from('profiles')
          .select('id, is_admin, role')
          .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
          .limit(20)
        const isAdminUser = (myRows || []).some(
          (row) => row?.is_admin === true || String(row?.role || '').toLowerCase() === 'admin'
        )
        if (isAdminUser) {
          resolvedProfile = targetRow as Record<string, any>
        }
      }
    }
  }

  if (!resolvedProfile) {
    const { data: ownedRows } = await supabase
      .from('profiles')
      .select('*')
      .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
      .order('created_at', { ascending: true })
      .limit(20)

    const primaryProfile = pickPrimaryOwnedProfile(
      (ownedRows as Record<string, any>[] | null) || null,
      user.id
    )
    if (primaryProfile) {
      resolvedProfile = primaryProfile
    } else if (linkedCard?.profileId) {
      const { data: byCardProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', linkedCard.profileId)
        .maybeSingle()
      if (byCardProfile) {
        resolvedProfile = byCardProfile as Record<string, any>
      }
    }
  }

  // If the signed-in user has no owned profile yet, auto-link any unowned
  // admin pre-created profile matching their verified Google/email address.
  if (!resolvedProfile) {
    const claimedProfileId = await claimProfileByVerifiedEmail(user)
    if (claimedProfileId) {
      const { data: claimedRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', claimedProfileId)
        .maybeSingle()
      if (claimedRow) {
        resolvedProfile = claimedRow as Record<string, any>
      }
    }
  }

  let bootstrapError: Record<string, any> | null = null
  const hasCardInitially = Boolean(
    linkedCard.hasCard || String(resolvedProfile?.card_code || '').trim()
  )

  if (!resolvedProfile) {
    const ensured = await ensureUserProfileExists(supabase, user, {
      initialPlanTier,
      hasPhysicalCard: hasCardInitially,
    })
    if (ensured.profile) {
      resolvedProfile = ensured.profile
    } else {
      bootstrapError = ensured.error
      resolvedProfile = {
        owner_id: user.id,
        username: '',
        name: String(user.user_metadata?.full_name || '').trim(),
        email: String(user.email || '').trim().toLowerCase(),
        payment_status: hasCardInitially ? 'paid' : 'unpaid',
        is_active: hasCardInitially,
        is_admin: false,
        is_demo: false,
      }
    }
  }

  if (!linkedCard.hasCard && resolvedProfile?.id) {
    linkedCard = await findLinkedPhysicalCard({
      supabase,
      userId: user.id,
      profileId: String(resolvedProfile.id),
      cardCode: String(resolvedProfile.card_code || '').trim() || claimedParam || null,
    })
  }

  // Ensure a physical-card profile stays paid + active on load.
  if (
    resolvedProfile?.id &&
    (linkedCard.hasCard || String(resolvedProfile.card_code || '').trim()) &&
    (resolvedProfile.id === user.id || resolvedProfile.owner_id === user.id) &&
    (String(resolvedProfile.payment_status || '').toLowerCase() !== 'paid' ||
      resolvedProfile.is_active === false)
  ) {
    const { data: syncedRow } = await supabase
      .from('profiles')
      .update({
        payment_status: 'paid',
        is_active: true,
        paid_at: resolvedProfile.paid_at || new Date().toISOString(),
      })
      .eq('id', resolvedProfile.id)
      .select('*')
      .maybeSingle()
    if (syncedRow) {
      resolvedProfile = syncedRow as Record<string, any>
    }
  }

  const initialLinkedCardCode =
    String(resolvedProfile?.card_code || linkedCard.cardCode || claimedParam || '').trim() ||
    (linkedCard.hasCard ? 'LINKED' : null)

  return (
    <DashboardClient
      initialProfile={resolvedProfile}
      initialLinkedCardCode={initialLinkedCardCode}
      initialPlanTier={initialPlanTier}
      initialShowDemoCode={showDemoCode}
      initialBootstrapError={bootstrapError}
    />
  )
}
