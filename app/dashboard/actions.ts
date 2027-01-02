'use server'

import { createHash, timingSafeEqual } from 'crypto'
import { createClient } from '@/lib/supabase-server'
import { isDemoProfile } from '@/lib/admin-helpers'
import { findLinkedPhysicalCard } from '@/lib/claim-card'
import { pickPrimaryOwnedProfile } from '@/lib/profile-ownership'
import { sendAdminProfileNotification } from '@/lib/admin-notifications'
import { mergeGalleryWithExistingViews, normalizeGalleryItems } from '@/lib/gallery-utils'
import { RESERVED_USERNAMES } from '@/lib/reserved-usernames'
import { normalizeLeadStatus, sanitizeCustomLinksForSave } from '@/lib/custom-links'
import type { ContactLead, LeadStatus } from '@/lib/types'

export type SupabaseErrorInfo = {
  code?: string | null
  message: string
  details?: string | null
  hint?: string | null
}

const VALID_STATUS_TONES = new Set(['green', 'gold', 'blue', 'amber'])

function sanitizeStatusFields(payload: Record<string, any>) {
  if ('status_text' in payload) {
    const clean = typeof payload.status_text === 'string' ? payload.status_text.trim().slice(0, 48) : ''
    payload.status_text = clean || null
  }
  if ('status_tone' in payload) {
    const tone = typeof payload.status_tone === 'string' ? payload.status_tone.trim().toLowerCase() : ''
    payload.status_tone = VALID_STATUS_TONES.has(tone) ? tone : 'green'
  }
  if ('show_status' in payload) {
    payload.show_status = payload.show_status !== false
  }
  if ('custom_links' in payload) {
    payload.custom_links = sanitizeCustomLinksForSave(payload.custom_links)
  }
}

function stripMissingOptionalColumns(
  payload: Record<string, any>,
  errorMessage: string
): Record<string, any> | null {
  const withoutCols = { ...payload }
  let removed = false

  if (/custom_links/i.test(errorMessage)) {
    delete withoutCols.custom_links
    removed = true
  }
  if (/show_exchange_contact/i.test(errorMessage)) {
    delete withoutCols.show_exchange_contact
    removed = true
  }
  if (/status_text|status_tone|show_status/i.test(errorMessage)) {
    delete withoutCols.status_text
    delete withoutCols.status_tone
    delete withoutCols.show_status
    removed = true
  }
  if (
    /show_verified_badge|youtube_url|show_youtube/i.test(errorMessage) &&
    !String(payload.youtube_url || '').trim()
  ) {
    delete withoutCols.show_verified_badge
    delete withoutCols.youtube_url
    delete withoutCols.show_youtube
    removed = true
  }

  return removed ? withoutCols : null
}

const PROTECTED_KEYS = [
  'id',
  'created_at',
  'updated_at',
  'views',
  'receipt_url',
  'payment_status',
  'payment_reference',
  'payment_receipt_url',
  'payment_submitted_at',
  'payment_note',
  'is_active',
  'is_admin',
  'is_demo',
  'paid_at',
  'fulfillment',
  'fulfilled_at',
  'courier',
  'tracking_number',
  'card_code',
  'delivery_name',
  'delivery_phone',
  'delivery_address',
  'delivery_courier',
  'delivery_note',
  'deactivated_at',
  'package',
  'plan_tier',
  'plan_amount',
  'payment_method',
  'owner_id',
  'claimed_by',
  'role',
  'tier',
  'taps',
  'streak',
  'tap_count',
  'streak_count',
  'last_tap_date',
  'show_reviews',
  'show_review_comments',
] as const

function toErrorInfo(error: {
  code?: string | null
  message?: string | null
  details?: string | null
  hint?: string | null
}): SupabaseErrorInfo {
  return {
    code: error.code ?? null,
    message: error.message || 'Database error',
    details: error.details ?? null,
    hint: error.hint ?? null,
  }
}

export type SaveDashboardProfileResult =
  | {
      ok: true
      profile: Record<string, any>
      hasPhysicalCard: boolean
      linkedCardCode: string | null
      isDemoOrAdmin: boolean
      isPaid: boolean
      isPending: boolean
    }
  | {
      ok: false
      authMissing: boolean
      error: string
      errorDetails: SupabaseErrorInfo
    }

export async function saveDashboardProfileAction(input: {
  profile: Record<string, any>
  targetProfileId?: string | null
  initialPlanTier: 'digital' | 'card'
  claimedCardCode?: string | null
}): Promise<SaveDashboardProfileResult> {
  const supabase = createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    const message = userError?.message || 'Auth session missing. Please sign in again.'
    return {
      ok: false,
      authMissing: true,
      error: message,
      errorDetails: {
        code: (userError as { code?: string } | null)?.code ?? 'AUTH_MISSING',
        message,
      },
    }
  }

  const fixedUsername = String(input.profile?.username || '').trim().toLowerCase()
  const fixedName = String(input.profile?.name || '').trim()

  if (!fixedUsername || !fixedName) {
    const message = 'Username and Name are required.'
    return {
      ok: false,
      authMissing: false,
      error: message,
      errorDetails: { code: 'VALIDATION', message },
    }
  }
  if (!/^[a-z0-9_-]+$/.test(fixedUsername)) {
    const message = 'Username can only use letters, numbers, hyphens, and underscores.'
    return {
      ok: false,
      authMissing: false,
      error: message,
      errorDetails: { code: 'VALIDATION', message },
    }
  }
  if (RESERVED_USERNAMES.has(fixedUsername)) {
    const message = 'This username is reserved. Please choose another link.'
    return {
      ok: false,
      authMissing: false,
      error: message,
      errorDetails: { code: 'VALIDATION', message },
    }
  }

  const rest: Record<string, any> = { ...(input.profile || {}) }
  for (const key of PROTECTED_KEYS) {
    delete rest[key]
  }

  // Resolve target row safely through the cookie-authenticated client.
  let existingRow: Record<string, any> | null = null
  const requestedId = typeof input.targetProfileId === 'string' ? input.targetProfileId.trim() : ''

  if (requestedId) {
    const { data: candidate } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', requestedId)
      .maybeSingle()

    if (candidate) {
      if (candidate.id === user.id || candidate.owner_id === user.id) {
        existingRow = candidate as Record<string, any>
      } else {
        // Allow admins editing another profile via ?edit= when signed in as admin.
        const { data: myAdminRows } = await supabase
          .from('profiles')
          .select('id, is_admin, role')
          .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
          .limit(20)
        const isAdminUser = (myAdminRows || []).some(
          (row) => row?.is_admin === true || String(row?.role || '').toLowerCase() === 'admin'
        )
        if (isAdminUser) {
          existingRow = candidate as Record<string, any>
        }
      }
    }
  }

  if (!existingRow) {
    const { data: ownedRows } = await supabase
      .from('profiles')
      .select('*')
      .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
      .order('created_at', { ascending: true })
      .limit(20)
    existingRow = pickPrimaryOwnedProfile(
      (ownedRows as Record<string, any>[] | null) || null,
      user.id
    )
  }

  const targetProfileId = existingRow ? String(existingRow.id) : ''

  const authorativeSource = existingRow || input.profile || {}
  const isAdminAccount =
    authorativeSource.is_admin === true ||
    String(authorativeSource.role || '').trim().toLowerCase() === 'admin'
  const isDemoOrAdmin = isDemoProfile(authorativeSource as any) || isAdminAccount

  const candidateCardCode =
    String(
      existingRow?.card_code || input.profile?.card_code || input.claimedCardCode || ''
    ).trim() || null
  const cardCheck = await findLinkedPhysicalCard({
    supabase,
    userId: user.id,
    profileId: targetProfileId || null,
    cardCode: candidateCardCode,
  })
  const linkedCardCode: string | null = cardCheck.cardCode || candidateCardCode
  const profileHasCard = Boolean(cardCheck.hasCard || candidateCardCode)

  const rawPayStatus = String(
    existingRow?.payment_status ?? input.profile?.payment_status ?? ''
  )
    .trim()
    .toLowerCase()
  const isPaid = profileHasCard || rawPayStatus === 'paid'
  const isPending = !isDemoOrAdmin && !profileHasCard && rawPayStatus === 'pending'

  const nowIso = new Date().toISOString()

  try {
    let savedData: Record<string, any> | null = null

    if (targetProfileId) {
      const updatePayload: Record<string, any> = {
        ...rest,
        owner_id: existingRow?.owner_id || user.id,
        username: fixedUsername,
      }
      sanitizeStatusFields(updatePayload)
      if ('gallery' in rest) {
        updatePayload.gallery = mergeGalleryWithExistingViews(rest.gallery, existingRow?.gallery)
      }
      if (profileHasCard) {
        updatePayload.payment_status = 'paid'
        updatePayload.is_active = true
        updatePayload.payment_note = null
        updatePayload.paid_at = existingRow?.paid_at || nowIso
      }

      let { data, error } = await supabase
        .from('profiles')
        .update(updatePayload)
        .eq('id', targetProfileId)
        .select('*')
        .single()

      if (error && profileHasCard && /payment_note/i.test(error.message || '')) {
        const { payment_note: _omitNote, ...withoutNote } = updatePayload
        const retry = await supabase
          .from('profiles')
          .update(withoutNote)
          .eq('id', targetProfileId)
          .select('*')
          .single()
        data = retry.data
        error = retry.error
      }

      if (error) {
        const fallbackUpdate = stripMissingOptionalColumns(updatePayload, error.message || '')
        if (fallbackUpdate) {
          const retryCols = await supabase
            .from('profiles')
            .update(fallbackUpdate)
            .eq('id', targetProfileId)
            .select('*')
            .single()
          data = retryCols.data
          error = retryCols.error
        } else if (/show_verified_badge|youtube_url|show_youtube/i.test(error.message || '')) {
          return {
            ok: false,
            authMissing: false,
            error:
              'Run supabase-verified-youtube.sql in Supabase SQL Editor first to save Verified Badge / YouTube song fields.',
            errorDetails: toErrorInfo(error),
          }
        }
      }

      if (error) {
        console.error('[saveDashboardProfileAction] UPDATE failed:', error)
        return {
          ok: false,
          authMissing: false,
          error: error.message || 'Could not save profile.',
          errorDetails: toErrorInfo(error),
        }
      }
      savedData = data as Record<string, any>
    } else {
      const insertPayload: Record<string, any> = {
        ...rest,
        id: user.id,
        owner_id: user.id,
        username: fixedUsername,
        role: 'professional',
        is_active: isDemoOrAdmin || profileHasCard,
        payment_status: isDemoOrAdmin || profileHasCard ? 'paid' : 'unpaid',
        package: profileHasCard ? 'card' : input.initialPlanTier,
        plan_tier: profileHasCard ? 'card' : input.initialPlanTier,
        fulfillment: profileHasCard ? 'completed' : 'pending',
      }
      sanitizeStatusFields(insertPayload)
      if ('gallery' in rest) {
        insertPayload.gallery = normalizeGalleryItems(rest.gallery)
      }
      if (profileHasCard) {
        insertPayload.paid_at = nowIso
      }

      let { data, error } = await supabase
        .from('profiles')
        .insert(insertPayload)
        .select('*')
        .single()

      if (error) {
        const fallbackInsert = stripMissingOptionalColumns(insertPayload, error.message || '')
        if (fallbackInsert) {
          const retryCols = await supabase
            .from('profiles')
            .insert(fallbackInsert)
            .select('*')
            .single()
          data = retryCols.data
          error = retryCols.error
        } else if (/show_verified_badge|youtube_url|show_youtube/i.test(error.message || '')) {
          return {
            ok: false,
            authMissing: false,
            error:
              'Run supabase-verified-youtube.sql in Supabase SQL Editor first to save Verified Badge / YouTube song fields.',
            errorDetails: toErrorInfo(error),
          }
        }
      }

      if (error) {
        console.error('[saveDashboardProfileAction] INSERT failed:', error)
        return {
          ok: false,
          authMissing: false,
          error: error.message || 'Could not save profile.',
          errorDetails: toErrorInfo(error),
        }
      }
      savedData = data as Record<string, any>
    }

    if (!savedData) {
      return {
        ok: false,
        authMissing: false,
        error: 'The database did not return the saved profile.',
        errorDetails: { code: 'EMPTY_RESULT', message: 'The database did not return the saved profile.' },
      }
    }

    return {
      ok: true,
      profile: savedData,
      hasPhysicalCard: profileHasCard,
      linkedCardCode,
      isDemoOrAdmin,
      isPaid,
      isPending,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save profile.'
    console.error('[saveDashboardProfileAction] unexpected error:', error)
    return {
      ok: false,
      authMissing: false,
      error: message,
      errorDetails: { code: 'UNEXPECTED', message },
    }
  }
}

export type SubmitDashboardPaymentResult =
  | { ok: true; profile: Record<string, any> }
  | {
      ok: false
      authMissing: boolean
      error: string
      errorDetails: SupabaseErrorInfo
    }

export async function submitDashboardPaymentAction(input: {
  profileId?: string | null
  username: string
  planTier: 'digital' | 'card'
  planAmount: 399 | 799
  paymentMethod: 'gcash' | 'maya'
  paymentReference: string
  receiptUrl: string | null
  delivery: {
    name: string
    phone: string
    address: string
    courier: string
    note: string
  } | null
  demoCode?: string
}): Promise<SubmitDashboardPaymentResult> {
  const supabase = createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    const message = userError?.message || 'Auth session missing. Please sign in again.'
    return {
      ok: false,
      authMissing: true,
      error: message,
      errorDetails: {
        code: (userError as { code?: string } | null)?.code ?? 'AUTH_MISSING',
        message,
      },
    }
  }

  const fixedUsername = String(input.username || '').trim().toLowerCase()
  const cleanDemo = String(input.demoCode || '').trim()
  const expectedDemo = String(process.env.DEMO_SECRET_CODE || '').trim()
  const isDemoAccount =
    cleanDemo !== '' &&
    expectedDemo !== '' &&
    timingSafeEqual(
      createHash('sha256').update(cleanDemo).digest(),
      createHash('sha256').update(expectedDemo).digest()
    )

  const paymentPatch: Record<string, any> = {
    username: fixedUsername,
    role: 'professional',
    package: input.planTier,
    plan_tier: input.planTier,
    plan_amount: input.planAmount,
    payment_method: input.paymentMethod,
    payment_reference: input.paymentReference,
    payment_submitted_at: new Date().toISOString(),
    payment_status: 'pending',
    payment_note: null,
    deactivated_at: null,
    is_active: false,
    is_demo: isDemoAccount,
    fulfillment: 'pending',
  }

  if (input.planTier === 'card' && input.delivery) {
    paymentPatch.delivery_name = input.delivery.name
    paymentPatch.delivery_phone = input.delivery.phone
    paymentPatch.delivery_address = input.delivery.address
    paymentPatch.delivery_courier = input.delivery.courier
    paymentPatch.delivery_note = input.delivery.note || null
  }
  if (input.receiptUrl) {
    paymentPatch.payment_receipt_url = input.receiptUrl
    paymentPatch.receipt_url = input.receiptUrl
  }

  let targetId = typeof input.profileId === 'string' ? input.profileId.trim() : ''
  let existingRow: Record<string, any> | null = null
  if (targetId) {
    const { data: row } = await supabase
      .from('profiles')
      .select('id, card_code, paid_at')
      .eq('id', targetId)
      .maybeSingle()
    existingRow = row as Record<string, any> | null
  } else {
    const { data: ownedRows } = await supabase
      .from('profiles')
      .select('id, username, is_admin, card_code, paid_at')
      .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
      .order('created_at', { ascending: true })
      .limit(20)
    existingRow = pickPrimaryOwnedProfile(
      (ownedRows as Record<string, any>[] | null) || null,
      user.id
    )
    targetId = String(existingRow?.id || user.id)
  }

  const cardCheck = await findLinkedPhysicalCard({
    supabase,
    userId: user.id,
    profileId: targetId || null,
    cardCode: String(existingRow?.card_code || '').trim() || null,
  })

  if (cardCheck.hasCard) {
    const nowIso = new Date().toISOString()
    paymentPatch.package = 'card'
    paymentPatch.plan_tier = 'card'
    paymentPatch.payment_status = 'paid'
    paymentPatch.is_active = true
    paymentPatch.paid_at = existingRow?.paid_at || nowIso
    paymentPatch.fulfillment = 'completed'
    delete paymentPatch.delivery_name
    delete paymentPatch.delivery_phone
    delete paymentPatch.delivery_address
    delete paymentPatch.delivery_courier
    delete paymentPatch.delivery_note
  }

  const runSave = async (payload: Record<string, any>) => {
    if (targetId) {
      const { data, error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', targetId)
        .select('*')
        .maybeSingle()
      if (!error && data) return { data, error: null }
      if (error && !/plan_amount/i.test(error.message)) return { data: null, error }
    }
    return supabase
      .from('profiles')
      .upsert(
        { ...payload, id: targetId || user.id, owner_id: user.id },
        { onConflict: 'username' }
      )
      .select('*')
      .single()
  }

  let { data: saved, error: dbError } = await runSave(paymentPatch)
  if (dbError && /plan_amount/i.test(dbError.message || '')) {
    const { plan_amount: _omit, ...withoutAmount } = paymentPatch
    const retry = await runSave(withoutAmount)
    saved = retry.data
    dbError = retry.error
  }

  if (dbError || !saved) {
    if (dbError) {
      console.error('[submitDashboardPaymentAction] failed:', dbError)
    }
    const friendlyMessage =
      dbError && /delivery_(name|phone|address|courier|note)/i.test(dbError.message || '')
        ? 'Run supabase-payment-verification.sql in Supabase SQL Editor first to save delivery details.'
        : dbError?.message || 'Database save failed. Please try again.'

    return {
      ok: false,
      authMissing: false,
      error: friendlyMessage,
      errorDetails: dbError
        ? toErrorInfo(dbError)
        : { code: 'EMPTY_RESULT', message: friendlyMessage },
    }
  }

  void sendAdminProfileNotification({
    username: fixedUsername,
    type: paymentPatch.payment_status === 'pending' ? 'payment' : 'updated',
  }).catch(() => {})

  return { ok: true, profile: saved as Record<string, any> }
}

/**
 * Combined server action for the guest /create -> Google login -> submit flow.
 * Saves the full profile + chosen plan + conditional 799 delivery details +
 * payment proof together in one cookie-authenticated query (`id = auth.uid()`,
 * `owner_id = auth.uid()`), honoring RLS without using the service role key.
 */
export async function submitCompleteProfileOrderAction(input: {
  profile: Record<string, any>
  planTier: 'digital' | 'card'
  planAmount: 399 | 799
  paymentMethod: 'gcash' | 'maya'
  paymentReference: string
  receiptUrl: string | null
  delivery: {
    name: string
    phone: string
    address: string
    courier: string
    note: string
  } | null
}): Promise<SubmitDashboardPaymentResult> {
  const supabase = createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    const message = userError?.message || 'Auth session missing. Please sign in again.'
    return {
      ok: false,
      authMissing: true,
      error: message,
      errorDetails: {
        code: (userError as { code?: string } | null)?.code ?? 'AUTH_MISSING',
        message,
      },
    }
  }

  const fixedUsername = String(input.profile?.username || '').trim().toLowerCase()
  const fixedName = String(input.profile?.name || '').trim()

  if (!fixedUsername || !fixedName) {
    const message = 'Username and Name are required.'
    return {
      ok: false,
      authMissing: false,
      error: message,
      errorDetails: { code: 'VALIDATION', message },
    }
  }
  if (!/^[a-z0-9_-]+$/.test(fixedUsername)) {
    const message = 'Username can only use letters, numbers, hyphens, and underscores.'
    return {
      ok: false,
      authMissing: false,
      error: message,
      errorDetails: { code: 'VALIDATION', message },
    }
  }
  if (RESERVED_USERNAMES.has(fixedUsername)) {
    const message = 'This username is reserved. Please choose another link.'
    return {
      ok: false,
      authMissing: false,
      error: message,
      errorDetails: { code: 'VALIDATION', message },
    }
  }

  const cleanRef = String(input.paymentReference || '').trim()
  if (!cleanRef) {
    const message = 'Payment reference number is required.'
    return {
      ok: false,
      authMissing: false,
      error: message,
      errorDetails: { code: 'VALIDATION', message },
    }
  }

  const rest: Record<string, any> = { ...(input.profile || {}) }
  for (const key of PROTECTED_KEYS) {
    delete rest[key]
  }

  const { data: existingRows } = await supabase
    .from('profiles')
    .select('id, owner_id, username, is_admin, card_code, paid_at, gallery')
    .or(`id.eq.${user.id},owner_id.eq.${user.id}`)
    .order('created_at', { ascending: true })
    .limit(20)
  const existingRow = pickPrimaryOwnedProfile(
    (existingRows as
      | {
          id: string
          owner_id?: string | null
          username?: string | null
          is_admin?: boolean | null
          card_code?: string | null
          paid_at?: string | null
          gallery?: unknown
        }[]
      | null) || null,
    user.id
  )

  if ('gallery' in rest) {
    rest.gallery = mergeGalleryWithExistingViews(rest.gallery, existingRow?.gallery)
  }

  const cardCheck = await findLinkedPhysicalCard({
    supabase,
    userId: user.id,
    profileId: existingRow?.id ?? null,
    cardCode: String(input.profile?.card_code || existingRow?.card_code || '').trim() || null,
  })
  const profileHasCard = Boolean(
    cardCheck.hasCard || String(input.profile?.card_code || existingRow?.card_code || '').trim()
  )
  const nowIso = new Date().toISOString()

  const combinedPayload: Record<string, any> = {
    ...rest,
    username: fixedUsername,
    owner_id: existingRow?.owner_id || user.id,
    role: 'professional',
    package: profileHasCard ? 'card' : input.planTier,
    plan_tier: profileHasCard ? 'card' : input.planTier,
    plan_amount: profileHasCard ? 799 : input.planAmount,
    payment_method: input.paymentMethod,
    payment_reference: cleanRef,
    payment_submitted_at: nowIso,
    payment_status: profileHasCard ? 'paid' : 'pending',
    payment_note: null,
    deactivated_at: null,
    is_active: profileHasCard,
    is_demo: false,
    fulfillment: profileHasCard ? 'completed' : 'pending',
  }
  sanitizeStatusFields(combinedPayload)
  if (profileHasCard) {
    combinedPayload.paid_at = existingRow?.paid_at || nowIso
  }

  if (input.receiptUrl) {
    combinedPayload.payment_receipt_url = input.receiptUrl
    combinedPayload.receipt_url = input.receiptUrl
  }
  if (!profileHasCard && input.planTier === 'card' && input.delivery) {
    combinedPayload.delivery_name = input.delivery.name
    combinedPayload.delivery_phone = input.delivery.phone
    combinedPayload.delivery_address = input.delivery.address
    combinedPayload.delivery_courier = input.delivery.courier
    combinedPayload.delivery_note = input.delivery.note || null
  }

  const runWrite = async (payload: Record<string, any>) => {
    if (existingRow?.id) {
      return supabase
        .from('profiles')
        .update(payload)
        .eq('id', existingRow.id)
        .select('*')
        .single()
    }
    return supabase
      .from('profiles')
      .insert({
        ...payload,
        id: user.id,
        owner_id: user.id,
      })
      .select('*')
      .single()
  }

  let { data: saved, error: dbError } = await runWrite(combinedPayload)
  if (dbError && /plan_amount/i.test(dbError.message || '')) {
    const { plan_amount: _omit, ...withoutAmount } = combinedPayload
    const retry = await runWrite(withoutAmount)
    saved = retry.data
    dbError = retry.error
  }
  if (dbError) {
    const fallbackOrderPayload = stripMissingOptionalColumns(combinedPayload, dbError.message || '')
    if (fallbackOrderPayload) {
      const retryCols = await runWrite(fallbackOrderPayload)
      saved = retryCols.data
      dbError = retryCols.error
    }
  }

  if (dbError || !saved) {
    if (dbError) {
      console.error('[submitCompleteProfileOrderAction] failed:', dbError)
    }
    const friendlyMessage =
      dbError && /delivery_(name|phone|address|courier|note)/i.test(dbError.message || '')
        ? 'Run supabase-payment-verification.sql in Supabase SQL Editor first to save delivery details.'
        : dbError && /show_verified_badge|youtube_url|show_youtube/i.test(dbError.message || '')
          ? 'Run supabase-verified-youtube.sql in Supabase SQL Editor first to save Verified Badge / YouTube song fields.'
          : dbError?.message || 'Database save failed. Please try again.'

    return {
      ok: false,
      authMissing: false,
      error: friendlyMessage,
      errorDetails: dbError
        ? toErrorInfo(dbError)
        : { code: 'EMPTY_RESULT', message: friendlyMessage },
    }
  }

  void sendAdminProfileNotification({
    username: fixedUsername,
    type: combinedPayload.payment_status === 'pending' ? 'payment' : 'updated',
  }).catch(() => {})

  return { ok: true, profile: saved as Record<string, any> }
}

export async function fetchOwnContactLeadsAction(profileId?: string): Promise<{
  ok: boolean
  leads: ContactLead[]
  schemaMissing?: boolean
  crmSchemaMissing?: boolean
  error?: string
}> {
  const supabase = createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { ok: false, leads: [], error: 'Authentication required.' }
  }

  const targetId = typeof profileId === 'string' ? profileId.trim() : ''
  const buildQuery = (columns: string) => {
    let q = supabase
      .from('contact_leads')
      .select(columns)
      .order('created_at', { ascending: false })
      .limit(100)
    if (targetId) q = q.eq('profile_id', targetId)
    return q
  }

  const fullCols =
    'id, profile_id, profile_username, visitor_name, visitor_phone, visitor_email, visitor_social, note, is_read, lead_status, owner_note, created_at'
  const { data, error } = await buildQuery(fullCols)

  if (error) {
    if (/lead_status|owner_note/i.test(error.message || '')) {
      const baseCols =
        'id, profile_id, profile_username, visitor_name, visitor_phone, visitor_email, visitor_social, note, is_read, created_at'
      const fallback = await buildQuery(baseCols)
      if (!fallback.error) {
        const mapped = ((fallback.data || []) as unknown as ContactLead[]).map((row) => ({
          ...row,
          lead_status: 'new' as LeadStatus,
          owner_note: null,
        }))
        return { ok: true, leads: mapped, crmSchemaMissing: true }
      }
    }

    if (/contact_leads|42P01|does not exist|schema cache/i.test(error.message || '')) {
      return { ok: true, leads: [], schemaMissing: true }
    }
    return { ok: false, leads: [], error: error.message || 'Could not load contacts.' }
  }

  const normalized = ((data || []) as unknown as ContactLead[]).map((row) => ({
    ...row,
    lead_status: normalizeLeadStatus(row.lead_status),
    owner_note: row.owner_note ?? null,
  }))

  return { ok: true, leads: normalized }
}

export async function updateContactLeadCrmAction(
  leadId: string,
  patch: { lead_status?: LeadStatus; owner_note?: string | null }
): Promise<{ ok: boolean; lead_status?: LeadStatus; owner_note?: string | null; error?: string }> {
  const id = typeof leadId === 'string' ? leadId.trim() : ''
  if (!id) return { ok: false, error: 'Missing contact id.' }

  const updatePayload: Record<string, unknown> = {}
  if (patch.lead_status !== undefined) {
    const cleanStatus = String(patch.lead_status).trim().toLowerCase()
    if (cleanStatus !== 'new' && cleanStatus !== 'contacted' && cleanStatus !== 'won') {
      return { ok: false, error: 'Invalid lead status.' }
    }
    updatePayload.lead_status = cleanStatus
    if (cleanStatus !== 'new') {
      updatePayload.is_read = true
    }
  }
  if (patch.owner_note !== undefined) {
    const cleanNote =
      typeof patch.owner_note === 'string' ? patch.owner_note.trim().slice(0, 300) : ''
    updatePayload.owner_note = cleanNote || null
  }

  if (Object.keys(updatePayload).length === 0) {
    return { ok: false, error: 'Nothing to update.' }
  }

  const supabase = createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { ok: false, error: 'Authentication required.' }
  }

  const { error } = await supabase
    .from('contact_leads')
    .update(updatePayload)
    .eq('id', id)

  if (error) {
    if (/lead_status|owner_note/i.test(error.message || '')) {
      return {
        ok: false,
        error: 'Run supabase-crm-custom-links.sql in Supabase SQL Editor first to save CRM fields.',
      }
    }
    return { ok: false, error: error.message || 'Could not update lead.' }
  }

  return {
    ok: true,
    lead_status: updatePayload.lead_status as LeadStatus | undefined,
    owner_note: updatePayload.owner_note as string | null | undefined,
  }
}

export async function markContactLeadReadAction(
  leadId: string,
  isRead: boolean
): Promise<{ ok: boolean; error?: string }> {
  const id = typeof leadId === 'string' ? leadId.trim() : ''
  if (!id) return { ok: false, error: 'Missing contact id.' }

  const supabase = createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { ok: false, error: 'Authentication required.' }
  }

  const { error } = await supabase
    .from('contact_leads')
    .update({ is_read: isRead })
    .eq('id', id)

  if (error) {
    return { ok: false, error: error.message || 'Could not update lead status.' }
  }

  return { ok: true }
}

export async function deleteContactLeadAction(
  leadId: string
): Promise<{ ok: boolean; error?: string }> {
  const id = typeof leadId === 'string' ? leadId.trim() : ''
  if (!id) return { ok: false, error: 'Missing contact id.' }

  const supabase = createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { ok: false, error: 'Authentication required.' }
  }

  const { error } = await supabase.from('contact_leads').delete().eq('id', id)

  if (error) {
    return { ok: false, error: error.message || 'Could not delete contact.' }
  }

  return { ok: true }
}
