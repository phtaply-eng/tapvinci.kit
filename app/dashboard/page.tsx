import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { ensureUserProfileExists } from '@/lib/ensure-profile'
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
  const showDemoCode = searchParams.admin === 'true'

  // Check linked physical NFC card server-side (read-only lookup).
  let linkedCard: { card_code: string | null; profile_id: string | null } | null = null
  try {
    const admin = createSupabaseAdmin()
    const { data: cards } = await admin
      .from('cards')
      .select('card_code, profile_id')
      .or(`claimed_by.eq.${user.id},profile_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .limit(1)
    if (cards && cards.length > 0) {
      linkedCard = cards[0]
    }
  } catch (err) {
    console.error('[DashboardPage] read-only cards lookup failed:', err)
  }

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
          .limit(1)
        const myRow = myRows?.[0]
        if (myRow?.is_admin === true || String(myRow?.role || '').toLowerCase() === 'admin') {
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
      .limit(1)

    if (ownedRows && ownedRows.length > 0) {
      resolvedProfile = ownedRows[0] as Record<string, any>
    } else if (linkedCard?.profile_id) {
      const { data: byCardProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', linkedCard.profile_id)
        .maybeSingle()
      if (byCardProfile) {
        resolvedProfile = byCardProfile as Record<string, any>
      }
    }
  }

  let bootstrapError: Record<string, any> | null = null
  const hasCardInitially = Boolean(linkedCard || String(resolvedProfile?.card_code || '').trim())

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

  if (!linkedCard && resolvedProfile?.id) {
    try {
      const admin = createSupabaseAdmin()
      const { data: byProfileCards } = await admin
        .from('cards')
        .select('card_code, profile_id')
        .eq('profile_id', resolvedProfile.id)
        .order('created_at', { ascending: false })
        .limit(1)
      if (byProfileCards && byProfileCards.length > 0) {
        linkedCard = byProfileCards[0]
      }
    } catch {}
  }

  const initialLinkedCardCode =
    String(resolvedProfile?.card_code || linkedCard?.card_code || '').trim() ||
    (linkedCard ? 'LINKED' : null)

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
