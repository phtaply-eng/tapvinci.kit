import { NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { isLikelyBot } from '@/lib/tracking-guard'
import { normalizeGalleryItems, sanitizeGalleryViews } from '@/lib/gallery-utils'

const PHOTO_WINDOW_SECONDS = 30 * 60 // 30 minutes
const MAX_VIEWS_PER_PHOTO_WINDOW = 3
const MAX_VIEWS_PER_PROFILE_WINDOW = 60

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const username = String(body?.username || '').trim().toLowerCase()
    const rawIndex = body?.imageIndex
    const imageIndex =
      typeof rawIndex === 'number'
        ? Math.floor(rawIndex)
        : typeof rawIndex === 'string' && rawIndex.trim() !== ''
          ? Math.floor(Number(rawIndex))
          : -1
    const imageUrl = typeof body?.imageUrl === 'string' ? body.imageUrl.trim() : ''

    if (!/^[a-z0-9_-]{1,64}$/.test(username)) {
      return NextResponse.json({ error: 'Invalid username' }, { status: 400 })
    }
    if (!Number.isFinite(imageIndex) || (imageIndex < 0 && !imageUrl)) {
      return NextResponse.json({ error: 'Invalid gallery image reference' }, { status: 400 })
    }

    if (isLikelyBot(req)) {
      return NextResponse.json({ ok: true, skipped: 'bot' })
    }

    const ip = getClientIp(req)
    const profileRate = await checkRateLimit(
      `track_gv_profile:${username}:${ip}`,
      MAX_VIEWS_PER_PROFILE_WINDOW,
      PHOTO_WINDOW_SECONDS
    )
    if (!profileRate.allowed) {
      return NextResponse.json({ ok: true, skipped: 'rate_limited' })
    }

    const admin = createSupabaseAdmin()
    const { data: profile, error: readError } = await admin
      .from('profiles')
      .select('id, gallery, is_active, deactivated_at')
      .eq('username', username)
      .maybeSingle()

    if (readError) {
      console.error('[track-gallery-view] Read error:', readError)
      return NextResponse.json({ error: 'Failed to read profile gallery' }, { status: 500 })
    }

    if (!profile || profile.is_active !== true || profile.deactivated_at) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const gallery = normalizeGalleryItems(profile.gallery)
    if (gallery.length === 0) {
      return NextResponse.json({ error: 'Gallery is empty' }, { status: 404 })
    }

    let targetIndex =
      imageIndex >= 0 && imageIndex < gallery.length ? imageIndex : -1

    if (imageUrl) {
      if (targetIndex === -1 || gallery[targetIndex]?.src !== imageUrl) {
        const matchedIndex = gallery.findIndex((item) => item.src === imageUrl)
        if (matchedIndex !== -1) {
          targetIndex = matchedIndex
        }
      }
    }

    if (targetIndex === -1) {
      return NextResponse.json({ error: 'Gallery image not found' }, { status: 404 })
    }

    const itemRate = await checkRateLimit(
      `track_gv_item:${username}:${targetIndex}:${ip}`,
      MAX_VIEWS_PER_PHOTO_WINDOW,
      PHOTO_WINDOW_SECONDS
    )
    if (!itemRate.allowed) {
      return NextResponse.json({
        ok: true,
        skipped: 'rate_limited',
        views: sanitizeGalleryViews(gallery[targetIndex].views),
        imageIndex: targetIndex,
      })
    }

    const nextViews = sanitizeGalleryViews(gallery[targetIndex].views) + 1
    const nextGallery = gallery.map((item, idx) =>
      idx === targetIndex ? { ...item, views: nextViews } : item
    )

    const { error: updateError } = await admin
      .from('profiles')
      .update({ gallery: nextGallery })
      .eq('id', profile.id)

    if (updateError) {
      console.error('[track-gallery-view] Update error:', updateError)
      return NextResponse.json({ error: 'Failed to update gallery view count' }, { status: 500 })
    }

    return NextResponse.json({
      ok: true,
      views: nextViews,
      imageIndex: targetIndex,
    })
  } catch (err) {
    console.error('[track-gallery-view] Error:', err)
    return NextResponse.json({ error: 'Failed to track gallery view' }, { status: 500 })
  }
}
