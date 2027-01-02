import { createSupabaseAdmin } from '@/lib/supabase-admin'

const EXCLUDED_DEMO_USERNAMES = new Set(['tapvinci', 'shuashushu'])

export type ClaimByEmailAuthUser = {
  id: string
  email?: string | null
  email_confirmed_at?: string | null
  confirmed_at?: string | null
  app_metadata?: Record<string, unknown> | null
  user_metadata?: Record<string, unknown> | null
  identities?: Array<{
    provider?: string | null
    identity_data?: Record<string, unknown> | null
  }> | null
}

function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

function isVerifiedUserEmail(user: ClaimByEmailAuthUser): string | null {
  const normalizedEmail = String(user?.email || '').trim().toLowerCase()
  if (!normalizedEmail || !normalizedEmail.includes('@')) return null

  if (user?.user_metadata?.email_verified === false) {
    return null
  }

  const provider = String(user?.app_metadata?.provider || '').toLowerCase()
  const providers = Array.isArray(user?.app_metadata?.providers)
    ? (user.app_metadata.providers as unknown[]).map((p) => String(p).toLowerCase())
    : []

  const hasVerifiedGoogleIdentity = Array.isArray(user?.identities)
    ? user.identities.some(
        (identity) =>
          String(identity?.provider || '').toLowerCase() === 'google' &&
          identity?.identity_data?.email_verified !== false
      )
    : false

  const isConfirmed = Boolean(user?.email_confirmed_at || user?.confirmed_at)
  const isVerifiedProvider =
    provider === 'google' ||
    providers.includes('google') ||
    hasVerifiedGoogleIdentity ||
    user?.user_metadata?.email_verified === true

  if (!isConfirmed && !isVerifiedProvider) {
    return null
  }

  return normalizedEmail
}

/**
 * Links an admin pre-created `public.profiles` row (`owner_id IS NULL`) to a
 * newly signed-in user with a verified matching email, so Supabase RLS grants
 * immediate `/dashboard` and Lead CRM access without manual SQL intervention.
 *
 * Returns the claimed `profile.id`, or `null` if no eligible row was claimed.
 */
export async function claimProfileByVerifiedEmail(
  user: ClaimByEmailAuthUser
): Promise<string | null> {
  const normalizedEmail = isVerifiedUserEmail(user)
  const userId = String(user?.id || '').trim()
  if (!normalizedEmail || !userId) return null

  try {
    const admin = createSupabaseAdmin()
    const { data: rows, error } = await admin
      .from('profiles')
      .select('id, username, email, owner_id, is_demo, is_admin')
      .ilike('email', escapeIlikePattern(normalizedEmail))
      .is('owner_id', null)
      .order('created_at', { ascending: true })
      .limit(10)

    if (error || !rows || rows.length === 0) {
      if (error) {
        console.error('[claimProfileByVerifiedEmail] lookup error:', error.message)
      }
      return null
    }

    for (const row of rows as Array<{
      id?: string | null
      username?: string | null
      email?: string | null
      owner_id?: string | null
      is_demo?: boolean | null
      is_admin?: boolean | null
    }>) {
      const candidateId = String(row.id || '').trim()
      const candidateUsername = String(row.username || '').trim().toLowerCase()
      const candidateEmail = String(row.email || '').trim().toLowerCase()

      if (!candidateId) continue
      if (candidateEmail !== normalizedEmail) continue
      if (row.owner_id != null) continue
      if (row.is_demo === true) continue
      if (row.is_admin === true) continue
      if (EXCLUDED_DEMO_USERNAMES.has(candidateUsername)) continue

      // Verify no other auth user already owns this profile row id.
      if (candidateId !== userId) {
        const { data: authLookup, error: authLookupError } =
          await admin.auth.admin.getUserById(candidateId)

        if (authLookup?.user) {
          continue
        }

        const errStatus =
          typeof (authLookupError as { status?: unknown } | null)?.status === 'number'
            ? (authLookupError as { status: number }).status
            : null
        const errMessage = String(authLookupError?.message || '')
        const isNotFound = errStatus === 404 || /not\s*found/i.test(errMessage)

        if (authLookupError && !isNotFound) {
          console.warn(
            '[claimProfileByVerifiedEmail] skipping candidate due to auth lookup error:',
            errMessage
          )
          continue
        }
      }

      const { data: updated, error: updateError } = await admin
        .from('profiles')
        .update({ owner_id: userId })
        .eq('id', candidateId)
        .is('owner_id', null)
        .select('id')
        .maybeSingle()

      if (!updateError && updated?.id) {
        return String(updated.id)
      }
    }
  } catch (err) {
    console.error('[claimProfileByVerifiedEmail] unexpected error:', err)
  }

  return null
}
