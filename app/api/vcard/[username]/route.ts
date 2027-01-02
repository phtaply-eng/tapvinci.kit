import { NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { isDemoProfile, type AdminProfileRow } from '@/lib/admin-helpers'

export const dynamic = 'force-dynamic'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(
  /\/+$/,
  ''
)
const MAX_INLINE_PHOTO_BYTES = 250 * 1024

function escapeVCardText(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .trim()
}

function isPublicActiveProfile(row: AdminProfileRow): boolean {
  if (row.deactivated_at) return false
  if (isDemoProfile(row)) return true
  const pay = String(row.payment_status || '').trim().toLowerCase()
  if (pay === 'pending' || pay === 'failed' || pay === 'rejected' || pay === 'unpaid') {
    return false
  }
  return row.is_active !== false
}

async function resolvePhotoLine(rawImage: string): Promise<string> {
  const trimmed = rawImage.trim()
  if (!trimmed) return ''

  const resolvedUrl = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `${SITE_URL}/${trimmed.replace(/^\/+/, '')}`

  try {
    const res = await fetch(resolvedUrl, {
      signal: AbortSignal.timeout(1800),
      cache: 'no-store',
    })
    if (!res.ok) return `PHOTO;VALUE=URI:${resolvedUrl}`

    const contentType = (res.headers.get('content-type') || '').toLowerCase()
    if (!contentType.startsWith('image/') || contentType.includes('webp')) {
      return `PHOTO;VALUE=URI:${resolvedUrl}`
    }

    const contentLength = Number(res.headers.get('content-length') || 0)
    if (Number.isFinite(contentLength) && contentLength > MAX_INLINE_PHOTO_BYTES) {
      return `PHOTO;VALUE=URI:${resolvedUrl}`
    }

    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.byteLength === 0 || buf.byteLength > MAX_INLINE_PHOTO_BYTES) {
      return `PHOTO;VALUE=URI:${resolvedUrl}`
    }

    const vcardType = contentType.includes('png') ? 'PNG' : 'JPEG'
    return `PHOTO;ENCODING=b;TYPE=${vcardType}:${buf.toString('base64')}`
  } catch {
    return `PHOTO;VALUE=URI:${resolvedUrl}`
  }
}

export async function GET(
  _req: Request,
  context: { params: { username: string } }
) {
  try {
    const rawParam = decodeURIComponent(context.params?.username || '').trim().toLowerCase()
    if (!/^[a-z0-9_-]{1,64}$/.test(rawParam)) {
      return NextResponse.json({ error: 'Invalid username' }, { status: 400 })
    }

    const admin = createSupabaseAdmin()
    let { data: row, error } = await admin
      .from('profiles')
      .select(
        'username, name, title, phone, email, address, hero_image, avatar_url, show_phone, show_email, show_address, is_active, is_demo, is_admin, role, payment_status, deactivated_at'
      )
      .eq('username', rawParam)
      .maybeSingle()

    if (!error && !row && !/[%_]/.test(rawParam)) {
      const ci = await admin
        .from('profiles')
        .select(
          'username, name, title, phone, email, address, hero_image, avatar_url, show_phone, show_email, show_address, is_active, is_demo, is_admin, role, payment_status, deactivated_at'
        )
        .ilike('username', rawParam)
        .limit(1)
      if (!ci.error && ci.data?.[0]) row = ci.data[0]
      error = ci.error
    }

    if (error || !row) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const profile = row as unknown as AdminProfileRow & {
      show_phone?: boolean | null
      show_email?: boolean | null
      show_address?: boolean | null
    }

    if (!isPublicActiveProfile(profile)) {
      return NextResponse.json({ error: 'Profile unavailable' }, { status: 404 })
    }

    const username = String(profile.username || rawParam).trim().toLowerCase()
    const displayName = escapeVCardText(profile.name || username || 'TapVinci Contact')
    const orgTitle = escapeVCardText(profile.title || '')

    const vcardPhone = profile.phone ? String(profile.phone).trim() : ''
    const vcardEmail = profile.email ? String(profile.email).trim() : ''
    const visibleAddress =
      profile.show_address !== false && profile.address ? String(profile.address).trim() : ''

    const heroImg = String(profile.hero_image || profile.avatar_url || '').trim()
    const photoLine = heroImg ? await resolvePhotoLine(heroImg) : ''
    const profileUrl = `${SITE_URL}/${encodeURIComponent(username)}`

    const vcardLines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${displayName}`,
      orgTitle ? `ORG:${orgTitle}` : '',
      photoLine,
      vcardPhone ? `TEL;TYPE=CELL:${escapeVCardText(vcardPhone)}` : '',
      vcardEmail ? `EMAIL;TYPE=WORK:${escapeVCardText(vcardEmail)}` : '',
      visibleAddress ? `ADR;TYPE=WORK:;;${escapeVCardText(visibleAddress)}` : '',
      `URL:${profileUrl}`,
      'END:VCARD',
    ].filter(Boolean)

    const safeFileStem =
      String(profile.name || username || 'TapVinci_Contact')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'TapVinci_Contact'

    return new NextResponse(vcardLines.join('\r\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/vcard; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeFileStem}.vcf"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    console.error('[api/vcard] Error:', err)
    return NextResponse.json({ error: 'Could not generate vCard' }, { status: 500 })
  }
}
