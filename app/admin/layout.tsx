import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/admin-session'
import AdminShell from '@/components/admin/AdminShell'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const rawCookie = cookies().get(ADMIN_COOKIE_NAME)?.value
  const isAuthed = await verifyAdminSessionToken(rawCookie)

  return <AdminShell initialAuthed={isAuthed}>{children}</AdminShell>
}
