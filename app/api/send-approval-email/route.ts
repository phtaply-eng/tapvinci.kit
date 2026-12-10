import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/admin-session'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { checkRateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

export async function POST(req: Request) {
  try {
    const isAdmin = await verifyAdminSessionToken(cookies().get(ADMIN_COOKIE_NAME)?.value)
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const username = String(body?.username || '').trim().toLowerCase()
    if (!username || !/^[a-z0-9_-]{1,64}$/.test(username)) {
      return NextResponse.json({ error: 'Valid username required' }, { status: 400 })
    }

    const rate = await checkRateLimit(`send-approval-email:${username}`, 5, 3600)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many approval emails sent for this user. Try again later.' },
        { status: 429 }
      )
    }

    const admin = createSupabaseAdmin()
    const { data: profile, error: dbError } = await admin
      .from('profiles')
      .select('email, name')
      .eq('username', username)
      .single()

    if (dbError || !profile) {
      console.error('DB Error:', dbError)
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    if (!profile.email) {
      console.error('No email on profile:', username)
      return NextResponse.json(
        { error: 'This profile does not have an email address saved.' },
        { status: 400 }
      )
    }

    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) return NextResponse.json({ error: 'RESEND_API_KEY missing' }, { status: 500 })

    const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')
    const liveUrl = `${site}/${encodeURIComponent(username)}`

    const html = `
      <div style="font-family:sans-serif;background:#050505;color:#fff;padding:24px;border-radius:16px;max-width:560px;margin:0 auto;border:1px solid #1E1E1E;">
        <h2 style="color:#D4AF37;margin:0 0 8px">Your TapVinci Profile is Live!</h2>
        <p style="color:#A1A1A1;font-size:14px;line-height:1.6;">Hi ${esc(profile.name || username)},</p>
        <p style="color:#A1A1A1;font-size:14px;line-height:1.6;">We have successfully verified your payment. Your premium digital profile is now active and ready to be shared.</p>
        <div style="margin:24px 0;">
          <a href="${esc(liveUrl)}" style="background:#E8C766;color:#000;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:bold;display:inline-block;">View Your Live Profile →</a>
        </div>
        <p style="color:#6B7280;font-size:11px;">Your Link: ${esc(liveUrl)}<br/>Thank you for choosing TapVinci.</p>
      </div>
    `

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.FROM_EMAIL || 'TapVinci <onboarding@resend.dev>',
        to: [profile.email],
        subject: 'Your TapVinci Profile is Now Live!',
        html,
      }),
    })

    const out = await res.json().catch(() => ({}))

    if (!res.ok) {
      console.error('Resend Error Payload:', out)
      return NextResponse.json(
        { error: out.message || 'Failed to send email via Resend' },
        { status: 400 }
      )
    }

    return NextResponse.json({ success: true, id: out.id })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    console.error('Server Error:', err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
