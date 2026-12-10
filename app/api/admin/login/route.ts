import { createHash, timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_MAX_AGE_SECONDS,
  createAdminSessionToken,
} from '@/lib/admin-session'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_WINDOW_SECONDS = 15 * 60 // 15 minutes

function passwordMatches(input: string, expected: string) {
  // Hash both values so the comparison is constant-time and does not leak length.
  const a = createHash('sha256').update(input).digest()
  const b = createHash('sha256').update(expected).digest()
  return timingSafeEqual(a, b)
}

export async function POST(req: Request) {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected) {
    return NextResponse.json(
      { error: 'Admin password is not configured on the server. Set ADMIN_PASSWORD.' },
      { status: 500 }
    )
  }

  const ip = getClientIp(req)

  // General request ceiling per IP to prevent brute-force flooding.
  const requestLimit = await checkRateLimit(`admin_login_req:${ip}`, 20, LOCKOUT_WINDOW_SECONDS)
  if (!requestLimit.allowed) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
      { status: 429 }
    )
  }

  let password = ''
  try {
    const body = await req.json()
    password = typeof body?.password === 'string' ? body.password : ''
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  if (!password || !passwordMatches(password, expected)) {
    const failLimit = await checkRateLimit(
      `admin_login_fail:${ip}`,
      MAX_FAILED_ATTEMPTS,
      LOCKOUT_WINDOW_SECONDS
    )
    if (!failLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many failed login attempts. Locked out for 15 minutes.' },
        { status: 429 }
      )
    }
    return NextResponse.json({ error: 'Wrong password.' }, { status: 401 })
  }

  const token = await createAdminSessionToken()
  if (!token) {
    return NextResponse.json({ error: 'Could not create admin session.' }, { status: 500 })
  }

  const res = NextResponse.json({ success: true })
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
  })
  return res
}

// Clears the session cookie on logout.
export async function DELETE() {
  const res = NextResponse.json({ success: true })
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
  return res
}
