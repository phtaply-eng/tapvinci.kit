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
  title: 'Terms of Service — TapVinci',
  description:
    'TapVinci Terms of Service covering Digital Only (₱399), Card + Digital (₱799), Founders Club lifetime profiles, NFC card fulfillment, and acceptable use in the Philippines.',
  alternates: { canonical: '/terms' },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/terms`,
    title: 'Terms of Service — TapVinci',
    description:
      'Terms of Service for TapVinci NFC digital business cards, Founders Club access, and card fulfillment.',
    siteName: 'TapVinci',
  },
}

const SECTIONS = [
  {
    title: '1. TapVinci Plans & Pricing',
    body: [
      'TapVinci offers two primary plans on a one-time payment basis with no recurring monthly subscription: Digital Only (₱399) for a custom digital profile page and QR pass, and Card + Digital (₱799) which includes a physical TapVinci NFC card (Black or White edition with QR on the back) plus your digital profile.',
      'Founders Club lifetime profile hosting applies to the first 200 verified paid customers. Legacy pricing on historical pre-sale cards remains honored as originally issued.',
    ],
  },
  {
    title: '2. Payment Verification & Activation',
    body: [
      'Online payments via GCash or Maya undergo manual verification using your submitted reference number and receipt proof before profile activation. Pre-claimed physical NFC cards unlocked via /c/[cardId] claim links bypass payment and activate immediately upon setup.',
    ],
  },
  {
    title: '3. Physical Card Fulfillment & Shipping (Philippines)',
    body: [
      'Card + Digital orders ship within the Philippines via supported couriers (such as Lalamove, J&T Express, or LBC). Customers are responsible for providing accurate recipient names, mobile numbers, and delivery addresses. Shipping fees may vary by courier and destination.',
      'Printed or pre-programmed physical NFC cards remain permanently tied to their assigned claim link or handle.',
    ],
  },
  {
    title: '4. Usernames, Profiles & Acceptable Use',
    body: [
      'You represent that all text, logos, photos, links, and payment QR codes published on your TapVinci profile belong to you or are authorized for use. Reserved system routes (such as admin, dashboard, create, privacy, or terms) cannot be registered as profile usernames.',
      'TapVinci reserves the right to suspend or deactivate profiles involved in impersonation, phishing, fraudulent payment QR schemes, spam, or unlawful activity under Philippine law.',
    ],
  },
  {
    title: '5. Reviews & Exchange Contact Leads',
    body: [
      'Public profile reviews submitted by visitors undergo moderation before appearing on a profile card. Leads submitted through Exchange Contact are provided strictly for legitimate personal or business networking.',
    ],
  },
  {
    title: '6. Service Availability & Contact',
    body: [
      'We strive for continuous uptime of TapVinci digital cards and NFC redirects, though brief maintenance windows or third-party infrastructure outages may occur. These Terms are governed by the laws of the Republic of the Philippines.',
    ],
  },
] as const

export default function TermsPage() {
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
              Legal &amp; Service Terms
            </p>
            <h1
              className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl"
              style={{ fontFamily: 'var(--font-fraunces), Georgia, serif' }}
            >
              Terms of Service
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
                Support &amp; Order Inquiries
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                Need help with an NFC card or profile? Email{' '}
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
