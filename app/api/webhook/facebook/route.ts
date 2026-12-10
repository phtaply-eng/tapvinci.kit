import { createHmac, timingSafeEqual } from 'crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function safeTokenMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

function verifyHubSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = process.env.FACEBOOK_APP_SECRET?.trim()
  if (!appSecret) return true
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false
  const expected = 'sha256=' + createHmac('sha256', appSecret).update(rawBody).digest('hex')
  return safeTokenMatch(signatureHeader.trim(), expected)
}

function extractMessageText(event: any): string {
  if (typeof event?.message?.text === 'string' && event.message.text.trim()) {
    return event.message.text.trim().slice(0, 4000)
  }
  if (Array.isArray(event?.message?.attachments) && event.message.attachments.length > 0) {
    const first = event.message.attachments[0]
    const kind = String(first?.type || 'attachment').toLowerCase()
    const url = typeof first?.payload?.url === 'string' ? ` (${first.payload.url})` : ''
    return `[${kind.toUpperCase()} attachment]${url}`.slice(0, 4000)
  }
  if (typeof event?.postback?.title === 'string' && event.postback.title.trim()) {
    return `[Postback: ${event.postback.title.trim()}]`.slice(0, 4000)
  }
  return ''
}

async function fetchFacebookSenderName(senderPsid: string): Promise<string | null> {
  const pageToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim()
  if (!pageToken) return null

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 2500)
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(senderPsid)}?fields=first_name,last_name,name&access_token=${encodeURIComponent(pageToken)}`,
      { signal: controller.signal, cache: 'no-store' }
    )
    clearTimeout(timer)
    if (!res.ok) return null
    const json = (await res.json().catch(() => null)) as {
      name?: string
      first_name?: string
      last_name?: string
    } | null
    if (!json) return null
    const full =
      json.name?.trim() ||
      [json.first_name, json.last_name].filter(Boolean).join(' ').trim()
    return full || null
  } catch {
    return null
  }
}

async function inferTapvinciUsername(
  admin: ReturnType<typeof createSupabaseAdmin>,
  senderPsid: string,
  messageText: string
): Promise<string | null> {
  try {
    const { data: prev } = await admin
      .from('messages')
      .select('tapvinci_username')
      .eq('sender_psid', senderPsid)
      .not('tapvinci_username', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (prev?.tapvinci_username) {
      return String(prev.tapvinci_username).trim().toLowerCase()
    }

    const match =
      /(?:paid\s+for|tapvinci\.vercel\.app\/|profile\s+is\s+|username[:\s]+)@?([a-z0-9_-]{2,64})/i.exec(
        messageText
      )
    if (!match?.[1]) return null

    const candidate = match[1].toLowerCase()
    const { data: prof } = await admin
      .from('profiles')
      .select('username')
      .eq('username', candidate)
      .maybeSingle()

    return prof?.username ? String(prof.username).trim().toLowerCase() : null
  } catch {
    return null
  }
}

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode')
  const token = req.nextUrl.searchParams.get('hub.verify_token')
  const challenge = req.nextUrl.searchParams.get('hub.challenge')

  const expectedToken = (process.env.FACEBOOK_VERIFY_TOKEN || 'tapvinci123').trim()

  if (mode === 'subscribe' && token && challenge !== null && safeTokenMatch(token, expectedToken)) {
    return new Response(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    })
  }

  return new Response('Forbidden', { status: 403 })
}

export async function POST(req: NextRequest) {
  let rawBody = ''
  try {
    rawBody = await req.text()
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  if (!verifyHubSignature(rawBody, req.headers.get('x-hub-signature-256'))) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 403 })
  }

  let body: any = null
  try {
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (body?.object !== 'page' && body?.object !== 'instagram') {
    return NextResponse.json({ status: 'ignored' }, { status: 200 })
  }

  const platform: 'facebook' | 'instagram' =
    body.object === 'instagram' ? 'instagram' : 'facebook'
  const pageId = (process.env.FACEBOOK_PAGE_ID || '1457473670786755').trim()

  try {
    const admin = createSupabaseAdmin()
    const entries = Array.isArray(body.entry) ? body.entry : []

    for (const entry of entries) {
      const messagingEvents = Array.isArray(entry?.messaging) ? entry.messaging : []
      for (const event of messagingEvents) {
        if (event?.message?.is_echo) continue

        const senderPsid = String(event?.sender?.id || '').trim()
        if (!senderPsid || senderPsid === pageId) continue

        const messageText = extractMessageText(event)
        if (!messageText) continue

        const { data: existingSender } = await admin
          .from('messages')
          .select('sender_name')
          .eq('sender_psid', senderPsid)
          .not('sender_name', 'is', null)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        const senderName =
          (existingSender?.sender_name && String(existingSender.sender_name).trim()) ||
          (await fetchFacebookSenderName(senderPsid)) ||
          null

        const tapvinciUsername = await inferTapvinciUsername(admin, senderPsid, messageText)

        const rawTs = Number(event?.timestamp)
        const createdAt =
          Number.isFinite(rawTs) && rawTs > 1_000_000_000_000
            ? new Date(rawTs).toISOString()
            : new Date().toISOString()

        const { error: insertErr } = await admin.from('messages').insert({
          platform,
          sender_psid: senderPsid,
          sender_name: senderName,
          message_text: messageText,
          direction: 'in',
          created_at: createdAt,
          tapvinci_username: tapvinciUsername,
          is_read: false,
        })

        if (insertErr) {
          console.error('[webhook/facebook] insert failed:', insertErr.message)
        }
      }
    }
  } catch (err) {
    console.error('[webhook/facebook] error:', err)
  }

  // Meta requires a fast 200 OK response to avoid retries/disabling the webhook.
  return NextResponse.json({ status: 'ok' }, { status: 200 })
}
