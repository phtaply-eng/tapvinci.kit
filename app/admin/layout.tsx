import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/admin-session'
import AdminShell from '@/components/admin/AdminShell'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Admin Console — TapVinci',
  robots: { index: false, follow: false },
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const rawCookie = cookies().get(ADMIN_COOKIE_NAME)?.value
  const isAuthed = await verifyAdminSessionToken(rawCookie)

  return <AdminShell initialAuthed={isAuthed}>{children}</AdminShell>
}
