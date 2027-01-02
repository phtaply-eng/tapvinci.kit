import type { Metadata } from 'next'
import Link from 'next/link'
import { Fraunces, DM_Sans } from 'next/font/google'
import HamburgerMenu from '@/components/HamburgerMenu'
import SiteFooter from '@/components/SiteFooter'

const fraunces = Fraunces({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-fraunces',
  display: 'swap',
})
const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dmsans',
  display: 'swap',
})

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(
  /\/+$/,
  ''
)

export const metadata: Metadata = {
  title: 'Privacy Policy — TapVinci',
  description:
    'How TapVinci collects, stores, and protects your digital card profile, Exchange Contact leads, Google sign-in, and GCash/Maya payment verification in the Philippines.',
  alternates: { canonical: '/privacy' },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/privacy`,
    title: 'Privacy Policy — TapVinci',
    description:
      'TapVinci Privacy Policy covering NFC digital business cards, contact lead capture, and Philippine Data Privacy compliance.',
    siteName: 'TapVinci',
  },
}

const SECTIONS = [
  {
    title: '1. Information You Publish vs. Private Account Data',
    body: [
      'When you create a TapVinci digital business card, you choose what appears on your public card URL (such as your display name, title, bio, profile photo, gallery images, Spotify/YouTube links, public social URLs, e-wallet QR codes, and availability status pill).',
      'Private account fields—including your Google Sign-In identity, delivery details for physical NFC cards (recipient name, phone, shipping address, courier choice), payment reference numbers, and payment proof screenshots—are never exposed to public card visitors.',
    ],
  },
  {
    title: '2. Google Sign-In & Authentication',
    body: [
      'Owner authentication for /create and /dashboard uses Google OAuth managed via Supabase Auth. We only request basic account identity (user ID, email address, and profile name) to bind ownership to your TapVinci profile and restrict editing access solely to you.',
    ],
  },
  {
    title: '3. Exchange Contact Lead Capture',
    body: [
      'When a visitor submits their contact details via the Exchange Contact button on a TapVinci card (name, phone, email, social handle, and optional meeting note), that lead is stored privately inside Supabase under strict Row-Level Security so only the card owner can read, copy, download as a vCard, or delete those contacts. Visitor submissions are never sold or shared with third-party data brokers.',
    ],
  },
  {
    title: '4. Payment Verification & Storage Security',
    body: [
      'GCash and Maya payment proof screenshots uploaded during checkout are saved inside a private Supabase Storage bucket (payment-proofs) accessible only to TapVinci administrators through time-limited signed URLs for manual payment verification. Public avatar, gallery, and merchant QR assets are stored separately in public profile media.',
    ],
  },
  {
    title: '5. Analytics & Anti-Spam Protections',
    body: [
      'TapVinci records lightweight privacy-preserving engagement counts—total profile views, NFC card taps, activity streaks, and per-photo gallery view counts—with browser session deduplication and server-side rate limiting. Public forms may also use honeypot checks and Cloudflare Turnstile to prevent automated spam.',
    ],
  },
  {
    title: '6. Data Retention, Access & Deletion Rights (RA 10173)',
    body: [
      'In line with the Philippine Data Privacy Act of 2012 (Republic Act No. 10173), you may edit, hide, or remove profile fields anytime from your TapVinci Dashboard, delete captured leads individually, or request permanent account/data deletion by emailing hello.tapvinci@gmail.com.',
    ],
  },
] as const

export default function PrivacyPolicyPage() {
  return (
    <div
      className={`min-h-screen bg-[#050505] text-[#FFFBF7] ${fraunces.variable} ${dmSans.variable}`}
      style={{ fontFamily: 'var(--font-dmsans), sans-serif' }}
    >
      <HamburgerMenu />

      <main className="mx-auto max-w-3xl px-5 pb-20 pt-20 sm:px-6 sm:pt-24">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-[#D4AF37]/50 hover:text-[#E8C766]"
          >
            <span aria-hidden="true">←</span>
            Back to TapVinci
          </Link>
        </div>

        <article className="rounded-3xl border border-white/[0.08] bg-[#121214]/90 p-6 sm:p-10 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_28px_80px_rgba(0,0,0,0.65)]">
          <header className="border-b border-white/[0.08] pb-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
              Legal &amp; Privacy
            </p>
            <h1
              className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl"
              style={{ fontFamily: 'var(--font-fraunces), Georgia, serif' }}
            >
              Privacy Policy
            </h1>
            <p className="mt-2 text-xs text-zinc-400">
              Last updated: January 2027 • TapVinci Philippines
            </p>
          </header>

          <div className="mt-7 space-y-7">
            {SECTIONS.map((section) => (
              <section key={section.title} className="space-y-2.5">
                <h2 className="text-sm font-bold tracking-wide text-[#E8C766]">
                  {section.title}
                </h2>
                {section.body.map((paragraph, idx) => (
                  <p key={idx} className="text-sm leading-relaxed text-zinc-300">
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}

            <section className="rounded-2xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.06] p-4 sm:p-5">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#E8C766]">
                Questions or Privacy Requests
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                Contact our team anytime at{' '}
                <a
                  href="mailto:hello.tapvinci@gmail.com"
                  className="font-semibold text-[#D4AF37] underline underline-offset-2 hover:text-[#E8C766]"
                >
                  hello.tapvinci@gmail.com
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </main>

      <SiteFooter copyright="© 2026 TapVinci • Philippines. All rights reserved." />
    </div>
  )
}
