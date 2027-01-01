import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { Fraunces, DM_Sans } from 'next/font/google'
import FaqAccordion from '../components/home/FaqAccordion'
import ShareCard from '../components/home/ShareCard'
import FlowSections from '../components/home/FlowSections'
import TapSandbox from '../components/home/TapSandbox'
import FlipCard from '../components/home/FlipCard'
import { ICONS } from '../components/home/icons'
import SiteFooter from '../components/SiteFooter'
import Dial from '../components/Dial'
import HamburgerMenu from '../components/HamburgerMenu'
import Pricing from '../components/Pricing'
import IntroWrapper from '../components/IntroWrapper' // <-- NEW IMPORT
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { getPaymentStatus, isDemoProfile, type AdminProfileRow } from '@/lib/admin-helpers'

export const revalidate = 60

const fraunces = Fraunces({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-fraunces', display: 'swap' })
const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dmsans', display: 'swap' })

// ---- Edit these in one place ----
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')

const HOME_TITLE = 'TapVinci | NFC Digital Business Card Philippines - Tap. Connect. Remember.'
const HOME_DESCRIPTION =
  'Premium NFC digital business cards in the Philippines. Tap to share your profile, links and contact. Digital Only \u20b1399, Card + Digital \u20b1799. Pay via GCash or Maya. No monthly fee.'

export const metadata: Metadata = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    siteName: 'TapVinci',
    locale: 'en_PH',
    images: [
      {
        url: '/logo.png',
        width: 1200,
        height: 630,
        alt: 'TapVinci - NFC Digital Business Card Philippines',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: ['/logo.png'],
  },
}
const CONTACT_EMAIL = 'hello.tapvinci@gmail.com'
const SOCIALS = [
  { key: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/tapvinci/', icon: 'fa-brands fa-facebook-f' },
  { key: 'instagram', label: 'Instagram', href: 'https://instagram.com/tapvinci', icon: 'fa-brands fa-instagram' },
  { key: 'tiktok', label: 'TikTok', href: 'https://www.tiktok.com/@tapvinci0', icon: 'fa-brands fa-tiktok' },
  { key: 'messenger', label: 'Messenger', href: 'https://m.me/tapvinci', icon: 'fa-brands fa-facebook-messenger' },
]

function SectionHead({ label, title, id }: { label: string; title: string; id?: string }) {
  return (
    <div className="tv-head tv-rise">
      <p className="tv-label"><span className="tv-label-line" aria-hidden="true" />{label}</p>
      <h2 id={id} className="tv-h2">{title}</h2>
    </div>
  )
}

async function getRealPaidCount(): Promise<number> {
  try {
    const admin = createSupabaseAdmin()
    const { data, error } = await admin
      .from('profiles')
      .select('username, is_demo, is_admin, role, is_active, payment_status')

    if (error || !Array.isArray(data)) return 0

    return (data as AdminProfileRow[]).filter(
      (row) =>
        row.is_active !== false &&
        !isDemoProfile(row) &&
        getPaymentStatus(row) === 'paid'
    ).length
  } catch {
    return 0
  }
}

export default async function Home() {
  const paidRealCount = await getRealPaidCount()

  return (
    <IntroWrapper> {/* <-- WRAPPER ADDED HERE */}
      <main className={`tv-home ${fraunces.variable} ${dmSans.variable}`}>
        <HamburgerMenu />
        <div className="tv-vignette" aria-hidden="true" />

        {/* 1. HERO */}
        <section className="tv-hero" id="top" style={{ overflowX: 'clip', maxWidth: '100vw' }}>
          <div className="tv-hero-art" aria-hidden="true">
            <span className="tv-orb" />
            <span className="tv-ripple" /><span className="tv-ripple" /><span className="tv-ripple" />
            <Dial className="tv-bezel" withTicks />
          </div>
          <div className="tv-wrap tv-hero-inner" style={{ width: '100%', maxWidth: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', overflowX: 'clip' }}>
            <p className="tv-est tv-in" style={{ ['--d' as string]: '0s' }}></p>
           <div className="tv-logo tv-in" style={{ ['--d' as string]: '.15s', marginBottom: '12px', width: '100%', maxWidth: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' } as any} aria-label="TapVinci">
              <Image src="/logo.png" alt="TapVinci" width={400} height={100} className="h-20 md:h-24 w-auto max-w-[85vw] object-contain mx-auto" style={{ maxWidth: '85vw' }} priority />
            </div>
            <h1 className="tv-hero-h1 tv-in" style={{ ['--d' as string]: '.26s', fontSize: 'clamp(34px, 9vw, 69px)', whiteSpace: 'normal', overflowWrap: 'break-word', wordBreak: 'keep-all', textAlign: 'center', maxWidth: '100%', lineHeight: 1.05 }}>
              <span style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>NFC Digital Business Card Philippines - </span>
              <span>Tap.</span> <span>Connect.</span> <em>Remember.</em>
            </h1>
            <p className="tv-hero-sub tv-in" style={{ ['--d' as string]: '.4s' }}></p>
            <div className="tv-hero-actions tv-in" style={{ ['--d' as string]: '.52s' }}>
              <Link href="/create" className="tv-btn tv-btn-gold">Create a Profile</Link>
              <Link href="/shuashushu" className="tv-btn tv-btn-glass">View Demo</Link>
            </div>
            <p className="tv-tagline tv-in" style={{ ['--d' as string]: '.66s' }}>A NEW STANDARD OF INTRODUCTION • MADE TO CONNECT • PHILIPPINES 2026</p>
          </div>
        </section>

        {/* 3. ABOUT */}
        <section className="tv-section" id="about" aria-labelledby="about-title">
          <div className="tv-wrap tv-about">
            <div className="tv-about-copy">
              <SectionHead label="About TapVinci" title="A better way to make an introduction." id="about-title" />
              <p className="tv-lead tv-rise">TapVinci is a Philippines-based brand. <br/> It offers digital calling card with landing pages, so people can share contact details <br/> and links with a single tap.</p>
              <p className="tv-p tv-rise">We help professionals and local businesses get noticed — Our goal is simple: make it personal, modern, and easy to share.</p>
              <p className="tv-sign tv-rise"><span>Shua Vallinas</span><small>Founder, TapVinci</small></p>
            </div>
            <figure className="tv-codex tv-rise" aria-hidden="true">
              <svg viewBox="-12 -12 634 401" fill="none">
                <g stroke="#D4AF37" strokeOpacity="0.16" strokeWidth="0.8">
                  <rect x="0" y="0" width="610" height="377" />
                  <rect x="0" y="0" width="377" height="377"/><rect x="377" y="0" width="233" height="233"/><rect x="466" y="233" width="144" height="144"/><rect x="377" y="288" width="89" height="89"/><rect x="377" y="233" width="55" height="55"/><rect x="432" y="233" width="34" height="34"/><rect x="445" y="267" width="21" height="21"/><rect x="432" y="275" width="13" height="13"/><rect x="432" y="267" width="8" height="8"/>
                </g>
                <g stroke="#D4AF37" strokeOpacity="0.12" strokeWidth="0.6" strokeDasharray="3 5">
                  <circle cx="188.5" cy="188.5" r="188.5" />
                  <path d="M0 0 L610 377 M0 377 L610 0" />
                </g>
                <path className="tv-spiral" pathLength="1" d="M0 377 A377 377 0 0 1 377 0 A233 233 0 0 1 610 233 A144 144 0 0 1 466 377 A89 89 0 0 1 377 288 A55 55 0 0 1 432 233 A34 34 0 0 1 466 267 A21 21 0 0 1 445 288 A13 13 0 0 1 432 275 A8 8 0 0 1 440 267" stroke="#E8C766" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="440" cy="267" r="3" fill="#FFC21C" />
              </svg>
              <figcaption>φ&nbsp;1.618 · Tap for tech, Vinci for craft</figcaption>
            </figure>
          </div>
        </section>

        <div className="tv-divider" aria-hidden="true"><i /></div>

        {/* 4. WHAT WE OFFER -> HOW IT WORKS (one connected flow) */}
        <FlowSections />

        <div className="tv-divider" aria-hidden="true"><i /></div>

        {/* 5. INTERACTIVE TAP SANDBOX */}
        <TapSandbox />

        <div className="tv-divider" aria-hidden="true"><i /></div>

        {/* 6. FOLLOW + SHARE */}
        <section className="tv-section" id="follow" aria-labelledby="follow-title">
          <div className="tv-wrap">
            <SectionHead label="Follow" title="Social media" id="follow-title" />
            <div className="tv-social-grid">
              {SOCIALS.map((s) => (
                <a key={s.key} href={s.href} target="_blank" rel="noopener noreferrer" className={`tv-social tv-social-${s.key} tv-rise`}>
                  <span className="tv-social-chip"><i className={s.icon} aria-hidden="true" /></span>
                  <span className="tv-social-name">{s.label}</span>
                  <i className="fa-solid fa-arrow-up-right-from-square tv-social-go" aria-hidden="true" />
                </a>
              ))}
            </div>

            <div className="tv-share-grid">
              <ShareCard url={`${SITE_URL}/`} />
              <div className="tv-cardviz tv-rise">
                <FlipCard />
              </div>
            </div>
          </div>
        </section>

        <div className="tv-divider" aria-hidden="true"><i /></div>

        {/* 7. NFC HELP */}
        <section className="tv-section" id="faq" aria-labelledby="faq-title">
          <div className="tv-wrap tv-faq-wrap">
            <SectionHead label="NFC help" title="Quick answers" id="faq-title" />
            <FaqAccordion />
          </div>
        </section>

        <div className="tv-divider" aria-hidden="true"><i /></div>

         {/* 4b. PRICING (components/Pricing.tsx) */}
        <Pricing contactEmail={CONTACT_EMAIL} paidRealCount={paidRealCount} />

        <div className="tv-divider" aria-hidden="true"><i /></div>

        {/* 8. REVIEWS - MOVED TO VERY BOTTOM - TRUST ANCHOR BEFORE FOOTER - APPLE-LEVEL SOCIAL PROOF */}
        <section className="tv-section tv-reviews-teaser" id="reviews-teaser" aria-labelledby="reviews-teaser-title">
          <div className="tv-wrap">
            <div className="tv-reviews-teaser-inner">
              <SectionHead label="Reviews" title="What people say" id="reviews-teaser-title" />
              <div className="tv-reviews-teaser-card tv-rise">
                <div className="tv-reviews-teaser-stars">
                  <span className="tv-reviews-teaser-avg"></span>
                  <span className="tv-reviews-teaser-stars-icons">
                    <i className="fa-solid fa-star"></i>
                    <i className="fa-solid fa-star"></i>
                    <i className="fa-solid fa-star"></i>
                    <i className="fa-solid fa-star"></i>
                    <i className="fa-solid fa-star"></i>
                  </span>
                  <span className="tv-reviews-teaser-count"></span>
                </div>
                <p className="tv-reviews-teaser-text">"We're just launching TapVinci's Founders Club. First 200 Members get lifetime access and their review will be featured here."</p>
                <p className="tv-reviews-teaser-author"></p>
                <div className="tv-reviews-teaser-actions">
                  <Link href="/reviews" className="tv-btn tv-btn-gold">
                    <i className="fa-solid fa-star" style={{ marginRight: '8px' }}></i> Leave a Review
                  </Link>
                  <Link href="/reviews" className="tv-btn tv-btn-glass">
                    Read All Reviews
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="tv-divider" aria-hidden="true"><i /></div>

        {/* Footer - COPIED FROM MAIN SITE - EXACT SAME */}
        <SiteFooter copyright="© 2026 TapVinci • Philippines. All rights reserved." />
      </main>
    </IntroWrapper>
  )
}