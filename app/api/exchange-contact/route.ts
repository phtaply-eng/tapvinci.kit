import { NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const MAX_EXCHANGES_PER_IP_HOUR = 6
const MAX_EXCHANGES_PER_PROFILE_HOUR = 3

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return true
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

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))

    // Silent drop on honeypot bots
    const honeypot = String(body?.website || '').trim()
    if (honeypot) {
      return NextResponse.json({ ok: true })
    }

    const cleanUsername = String(body?.profileUsername || '')
      .trim()
      .toLowerCase()
    const cleanName = String(body?.name || '')
      .trim()
      .slice(0, 60)
    const cleanPhone = String(body?.phone || '')
      .trim()
      .slice(0, 40)
    const cleanEmail = String(body?.email || '')
      .trim()
      .slice(0, 120)
    const cleanSocial = String(body?.social || '')
      .trim()
      .slice(0, 80)
    const cleanNote = String(body?.note || '')
      .trim()
      .slice(0, 300)
    const turnstileToken = String(body?.turnstileToken || '').trim()

    if (!/^[a-z0-9_-]{1,64}$/.test(cleanUsername)) {
      return NextResponse.json({ error: 'Invalid profile link.' }, { status: 400 })
    }

    if (cleanName.length < 2) {
      return NextResponse.json(
        { error: 'Please enter your name (at least 2 characters).' },
        { status: 400 }
      )
    }

    if (!cleanPhone && !cleanEmail && !cleanSocial) {
      return NextResponse.json(
        { error: 'Please include at least one way to reach you (phone, email, or social).' },
        { status: 400 }
      )
    }

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
    }

    const ip = getClientIp(req)
    const turnstileOk = await verifyTurnstile(turnstileToken, ip)
    if (!turnstileOk) {
      return NextResponse.json(
        { error: 'Verification check failed. Please try again.' },
        { status: 400 }
      )
    }

    const ipLimit = await checkRateLimit(
      `exchange_contact:${ip}`,
      MAX_EXCHANGES_PER_IP_HOUR,
      3600
    )
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many contact submissions right now. Please try again later.' },
        { status: 429 }
      )
    }

    const profileLimit = await checkRateLimit(
      `exchange_contact_prof:${cleanUsername}:${ip}`,
      MAX_EXCHANGES_PER_PROFILE_HOUR,
      3600
    )
    if (!profileLimit.allowed) {
      return NextResponse.json(
        { error: 'You already shared your contact recently. Please try again later.' },
        { status: 429 }
      )
    }

    const admin = createSupabaseAdmin()

    let { data: profile, error: profileErr } = await admin
      .from('profiles')
      .select('id, username, name, email, is_active, deactivated_at, show_exchange_contact')
      .eq('username', cleanUsername)
      .maybeSingle()

    if (profileErr && /show_exchange_contact/i.test(profileErr.message || '')) {
      const retry = await admin
        .from('profiles')
        .select('id, username, name, email, is_active, deactivated_at')
        .eq('username', cleanUsername)
        .maybeSingle()
      profile = retry.data
        ? { ...retry.data, show_exchange_contact: true }
        : null
      profileErr = retry.error
    }

    if (profileErr) {
      console.error('[exchange-contact] Profile lookup error:', profileErr.message)
      return NextResponse.json({ error: 'Unable to find profile.' }, { status: 500 })
    }

    if (
      !profile ||
      profile.is_active !== true ||
      profile.deactivated_at ||
      profile.show_exchange_contact === false
    ) {
      return NextResponse.json(
        { error: 'This card is not accepting shared contacts right now.' },
        { status: 404 }
      )
    }

    const { error: insertErr } = await admin.from('contact_leads').insert({
      profile_id: profile.id,
      profile_username: String(profile.username || cleanUsername).toLowerCase(),
      visitor_name: cleanName,
      visitor_phone: cleanPhone || null,
      visitor_email: cleanEmail || null,
      visitor_social: cleanSocial || null,
      note: cleanNote || null,
      is_read: false,
    })

    if (insertErr) {
      console.error('[exchange-contact] Insert error:', insertErr.message)
      return NextResponse.json(
        { error: 'Could not save your contact right now. Please try again later.' },
        { status: 500 }
      )
    }

    // Optional Resend notification to the profile owner (best-effort, never blocks success)
    const apiKey = process.env.RESEND_API_KEY
    const ownerEmail = typeof profile.email === 'string' ? profile.email.trim() : ''
    if (apiKey && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
      try {
        const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(
          /\/+$/,
          ''
        )
        const dashboardUrl = `${site}/dashboard`

        const detailRows = [
          cleanPhone ? `<p style="margin:6px 0;color:#E4E4E7;font-size:13px;"><strong style="color:#A1A1AA;">Phone:</strong> ${esc(cleanPhone)}</p>` : '',
          cleanEmail ? `<p style="margin:6px 0;color:#E4E4E7;font-size:13px;"><strong style="color:#A1A1AA;">Email:</strong> ${esc(cleanEmail)}</p>` : '',
          cleanSocial ? `<p style="margin:6px 0;color:#E4E4E7;font-size:13px;"><strong style="color:#A1A1AA;">Social:</strong> ${esc(cleanSocial)}</p>` : '',
          cleanNote ? `<p style="margin:10px 0 0;color:#D4AF37;font-size:13px;font-style:italic;">&ldquo;${esc(cleanNote)}&rdquo;</p>` : '',
        ]
          .filter(Boolean)
          .join('')

        const html = `
          <div style="font-family:sans-serif;background:#050505;color:#fff;padding:24px;border-radius:16px;max-width:560px;margin:0 auto;border:1px solid #1E1E1E;">
            <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#D4AF37;">New Contact Exchanged</p>
            <h2 style="color:#FFFFFF;margin:0 0 12px;font-size:20px;">${esc(cleanName)} shared their contact</h2>
            <p style="color:#A1A1AA;font-size:13px;line-height:1.6;margin:0 0 16px;">Hi ${esc(profile.name || profile.username)}, someone just connected with you via your TapVinci card.</p>
            <div style="background:#121214;border:1px solid #2A2A2E;border-radius:12px;padding:16px;margin-bottom:20px;">
              ${detailRows}
            </div>
            <a href="${esc(dashboardUrl)}" style="background:#D4AF37;color:#050505;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:700;font-size:13px;display:inline-block;">Open Dashboard Leads →</a>
          </div>
        `

        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.FROM_EMAIL || 'TapVinci <onboarding@resend.dev>',
            to: [ownerEmail],
            subject: `New contact shared on TapVinci — ${cleanName}`,
            html,
          }),
        })
      } catch (emailErr) {
        console.warn('[exchange-contact] Resend notification failed cleanly:', emailErr)
      }
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[exchange-contact] Unexpected error:', err)
    return NextResponse.json(
      { error: 'Could not share contact right now.' },
      { status: 500 }
    )
  }
}
