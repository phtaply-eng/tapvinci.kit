import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/admin-session'
import {
  sendAdminProfileNotification,
  type NotificationEventType,
} from '@/lib/admin-notifications'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const isAdmin = await verifyAdminSessionToken(cookies().get(ADMIN_COOKIE_NAME)?.value)
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const username = String(body?.username || '').trim().toLowerCase().slice(0, 60)
    const rawType = String(body?.type || 'created').trim().toLowerCase()
    if (rawType !== 'created' && rawType !== 'updated' && rawType !== 'payment') {
      return NextResponse.json({ error: 'Invalid notification type' }, { status: 400 })
    }
    const type: NotificationEventType = rawType

    const result = await sendAdminProfileNotification({ username, type })
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }
    if (result.skipped) {
      return NextResponse.json({ skipped: result.skipped })
    }
    return NextResponse.json({ success: true, id: result.id })
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 })
  }
}
