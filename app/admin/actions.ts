'use server'

import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'
import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { resolveAdminProfile } from '@/lib/admin-auth'

const ADMIN_COOKIE = 'tapvinci_admin_session'
const SESSION_MAX_AGE_MS = 60 * 60 * 8 * 1000 // Must match /api/admin/login (8 hours).
const CARD_PREFIX = 'TAPV'
// The cards_tier_check constraint only allows 'student' or 'professional'.
// Pre-sale NFC cards are the standard professional TapVinci card.
const DEFAULT_CARD_TIER = 'professional'
// No 0/O/1/I so a printed card code is easy to read and type.
const CARD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

type ActionResult = { ok: true } | { ok: false; error: string }
type GenerateCardResult =
  | { ok: true; cardCode: string }
  | { ok: false; error: string }

type UnclaimedCard = {
  id: string
  card_code: string
  created_at: string | null
  is_nfc_programmed: boolean | null
}
type UnclaimedCardsResult =
  | { ok: true; cards: UnclaimedCard[] }
  | { ok: false; error: string }

export type AdminCardRecord = {
  id: string
  card_code: string
  status: string | null
  claimed_by: string | null
  profile_id: string | null
  claimed_at: string | null
  is_nfc_programmed: boolean | null
  created_at: string | null
}
type AllCardsResult =
  | { ok: true; cards: AdminCardRecord[] }
  | { ok: false; error: string }

type UpdateOrderResult =
  | { ok: true; profile: Record<string, unknown> }
  | { ok: false; error: string }

// Keep server-side writes limited to known profile columns. This prevents a
// compromised client from mass-assigning fields such as id or username.
const ALLOWED_PROFILE_UPDATE_FIELDS = new Set([
  // Profile editor
  'name',
  'business',
  'title',
  'bio',
  'about',
  'phone',
  'email',
  'address',
  'mapsLink',
  'socials',
  'hero_image',
  'avatar_url',
  'gallery',
  'theme',
  'accent_color',
  'spotify_url',
  'gcash_qr_url',
  'maya_qr_url',
  'school',
  'year_level',
  'course',
  'socials_visible',
  'show_stats',
  'show_bio',
  'show_about',
  'show_phone',
  'show_email',
  'show_address',
  'show_views',
  'show_school',
  'show_year_level',
  'show_course',
  'show_spotify',
  // Orders / fulfillment
  'payment_status',
  'paid_at',
  'fulfillment',
  'fulfilled_at',
  'courier',
  'tracking_number',
  'is_demo',
  'package',
  'plan_tier',
  'plan_amount',
  'is_admin',
  'role',
  'is_active',
  'deactivated_at',
])

/**
 * Service-role client. Only call this from requireAdmin() after both the
 * authentication and authorization checks have passed.
 */
function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Supabase admin env vars are missing (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).')
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

type AdminSupabase = ReturnType<typeof supabaseAdmin>

/**
 * The admin console signs in with the password cookie from /api/admin/login.
 * If the same browser also has a Supabase session, that user must be flagged
 * as an admin in public.profiles before the action is allowed.
 */
function hasValidAdminCookie(): boolean {
  const secret = process.env.ADMIN_PASSWORD
  if (!secret) return false

  const raw = cookies().get(ADMIN_COOKIE)?.value
  if (!raw) return false

  const [issuedAt, nonce, signature] = raw.split('.')
  if (!issuedAt || !nonce || !signature) return false

  const age = Date.now() - Number(issuedAt)
  if (!Number.isFinite(age) || age < 0 || age > SESSION_MAX_AGE_MS) return false

  const expected = createHmac('sha256', secret).update(`${issuedAt}.${nonce}`).digest('hex')
  const provided = Buffer.from(signature, 'hex')
  const wanted = Buffer.from(expected, 'hex')
  if (provided.length !== wanted.length) return false
  return timingSafeEqual(provided, wanted)
}

/**
 * Authenticate and authorize an admin caller before any service-role access.
 *
 * 1. Authenticate: read the Supabase session on the server with getUser().
 * 2. Authorize: require profiles.is_admin === true, or a valid signed admin
 *    console cookie (the password console does not create a Supabase session).
 * 3. Only after those checks pass, create the service-role client.
 */
async function requireAdmin(): Promise<{ error: string } | { admin: AdminSupabase }> {
  let isAdmin = false

  try {
    const supabase = createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const resolved = await resolveAdminProfile(supabase, user)
      isAdmin = resolved.isAdmin
    }
  } catch {
    // Fall through to the admin console cookie check below.
  }

  // The admin console authenticates with a signed, httpOnly password session
  // instead of Supabase Auth, so a valid cookie is an authenticated admin.
  if (!isAdmin && !hasValidAdminCookie()) {
    return { error: 'Not authorized. Sign in to the admin console again.' }
  }

  // Service-role client creation is intentionally after both checks above.
  try {
    return { admin: supabaseAdmin() }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Admin client unavailable.'
    return { error: message }
  }
}

function makeCardCode(): string {
  let suffix = ''
  for (let i = 0; i < 8 - CARD_PREFIX.length; i += 1) {
    suffix += CARD_ALPHABET[randomInt(CARD_ALPHABET.length)]
  }
  return `${CARD_PREFIX}${suffix}`
}

/**
 * Permanently delete a user:
 *   1. release any cards they claimed,
 *   2. delete their public profile row,
 *   3. delete the Supabase Auth user.
 */
export async function deleteUserAction(userId: string): Promise<ActionResult> {
  const id = typeof userId === 'string' ? userId.trim() : ''
  if (!id) return { ok: false, error: 'Missing user id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin

    // 1. Free the cards first, otherwise the profile -> auth foreign key blocks
    //    the account deletion.
    const { error: cardsError } = await admin
      .from('cards')
      .update({ status: 'shipped', claimed_by: null, profile_id: null })
      .eq('claimed_by', id)

    if (cardsError) {
      return { ok: false, error: `Could not release the user's cards: ${cardsError.message}` }
    }

    // 2. Remove the public profile row.
    const { error: profileError } = await admin.from('profiles').delete().eq('id', id)
    if (profileError) {
      return { ok: false, error: `Could not delete the profile: ${profileError.message}` }
    }

    // 3. Remove the auth account permanently.
    const { error: authError } = await admin.auth.admin.deleteUser(id)
    if (authError && !/not found|does not exist/i.test(authError.message)) {
      return { ok: false, error: `Could not delete the auth user: ${authError.message}` }
    }

    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

/**
 * Cards that are ready to sell: status shipped and no owner yet.
 */
export async function listUnclaimedCardsAction(): Promise<UnclaimedCardsResult> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    const { data, error } = await admin
      .from('cards')
      .select('id, card_code, created_at, is_nfc_programmed')
      .eq('status', 'shipped')
      .is('claimed_by', null)
      .order('created_at', { ascending: false })

    if (error) {
      return { ok: false, error: `Could not load pre-sale cards: ${error.message}` }
    }

    return { ok: true, cards: (data || []) as UnclaimedCard[] }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

/**
 * List all cards (claimed + unclaimed) so the admin console can match
 * claimed cards to Business Profiles and populate the Print Queue.
 */
export async function listAllCardsAction(): Promise<AllCardsResult> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    const { data, error } = await admin
      .from('cards')
      .select('id, card_code, status, claimed_by, profile_id, claimed_at, is_nfc_programmed, created_at')
      .order('created_at', { ascending: false })

    if (error) {
      return { ok: false, error: `Could not load cards: ${error.message}` }
    }

    return { ok: true, cards: (data || []) as AdminCardRecord[] }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

/**
 * Mark a pre-sale card as written to a physical NFC chip (or undo it).
 * The caller must be an authenticated admin; writes use the service role
 * client after requireAdmin() has passed.
 */
export async function toggleNfcProgrammedAction(cardId: string, isProgrammed: boolean): Promise<ActionResult> {
  const id = typeof cardId === 'string' ? cardId.trim() : ''
  if (!id) return { ok: false, error: 'Missing card id.' }
  if (typeof isProgrammed !== 'boolean') return { ok: false, error: 'Invalid NFC status.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    const { data, error } = await admin
      .from('cards')
      .update({ is_nfc_programmed: isProgrammed })
      .eq('id', id)
      .select('id')

    if (error) {
      return { ok: false, error: `Could not update the NFC status: ${error.message}` }
    }
    if (!data || data.length === 0) {
      return { ok: false, error: 'Card not found.' }
    }

    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

/**
 * Reset the public view counter for one profile. Admin only.
 * The caller must be an authenticated admin; the write uses the service role
 * client after requireAdmin() has passed.
 */
export async function resetViewsAsAdmin(profileId: string): Promise<ActionResult> {
  const id = typeof profileId === 'string' ? profileId.trim() : ''
  if (!id) return { ok: false, error: 'Missing profile id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const { data, error } = await auth.admin
      .from('profiles')
      .update({ views: 0 })
      .eq('id', id)
      .select('id')

    if (error) {
      return { ok: false, error: `Could not reset views: ${error.message}` }
    }
    if (!data || data.length === 0) {
      return { ok: false, error: 'Profile not found.' }
    }

    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

/**
 * Toggle a profile between VIP/admin and a normal professional account.
 * The sales dashboard uses is_demo for VIP exclusion, so keep it in sync
 * with is_admin to avoid the account still counting as a real sale.
 */
export async function toggleVipAction(userId: string, isVip: boolean): Promise<ActionResult> {
  const id = typeof userId === 'string' ? userId.trim() : ''
  if (!id) return { ok: false, error: 'Missing user id.' }
  if (typeof isVip !== 'boolean') return { ok: false, error: 'Invalid VIP status.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin

    const { data: current, error: readError } = await admin
      .from('profiles')
      .select('fulfillment')
      .eq('id', id)
      .maybeSingle()

    if (readError) {
      return { ok: false, error: `Could not read the profile: ${readError.message}` }
    }
    if (!current) return { ok: false, error: 'Profile not found.' }

    const patch: Record<string, unknown> = {
      is_admin: isVip,
      role: isVip ? 'admin' : 'professional',
      is_demo: isVip,
    }

    if (isVip) {
      patch.fulfillment = 'vip'
    } else if (current.fulfillment === 'vip') {
      patch.fulfillment = 'pending'
    }

    const { data, error } = await admin
      .from('profiles')
      .update(patch)
      .eq('id', id)
      .select('id')

    if (error) {
      return { ok: false, error: `Could not update VIP status: ${error.message}` }
    }
    if (!data || data.length === 0) {
      return { ok: false, error: 'Profile not found.' }
    }

    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

/**
 * Update one profile from the admin console. The caller must be an
 * authenticated admin, and only whitelisted profile columns are accepted.
 */
export async function updateOrderAction(
  profileId: string,
  updates: Record<string, unknown>
): Promise<UpdateOrderResult> {
  const id = typeof profileId === 'string' ? profileId.trim() : ''
  if (!id) return { ok: false, error: 'Missing profile id.' }
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    return { ok: false, error: 'Invalid update payload.' }
  }

  const invalidFields = Object.keys(updates).filter((key) => !ALLOWED_PROFILE_UPDATE_FIELDS.has(key))
  if (invalidFields.length > 0) {
    return { ok: false, error: `Fields not allowed: ${invalidFields.join(', ')}` }
  }

  const patch: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(updates)) {
    patch[key] = value
  }
  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'No fields to update.' }
  }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    const { data, error } = await admin
      .from('profiles')
      .update(patch)
      .eq('id', id)
      .select()
      .maybeSingle()

    if (error) {
      if (/courier|tracking_number/i.test(error.message)) {
        return {
          ok: false,
          error: 'Run supabase-fulfillment-fields.sql in Supabase SQL Editor first to save courier / tracking fields.',
        }
      }
      return { ok: false, error: `Could not update the profile: ${error.message}` }
    }
    if (!data) {
      return { ok: false, error: 'Profile not found.' }
    }

    return { ok: true, profile: data as Record<string, unknown> }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

/**
 * Create a blank pre-sale NFC card. It is ready to be written/printed and can
 * be claimed later through /c/[card_code].
 */
export async function generateCardAction(): Promise<GenerateCardResult> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin

    // Retry when the short code collides with an existing card.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const cardCode = makeCardCode()
      const { error } = await admin.from('cards').insert({
        card_code: cardCode,
        card_tier: DEFAULT_CARD_TIER,
        status: 'shipped',
        claimed_by: null,
        profile_id: null,
      })

      if (!error) return { ok: true, cardCode }
      if (error.code !== '23505') {
        return { ok: false, error: `Could not create the card: ${error.message}` }
      }
    }

    return { ok: false, error: 'Could not find a unique card code. Please try again.' }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export type CreateDemoAccountResult =
  | { ok: true; username: string; email: string; password: string }
  | { ok: false; error: string }

/**
 * Create a VIP/demo client from the admin console.
 *
 * The profile row is keyed by the Supabase Auth user id so it can later be
 * claimed and edited like a normal account. The profile is flagged is_demo so
 * the sales dashboard keeps it out of real revenue, and is_admin/payment_status
 * let the owner edit it without going through the payment flow.
 */
export async function createDemoAccountAction(formData: FormData): Promise<CreateDemoAccountResult> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  const name = String(formData.get('name') || '').trim()
  const username = String(formData.get('username') || '').trim().toLowerCase()
  const providedEmail = String(formData.get('email') || '').trim().toLowerCase()

  if (!name) return { ok: false, error: 'Name is required.' }
  if (!/^[a-z0-9_-]{3,30}$/.test(username)) {
    return {
      ok: false,
      error: 'Username must be 3-30 characters using only letters, numbers, hyphens, and underscores.',
    }
  }

  const admin = auth.admin
  const email = providedEmail || `${username}@demo.tapvinci.app`
  const password = `demo-${randomBytes(9).toString('base64url')}`

  try {
    const { data: existingProfile, error: existingError } = await admin
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle()

    if (existingError) {
      return { ok: false, error: `Could not check the username: ${existingError.message}` }
    }
    if (existingProfile) {
      return { ok: false, error: `Username "${username}" is already taken.` }
    }

    // The profile id must be a real auth user id, otherwise the profiles.id
    // foreign key (and later RLS ownership checks) will reject the row.
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: name,
        username,
        is_demo: true,
      },
    })

    if (createError || !created?.user) {
      const message = createError?.message || 'Could not create the demo auth user.'
      return {
        ok: false,
        error: /already|exist|registered/i.test(message)
          ? 'That email address is already registered. Choose a different username.'
          : message,
      }
    }

    const userId = created.user.id
    const demoProfile = {
      id: userId,
      owner_id: userId,
      name,
      username,
      email,
      is_admin: true,
      is_demo: true,
      payment_status: 'paid',
      is_active: true,
    }

    // A handle_new_user trigger may already have created the profile for this
    // auth user, so upsert keeps the row count at exactly one.
    const { error: profileError } = await admin
      .from('profiles')
      .upsert(demoProfile, { onConflict: 'id' })

    if (profileError) {
      // Never leave an orphaned auth account behind.
      await admin.auth.admin.deleteUser(userId).catch(() => {})
      return { ok: false, error: `Could not create the demo profile: ${profileError.message}` }
    }

    return { ok: true, username, email, password }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}
