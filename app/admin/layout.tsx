import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase-server'
import { resolveAdminProfile } from '@/lib/admin-auth'
import AdminShell from '@/components/admin/AdminShell'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/admin/overview')
  }

  const { isAdmin } = await resolveAdminProfile(supabase, user)
  if (!isAdmin) {
    redirect('/')
  }

  return <AdminShell initialAuthed={true}>{children}</AdminShell>
}
