'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { claimCardForVerifiedUser, findLinkedPhysicalCard } from '@/lib/claim-card'

export type ClaimState = {
  error: string | null
}

/**
 * Claim a card for the signed-in user. No PIN is required.
 *
 * The ownership check and the write happen in one UPDATE statement, so two
 * people tapping at the same time cannot both claim the same card. The update
 * only matches cards that are still unclaimed (claimed_by IS NULL).
 */
export async function claimCardAction(
  code: string,
  username: string | null,
  _prevState: ClaimState,
  _formData: FormData
): Promise<ClaimState> {
  const cardCode = (code || '').trim().toUpperCase()
  if (!cardCode) {
    return { error: 'Card not found. Check the code and try again.' }
  }

  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Please sign in to claim this card.' }
  }

  const result = await claimCardForVerifiedUser(user, cardCode, username)
  if (!result.ok) {
    return { error: result.error }
  }

  // Send the new owner straight to the Edit Profile dashboard.
  redirect(
    result.username
      ? `/dashboard?edit=${encodeURIComponent(result.username)}&claimed=${encodeURIComponent(cardCode)}`
      : `/dashboard?claimed=${encodeURIComponent(cardCode)}`
  )
}

/**
 * Check whether the authenticated user (or an owned profile) already has a
 * claimed/linked physical NFC card in public.cards.
 */
export async function checkLinkedNfcCardAction(
  profileId?: string | null
): Promise<{ hasCard: boolean; cardCode: string | null; profileId: string | null }> {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { hasCard: false, cardCode: null, profileId: null }
  }

  let verifiedOwnedProfileId: string | null = null
  const cleanProfileId = typeof profileId === 'string' ? profileId.trim() : ''

  if (cleanProfileId) {
    if (cleanProfileId === user.id) {
      verifiedOwnedProfileId = cleanProfileId
    } else {
      try {
        const admin = createSupabaseAdmin()
        const { data: ownedProfile } = await admin
          .from('profiles')
          .select('id, owner_id')
          .eq('id', cleanProfileId)
          .maybeSingle()

        if (
          ownedProfile &&
          (ownedProfile.id === user.id || ownedProfile.owner_id === user.id)
        ) {
          verifiedOwnedProfileId = cleanProfileId
        }
      } catch {}
    }
  }

  return findLinkedPhysicalCard({
    supabase,
    userId: user.id,
    profileId: verifiedOwnedProfileId,
  })
}

export async function signOutAction(code: string) {
  const supabase = createClient()
  await supabase.auth.signOut()
  redirect(`/c/${encodeURIComponent(code)}`)
}
