import { NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const MAX_REVIEWS_PER_HOUR = 3

async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return true // Optional until Turnstile keys are configured
  if (!token) return false

  try {
    const body = new URLSearchParams()
    body.set('secret', secret)
    body.set('response', token)
    if (ip && ip !== 'unknown') body.set('remoteip', ip)

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
    })
    if (!res.ok) return false
    const out = (await res.json()) as { success?: boolean }
    return out.success === true
  } catch {
    return false
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const rawUsername = searchParams.get('username')
    const cleanUsername = rawUsername ? rawUsername.trim().toLowerCase() : ''

    const admin = createSupabaseAdmin()

    if (cleanUsername) {
      let { data: targetProfile, error: profErr } = await admin
        .from('profiles')
        .select('id, show_reviews, show_review_comments')
        .ilike('username', cleanUsername)
        .maybeSingle()

      if (profErr && /show_review_comments|show_reviews/i.test(profErr.message || '')) {
        const retry = await admin
          .from('profiles')
          .select('id, show_reviews')
          .ilike('username', cleanUsername)
          .maybeSingle()
        targetProfile = retry.data
          ? { ...retry.data, show_review_comments: true }
          : null
      }

      if (targetProfile && targetProfile.show_reviews === false) {
        return NextResponse.json({ reviews: [] }, { headers: { 'Cache-Control': 'no-store' } })
      }
      const hideAllComments = targetProfile?.show_review_comments === false

      let { data, error } = await admin
        .from('reviews')
        .select('id, name, rating, comment, created_at, approved, hide_comment, profile_username')
        .eq('approved', true)
        .ilike('profile_username', cleanUsername)
        .order('created_at', { ascending: false })

      if (error && /hide_comment/i.test(error.message || '')) {
        const retry = await admin
          .from('reviews')
          .select('id, name, rating, comment, created_at, approved, profile_username')
          .eq('approved', true)
          .ilike('profile_username', cleanUsername)
          .order('created_at', { ascending: false })
        data = (retry.data || []).map((row) => ({ ...row, hide_comment: false }))
        error = retry.error
      }

      if (error) {
        if (/profile_username/i.test(error.message || '')) {
          return NextResponse.json({ reviews: [] }, { headers: { 'Cache-Control': 'no-store' } })
        }
        return NextResponse.json({ error: 'Could not load reviews' }, { status: 500 })
      }

      const sanitized = (data || []).map((row) => {
        const stripComment = hideAllComments || row.hide_comment === true
        return {
          ...row,
          hide_comment: stripComment,
          comment: stripComment ? '' : String(row.comment || ''),
        }
      })

      return NextResponse.json(
        { reviews: sanitized },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // Site-wide /reviews testimonials: exclude per-profile reviews when the column exists.
    let { data, error } = await admin
      .from('reviews')
      .select('id, name, rating, comment, created_at, approved, hide_comment, profile_username')
      .eq('approved', true)
      .is('profile_username', null)
      .order('created_at', { ascending: false })

    if (error && /hide_comment/i.test(error.message || '')) {
      const retry = await admin
        .from('reviews')
        .select('id, name, rating, comment, created_at, approved, profile_username')
        .eq('approved', true)
        .is('profile_username', null)
        .order('created_at', { ascending: false })
      data = (retry.data || []).map((row) => ({ ...row, hide_comment: false }))
      error = retry.error
    }

    if (error && /profile_username/i.test(error.message || '')) {
      const fallback = await admin
        .from('reviews')
        .select('id, name, rating, comment, created_at, approved')
        .eq('approved', true)
        .order('created_at', { ascending: false })
      data = (fallback.data || []).map((row) => ({ ...row, profile_username: null, hide_comment: false }))
      error = fallback.error
    }

    if (error) {
      return NextResponse.json({ error: 'Could not load reviews' }, { status: 500 })
    }

    const sanitized = (data || []).map((row) => {
      const stripComment = row.hide_comment === true
      return {
        ...row,
        hide_comment: stripComment,
        comment: stripComment ? '' : String(row.comment || ''),
      }
    })

    return NextResponse.json(
      { reviews: sanitized },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[GET /api/reviews] failed:', err)
    return NextResponse.json({ error: 'Could not load reviews' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))

    // Honeypot: bots filling hidden field get silent ok without inserting.
    if (typeof body?.website === 'string' && body.website.trim() !== '') {
      return NextResponse.json({ ok: true, pendingApproval: true })
    }

    const name = String(body?.name || '').trim()
    const rating = Number(body?.rating)
    const comment = String(body?.comment || '').trim()
    const turnstileToken = String(body?.turnstileToken || '').trim()
    const rawUsername = typeof body?.profileUsername === 'string' ? body.profileUsername.trim().toLowerCase() : ''

    if (name.length < 2 || name.length > 50) {
      return NextResponse.json({ error: 'Please enter your name (2-50 characters).' }, { status: 400 })
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Please select a star rating (1-5).' }, { status: 400 })
    }
    if (comment.length < 10 || comment.length > 500) {
      return NextResponse.json(
        { error: 'Please write between 10 and 500 characters.' },
        { status: 400 }
      )
    }

    const ip = getClientIp(req)

    if (process.env.TURNSTILE_SECRET_KEY) {
      const passed = await verifyTurnstile(turnstileToken, ip)
      if (!passed) {
        return NextResponse.json(
          { error: 'Verification check failed. Please try again.' },
          { status: 400 }
        )
      }
    }

    const rateKey = rawUsername ? `reviews:${ip}:${rawUsername}` : `reviews:${ip}`
    const rate = await checkRateLimit(rateKey, MAX_REVIEWS_PER_HOUR, 3600)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many review submissions. Please try again later.' },
        { status: 429 }
      )
    }

    const admin = createSupabaseAdmin()

    if (rawUsername) {
      const { data: targetProfile, error: profErr } = await admin
        .from('profiles')
        .select('id, username, is_active, deactivated_at')
        .ilike('username', rawUsername)
        .maybeSingle()

      if (profErr) {
        console.error('[POST /api/reviews] profile lookup failed:', profErr)
        return NextResponse.json({ error: 'Could not verify profile.' }, { status: 500 })
      }
      if (!targetProfile || targetProfile.deactivated_at || targetProfile.is_active === false) {
        return NextResponse.json({ error: 'This profile cannot receive reviews right now.' }, { status: 404 })
      }

      const { error } = await admin.from('reviews').insert({
        name,
        rating,
        comment,
        approved: false,
        profile_id: targetProfile.id,
        profile_username: String(targetProfile.username || rawUsername).toLowerCase(),
      })

      if (error) {
        console.error('[POST /api/reviews] per-profile insert failed:', error)
        if (/profile_id|profile_username/i.test(error.message || '')) {
          return NextResponse.json(
            { error: 'Profile reviews are not enabled in the database yet.' },
            { status: 503 }
          )
        }
        return NextResponse.json({ error: 'Failed to submit review. Please try again.' }, { status: 500 })
      }

      return NextResponse.json({ ok: true, pendingApproval: true }, { status: 201 })
    }

    const { error } = await admin.from('reviews').insert({
      name,
      rating,
      comment,
      approved: false,
    })

    if (error) {
      console.error('[POST /api/reviews] insert failed:', error)
      return NextResponse.json({ error: 'Failed to submit review. Please try again.' }, { status: 500 })
    }

    return NextResponse.json({ ok: true, pendingApproval: true }, { status: 201 })
  } catch (err) {
    console.error('[POST /api/reviews] unexpected error:', err)
    return NextResponse.json({ error: 'Failed to submit review.' }, { status: 500 })
  }
}
