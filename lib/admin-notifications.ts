import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { checkRateLimit } from '@/lib/rate-limit'

export type NotificationEventType = 'created' | 'updated' | 'payment'

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

/**
 * Sends an admin notification email via Resend using DB-authoritative profile data.
 * Never accepts arbitrary name/email/phone fields from caller payloads.
 */
export async function sendAdminProfileNotification(params: {
  username: string
  type?: NotificationEventType
}): Promise<
  | { ok: true; skipped?: 'throttled'; id?: string }
  | { ok: false; status: number; error: unknown }
> {
  const apiKey = process.env.RESEND_API_KEY
  const adminEmail = (process.env.ADMIN_EMAIL || 'hello.tapvinci@gmail.com').trim()
  if (!apiKey || !adminEmail) {
    console.error('send-notification: RESEND_API_KEY or ADMIN_EMAIL is not set')
    return { ok: false, status: 500, error: 'Email is not configured' }
  }

  const username = String(params.username || '').trim().toLowerCase().slice(0, 60)
  const type: NotificationEventType =
    params.type === 'payment' ? 'payment' : params.type === 'created' ? 'created' : 'updated'
  if (!/^[a-z0-9_-]+$/.test(username)) {
    return { ok: false, status: 400, error: 'Invalid username' }
  }

  const limit = await checkRateLimit(`send-notification:${type}:${username}`, 3, 60)
  if (!limit.allowed) {
    return { ok: true, skipped: 'throttled' }
  }

  const admin = createSupabaseAdmin()
  let row: Record<string, unknown> | null = null
  const primary = await admin
    .from('profiles')
    .select('username, name, email, phone, theme, payment_method, payment_reference, plan_tier, plan_amount')
    .eq('username', username)
    .maybeSingle()

  if (!primary.error && primary.data) {
    row = primary.data as Record<string, unknown>
  } else {
    const fallback = await admin
      .from('profiles')
      .select('username, name, email, phone, theme')
      .eq('username', username)
      .maybeSingle()
    if (!fallback.error && fallback.data) {
      row = fallback.data as Record<string, unknown>
    }
  }

  if (!row) {
    return { ok: false, status: 404, error: 'Profile not found' }
  }

  const name = String(row.name ?? '').slice(0, 120)
  const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')
  const live = `${site}/${encodeURIComponent(username)}`
  const adminUrl = `${site}/admin`

  const subject =
    type === 'payment'
      ? `New payment to check - ${username}`
      : type === 'updated'
        ? `TapVinci profile UPDATED: ${username} - ${name}`
        : `New TapVinci profile: ${username} - ${name} - ${String(row.email || 'no email')}`

  const heading =
    type === 'payment'
      ? 'New Payment to Check'
      : type === 'updated'
        ? 'Profile updated'
        : 'New TapVinci Profile Created!'

  const rows: [string, string][] = [
    ['Username', username],
    ['Name', name],
    ['Email', String(row.email || '-')],
    ['Phone', String(row.phone || '-')],
    ['Theme', typeof row.theme === 'string' ? row.theme : '-'],
  ]

  if (type === 'payment') {
    const method = String(row.payment_method || '-').toUpperCase()
    const ref = String(row.payment_reference || '-')
    const amt = row.plan_amount ? `₱${row.plan_amount}` : row.plan_tier === 'digital' ? '₱399' : '₱799'
    rows.push(['Plan / Amount', amt], ['Method', method], ['Reference', ref])
  }

  const html = `
    <div style="font-family:sans-serif;background:#050505;color:#fff;padding:24px;border-radius:16px;max-width:560px">
      <h2 style="color:#D4AF37;margin:0 0 8px">${esc(heading)}</h2>
      <div style="background:#121214;border:1px solid #2A2A2A;border-radius:12px;padding:16px;margin:16px 0">
        ${rows.map(([k, v]) => `<p style="margin:4px 0"><strong style="color:#D4AF37">${k}:</strong> ${esc(v)}</p>`).join('')}
      </div>
      <div style="margin:24px 0">
        <a href="${esc(adminUrl)}" style="background:#E8C766;color:#000;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:bold;display:inline-block;margin:0 8px 8px 0">Open Admin Panel →</a>
        <a href="${esc(live)}" style="background:#1E1E20;color:#fff;padding:12px 24px;border-radius:12px;text-decoration:none;border:1px solid #2A2A2A;display:inline-block;margin:0 8px 8px 0">View Profile → /${esc(username)}</a>
      </div>
      <p style="color:#6B7280;font-size:11px">Admin: ${esc(adminUrl)}<br/>Profile URL: ${esc(live)}</p>
    </div>`

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.FROM_EMAIL || 'TapVinci <onboarding@resend.dev>',
      to: [adminEmail],
      subject,
      html,
    }),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) {
    console.error('Resend error:', out)
    return { ok: false, status: 400, error: out }
  }
  return { ok: true, id: out.id }
}
