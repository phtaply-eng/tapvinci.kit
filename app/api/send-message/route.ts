import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/admin-session'
import { createSupabaseAdmin } from '@/lib/supabase-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000

export async function POST(req: Request) {
  try {
    const isAdmin = await verifyAdminSessionToken(cookies().get(ADMIN_COOKIE_NAME)?.value)
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const senderPsid = String(body?.sender_psid || '').trim()
    const messageText = String(body?.message_text || '').trim()

    if (!senderPsid || senderPsid.length > 128) {
      return NextResponse.json({ error: 'Valid recipient PSID is required.' }, { status: 400 })
    }
    if (!messageText || messageText.length > 2000) {
      return NextResponse.json(
        { error: 'Message text must be between 1 and 2000 characters.' },
        { status: 400 }
      )
    }

    const pageToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim()
    const pageId = (process.env.FACEBOOK_PAGE_ID || '1457473670786755').trim()
    if (!pageToken) {
      return NextResponse.json(
        { error: 'FACEBOOK_PAGE_ACCESS_TOKEN is not configured.' },
        { status: 500 }
      )
    }

    const admin = createSupabaseAdmin()

    // Enforce Meta 24-hour customer messaging window before attempting Send API.
    const { data: lastIncoming, error: readErr } = await admin
      .from('messages')
      .select('platform, sender_name, tapvinci_username, created_at')
      .eq('sender_psid', senderPsid)
      .eq('direction', 'in')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (readErr) {
      return NextResponse.json(
        { error: `Could not verify 24h window: ${readErr.message}` },
        { status: 500 }
      )
    }

    if (!lastIncoming?.created_at) {
      return NextResponse.json(
        { error: 'Customer must message again first - Facebook 24h rule' },
        { status: 400 }
      )
    }

    const elapsedMs = Date.now() - new Date(lastIncoming.created_at).getTime()
    if (!Number.isFinite(elapsedMs) || elapsedMs > TWENTY_FOUR_HOURS_MS) {
      return NextResponse.json(
        { error: 'Customer must message again first - Facebook 24h rule' },
        { status: 400 }
      )
    }

    const platform: 'facebook' | 'instagram' =
      lastIncoming.platform === 'instagram' || body?.platform === 'instagram'
        ? 'instagram'
        : 'facebook'

    const graphRes = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(pageId)}/messages?access_token=${encodeURIComponent(pageToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: senderPsid },
          messaging_type: 'RESPONSE',
          message: { text: messageText },
        }),
      }
    )

    const graphJson = await graphRes.json().catch(() => ({}))
    if (!graphRes.ok) {
      const apiMsg = graphJson?.error?.message || 'Meta Graph API rejected this reply.'
      return NextResponse.json({ error: apiMsg }, { status: 400 })
    }

    const { data: savedMsg, error: saveErr } = await admin
      .from('messages')
      .insert({
        platform,
        sender_psid: senderPsid,
        sender_name: lastIncoming.sender_name || null,
        message_text: messageText,
        direction: 'out',
        tapvinci_username: lastIncoming.tapvinci_username || null,
        is_read: true,
      })
      .select('*')
      .single()

    if (saveErr) {
      console.error('[send-message] failed to save outgoing row:', saveErr.message)
      return NextResponse.json(
        { error: 'Message was sent to Messenger, but failed to log in Supabase.' },
        { status: 500 }
      )
    }

    // Mark incoming messages in this thread as read upon reply.
    await admin
      .from('messages')
      .update({ is_read: true })
      .eq('sender_psid', senderPsid)
      .eq('direction', 'in')
      .eq('is_read', false)

    return NextResponse.json({ ok: true, message: savedMsg })
  } catch (err) {
    console.error('[send-message] unexpected error:', err)
    const msg = err instanceof Error ? err.message : 'Failed to send reply.'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
