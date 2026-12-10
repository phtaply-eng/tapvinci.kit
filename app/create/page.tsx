import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase-server'
import { findLinkedPhysicalCard } from '@/lib/claim-card'
import type { PlanTier } from '@/components/PaymentModal'
import CreateProfileClient from './CreateProfileClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Create Your TapVinci Profile — TapVinci',
  description:
    'Build and activate your TapVinci NFC digital business card. Digital Only \u20b1399 or Card + Digital \u20b1799.',
  robots: { index: false, follow: false },
}

type CreatePageProps = {
  searchParams: { [key: string]: string | string[] | undefined }
}

export default async function CreatePage({ searchParams }: CreatePageProps) {
  const pkgParam =
    typeof searchParams.package === 'string'
      ? searchParams.package.trim().toLowerCase()
      : ''
  const initialPlanTier: PlanTier =
    pkgParam === 'digital' || pkgParam === 'digital_only' ? 'digital' : 'card'
  const isCompleting = searchParams.complete === '1'

  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    // Claimed physical NFC card holders NEVER enter the /create Payment Modal flow.
    const linkedCard = await findLinkedPhysicalCard({
      supabase,
      userId: user.id,
    })
    if (linkedCard.hasCard) {
      redirect('/dashboard')
    }

    // Logged-in users opening Create Profile normally stay in the Edit Dashboard flow.
    // Only `/create?complete=1` stays on /create so it can submit the guest localStorage order.
    if (!isCompleting) {
      const qs = new URLSearchParams()
      if (typeof searchParams.package === 'string' && searchParams.package) {
        qs.set('package', searchParams.package)
      }
      const suffix = qs.toString()
      redirect(suffix ? `/dashboard?${suffix}` : '/dashboard')
    }
  }

  return (
    <CreateProfileClient
      initialPlanTier={initialPlanTier}
      isAuthenticated={Boolean(user)}
      autoComplete={Boolean(user && isCompleting)}
    />
  )
}
