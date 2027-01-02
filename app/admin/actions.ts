'use server'

import { randomBytes, randomInt, randomUUID } from 'crypto'
import { cookies } from 'next/headers'
import { createClient } from '@supabase/supabase-js'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/admin-session'
import { DEMO_USERNAMES } from '@/lib/admin-helpers'
import { THEMES } from '@/lib/profile-config'
import { RESERVED_USERNAMES } from '@/lib/reserved-usernames'
import {
  PAYMENT_QR_CONFIG,
  type PaymentQrEntry,
  type TapVinciPaymentMethod,
} from '@/lib/payment-qr-config'
import { mergeGalleryWithExistingViews } from '@/lib/gallery-utils'
import { sanitizeCustomLinksForSave } from '@/lib/custom-links'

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
  'youtube_url',
  'gcash_qr_url',
  'gcash_name',
  'gcash_number',
  'maya_qr_url',
  'maya_name',
  'maya_number',
  'card_code',
  'school',
  'year_level',
  'course',
  'socials_visible',
  'custom_links',
  'show_stats',
  'show_exchange_contact',
  'status_text',
  'status_tone',
  'show_status',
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
  'show_youtube',
  'show_verified_badge',
  'show_reviews',
  'show_review_comments',
  'taps',
  'tap_count',
  'streak',
  'streak_count',
  // Orders / fulfillment / payment verification
  'payment_status',
  'payment_method',
  'payment_reference',
  'payment_receipt_url',
  'payment_submitted_at',
  'payment_note',
  'receipt_url',
  'paid_at',
  'fulfillment',
  'fulfilled_at',
  'courier',
  'tracking_number',
  'delivery_name',
  'delivery_phone',
  'delivery_address',
  'delivery_courier',
  'delivery_note',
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
 * Authenticate and authorize an admin caller before any service-role access.
 *
 * Uses the dedicated signed `tapvinci_admin_session` httpOnly password cookie
 * from /api/admin/login (never the Google card-owner session).
 */
async function requireAdmin(): Promise<{ error: string } | { admin: AdminSupabase }> {
  const rawCookie = cookies().get(ADMIN_COOKIE_NAME)?.value
  const valid = await verifyAdminSessionToken(rawCookie)
  if (!valid) {
    return { error: 'Not authorized. Sign in to /admin/login again.' }
  }

  // Service-role client creation is intentionally after the cookie check above.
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

function parseStorageBucketPath(
  rawUrl: unknown
): { bucket: string; path: string } | null {
  if (typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  const storageProto = /^storage:\/\/([^/]+)\/(.+)$/.exec(trimmed)
  if (storageProto) {
    return { bucket: storageProto[1], path: storageProto[2] }
  }

  const m = /\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/([^?]+)/.exec(trimmed)
  if (!m) return null
  try {
    return { bucket: m[1], path: decodeURIComponent(m[2]) }
  } catch {
    return null
  }
}

async function listStorageFilesAdmin(
  admin: AdminSupabase,
  bucket: string,
  prefix: string,
  depth = 0
): Promise<string[]> {
  const { data } = await admin.storage.from(bucket).list(prefix, { limit: 1000 })
  const out: string[] = []
  for (const item of data || []) {
    if (item.id === null && depth < 4) {
      out.push(...(await listStorageFilesAdmin(admin, bucket, `${prefix}/${item.name}`, depth + 1)))
    } else if (item.id !== null) {
      out.push(`${prefix}/${item.name}`)
    }
  }
  return out
}

const RECEIPT_SIGNED_TTL_SECONDS = 60 * 60 // 1 hour

async function resolveAdminReceiptUrl(
  admin: AdminSupabase,
  rawUrl: unknown
): Promise<string | null> {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null
  const trimmed = rawUrl.trim()
  const parsed = parseStorageBucketPath(trimmed)
  if (parsed && parsed.bucket === 'payment-proofs') {
    const { data, error } = await admin.storage
      .from('payment-proofs')
      .createSignedUrl(parsed.path, RECEIPT_SIGNED_TTL_SECONDS)
    if (!error && data?.signedUrl) {
      return data.signedUrl
    }
  }
  return trimmed
}

async function signProfileReceipts(
  admin: AdminSupabase,
  row: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const next: Record<string, unknown> = { ...row }
  if (next.receipt_url) {
    next.receipt_url = await resolveAdminReceiptUrl(admin, next.receipt_url)
  }
  if (next.payment_receipt_url) {
    next.payment_receipt_url = await resolveAdminReceiptUrl(admin, next.payment_receipt_url)
  }
  return next
}

export type AdminReviewRecord = {
  id: string
  name: string
  rating: number
  comment: string
  created_at?: string | null
  approved?: boolean | null
  hide_comment?: boolean | null
  profile_id?: string | null
  profile_username?: string | null
}

export type AdminDashboardDataResult =
  | {
      ok: true
      profiles: Record<string, unknown>[]
      cards: AdminCardRecord[]
      reviews: AdminReviewRecord[]
    }
  | { ok: false; error: string }

/**
 * Load all profiles, cards, and reviews for the admin console using the
 * service-role client after verifying `tapvinci_admin_session`.
 * Generates fresh 1-hour signed URLs for private `payment-proofs` receipts.
 */
export async function listAdminDashboardDataAction(): Promise<AdminDashboardDataResult> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin

    let { data: profilesData, error: profErr } = await admin
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
    if (profErr) {
      const retry = await admin.from('profiles').select('*')
      profilesData = retry.data
      profErr = retry.error
    }
    if (profErr) {
      return { ok: false, error: `Could not load profiles: ${profErr.message}` }
    }

    const [cardsRes, reviewsRes] = await Promise.all([
      admin
        .from('cards')
        .select('id, card_code, status, claimed_by, profile_id, claimed_at, is_nfc_programmed, created_at')
        .order('created_at', { ascending: false }),
      admin
        .from('reviews')
        .select('*')
        .order('created_at', { ascending: false }),
    ])

    const rawProfiles = (profilesData || []) as Record<string, unknown>[]
    const profiles = await Promise.all(
      rawProfiles.map((row) => signProfileReceipts(admin, row))
    )

    return {
      ok: true,
      profiles,
      cards: (cardsRes.error ? [] : cardsRes.data || []) as AdminCardRecord[],
      reviews: (reviewsRes.error ? [] : reviewsRes.data || []) as AdminReviewRecord[],
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export async function getSignedReceiptUrlAction(
  rawUrl: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  const resolved = await resolveAdminReceiptUrl(auth.admin, rawUrl)
  if (!resolved) return { ok: false, error: 'Missing receipt URL.' }
  return { ok: true, url: resolved }
}

export async function toggleReviewApprovalAction(
  reviewId: string,
  approved: boolean
): Promise<ActionResult> {
  const id = typeof reviewId === 'string' ? reviewId.trim() : ''
  if (!id) return { ok: false, error: 'Missing review id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const { data, error } = await auth.admin
      .from('reviews')
      .update({ approved })
      .eq('id', id)
      .select('id')

    if (error) return { ok: false, error: error.message }
    if (!data || data.length === 0) return { ok: false, error: 'Review not found.' }
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export async function toggleReviewCommentAction(
  reviewId: string,
  hideComment: boolean
): Promise<ActionResult> {
  const id = typeof reviewId === 'string' ? reviewId.trim() : ''
  if (!id) return { ok: false, error: 'Missing review id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const { data, error } = await auth.admin
      .from('reviews')
      .update({ hide_comment: hideComment })
      .eq('id', id)
      .select('id')

    if (error) {
      if (/hide_comment/i.test(error.message || '')) {
        return {
          ok: false,
          error: 'Run supabase-review-hide-comment.sql in Supabase SQL Editor first to enable Hide Comment.',
        }
      }
      return { ok: false, error: error.message }
    }
    if (!data || data.length === 0) return { ok: false, error: 'Review not found.' }
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export async function deleteReviewAction(reviewId: string): Promise<ActionResult> {
  const id = typeof reviewId === 'string' ? reviewId.trim() : ''
  if (!id) return { ok: false, error: 'Missing review id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const { error } = await auth.admin.from('reviews').delete().eq('id', id)
    if (error) return { ok: false, error: error.message }
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export async function adminCreateReviewAction(input: {
  profileUsername?: string | null
  name: string
  rating: number
  comment: string
  approved?: boolean
}): Promise<{ ok: true; review: AdminReviewRecord } | { ok: false; error: string }> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  const name = String(input?.name || '').trim()
  const rating = Math.floor(Number(input?.rating))
  const comment = String(input?.comment || '').trim()
  const rawUsername = String(input?.profileUsername || '').trim().toLowerCase()
  const approved = input?.approved !== false

  if (name.length < 2 || name.length > 50) {
    return { ok: false, error: 'Reviewer name must be 2-50 characters.' }
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, error: 'Rating must be between 1 and 5.' }
  }
  if (comment.length < 5 || comment.length > 500) {
    return { ok: false, error: 'Comment must be 5-500 characters.' }
  }

  try {
    let profileId: string | null = null
    let profileUsername: string | null = null

    if (rawUsername) {
      const { data: target, error: profErr } = await auth.admin
        .from('profiles')
        .select('id, username')
        .ilike('username', rawUsername)
        .maybeSingle()

      if (profErr) return { ok: false, error: `Could not verify profile: ${profErr.message}` }
      if (!target) return { ok: false, error: `Profile "${rawUsername}" was not found.` }

      profileId = target.id
      profileUsername = String(target.username || rawUsername).toLowerCase()
    }

    const payload: Record<string, unknown> = {
      name,
      rating,
      comment,
      approved,
    }
    if (profileUsername) {
      payload.profile_id = profileId
      payload.profile_username = profileUsername
    }

    const { data, error } = await auth.admin
      .from('reviews')
      .insert(payload)
      .select()
      .single()

    if (error) {
      if (/profile_id|profile_username/i.test(error.message || '')) {
        return {
          ok: false,
          error: 'Run supabase-profile-reviews.sql in Supabase SQL Editor first to add per-profile review columns.',
        }
      }
      return { ok: false, error: `Could not add review: ${error.message}` }
    }

    return { ok: true, review: data as AdminReviewRecord }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export async function uploadAdminImageAction(
  formData: FormData
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const file = formData.get('file')
    const username = String(formData.get('username') || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
    const kind = String(formData.get('kind') || '').trim().toLowerCase()

    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, error: 'Missing image file.' }
    }
    if (!username) {
      return { ok: false, error: 'Missing username.' }
    }
    if (!['hero', 'gallery', 'gcash', 'maya'].includes(kind)) {
      return { ok: false, error: 'Invalid upload kind.' }
    }
    if (file.size > 10 * 1024 * 1024) {
      return { ok: false, error: 'Image is too large (max 10 MB).' }
    }

    const safeName =
      file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40) || 'photo'
    const stamp = Date.now()
    const isQR = kind === 'gcash' || kind === 'maya'
    const path =
      kind === 'hero'
        ? `${username}/avatar/${stamp}-avatar.webp`
        : kind === 'gallery'
          ? `${username}/gallery/${stamp}-${safeName}.webp`
          : `${username}/payment/${kind}-qr.webp`

    const buffer = Buffer.from(await file.arrayBuffer())
    const contentType = file.type || 'image/webp'
    const { error } = await auth.admin.storage.from(QR_BUCKET).upload(path, buffer, {
      cacheControl: '3600',
      upsert: isQR,
      contentType,
    })
    if (error) return { ok: false, error: error.message }

    const publicUrl = auth.admin.storage.from(QR_BUCKET).getPublicUrl(path).data.publicUrl
    return { ok: true, url: isQR ? `${publicUrl}?v=${stamp}` : publicUrl }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upload failed.'
    return { ok: false, error: message }
  }
}

/**
 * Permanently delete a user:
 *   1. release any cards they claimed,
 *   2. remove their stored images/receipts via service-role storage,
 *   3. delete their public profile row,
 *   4. delete the Supabase Auth user.
 */
export async function deleteUserAction(userId: string): Promise<ActionResult & { removedFiles?: number }> {
  const id = typeof userId === 'string' ? userId.trim() : ''
  if (!id) return { ok: false, error: 'Missing user id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin

    const { data: targetProfile } = await admin
      .from('profiles')
      .select('username, hero_image, avatar_url, gcash_qr_url, maya_qr_url, receipt_url, payment_receipt_url, gallery')
      .eq('id', id)
      .maybeSingle()

    // 1. Free the cards first, otherwise the profile -> auth foreign key blocks
    //    the account deletion.
    const { error: cardsError } = await admin
      .from('cards')
      .update({ status: 'shipped', claimed_by: null, profile_id: null })
      .eq('claimed_by', id)

    if (cardsError) {
      return { ok: false, error: `Could not release the user's cards: ${cardsError.message}` }
    }

    // 2. Collect storage files before deleting profile row.
    let removedFiles = 0
    if (targetProfile) {
      const username = String(targetProfile.username || '').trim().toLowerCase()
      const targets: Record<string, Set<string>> = {}
      const add = (bucket: string, path: string) => {
        ;(targets[bucket] ||= new Set()).add(path)
      }
      const urls: unknown[] = [
        targetProfile.hero_image,
        targetProfile.avatar_url,
        targetProfile.gcash_qr_url,
        targetProfile.maya_qr_url,
        targetProfile.receipt_url,
        targetProfile.payment_receipt_url,
      ]
      if (Array.isArray(targetProfile.gallery)) {
        targetProfile.gallery.forEach((g: unknown) =>
          urls.push(typeof g === 'string' ? g : (g as { src?: string })?.src)
        )
      }
      for (const u of urls) {
        const parsed = parseStorageBucketPath(u)
        if (parsed && (!username || parsed.path.startsWith(`${username}/`) || parsed.bucket === 'payment-proofs')) {
          add(parsed.bucket, parsed.path)
        }
      }
      if (username) {
        try {
          ;(await listStorageFilesAdmin(admin, 'profile-images', username)).forEach((p) =>
            add('profile-images', p)
          )
          ;(await listStorageFilesAdmin(admin, 'payment-proofs', username)).forEach((p) =>
            add('payment-proofs', p)
          )
        } catch {}
      }

      for (const [bucket, paths] of Object.entries(targets)) {
        if (paths.size === 0) continue
        const { data: rm } = await admin.storage.from(bucket).remove(Array.from(paths))
        removedFiles += rm?.length || 0
      }
    }

    // 3. Remove the public profile row.
    const { error: profileError } = await admin.from('profiles').delete().eq('id', id)
    if (profileError) {
      return { ok: false, error: `Could not delete the profile: ${profileError.message}` }
    }

    // 4. Remove the auth account permanently.
    const { error: authError } = await admin.auth.admin.deleteUser(id)
    if (authError && !/not found|does not exist/i.test(authError.message)) {
      return { ok: false, error: `Could not delete the auth user: ${authError.message}` }
    }

    return { ok: true, removedFiles }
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
      .in('status', ['shipped', 'unclaimed'])
      .is('profile_id', null)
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
    if (key === 'taps' || key === 'tap_count') {
      const n = Math.floor(Number(value))
      patch[key] = Number.isFinite(n) && n >= 0 ? Math.min(n, 999999) : 0
    } else if (key === 'streak' || key === 'streak_count') {
      const n = Math.floor(Number(value))
      patch[key] = Number.isFinite(n) && n >= 1 ? Math.min(n, 9999) : 1
    } else if (key === 'status_text') {
      const clean = typeof value === 'string' ? value.trim().slice(0, 48) : ''
      patch[key] = clean || null
    } else if (key === 'status_tone') {
      const clean = typeof value === 'string' ? value.trim().toLowerCase() : ''
      patch[key] = ['green', 'gold', 'blue', 'amber'].includes(clean) ? clean : 'green'
    } else if (key === 'custom_links') {
      patch[key] = sanitizeCustomLinksForSave(value)
    } else {
      patch[key] = value
    }
  }
  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'No fields to update.' }
  }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    if ('gallery' in patch) {
      const { data: currentGalleryRow } = await admin
        .from('profiles')
        .select('gallery')
        .eq('id', id)
        .maybeSingle()
      patch.gallery = mergeGalleryWithExistingViews(
        patch.gallery,
        (currentGalleryRow as { gallery?: unknown } | null)?.gallery
      )
    }

    let { data, error } = await admin
      .from('profiles')
      .update(patch)
      .eq('id', id)
      .select()
      .maybeSingle()

    // Retry cleanly if an optional newer column is missing in live Supabase
    if (
      error &&
      /show_verified_badge|show_reviews|show_review_comments|show_exchange_contact|custom_links|status_text|status_tone|show_status|youtube_url|show_youtube|taps|streak|tap_count|streak_count/i.test(
        error.message
      )
    ) {
      const retryPatch: Record<string, unknown> = { ...patch }
      if (/show_verified_badge/i.test(error.message)) delete retryPatch.show_verified_badge
      if (/show_reviews/i.test(error.message)) delete retryPatch.show_reviews
      if (/show_review_comments/i.test(error.message)) delete retryPatch.show_review_comments
      if (/show_exchange_contact/i.test(error.message)) delete retryPatch.show_exchange_contact
      if (/custom_links/i.test(error.message)) delete retryPatch.custom_links
      if (/status_text/i.test(error.message)) delete retryPatch.status_text
      if (/status_tone/i.test(error.message)) delete retryPatch.status_tone
      if (/show_status/i.test(error.message)) delete retryPatch.show_status
      if (/youtube_url/i.test(error.message)) delete retryPatch.youtube_url
      if (/show_youtube/i.test(error.message)) delete retryPatch.show_youtube
      if (/tap_count/i.test(error.message)) delete retryPatch.tap_count
      if (/streak_count/i.test(error.message)) delete retryPatch.streak_count
      if (/\btaps\b/i.test(error.message)) delete retryPatch.taps
      if (/\bstreak\b/i.test(error.message)) delete retryPatch.streak

      if (Object.keys(retryPatch).length > 0) {
        const retried = await admin
          .from('profiles')
          .update(retryPatch)
          .eq('id', id)
          .select()
          .maybeSingle()
        data = retried.data
        error = retried.error
      }
    }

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

    const signed = await signProfileReceipts(admin, data as Record<string, unknown>)
    return { ok: true, profile: signed }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export type ApproveOrderResult =
  | { ok: true; profile: Record<string, unknown>; cardCode: string | null }
  | { ok: false; error: string }

/**
 * Approve a customer's payment in one step: marks payment_status='paid',
 * activates the profile (is_active=true, deactivated_at=null), sets fulfillment
 * to 'completed' (digital) or preserves/initializes 'pending' (card), clears
 * any rejection note, and resolves any linked physical card code for /c/[cardId].
 */
export async function approveOrderAction(profileId: string): Promise<ApproveOrderResult> {
  const id = typeof profileId === 'string' ? profileId.trim() : ''
  if (!id) return { ok: false, error: 'Missing profile id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    const { data: current, error: readErr } = await admin
      .from('profiles')
      .select('id, owner_id, paid_at, plan_tier, package, fulfillment')
      .eq('id', id)
      .maybeSingle()

    if (readErr) return { ok: false, error: readErr.message }
    if (!current) return { ok: false, error: 'Profile not found.' }

    const rawTier = String(current.plan_tier || current.package || '').trim().toLowerCase()
    const isDigital = rawTier === 'digital' || rawTier === 'digital_only'
    const currentFul = String(current.fulfillment || '').trim().toLowerCase()
    const nextFulfillment = isDigital
      ? 'completed'
      : currentFul === 'printing' || currentFul === 'shipped' || currentFul === 'completed'
        ? currentFul
        : 'pending'

    const nowIso = new Date().toISOString()
    const patch: Record<string, unknown> = {
      payment_status: 'paid',
      is_active: true,
      deactivated_at: null,
      paid_at: current.paid_at || nowIso,
      payment_note: null,
      fulfillment: nextFulfillment,
    }
    if (isDigital) {
      patch.fulfilled_at = nowIso
    }

    const { data: updated, error: updErr } = await admin
      .from('profiles')
      .update(patch)
      .eq('id', id)
      .select()
      .maybeSingle()

    if (updErr) return { ok: false, error: `Could not approve order: ${updErr.message}` }
    if (!updated) return { ok: false, error: 'Profile not found.' }

    let cardCode: string | null = null
    try {
      const { data: cardRow } = await admin
        .from('cards')
        .select('card_code')
        .eq('profile_id', id)
        .limit(1)
        .maybeSingle()
      if (cardRow?.card_code) {
        cardCode = String(cardRow.card_code).trim()
      } else if (current.owner_id) {
        const { data: ownerCard } = await admin
          .from('cards')
          .select('card_code')
          .eq('claimed_by', current.owner_id)
          .limit(1)
          .maybeSingle()
        if (ownerCard?.card_code) cardCode = String(ownerCard.card_code).trim()
      }
    } catch {
      cardCode = null
    }

    const signed = await signProfileReceipts(admin, updated as Record<string, unknown>)
    return { ok: true, profile: signed, cardCode }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

/**
 * Reject a customer's payment proof while keeping their profile inactive and
 * recording the rejection reason on payment_note.
 * Uses 'failed' in DB to honor existing profiles_payment_status_check constraints.
 */
export async function rejectOrderAction(
  profileId: string,
  reason?: string
): Promise<UpdateOrderResult> {
  const id = typeof profileId === 'string' ? profileId.trim() : ''
  if (!id) return { ok: false, error: 'Missing profile id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  const cleanReason =
    String(reason || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300) ||
    'Payment proof could not be verified. Please check your reference and resend.'

  try {
    const admin = auth.admin
    const { data, error } = await admin
      .from('profiles')
      .update({
        payment_status: 'failed',
        is_active: false,
        payment_note: cleanReason,
      })
      .eq('id', id)
      .select()
      .maybeSingle()

    if (error) return { ok: false, error: `Could not reject order: ${error.message}` }
    if (!data) return { ok: false, error: 'Profile not found.' }

    const signed = await signProfileReceipts(admin, data as Record<string, unknown>)
    return { ok: true, profile: signed }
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

function isProtectedDemoProfile(row: {
  username?: string | null
  is_demo?: boolean | null
  is_admin?: boolean | null
  role?: string | null
} | null): boolean {
  if (!row) return false
  const uname = String(row.username || '').trim().toLowerCase()
  const role = String(row.role || '').trim().toLowerCase()
  return (
    row.is_demo === true ||
    row.is_admin === true ||
    role === 'admin' ||
    (DEMO_USERNAMES as readonly string[]).includes(uname)
  )
}

/**
 * Reset a `cards` row back to unclaimed/pre-sale state WITHOUT deleting the row,
 * WITHOUT changing `card_code`, and WITHOUT clearing `is_nfc_programmed`.
 * Keeping `status = 'shipped'` preserves activation so tapping `/c/CARD_CODE`
 * immediately displays "Claim your card".
 */
async function resetCardRowToUnclaimed(
  admin: AdminSupabase,
  cardId: string
): Promise<{ error: string | null }> {
  const fullPatch: Record<string, unknown> = {
    status: 'shipped',
    claimed_by: null,
    profile_id: null,
    claimed_at: null,
    owner_id: null,
  }

  let { error } = await admin.from('cards').update(fullPatch).eq('id', cardId)
  if (error && /owner_id|claimed_at|column|schema cache/i.test(error.message || '')) {
    const cleaned = { ...fullPatch }
    if (/owner_id/i.test(error.message || '')) delete cleaned.owner_id
    if (/claimed_at/i.test(error.message || '')) delete cleaned.claimed_at
    const retry = await admin.from('cards').update(cleaned).eq('id', cardId)
    error = retry.error
    if (error && /owner_id|claimed_at|column|schema cache/i.test(error.message || '')) {
      delete cleaned.owner_id
      delete cleaned.claimed_at
      const retryMinimal = await admin.from('cards').update(cleaned).eq('id', cardId)
      error = retryMinimal.error
    }
  }

  return { error: error ? error.message : null }
}

async function clearProfileCardCodeLink(
  admin: AdminSupabase,
  profileId: string | null,
  cardCode: string | null
) {
  if (profileId) {
    const { error } = await admin
      .from('profiles')
      .update({ card_code: null })
      .eq('id', profileId)
    if (error && /card_code/i.test(error.message || '')) return
  }
  if (cardCode) {
    await admin
      .from('profiles')
      .update({ card_code: null })
      .eq('card_code', cardCode)
  }
}

export type UnclaimCardResult =
  | { ok: true; cardCode: string }
  | { ok: false; error: string }

/**
 * Unclaim Only: resets the physical card row back to unclaimed/pre-sale while
 * keeping the same card_code, `/c/CARD_CODE` URL, NFC status, and profile row.
 */
export async function unclaimCardAction(cardId: string): Promise<UnclaimCardResult> {
  const cleanCardId = typeof cardId === 'string' ? cardId.trim() : ''
  if (!cleanCardId) return { ok: false, error: 'Missing card id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    const { data: card, error: cardReadErr } = await admin
      .from('cards')
      .select('id, card_code, profile_id, claimed_by')
      .eq('id', cleanCardId)
      .maybeSingle()

    if (cardReadErr) {
      return { ok: false, error: `Could not read card: ${cardReadErr.message}` }
    }
    if (!card) {
      return { ok: false, error: 'Card not found.' }
    }

    const linkedProfileId = card.profile_id || card.claimed_by || null
    if (linkedProfileId) {
      const { data: linkedProfile } = await admin
        .from('profiles')
        .select('id, username, is_demo, is_admin, role')
        .or(`id.eq.${linkedProfileId},owner_id.eq.${linkedProfileId}`)
        .limit(1)
        .maybeSingle()
      if (isProtectedDemoProfile(linkedProfile)) {
        return { ok: false, error: 'Demo/admin cards (tapvinci, shuashushu) cannot be unclaimed here.' }
      }
    }

    const resetRes = await resetCardRowToUnclaimed(admin, card.id)
    if (resetRes.error) {
      return { ok: false, error: `Could not reset card: ${resetRes.error}` }
    }

    await clearProfileCardCodeLink(admin, linkedProfileId, card.card_code || null).catch(() => {})

    return { ok: true, cardCode: String(card.card_code || '') }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export type UnclaimAndDeleteProfileResult =
  | { ok: true; cardCode: string; deletedUsername: string | null }
  | { ok: false; error: string }

/**
 * Unclaim + Delete Test Profile: releases the card back into Pre-Sale Inventory
 * (keeping card_code + NFC status) AND deletes the linked test profile row.
 * Never deletes demo or admin accounts (`tapvinci`, `shuashushu`, `shua`).
 */
export async function unclaimAndDeleteTestProfileAction(
  cardId: string,
  profileId?: string | null
): Promise<UnclaimAndDeleteProfileResult> {
  const cleanCardId = typeof cardId === 'string' ? cardId.trim() : ''
  if (!cleanCardId) return { ok: false, error: 'Missing card id.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    const { data: card, error: cardReadErr } = await admin
      .from('cards')
      .select('id, card_code, profile_id, claimed_by')
      .eq('id', cleanCardId)
      .maybeSingle()

    if (cardReadErr) {
      return { ok: false, error: `Could not read card: ${cardReadErr.message}` }
    }
    if (!card) {
      return { ok: false, error: 'Card not found.' }
    }

    const candidateProfileId =
      (typeof profileId === 'string' && profileId.trim()) ||
      card.profile_id ||
      card.claimed_by ||
      null

    let deletedUsername: string | null = null
    if (candidateProfileId) {
      const { data: targetProfile, error: profErr } = await admin
        .from('profiles')
        .select('id, username, is_demo, is_admin, role')
        .eq('id', candidateProfileId)
        .maybeSingle()

      if (profErr) {
        return { ok: false, error: `Could not check profile: ${profErr.message}` }
      }
      if (isProtectedDemoProfile(targetProfile)) {
        return {
          ok: false,
          error: 'Demo/admin profiles (tapvinci, shuashushu) cannot be deleted.',
        }
      }
      if (targetProfile) {
        deletedUsername = targetProfile.username || null
      }
    }

    // Release this card (and any other cards tied to the test profile) without deleting card rows.
    const resetRes = await resetCardRowToUnclaimed(admin, card.id)
    if (resetRes.error) {
      return { ok: false, error: `Could not reset card: ${resetRes.error}` }
    }

    if (candidateProfileId) {
      const { data: extraCards } = await admin
        .from('cards')
        .select('id')
        .or(`profile_id.eq.${candidateProfileId},claimed_by.eq.${candidateProfileId}`)
      for (const extra of extraCards || []) {
        if (extra.id !== card.id) {
          await resetCardRowToUnclaimed(admin, extra.id)
        }
      }

      const { error: deleteErr } = await admin
        .from('profiles')
        .delete()
        .eq('id', candidateProfileId)
      if (deleteErr) {
        return {
          ok: false,
          error: `Card unclaimed, but could not delete test profile: ${deleteErr.message}`,
        }
      }
    }

    return {
      ok: true,
      cardCode: String(card.card_code || ''),
      deletedUsername,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export type SavePaymentSettingsResult =
  | { ok: true; config: Record<TapVinciPaymentMethod, PaymentQrEntry> }
  | { ok: false; error: string }

const QR_BUCKET = 'profile-images'
const MAX_QR_BYTES = 5 * 1024 * 1024

/**
 * Upload TapVinci GCash / Maya QR images and/or save account name & number on
 * the brand `tapvinci` row so PaymentModal always reflects live payment details.
 */
export async function saveAdminPaymentSettingsAction(
  formData: FormData
): Promise<SavePaymentSettingsResult> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const admin = auth.admin
    const { data: existingBrand, error: brandErr } = await admin
      .from('profiles')
      .select('id, gcash_qr_url, gcash_name, gcash_number, maya_qr_url, maya_name, maya_number')
      .eq('username', 'tapvinci')
      .maybeSingle()

    if (brandErr) {
      return { ok: false, error: `Could not read tapvinci payment settings: ${brandErr.message}` }
    }
    if (!existingBrand) {
      return { ok: false, error: 'Brand profile "tapvinci" was not found.' }
    }

    const uploadQrFile = async (
      fileEntry: FormDataEntryValue | null,
      method: TapVinciPaymentMethod
    ): Promise<string | null> => {
      if (!(fileEntry instanceof File) || fileEntry.size === 0) return null
      if (fileEntry.size > MAX_QR_BYTES) {
        throw new Error(`${method.toUpperCase()} QR image exceeds 5 MB limit.`)
      }
      const extMatch = /\.([a-z0-9]+)$/i.exec(fileEntry.name || '')
      const rawExt = extMatch?.[1]?.toLowerCase() || ''
      const isValidMime = /^image\/(png|jpe?g|webp)$/i.test(fileEntry.type || '')
      const isValidExt = /^(png|jpe?g|webp)$/.test(rawExt)
      if (!isValidMime && !isValidExt) {
        throw new Error(`${method.toUpperCase()} QR must be PNG, JPG, or WEBP.`)
      }

      const ext = isValidExt
        ? rawExt === 'jpeg'
          ? 'jpg'
          : rawExt
        : fileEntry.type === 'image/png'
          ? 'png'
          : fileEntry.type === 'image/webp'
            ? 'webp'
            : 'jpg'
      const contentType =
        fileEntry.type || (ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg')

      const path = `tapvinci/payment/admin-${method}-qr-${Date.now()}.${ext}`
      const buffer = Buffer.from(await fileEntry.arrayBuffer())
      const { error: uploadErr } = await admin.storage
        .from(QR_BUCKET)
        .upload(path, buffer, { contentType, upsert: true, cacheControl: '3600' })

      if (uploadErr) {
        throw new Error(`Could not upload ${method.toUpperCase()} QR: ${uploadErr.message}`)
      }
      return admin.storage.from(QR_BUCKET).getPublicUrl(path).data.publicUrl
    }

    const uploadedGcashUrl = await uploadQrFile(formData.get('gcash_qr_file'), 'gcash')
    const uploadedMayaUrl = await uploadQrFile(formData.get('maya_qr_file'), 'maya')

    const removeGcashQr = String(formData.get('remove_gcash_qr') || '') === '1'
    const removeMayaQr = String(formData.get('remove_maya_qr') || '') === '1'

    const gcashName = String(formData.get('gcash_name') || '').trim() || null
    const gcashNumber = String(formData.get('gcash_number') || '').trim() || null
    const mayaName = String(formData.get('maya_name') || '').trim() || null
    const mayaNumber = String(formData.get('maya_number') || '').trim() || null

    const gcashQrUrl = uploadedGcashUrl
      ? uploadedGcashUrl
      : removeGcashQr
        ? null
        : (existingBrand.gcash_qr_url as string | null) ?? null
    const mayaQrUrl = uploadedMayaUrl
      ? uploadedMayaUrl
      : removeMayaQr
        ? null
        : (existingBrand.maya_qr_url as string | null) ?? null

    const { error: updateErr } = await admin
      .from('profiles')
      .update({
        gcash_qr_url: gcashQrUrl,
        gcash_name: gcashName,
        gcash_number: gcashNumber,
        maya_qr_url: mayaQrUrl,
        maya_name: mayaName,
        maya_number: mayaNumber,
      })
      .eq('id', existingBrand.id)

    if (updateErr) {
      return { ok: false, error: `Could not save payment settings: ${updateErr.message}` }
    }

    return {
      ok: true,
      config: {
        gcash: {
          ...PAYMENT_QR_CONFIG.gcash,
          qrSrc: gcashQrUrl,
          accountName: gcashName,
          accountNumber: gcashNumber,
        },
        maya: {
          ...PAYMENT_QR_CONFIG.maya,
          qrSrc: mayaQrUrl,
          accountName: mayaName,
          accountNumber: mayaNumber,
        },
      },
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save payment settings.'
    return { ok: false, error: message }
  }
}

export type InboxMessageRecord = {
  id: string
  platform: 'facebook' | 'instagram'
  sender_psid: string
  sender_name: string | null
  message_text: string
  direction: 'in' | 'out'
  created_at: string
  tapvinci_username: string | null
  is_read: boolean
}

export async function getUnreadInboxCountAction(): Promise<{ ok: true; count: number }> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: true, count: 0 }

  try {
    const { count, error } = await auth.admin
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('direction', 'in')
      .eq('is_read', false)

    if (error) return { ok: true, count: 0 }
    return { ok: true, count: typeof count === 'number' ? count : 0 }
  } catch {
    return { ok: true, count: 0 }
  }
}

export async function listInboxMessagesAction(): Promise<
  | { ok: true; messages: InboxMessageRecord[]; tableMissing?: boolean }
  | { ok: false; error: string }
> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const { data, error } = await auth.admin
      .from('messages')
      .select('id, platform, sender_psid, sender_name, message_text, direction, created_at, tapvinci_username, is_read')
      .order('created_at', { ascending: true })
      .limit(1500)

    if (error) {
      if (/relation .*messages.* does not exist|schema cache/i.test(error.message || '')) {
        return { ok: true, messages: [], tableMissing: true }
      }
      return { ok: false, error: error.message }
    }

    return { ok: true, messages: (data || []) as InboxMessageRecord[] }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load inbox.'
    return { ok: false, error: message }
  }
}

export async function markThreadReadAction(senderPsid: string): Promise<ActionResult> {
  const psid = typeof senderPsid === 'string' ? senderPsid.trim() : ''
  if (!psid) return { ok: false, error: 'Missing sender PSID.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    const { error } = await auth.admin
      .from('messages')
      .update({ is_read: true })
      .eq('sender_psid', psid)
      .eq('direction', 'in')
      .eq('is_read', false)

    if (error) return { ok: false, error: error.message }
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export async function linkInboxUsernameAction(
  senderPsid: string,
  rawUsername: string
): Promise<{ ok: true; username: string | null } | { ok: false; error: string }> {
  const psid = typeof senderPsid === 'string' ? senderPsid.trim() : ''
  const clean = String(rawUsername || '').trim().toLowerCase().replace(/^@/, '')
  if (!psid) return { ok: false, error: 'Missing sender PSID.' }

  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  try {
    let resolvedUsername: string | null = null
    if (clean) {
      if (!/^[a-z0-9_-]{2,64}$/.test(clean)) {
        return { ok: false, error: 'Enter a valid TapVinci username.' }
      }
      const { data: prof, error: profErr } = await auth.admin
        .from('profiles')
        .select('username')
        .eq('username', clean)
        .maybeSingle()

      if (profErr) return { ok: false, error: profErr.message }
      if (!prof) return { ok: false, error: `No TapVinci profile found for "@${clean}".` }
      resolvedUsername = String(prof.username).trim().toLowerCase()
    }

    const { error: updErr } = await auth.admin
      .from('messages')
      .update({ tapvinci_username: resolvedUsername })
      .eq('sender_psid', psid)

    if (updErr) return { ok: false, error: updErr.message }
    return { ok: true, username: resolvedUsername }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export type AdminCreateClientProfileInput = {
  name: string
  username: string
  email: string
  title?: string | null
  phone?: string | null
  bio?: string | null
  about?: string | null
  address?: string | null
  mapsLink?: string | null
  website?: string | null
  theme?: string | null
  planTier?: 'digital' | 'card'
  planAmount?: number | null
  paymentStatus?: 'paid' | 'pending' | 'failed'
  cardCode?: string | null
}

export type AdminCreatedProfileSummary = {
  id: string
  username: string
  name: string
  email: string
  cardCode: string | null
}

export type AdminCreateClientProfileResult =
  | {
      ok: true
      created: AdminCreatedProfileSummary
      profile: Record<string, unknown>
      assignedCard: AdminCardRecord | null
      warning?: string
    }
  | { ok: false; error: string }

export type AdminBulkTeamMemberInput = {
  name: string
  username: string
  email: string
  title?: string | null
  phone?: string | null
}

export type AdminBulkCreateTeamInput = {
  members: AdminBulkTeamMemberInput[]
  shared?: {
    bio?: string | null
    about?: string | null
    address?: string | null
    mapsLink?: string | null
    website?: string | null
    theme?: string | null
    planTier?: 'digital' | 'card'
    planAmount?: number | null
    paymentStatus?: 'paid' | 'pending' | 'failed'
    autoAssignCards?: boolean
  }
}

export type AdminBulkSkippedRow = {
  rowNumber: number
  name: string
  username: string
  email: string
  reason: string
}

export type AdminBulkCreateTeamResult =
  | {
      ok: true
      created: AdminCreatedProfileSummary[]
      skipped: AdminBulkSkippedRow[]
      profiles: Record<string, unknown>[]
      assignedCards: AdminCardRecord[]
    }
  | { ok: false; error: string }

const ADMIN_USERNAME_REGEX = /^[a-z0-9_-]{2,40}$/
const ADMIN_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const OPTIONAL_PROFILE_INSERT_COLUMNS = new Set([
  'bio',
  'about',
  'title',
  'phone',
  'address',
  'mapsLink',
  'socials',
  'theme',
  'accent_color',
  'package',
  'plan_tier',
  'plan_amount',
  'payment_method',
  'paid_at',
  'fulfillment',
  'deactivated_at',
  'taps',
  'streak',
  'tap_count',
  'streak_count',
  'views',
  'role',
  'is_admin',
  'is_demo',
])

function extractMissingProfileColumn(message: string): string | null {
  const m1 = /column\s+(?:profiles\.)?["']?([a-zA-Z0-9_]+)["']?\s+does not exist/i.exec(message)
  if (m1?.[1]) return m1[1]
  const m2 = /Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i.exec(message)
  if (m2?.[1]) return m2[1]
  return null
}

function normalizeOptionalHttpUrl(raw: unknown): string | null {
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  if (!trimmed) return null
  const candidate =
    /^https?:\/\//i.test(trimmed) || !trimmed.includes('.') ? trimmed : `https://${trimmed}`
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
  } catch {}
  return null
}

function sanitizeSharedOrderOptions(
  raw?: {
    bio?: string | null
    about?: string | null
    address?: string | null
    mapsLink?: string | null
    website?: string | null
    theme?: string | null
    planTier?: 'digital' | 'card'
    planAmount?: number | null
    paymentStatus?: 'paid' | 'pending' | 'failed'
  }
) {
  const themeIdRaw = String(raw?.theme || 'gold').trim().toLowerCase()
  const matchedTheme = THEMES.find((t) => t.id === themeIdRaw) || THEMES[0]

  const planTier: 'digital' | 'card' = raw?.planTier === 'digital' ? 'digital' : 'card'
  const defaultAmount = planTier === 'digital' ? 399 : 799
  const parsedAmount =
    raw?.planAmount !== null && raw?.planAmount !== undefined && String(raw.planAmount).trim() !== ''
      ? Number(raw.planAmount)
      : NaN
  const planAmount =
    Number.isFinite(parsedAmount) && parsedAmount >= 0 && parsedAmount <= 100000
      ? Math.round(parsedAmount)
      : defaultAmount

  const rawPay = String(raw?.paymentStatus || 'paid').trim().toLowerCase()
  const paymentStatus: 'paid' | 'pending' | 'failed' =
    rawPay === 'pending' || rawPay === 'failed' ? rawPay : 'paid'

  const cleanWebsite = normalizeOptionalHttpUrl(raw?.website)
  const cleanMapsLink = normalizeOptionalHttpUrl(raw?.mapsLink)

  return {
    themeId: matchedTheme.id,
    accentColor: matchedTheme.hex,
    planTier,
    planAmount,
    paymentStatus,
    bio: typeof raw?.bio === 'string' ? raw.bio.trim().slice(0, 300) || null : null,
    about: typeof raw?.about === 'string' ? raw.about.trim().slice(0, 2000) || null : null,
    address: typeof raw?.address === 'string' ? raw.address.trim().slice(0, 250) || null : null,
    mapsLink: cleanMapsLink,
    website: cleanWebsite,
  }
}

async function isUsernameTakenOrReserved(
  admin: AdminSupabase,
  username: string
): Promise<string | null> {
  if (!ADMIN_USERNAME_REGEX.test(username)) {
    return 'Username must be 2–40 chars (lowercase letters, numbers, hyphens, underscores).'
  }
  if (RESERVED_USERNAMES.has(username) || (DEMO_USERNAMES as readonly string[]).includes(username)) {
    return `Username "@${username}" is reserved.`
  }
  const { data: existing, error } = await admin
    .from('profiles')
    .select('id')
    .ilike('username', username.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_'))
    .limit(1)
    .maybeSingle()

  if (error) return `Could not verify username: ${error.message}`
  if (existing) return `Username "@${username}" already exists.`
  return null
}

async function claimCardForPreCreatedProfile(
  admin: AdminSupabase,
  cardCode: string,
  profileId: string,
  nowIso: string
): Promise<{ card: AdminCardRecord | null; error: string | null }> {
  const cleanCode = cardCode.trim().toUpperCase()
  if (!cleanCode) return { card: null, error: null }

  const cardPatch: Record<string, unknown> = {
    status: 'claimed',
    profile_id: profileId,
    claimed_at: nowIso,
  }

  let { data, error } = await admin
    .from('cards')
    .update(cardPatch)
    .eq('card_code', cleanCode)
    .in('status', ['shipped', 'unclaimed'])
    .is('profile_id', null)
    .is('claimed_by', null)
    .select('id, card_code, status, claimed_by, profile_id, claimed_at, is_nfc_programmed, created_at')
    .maybeSingle()

  if (error && /claimed_at|column|schema cache/i.test(error.message || '')) {
    const { claimed_at: _omitClaimedAt, ...withoutClaimedAt } = cardPatch
    const retry = await admin
      .from('cards')
      .update(withoutClaimedAt)
      .eq('card_code', cleanCode)
      .in('status', ['shipped', 'unclaimed'])
      .is('profile_id', null)
      .is('claimed_by', null)
      .select('id, card_code, status, claimed_by, profile_id, claimed_at, is_nfc_programmed, created_at')
      .maybeSingle()
    data = retry.data
    error = retry.error
  }

  if (error) {
    return { card: null, error: error.message }
  }
  if (!data) {
    return { card: null, error: `Card "${cleanCode}" is no longer unclaimed.` }
  }
  return { card: data as AdminCardRecord, error: null }
}

async function insertAdminPreCreatedProfile(
  admin: AdminSupabase,
  params: {
    name: string
    username: string
    email: string
    title?: string | null
    phone?: string | null
    shared: ReturnType<typeof sanitizeSharedOrderOptions>
  }
): Promise<{ profile: Record<string, unknown> | null; error: string | null }> {
  const nowIso = new Date().toISOString()
  const isPaid = params.shared.paymentStatus === 'paid'

  const payload: Record<string, unknown> = {
    owner_id: null,
    name: params.name,
    username: params.username,
    email: params.email,
    title: params.title || null,
    phone: params.phone || null,
    bio: params.shared.bio,
    about: params.shared.about,
    address: params.shared.address,
    mapsLink: params.shared.mapsLink,
    socials: params.shared.website ? { website: params.shared.website } : {},
    theme: params.shared.themeId,
    accent_color: params.shared.accentColor,
    package: params.shared.planTier,
    plan_tier: params.shared.planTier,
    plan_amount: params.shared.planAmount,
    payment_status: params.shared.paymentStatus,
    paid_at: isPaid ? nowIso : null,
    is_active: isPaid,
    deactivated_at: null,
    fulfillment: isPaid ? (params.shared.planTier === 'card' ? 'pending' : 'completed') : 'pending',
    role: 'professional',
    is_admin: false,
    is_demo: false,
    taps: 0,
    streak: 1,
    tap_count: 0,
    streak_count: 1,
    views: 0,
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { data, error } = await admin.from('profiles').insert(payload).select('*').maybeSingle()
    if (!error && data) {
      return { profile: data as Record<string, unknown>, error: null }
    }
    if (!error) {
      return { profile: null, error: 'Profile insert returned empty result.' }
    }

    if (error.code === '23505') {
      return { profile: null, error: `Username "@${params.username}" already exists.` }
    }

    // Handle schemas where profiles.id has no default gen_random_uuid().
    if (error.code === '23502' && /\bid\b/i.test(error.message || '') && !('id' in payload)) {
      payload.id = randomUUID()
      continue
    }

    const missingCol = extractMissingProfileColumn(error.message || '')
    if (missingCol && OPTIONAL_PROFILE_INSERT_COLUMNS.has(missingCol) && missingCol in payload) {
      delete payload[missingCol]
      continue
    }

    return { profile: null, error: error.message }
  }

  return { profile: null, error: 'Could not insert profile after schema retries.' }
}

export async function adminCreateClientProfileAction(
  input: AdminCreateClientProfileInput
): Promise<AdminCreateClientProfileResult> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  const name = String(input?.name || '').trim().slice(0, 80)
  const username = String(input?.username || '').trim().toLowerCase().replace(/^@/, '')
  const email = String(input?.email || '').trim().toLowerCase()
  const title = typeof input?.title === 'string' ? input.title.trim().slice(0, 120) || null : null
  const phone = typeof input?.phone === 'string' ? input.phone.trim().slice(0, 40) || null : null
  const cardCode = typeof input?.cardCode === 'string' ? input.cardCode.trim().toUpperCase() : ''

  if (!name) return { ok: false, error: 'Client name is required.' }
  if (!ADMIN_EMAIL_REGEX.test(email)) {
    return { ok: false, error: 'Enter a valid client email address (for auto-claim on Google Sign-In).' }
  }

  try {
    const admin = auth.admin
    const usernameError = await isUsernameTakenOrReserved(admin, username)
    if (usernameError) return { ok: false, error: usernameError }

    if (cardCode) {
      const { data: cardRow, error: cardCheckErr } = await admin
        .from('cards')
        .select('id, card_code')
        .eq('card_code', cardCode)
        .in('status', ['shipped', 'unclaimed'])
        .is('profile_id', null)
        .is('claimed_by', null)
        .maybeSingle()

      if (cardCheckErr) {
        return { ok: false, error: `Could not verify card "${cardCode}": ${cardCheckErr.message}` }
      }
      if (!cardRow) {
        return { ok: false, error: `Card "${cardCode}" is not available or already assigned.` }
      }
    }

    const shared = sanitizeSharedOrderOptions(input)
    const inserted = await insertAdminPreCreatedProfile(admin, {
      name,
      username,
      email,
      title,
      phone,
      shared,
    })

    if (!inserted.profile) {
      return { ok: false, error: inserted.error || 'Could not create profile.' }
    }

    const profileId = String(inserted.profile.id || '')
    let assignedCard: AdminCardRecord | null = null
    let warning: string | undefined

    if (cardCode && profileId) {
      const claimed = await claimCardForPreCreatedProfile(
        admin,
        cardCode,
        profileId,
        new Date().toISOString()
      )
      if (claimed.card) {
        assignedCard = claimed.card
      } else if (claimed.error) {
        warning = `Profile created, but card assignment skipped: ${claimed.error}`
      }
    }

    return {
      ok: true,
      created: {
        id: profileId,
        username,
        name,
        email,
        cardCode: assignedCard?.card_code ?? null,
      },
      profile: inserted.profile,
      assignedCard,
      warning,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}

export async function adminBulkCreateTeamProfilesAction(
  input: AdminBulkCreateTeamInput
): Promise<AdminBulkCreateTeamResult> {
  const auth = await requireAdmin()
  if ('error' in auth) return { ok: false, error: auth.error }

  const rawMembers = Array.isArray(input?.members) ? input.members : []
  if (rawMembers.length === 0) {
    return { ok: false, error: 'Add at least one team member to create profiles.' }
  }
  if (rawMembers.length > 150) {
    return { ok: false, error: 'Maximum 150 profiles per batch.' }
  }

  try {
    const admin = auth.admin
    const shared = sanitizeSharedOrderOptions(input?.shared)
    const autoAssignCards = Boolean(input?.shared?.autoAssignCards)

    const availableCardQueue: UnclaimedCard[] = []
    if (autoAssignCards) {
      const { data: unclaimedRows } = await admin
        .from('cards')
        .select('id, card_code, created_at, is_nfc_programmed')
        .in('status', ['shipped', 'unclaimed'])
        .is('profile_id', null)
        .is('claimed_by', null)
        .order('created_at', { ascending: true })
        .limit(rawMembers.length)

      if (unclaimedRows) {
        availableCardQueue.push(...(unclaimedRows as UnclaimedCard[]))
      }
    }

    const created: AdminCreatedProfileSummary[] = []
    const skipped: AdminBulkSkippedRow[] = []
    const profiles: Record<string, unknown>[] = []
    const assignedCards: AdminCardRecord[] = []
    const batchUsernames = new Set<string>()

    for (let i = 0; i < rawMembers.length; i += 1) {
      const row = rawMembers[i]
      const rowNumber = i + 1
      const name = String(row?.name || '').trim().slice(0, 80)
      const username = String(row?.username || '').trim().toLowerCase().replace(/^@/, '')
      const email = String(row?.email || '').trim().toLowerCase()
      const title = typeof row?.title === 'string' ? row.title.trim().slice(0, 120) || null : null
      const phone = typeof row?.phone === 'string' ? row.phone.trim().slice(0, 40) || null : null

      if (!name) {
        skipped.push({ rowNumber, name: '', username, email, reason: 'Missing name' })
        continue
      }
      if (!ADMIN_EMAIL_REGEX.test(email)) {
        skipped.push({ rowNumber, name, username, email, reason: 'Invalid email format' })
        continue
      }
      if (batchUsernames.has(username)) {
        skipped.push({
          rowNumber,
          name,
          username,
          email,
          reason: `Duplicate username "@${username}" in batch`,
        })
        continue
      }

      const usernameError = await isUsernameTakenOrReserved(admin, username)
      if (usernameError) {
        skipped.push({ rowNumber, name, username, email, reason: usernameError })
        continue
      }

      batchUsernames.add(username)
      const inserted = await insertAdminPreCreatedProfile(admin, {
        name,
        username,
        email,
        title,
        phone,
        shared,
      })

      if (!inserted.profile) {
        skipped.push({
          rowNumber,
          name,
          username,
          email,
          reason: inserted.error || 'Insert failed',
        })
        continue
      }

      const profileId = String(inserted.profile.id || '')
      profiles.push(inserted.profile)

      let claimedCardCode: string | null = null
      while (autoAssignCards && availableCardQueue.length > 0 && !claimedCardCode) {
        const nextCard = availableCardQueue.shift()
        if (!nextCard?.card_code) continue
        const claimed = await claimCardForPreCreatedProfile(
          admin,
          nextCard.card_code,
          profileId,
          new Date().toISOString()
        )
        if (claimed.card) {
          claimedCardCode = claimed.card.card_code
          assignedCards.push(claimed.card)
        }
      }

      created.push({
        id: profileId,
        username,
        name,
        email,
        cardCode: claimedCardCode,
      })
    }

    return { ok: true, created, skipped, profiles, assignedCards }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return { ok: false, error: message }
  }
}
