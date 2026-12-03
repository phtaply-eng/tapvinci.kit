import type { SupabaseClient } from '@supabase/supabase-js'

export type AuthUserLike = {
  id: string
  email?: string | null
  user_metadata?: Record<string, unknown> | null
}

export type EnsureProfileOptions = {
  initialPlanTier?: 'digital' | 'card'
  hasPhysicalCard?: boolean
}

export type EnsureProfileError = {
  code?: string | null
  message: string
  details?: string | null
  hint?: string | null
}

export type EnsureProfileResult =
  | { profile: Record<string, any>; created: boolean; error: null }
  | { profile: null; created: false; error: EnsureProfileError }

function buildUsernameSeed(user: AuthUserLike): string {
  const emailLocal = String(user.email || '')
    .split('@')[0]
    ?.toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 14)

  if (emailLocal && emailLocal.length >= 3) {
    return `${emailLocal}_${Math.floor(1000 + Math.random() * 9000)}`
  }
  return `user_${Math.floor(1000 + Math.random() * 9000)}`
}

/**
 * Ensures the signed-in user has a row in `public.profiles` (`id = auth.uid()`
 * and `owner_id = auth.uid()`), using ONLY the caller's cookie-authenticated
 * Supabase client (respects RLS; never uses the service role key).
 */
export async function ensureUserProfileExists(
  supabase: SupabaseClient,
  user: AuthUserLike,
  options?: EnsureProfileOptions
): Promise<EnsureProfileResult> {
  try {
    const { data: existingRows, error: lookupError } = await supabase
      .from('profiles')
      .select('*')
      .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
      .limit(1)

    if (lookupError) {
      console.error('[ensureUserProfileExists] profile lookup failed:', lookupError)
    } else if (existingRows && existingRows.length > 0) {
      return { profile: existingRows[0] as Record<string, any>, created: false, error: null }
    }

    const email = user.email ? user.email.trim().toLowerCase() : null
    const emailPrefix = email ? email.split('@')[0] || '' : ''
    const fullName =
      String(user.user_metadata?.full_name || user.user_metadata?.name || '').trim() ||
      emailPrefix ||
      'New User'

    const hasPhysicalCard = Boolean(options?.hasPhysicalCard)
    const initialPlanTier = options?.initialPlanTier === 'digital' ? 'digital' : 'card'
    const nowIso = new Date().toISOString()

    let lastError: EnsureProfileError = { message: 'Could not create profile row.' }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate =
        attempt === 0
          ? buildUsernameSeed(user)
          : `user_${Math.floor(10000 + Math.random() * 90000)}`

      const payload: Record<string, unknown> = {
        id: user.id,
        owner_id: user.id,
        username: candidate,
        name: fullName,
        role: 'professional',
        payment_status: hasPhysicalCard ? 'paid' : 'unpaid',
        is_active: hasPhysicalCard,
        is_admin: false,
        is_demo: false,
        package: hasPhysicalCard ? 'card' : initialPlanTier,
        plan_tier: hasPhysicalCard ? 'card' : initialPlanTier,
        fulfillment: hasPhysicalCard ? 'completed' : 'pending',
      }
      if (email) payload.email = email
      if (hasPhysicalCard) payload.paid_at = nowIso

      const { data, error } = await supabase
        .from('profiles')
        .insert(payload)
        .select('*')
        .maybeSingle()

      if (!error && data) {
        return { profile: data as Record<string, any>, created: true, error: null }
      }

      if (error) {
        lastError = {
          code: error.code ?? null,
          message: error.message,
          details: error.details ?? null,
          hint: error.hint ?? null,
        }
        if (error.code === '23505') {
          // Could be duplicate id (if row exists) or username collision.
          const { data: recheckRows } = await supabase
            .from('profiles')
            .select('*')
            .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
            .limit(1)
          if (recheckRows && recheckRows.length > 0) {
            return { profile: recheckRows[0] as Record<string, any>, created: false, error: null }
          }
          continue
        }
        break
      }
    }

    console.error('[ensureUserProfileExists] insert failed:', lastError)
    return { profile: null, created: false, error: lastError }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected profile bootstrap error.'
    console.error('[ensureUserProfileExists] unexpected failure:', error)
    return { profile: null, created: false, error: { message } }
  }
}
