import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import SessionTimeout from '@/components/SessionTimeout'

export const metadata: Metadata = {
  title: 'Dashboard — TapVinci',
  robots: { index: false, follow: false },
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SessionTimeout />
      {children}
    </>
  )
}
