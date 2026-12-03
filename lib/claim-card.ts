import { createSupabaseAdmin } from '@/lib/supabase-admin'

export type VerifiedAuthUser = {
  id: string
  email?: string | null
  user_metadata?: Record<string, unknown> | null
}

export type ClaimCardResult =
  | { ok: true; profileId: string; username: string | null }
  | { ok: false; error: string; code?: 'not_found' | 'already_claimed' | 'error' }

const ALREADY_CLAIMED = 'Card already claimed'

type ExistingProfileRow = {
  id: string
  username: string | null
  paid_at?: string | null
  fulfillment?: string | null
}

/**
 * Atomically claim an unclaimed NFC card for a verified authenticated user and
 * mark the linked profile as paid & active (physical card = proof of payment).
 *
 * Server-only helper — must never be marked `'use server'`.
 */
export async function claimCardForVerifiedUser(
  user: VerifiedAuthUser,
  code: string,
  fallbackUsername?: string | null
): Promise<ClaimCardResult> {
  const cardCode = (code || '').trim().toUpperCase()
  if (!cardCode) {
    return { ok: false, error: 'Card not found. Check the code and try again.', code: 'not_found' }
  }

  try {
    const admin = createSupabaseAdmin()
    const nowIso = new Date().toISOString()

    // Reuse the account's existing profile when it exists — either keyed by
    // the auth user id or linked through owner_id. Claiming another card must
    // only update the cards row, never create a duplicate profile.
    let existingProfile: ExistingProfileRow | null = null

    const { data: profileById, error: profileByIdError } = await admin
      .from('profiles')
      .select('id, username, paid_at, fulfillment')
      .eq('id', user.id)
      .maybeSingle()

    if (profileByIdError) {
      console.error('[claim_card] profile lookup by id failed:', profileByIdError)
      return { ok: false, error: 'Something went wrong. Please try again.', code: 'error' }
    }

    existingProfile = profileById as ExistingProfileRow | null

    if (!existingProfile) {
      const { data: profileByOwner, error: profileByOwnerError } = await admin
        .from('profiles')
        .select('id, username, paid_at, fulfillment')
        .eq('owner_id', user.id)
        .maybeSingle()

      if (profileByOwnerError) {
        console.error('[claim_card] profile lookup by owner failed:', profileByOwnerError)
        return { ok: false, error: 'Something went wrong. Please try again.', code: 'error' }
      }

      existingProfile = profileByOwner as ExistingProfileRow | null
    }

    const profileId = existingProfile?.id ?? user.id
    let profileUsername: string | null = existingProfile?.username ?? fallbackUsername ?? null

    if (!existingProfile) {
      const fullName = String(user.user_metadata?.full_name || '').trim() || 'New User'
      const normalizedEmail = user.email ? user.email.trim().toLowerCase() : null

      let insertedProfile: { username: string | null } | null = null
      let insertError: { code?: string; message?: string } | null = null

      for (let attempt = 0; attempt < 5 && !insertedProfile; attempt += 1) {
        const generatedUsername = `user_${Math.floor(Math.random() * 10000)}`
        const fullPayload: Record<string, unknown> = {
          id: user.id,
          owner_id: user.id,
          name: fullName,
          username: generatedUsername,
          payment_status: 'paid',
          paid_at: nowIso,
          is_active: true,
          plan_tier: 'card',
          package: 'card',
          fulfillment: 'completed',
        }
        if (normalizedEmail) fullPayload.email = normalizedEmail

        let { data, error } = await admin
          .from('profiles')
          .insert(fullPayload)
          .select('username')
          .maybeSingle()

        // Safe fallback if a legacy database lacks email or plan_tier/package columns.
        if (error && error.code !== '23505' && /column|schema cache/i.test(error.message || '')) {
          const fallbackPayload = {
            id: user.id,
            owner_id: user.id,
            name: fullName,
            username: generatedUsername,
            payment_status: 'paid',
            is_active: true,
          }
          const retry = await admin
            .from('profiles')
            .insert(fallbackPayload)
            .select('username')
            .maybeSingle()
          data = retry.data
          error = retry.error
        }

        if (!error) {
          insertedProfile = data
          profileUsername = data?.username ?? generatedUsername
          break
        }

        insertError = error
        if (error.code !== '23505') break
      }

      if (!insertedProfile) {
        console.error('[claim_card] profile insert failed:', insertError)
        return { ok: false, error: 'Could not create your profile. Please try again.', code: 'error' }
      }
    }

    const { data: claimedRows, error } = await admin
      .from('cards')
      .update({
        status: 'claimed',
        claimed_by: user.id,
        profile_id: profileId,
      })
      .eq('card_code', cardCode)
      .is('claimed_by', null)
      .select('id')

    if (error) {
      console.error('[claim_card] update failed:', error)
      return { ok: false, error: 'Something went wrong. Please try again.', code: 'error' }
    }

    // A single UPDATE is atomic: if it matched nothing, someone else owns it.
    if (!claimedRows || claimedRows.length === 0) {
      return { ok: false, error: ALREADY_CLAIMED, code: 'already_claimed' }
    }

    if (existingProfile) {
      const existingFul = String(existingProfile.fulfillment || '').trim().toLowerCase()
      const updatePatch: Record<string, unknown> = {
        payment_status: 'paid',
        paid_at: existingProfile.paid_at || nowIso,
        is_active: true,
        plan_tier: 'card',
        package: 'card',
        payment_note: null,
      }
      if (existingFul !== 'shipped' && existingFul !== 'completed') {
        updatePatch.fulfillment = 'completed'
      }

      const { error: profileUpdateError } = await admin
        .from('profiles')
        .update(updatePatch)
        .eq('id', profileId)

      if (profileUpdateError && /payment_note/i.test(profileUpdateError.message || '')) {
        const { payment_note: _omit, ...withoutNote } = updatePatch
        await admin.from('profiles').update(withoutNote).eq('id', profileId)
      }
    }

    return { ok: true, profileId, username: profileUsername }
  } catch (error) {
    console.error('[claim_card] unexpected error:', error)
    return { ok: false, error: 'Something went wrong. Please try again.', code: 'error' }
  }
}
