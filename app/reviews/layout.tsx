import type { Metadata } from 'next'
import type { ReactNode } from 'react'

const TITLE = 'Customer Reviews — TapVinci'
const DESCRIPTION =
  'Read verified customer reviews and feedback for TapVinci NFC digital business cards in the Philippines.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/reviews' },
  openGraph: {
    type: 'website',
    url: '/reviews',
    title: TITLE,
    description: DESCRIPTION,
    siteName: 'TapVinci',
    locale: 'en_PH',
    images: [{ url: '/logo.png', width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: ['/logo.png'],
  },
}

export default function ReviewsLayout({ children }: { children: ReactNode }) {
  return children
}
