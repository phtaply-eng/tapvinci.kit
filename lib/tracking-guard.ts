import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

const BOT_UA_PATTERN =
  /bot|crawl|spider|slurp|facebookexternalhit|twitterbot|whatsapp|telegram|discord|slack|linkedinbot|applebot|bingpreview|preview|headless|puppeteer|playwright|lighthouse|curl|wget|python-requests|axios|postman|insomnia/i

const DEDUP_WINDOW_SECONDS = 30 * 60 // 30 minutes
const MAX_EVENTS_PER_IP_WINDOW = 10

export function isLikelyBot(req: Request): boolean {
  const ua = req.headers.get('user-agent') || ''
  if (!ua.trim()) return true
  if (BOT_UA_PATTERN.test(ua)) return true
  const purpose = (req.headers.get('purpose') || req.headers.get('sec-purpose') || '').toLowerCase()
  if (purpose.includes('prefetch') || purpose.includes('preview')) return true
  return false
}

function cookieKey(kind: 'view' | 'tap', username: string): string {
  return `tv_${kind}_${username.replace(/[^a-z0-9_-]/g, '').slice(0, 40)}`
}

export async function handleProfileTrackRequest(
  req: Request,
  kind: 'view' | 'tap'
): Promise<NextResponse> {
  try {
    const body = await req.json().catch(() => ({}))
    const username = String(body?.username || '').trim().toLowerCase()
    if (!/^[a-z0-9_-]{1,64}$/.test(username)) {
      return NextResponse.json({ error: 'Invalid username' }, { status: 400 })
    }

    if (isLikelyBot(req)) {
      return NextResponse.json({ success: true, skipped: 'bot' })
    }

    const dedupCookie = cookieKey(kind, username)
    const existingCookie = cookies().get(dedupCookie)?.value
    if (existingCookie === '1') {
      return NextResponse.json({ success: true, skipped: 'dedup_cookie' })
    }

    const ip = getClientIp(req)
    const rate = await checkRateLimit(
      `track_${kind}:${username}:${ip}`,
      MAX_EVENTS_PER_IP_WINDOW,
      DEDUP_WINDOW_SECONDS
    )
    if (!rate.allowed) {
      return NextResponse.json({ success: true, skipped: 'rate_limited' })
    }

    const admin = createSupabaseAdmin()
    const rpcName = kind === 'view' ? 'increment_view' : 'record_profile_tap'
    const rpcArgs =
      kind === 'view' ? { profile_username: username } : { p_username: username }

    const { error } = await admin.rpc(rpcName, rpcArgs)
    if (error) {
      console.error(`[track-${kind}] RPC error:`, error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const res = NextResponse.json({ success: true })
    res.cookies.set({
      name: dedupCookie,
      value: '1',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: DEDUP_WINDOW_SECONDS,
    })
    return res
  } catch (err) {
    console.error(`[track-${kind}] API error:`, err)
    return NextResponse.json({ error: 'Failed to track' }, { status: 500 })
  }
}
