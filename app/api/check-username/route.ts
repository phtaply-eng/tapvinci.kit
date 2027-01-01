import { NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const RESERVED_USERNAMES = new Set([
  'admin',
  'dashboard',
  'login',
  'create',
  'api',
  'auth',
  'reviews',
  'c',
  'card',
  'student-card',
  'onboarding',
  'settings',
  'robots.txt',
  'sitemap.xml',
  'manifest.webmanifest',
  'shua',
])

const USERNAME_REGEX = /^[a-z0-9_-]{2,40}$/
const RATE_LIMIT_WINDOW_SECONDS = 60
const RATE_LIMIT_MAX_REQUESTS = 40

export async function GET(req: Request) {
  try {
    const ip = getClientIp(req)
    const rate = await checkRateLimit(
      `check_username:${ip}`,
      RATE_LIMIT_MAX_REQUESTS,
      RATE_LIMIT_WINDOW_SECONDS
    )

    if (!rate.allowed) {
      return NextResponse.json(
        { available: false, reason: 'Too many checks. Please wait a moment.' },
        { status: 429 }
      )
    }

    const { searchParams } = new URL(req.url)
    const rawUsername = searchParams.get('username') || ''
    const username = rawUsername.trim().toLowerCase()

    if (username.length < 2) {
      return NextResponse.json({
        available: false,
        reason: 'Minimum 2 characters required.',
      })
    }

    if (!USERNAME_REGEX.test(username)) {
      return NextResponse.json({
        available: false,
        reason: 'Use only lowercase letters, numbers, hyphens (-), or underscores (_).',
      })
    }

    if (RESERVED_USERNAMES.has(username)) {
      return NextResponse.json({
        available: false,
        reason: 'This link is reserved.',
      })
    }

    const admin = createSupabaseAdmin()
    const { data, error } = await admin
      .from('profiles')
      .select('username')
      .eq('username', username)
      .limit(1)
      .maybeSingle()

    if (error) {
      console.error('[check-username] Query error:', error.message)
      return NextResponse.json(
        { available: false, reason: 'Unable to check availability right now.' },
        { status: 500 }
      )
    }

    if (data) {
      return NextResponse.json({
        available: false,
        reason: 'Already taken — try adding numbers or an underscore.',
      })
    }

    return NextResponse.json({ available: true })
  } catch (err) {
    console.error('[check-username] Unexpected error:', err)
    return NextResponse.json(
      { available: false, reason: 'Unable to check availability right now.' },
      { status: 500 }
    )
  }
}
