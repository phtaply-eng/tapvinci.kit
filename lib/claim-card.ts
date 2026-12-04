import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseAdmin } from '@/lib/supabase-admin'

export type VerifiedAuthUser = {
  id: string
  email?: string | null
  user_metadata?: Record<string, unknown> | null
}

export type ClaimCardResult =
  | { ok: true; profileId: string; username: string | null }
  | { ok: false; error: string; code?: 'not_found' | 'already_claimed' | 'error' }

export type LinkedPhysicalCardResult = {
  hasCard: boolean
  cardCode: string | null
  profileId: string | null
}

const ALREADY_CLAIMED = 'Card already claimed'

type ExistingProfileRow = {
  id: string
  username: string | null
  paid_at?: string | null
  fulfillment?: string | null
}

async function queryCardsWithClient(
  client: SupabaseClient,
  params: { userId?: string | null; profileId?: string | null; cardCode?: string | null }
): Promise<LinkedPhysicalCardResult | null> {
  const cleanUserId = typeof params.userId === 'string' ? params.userId.trim() : ''
  const cleanProfileId = typeof params.profileId === 'string' ? params.profileId.trim() : ''
  const cleanCardCode = typeof params.cardCode === 'string' ? params.cardCode.trim().toUpperCase() : ''

  if (cleanUserId) {
    const { data: directCards } = await client
      .from('cards')
      .select('card_code, profile_id')
      .or(`claimed_by.eq.${cleanUserId},profile_id.eq.${cleanUserId}`)
      .order('created_at', { ascending: false })
      .limit(1)
    if (directCards && directCards.length > 0) {
      return {
        hasCard: true,
        cardCode: directCards[0].card_code ?? cleanCardCode ?? null,
        profileId: directCards[0].profile_id ?? cleanProfileId ?? null,
      }
    }

    // Safe check for optional cards.owner_id column.
    try {
      const { data: ownerIdCards, error: ownerIdError } = await client
        .from('cards')
        .select('card_code, profile_id')
        .eq('owner_id', cleanUserId)
        .order('created_at', { ascending: false })
        .limit(1)
      if (!ownerIdError && ownerIdCards && ownerIdCards.length > 0) {
        return {
          hasCard: true,
          cardCode: ownerIdCards[0].card_code ?? cleanCardCode ?? null,
          profileId: ownerIdCards[0].profile_id ?? cleanProfileId ?? null,
        }
      }
    } catch {}
  }

  if (cleanProfileId && cleanProfileId !== cleanUserId) {
    const { data: byProfileCards } = await client
      .from('cards')
      .select('card_code, profile_id')
      .eq('profile_id', cleanProfileId)
      .order('created_at', { ascending: false })
      .limit(1)
    if (byProfileCards && byProfileCards.length > 0) {
      return {
        hasCard: true,
        cardCode: byProfileCards[0].card_code ?? cleanCardCode ?? null,
        profileId: byProfileCards[0].profile_id ?? cleanProfileId ?? null,
      }
    }
  }

  if (cleanCardCode) {
    let query = client
      .from('cards')
      .select('card_code, profile_id, claimed_by')
      .eq('card_code', cleanCardCode)
      .limit(1)
    const { data: byCodeCards } = await query
    if (byCodeCards && byCodeCards.length > 0) {
      const row = byCodeCards[0] as { card_code?: string | null; profile_id?: string | null; claimed_by?: string | null }
      if (
        (cleanUserId && row.claimed_by === cleanUserId) ||
        (cleanProfileId && row.profile_id === cleanProfileId) ||
        (cleanUserId && row.profile_id === cleanUserId)
      ) {
        return {
          hasCard: true,
          cardCode: row.card_code ?? cleanCardCode,
          profileId: row.profile_id ?? cleanProfileId ?? null,
        }
      }
    }
  }

  return null
}

/**
 * Checks whether a user or profile has a linked physical NFC card via:
 *   1. non-empty `profiles.card_code`, or
 *   2. a row in `public.cards` matching `claimed_by`, `profile_id`, `owner_id`, or `card_code`.
 * Tries cookie client first and falls back to read-only admin lookup.
 *
 * Server-only helper — must never be marked `'use server'`.
 */
export async function findLinkedPhysicalCard(params: {
  supabase?: SupabaseClient
  userId?: string | null
  profileId?: string | null
  cardCode?: string | null
}): Promise<LinkedPhysicalCardResult> {
  const normalizedCode = typeof params.cardCode === 'string' ? params.cardCode.trim().toUpperCase() : ''

  if (params.supabase) {
    try {
      const hit = await queryCardsWithClient(params.supabase, {
        userId: params.userId,
        profileId: params.profileId,
        cardCode: normalizedCode || null,
      })
      if (hit?.hasCard) return hit
    } catch {}
  }

  try {
    const admin = createSupabaseAdmin()
    const hit = await queryCardsWithClient(admin, {
      userId: params.userId,
      profileId: params.profileId,
      cardCode: normalizedCode || null,
    })
    if (hit?.hasCard) return hit
  } catch (err) {
    console.error('[findLinkedPhysicalCard] admin lookup failed:', err)
  }

  if (normalizedCode) {
    return {
      hasCard: true,
      cardCode: normalizedCode,
      profileId: params.profileId ?? null,
    }
  }

  return { hasCard: false, cardCode: null, profileId: null }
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
          card_code: cardCode,
        }
        if (normalizedEmail) fullPayload.email = normalizedEmail

        let { data, error } = await admin
          .from('profiles')
          .insert(fullPayload)
          .select('username')
          .maybeSingle()

        // Retry without optional card_code / schema columns while preserving paid + active state.
        if (error && error.code !== '23505' && /card_code|column|schema cache/i.test(error.message || '')) {
          const { card_code: _omitCode, ...withoutCode } = fullPayload
          const retryWithPlan = await admin
            .from('profiles')
            .insert(withoutCode)
            .select('username')
            .maybeSingle()
          data = retryWithPlan.data
          error = retryWithPlan.error

          if (error && error.code !== '23505' && /column|schema cache/i.test(error.message || '')) {
            const fallbackPayload = {
              id: user.id,
              owner_id: user.id,
              name: fullName,
              username: generatedUsername,
              payment_status: 'paid',
              is_active: true,
            }
            const retryMinimal = await admin
              .from('profiles')
              .insert(fallbackPayload)
              .select('username')
              .maybeSingle()
            data = retryMinimal.data
            error = retryMinimal.error
          }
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

    const claimUpdatePayload: Record<string, unknown> = {
      status: 'claimed',
      claimed_by: user.id,
      profile_id: profileId,
      claimed_at: nowIso,
    }

    let { data: claimedRows, error } = await admin
      .from('cards')
      .update(claimUpdatePayload)
      .eq('card_code', cardCode)
      .is('claimed_by', null)
      .select('id')

    if (error && /claimed_at|column|schema cache/i.test(error.message || '')) {
      const { claimed_at: _omitClaimedAt, ...withoutClaimedAt } = claimUpdatePayload
      const retryClaim = await admin
        .from('cards')
        .update(withoutClaimedAt)
        .eq('card_code', cardCode)
        .is('claimed_by', null)
        .select('id')
      claimedRows = retryClaim.data
      error = retryClaim.error
    }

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
        card_code: cardCode,
      }
      if (existingFul !== 'shipped' && existingFul !== 'completed') {
        updatePatch.fulfillment = 'completed'
      }

      let { error: profileUpdateError } = await admin
        .from('profiles')
        .update(updatePatch)
        .eq('id', profileId)

      if (profileUpdateError && /card_code|payment_note|column|schema cache/i.test(profileUpdateError.message || '')) {
        const cleanedPatch = { ...updatePatch }
        if (/card_code/i.test(profileUpdateError.message || '')) delete cleanedPatch.card_code
        if (/payment_note/i.test(profileUpdateError.message || '')) delete cleanedPatch.payment_note
        const retryUpdate = await admin.from('profiles').update(cleanedPatch).eq('id', profileId)
        if (retryUpdate.error && /card_code|payment_note/i.test(retryUpdate.error.message || '')) {
          delete cleanedPatch.card_code
          delete cleanedPatch.payment_note
          await admin.from('profiles').update(cleanedPatch).eq('id', profileId)
        }
      }
    }

    return { ok: true, profileId, username: profileUsername }
  } catch (error) {
    console.error('[claim_card] unexpected error:', error)
    return { ok: false, error: 'Something went wrong. Please try again.', code: 'error' }
  }
}
