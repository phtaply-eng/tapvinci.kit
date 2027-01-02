'use client'

import { useRouter } from 'next/navigation'

type PlanFeature = { key: string; desc?: string }

const DIGITAL_FEATURES: PlanFeature[] = [
  { key: 'Profile', desc: 'tapvinci.vercel.app/username' },
  { key: 'All 6 themes', desc: 'Black Gold, Midnight Purple, Ocean Blue, Forest Green, Sunset Pink, Sunrise Orange' },
  { key: 'Social links', desc: 'unlimited' },
  { key: 'Gallery, Contact', desc: '+ Google Maps' },
  { key: 'Education', desc: 'school, course and year level' },
  { key: 'Spotify profile song', desc: 'play your track on your card' },
  { key: 'Tap count + streak', desc: 'see your activity at a glance' },
  { key: 'GCash / Maya QR', desc: 'accept payments instantly' },
  { key: 'QR code', desc: 'to print or share' },
  { key: 'Self-service edit', desc: 'anytime' },
  { key: 'Live Preview', desc: 'see changes before saving' },
]

const CARD_FEATURES: PlanFeature[] = [
  { key: 'Profile — tapvinci.vercel.app/username' },
  { key: 'Lifetime profile', desc: 'Founders Club, no renewal' },
  { key: 'Premium NFC card', desc: 'Black or White + QR on the back' },
  { key: 'All 6 themes', desc: 'Black Gold, Midnight Purple, Ocean Blue, Forest Green, Sunset Pink, Sunrise Orange' },
  { key: 'Social links', desc: 'unlimited' },
  { key: 'Gallery, Contact', desc: '+ Google Maps' },
  { key: 'Education', desc: 'school, course and year level' },
  { key: 'Spotify profile song', desc: 'play your track on your card' },
  { key: 'Tap count + streak', desc: 'see your activity at a glance' },
  { key: 'GCash / Maya QR', desc: 'accept payments instantly' },
  { key: 'QR code', desc: 'to print or share' },
  { key: 'Self-service edit', desc: 'anytime' },
  { key: 'Live Preview', desc: 'see changes before saving' },
  { key: 'Tap + Scan', desc: 'works on all phones' },
  { key: 'No app needed', desc: 'nothing to install' },
  { key: 'Ships anywhere PH', desc: 'Lalamove / J&T / LBC (calculated at checkout)' },
  { key: 'Instant activation', desc: 'tap-ready in minutes' },
]

type ComparisonRow = { name: string; digital: boolean; pro: boolean }

const COMPARISON: ComparisonRow[] = [
  { name: 'Profile on tapvinci.vercel.app/username', digital: true, pro: true },
  { name: 'All 6 themes', digital: true, pro: true },
  { name: 'Social links — unlimited', digital: true, pro: true },
  { name: 'Gallery, Contact + Google Maps', digital: true, pro: true },
  { name: 'GCash / Maya QR', digital: true, pro: true },
  { name: 'Education — school, course and year level', digital: true, pro: true },
  { name: 'Spotify profile song', digital: true, pro: true },
  { name: 'Tap count + streak', digital: true, pro: true },
  { name: 'QR code to print', digital: true, pro: true },
  { name: 'Self-edit anytime + Live Preview', digital: true, pro: true },
  { name: 'NFC card', digital: false, pro: true },
  { name: 'Lifetime profile — Founders Club, no renewal', digital: true, pro: true },
  { name: 'Tap + Scan — all phones', digital: false, pro: true },
  { name: 'No app needed', digital: true, pro: true },
  { name: 'Ships anywhere PH', digital: false, pro: true },
]

function FeatureList({ features }: { features: PlanFeature[] }) {
  return (
    <ul className="flex flex-1 flex-col gap-y-3.5">
      {features.map((feature) => (
        <li key={feature.key} className="flex items-start gap-3">
          <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-[#D4AF37]" aria-hidden="true" />
          <p className="text-[13px] leading-6 text-white/45">
            <span className="font-semibold text-white">{feature.key}</span>
            {feature.desc ? ` — ${feature.desc}` : ''}
          </p>
        </li>
      ))}
    </ul>
  )
}

function Check({ on, tone }: { on: boolean; tone: 'muted' | 'gold' }) {
  if (!on) {
    return (
      <span className="text-[13px] leading-none text-white/20" aria-label="Not included">
        —
      </span>
    )
  }

  return (
    <span
      className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
        tone === 'gold' ? 'bg-[#D4AF37]/15 text-[#D4AF37]' : 'bg-white/[0.04] text-white/35'
      }`}
      aria-label="Included"
    >
      ✓
    </span>
  )
}

type CtaStyle = 'outline' | 'gold-outline' | 'solid'

const CTA_CLASS: Record<CtaStyle, string> = {
  outline:
    'border border-white/20 text-white hover:border-[#D4AF37] hover:text-[#D4AF37] hover:bg-white/5',
  'gold-outline':
    'border border-[#D4AF37]/60 text-[#D4AF37] hover:bg-[#D4AF37]/10 hover:border-[#D4AF37]',
  solid:
    'bg-[#D4AF37] text-black shadow-[0_8px_32px_rgba(212,175,55,0.4)] hover:bg-[#FFC21C] hover:shadow-[0_0_20px_rgba(212,175,55,0.3),0_12px_40px_rgba(212,175,55,0.55)]',
}

function PlanCard({
  featured = false,
  badge,
  title,
  kicker,
  price,
  priceNote,
  roiNote,
  intro,
  features,
  cta,
  ctaStyle,
  onSelect,
  footnote,
}: {
  featured?: boolean
  badge?: string
  title: string
  kicker: string
  price: string
  priceNote: string[]
  roiNote?: string
  intro?: string
  features: PlanFeature[]
  cta: string
  ctaStyle: CtaStyle
  onSelect: () => void
  footnote: string
}) {
  const shell = featured
    ? 'card-glow border-[#D4AF37]/40 bg-[#131313] shadow-[0_20px_60px_rgba(0,0,0,0.5),0_0_60px_rgba(212,175,55,0.18),0_0_100px_rgba(212,175,55,0.08),inset_0_1px_0_rgba(212,175,55,0.1)] hover:border-[#D4AF37]/60 hover:shadow-[0_30px_80px_rgba(0,0,0,0.6),0_0_80px_rgba(212,175,55,0.28),0_0_140px_rgba(212,175,55,0.12),inset_0_1px_0_rgba(212,175,55,0.18)]'
    : 'border-[#1E1E1E] bg-[#121212] shadow-[0_20px_60px_rgba(0,0,0,0.5)] hover:border-white/20'

  return (
    <div className="relative mx-auto w-full max-w-[380px]">
      {featured && (
        <div
          className="pointer-events-none absolute -inset-[1px] rounded-[28px] bg-gradient-to-b from-[#D4AF37]/20 to-transparent blur-[1px]"
          aria-hidden="true"
        />
      )}

      <article
        className={`pricing-card-tall relative flex min-h-[720px] w-full max-w-[380px] flex-col justify-between rounded-[28px] border p-10 pb-10 pt-12 backdrop-blur-xl transition-all duration-500 hover:-translate-y-1.5 ${shell}`}
      >
        {badge && (
          <span className="absolute -top-3 right-6 rounded-full bg-[#D4AF37] px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-black shadow-[0_8px_24px_rgba(212,175,55,0.45)]">
            {badge}
          </span>
        )}

        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="pv-serif text-[22px] font-semibold leading-tight text-white">{title}</h3>
              <p className="mt-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">{kicker}</p>
            </div>
            <span
              className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#2A2A2C]"
              aria-hidden="true"
            >
              <span
                className={
                  featured
                    ? 'h-1.5 w-1.5 animate-pulse rounded-full bg-[#D4AF37] shadow-[0_0_8px_rgba(212,175,55,0.9)]'
                    : 'h-1.5 w-1.5 rounded-full bg-white/25'
                }
              />
            </span>
          </div>

          <div className="mt-8 flex items-end justify-between gap-4">
            <span className="pv-serif text-[42px] font-bold leading-none text-white">{price}</span>
            <span className="pb-1 text-right text-[11px] font-normal leading-[1.4] text-white/40">
              {priceNote.map((line, i) => (
                <span key={line}>
                  {i > 0 && <br />}
                  {line}
                </span>
              ))}
            </span>
          </div>

          {roiNote && (
            <p className="mt-3 text-[11px] font-medium leading-relaxed text-[#E8C766]/85">
              {roiNote}
            </p>
          )}

          <div
            className={`my-6 h-px w-full bg-gradient-to-r ${
              featured
                ? 'from-[#D4AF37]/40 via-[#D4AF37]/15 to-transparent'
                : 'from-[#D4AF37]/10 via-[#222] to-[#222]'
            }`}
            aria-hidden="true"
          />

          {intro && (
            <p className="mb-5 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#D4AF37]/60">{intro}</p>
          )}

          <FeatureList features={features} />
        </div>

        <div className="mt-auto pt-8">
          <button
            onClick={onSelect}
            className={`block w-full cursor-pointer rounded-full py-4 text-center text-[12px] font-bold uppercase tracking-[0.15em] transition-all ${CTA_CLASS[ctaStyle]}`}
          >
            {cta}
          </button>
          <p className="mt-3 text-center text-[10px] font-normal text-white/30">{footnote}</p>
        </div>
      </article>
    </div>
  )
}

export default function Pricing({
  contactEmail = 'hello.tapvinci@gmail.com',
  paidRealCount = 0,
}: {
  contactEmail?: string
  paidRealCount?: number
}) {
  const router = useRouter()
  const remainingFounders =
    paidRealCount >= 10 ? Math.max(0, 200 - paidRealCount) : 200
  const foundersLeftLabel = `#${remainingFounders}/200 left`

  // Professional flow: the dashboard + PaymentModal handles both products.
  const handleSelect = (pkg: 'digital_only' | 'card_digital', price: '399' | '799') => {
    try {
      localStorage.setItem('selected_package', pkg)
      localStorage.setItem('selected_price', price)
    } catch {}
    router.push(`/create?package=${pkg}&price=${price}&new=true`)
  }

  const digitalCard = (
    <PlanCard
      key="digital"
      title="Digital Only"
      kicker="Starter Profile · Professionals"
      price="₱399"
      priceNote={['one-time • Founders', 'Lifetime', foundersLeftLabel]}
      features={DIGITAL_FEATURES}
      cta="Start with Digital"
      ctaStyle="outline"
      onSelect={() => handleSelect('digital_only', '399')}
      footnote="Instant activation"
    />
  )

  const proCard = (
    <PlanCard
      key="pro"
      featured
      badge="Best Seller"
      title="Card + Digital"
      kicker="Professional · Complete Studio"
      price="₱799"
      priceNote={['one-time • Founders', 'Lifetime', foundersLeftLabel]}
      roiNote="500 paper cards = ₱2,500+ recurring · 1 TapVinci card = ₱799 once"
      intro="Everything in Digital Only, plus"
      features={CARD_FEATURES}
      cta="Get Card + Digital"
      ctaStyle="solid"
      onSelect={() => handleSelect('card_digital', '799')}
      footnote="Ships within 2–3 days"
    />
  )

  const plans = [digitalCard, proCard]

  const columns = [
    { key: 'digital' as const, label: 'Digital Only', tone: 'muted' as const },
    { key: 'pro' as const, label: 'Card + Digital', tone: 'gold' as const },
  ]
  const rows = COMPARISON
  const gridCols = { gridTemplateColumns: `1.5fr repeat(${columns.length}, 1fr)` }

  const messengerBase = (
    process.env.NEXT_PUBLIC_MESSENGER_LINK || 'https://m.me/tapvinci'
  ).trim()
  const inquiryPrefill =
    "Hi TapVinci! I'd like to inquire about bulk Black & White TapVinci NFC cards for our team or event."
  const messengerInquiryHref = (() => {
    try {
      const parsed = new URL(messengerBase)
      parsed.searchParams.set('text', inquiryPrefill)
      return parsed.toString()
    } catch {
      const sep = messengerBase.includes('?') ? '&' : '?'
      return `${messengerBase}${sep}text=${encodeURIComponent(inquiryPrefill)}`
    }
  })()

  return (
    <section id="pricing" className="pv-mont bg-[#050505] px-6 py-24">
      {/* Header */}
      <div className="text-center">
        <div className="flex items-center justify-center gap-3">
          <span className="h-px w-5 bg-[#D4AF37]/30" aria-hidden="true" />
          <span className="text-[10px] font-semibold uppercase tracking-[3px] text-[#D4AF37]">Pricing</span>
          <span className="h-px w-5 bg-[#D4AF37]/30" aria-hidden="true" />
        </div>

        <h2 className="pv-serif mt-6 text-[36px] font-normal leading-tight text-[#F5F1E8] md:text-[48px]">
          Simple, premium,
          <br />
          <span className="pv-serif-italic">no monthly.</span>
        </h2>

        <p className="mt-5 text-[14px] font-normal leading-[1.7] text-[#F5F1E8]/60">
          ✦ FOUNDERS CLUB — Lifetime for first 200 customers
        </p>
      </div>

      {/* Cards */}
      <div className="mx-auto mt-16 grid max-w-[900px] justify-center gap-8 md:grid-cols-2">
        {plans}
      </div>

      {/* Teams, Companies & Events Inquiry Tier */}
      <div className="mx-auto mt-10 max-w-[900px] rounded-[24px] border border-[#D4AF37]/30 bg-[#121214]/90 p-6 sm:p-8 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(212,175,55,0.1),0_20px_50px_rgba(0,0,0,0.45)]">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl space-y-2.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
              Bulk Orders
            </p>
            <h3 className="pv-serif text-2xl font-semibold text-white">
              Teams, Companies &amp; Events
            </h3>
            <p className="text-xs leading-relaxed text-zinc-400">
              Need 5–100+ TapVinci Black or White NFC cards for your team, real estate group, or event? Message us for bulk rates and done-for-you setup.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-[11px] font-medium text-zinc-300">
              {[
                'Bulk discount pricing',
                'Signature Black & White cards',
                'Done-for-you team setup',
                'Batch PH delivery (Lalamove / LBC)',
              ].map((perk) => (
                <span key={perk} className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37]" aria-hidden="true" />
                  {perk}
                </span>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-stretch sm:items-start md:items-end gap-2">
            <a
              href={messengerInquiryHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                background: 'linear-gradient(135deg, #00B2FF 0%, #006AFF 55%, #7A5CFF 100%)',
              }}
              className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-center text-xs font-bold uppercase tracking-[0.12em] text-white shadow-[0_8px_28px_rgba(0,106,255,0.42)] transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <i className="fa-brands fa-facebook-messenger text-base" aria-hidden="true" />
              <span>Inquire on Messenger</span>
            </a>
            <a
              href={`mailto:${contactEmail}?subject=${encodeURIComponent('TapVinci Team / Bulk Card Inquiry')}`}
              className="text-center text-[11px] font-medium text-zinc-400 underline-offset-2 hover:text-[#E8C766] hover:underline md:pr-2"
            >
              or email {contactEmail}
            </a>
          </div>
        </div>
      </div>

      {/* Comparison table */}
      <div className="comparison-table mx-auto mt-16 max-w-[900px] overflow-hidden rounded-[24px] border border-[#1E1E1E] bg-[#121212]/50 backdrop-blur">
        <div className="overflow-x-auto">
          <div className="min-w-[560px]">
            {/* Header row */}
            <div className="grid items-center gap-4 border-b border-[#1E1E1E] bg-[#0F0F0F] px-6 py-6" style={gridCols}>
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/35">Feature</span>
              {columns.map((c) => (
                <span
                  key={c.key}
                  className={`text-center text-[11px] font-semibold uppercase tracking-[0.2em] ${
                    c.tone === 'gold' ? 'text-[#D4AF37]' : 'text-white/40'
                  }`}
                >
                  {c.label}
                </span>
              ))}
            </div>

            {/* Feature rows */}
            {rows.map((row, index) => (
              <div
                key={row.name}
                className={`grid items-center gap-4 px-6 py-4 transition-colors hover:bg-[#151515] ${
                  index !== rows.length - 1 ? 'border-b border-[#1A1A1A]' : ''
                }`}
                style={gridCols}
              >
                <div className="flex items-center gap-3">
                  <span className="h-1 w-1 shrink-0 rounded-full bg-[#D4AF37]/70" aria-hidden="true" />
                  <span className="text-[13px] leading-6 text-white/55">{row.name}</span>
                </div>
                {columns.map((c) => (
                  <div key={c.key} className="flex justify-center">
                    <Check on={row[c.key]} tone={c.tone} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Founders note */}
      <div className="mx-auto mt-8 flex max-w-[900px] flex-col gap-4 rounded-[12px] border border-white/5 bg-[#121212]/60 px-6 py-4 sm:flex-row sm:items-center">
        <div className="flex shrink-0 items-center gap-2 text-[9px] font-semibold uppercase tracking-[1px] text-white/40">
          <span className="h-1 w-1 rounded-full bg-[#D4AF37]/60" aria-hidden="true" />
        </div>
        <p className="text-[11px] font-normal leading-relaxed text-white/50">
          <span className="font-semibold text-white">Founders Club</span>. Lifetime access for the first 200 customers. One payment, your profile stays live forever. No renewal, ever. Your data stays yours.
        </p>
      </div>
    </section>
  )
}