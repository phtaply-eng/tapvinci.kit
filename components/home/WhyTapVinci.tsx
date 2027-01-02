import { SectionHead } from './SectionHead'

const PAPER_POINTS = [
  'Hand over paper that gets lost or thrown away',
  'People forget to save your number manually',
  'Change phone number or job → pay to reprint everything',
  'Zero way to capture their contact back',
] as const

const TAPVINCI_POINTS = [
  'One tap opens your interactive digital card instantly',
  'Saved to iPhone/Android Contacts in 1 tap (even in Messenger/IG)',
  'Update links, photos, and status anytime for free',
  'Two-way Exchange Contact captures warm leads to your CRM',
] as const

const AUDIENCES = [
  'Founders',
  'Realtors',
  'Sales Reps',
  'Business Owners',
  'Freelancers',
  'Creators',
  'Consultants',
  'Agencies',
  'Students',
  'Coaches',
] as const

export default function WhyTapVinci() {
  return (
    <section
      id="why-tapvinci"
      aria-labelledby="why-tapvinci-title"
      className="tv-section pv-mont relative overflow-x-clip"
    >
      <div className="tv-wrap">
        <SectionHead
          label="The Difference"
          title="Why professionals switch to TapVinci."
          id="why-tapvinci-title"
        />

        {/* Top: Paper vs TapVinci Side-by-Side Bento Comparison */}
        <div className="grid gap-5 md:grid-cols-2">
          {/* Left Card: Paper Cards (muted) */}
          <article className="rounded-[24px] border border-white/[0.07] bg-[#121214]/75 p-6 sm:p-7 backdrop-blur-md">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                  Old Standard
                </p>
                <h3 className="pv-serif mt-1 text-xl font-semibold text-zinc-300">
                  Paper Cards
                </h3>
              </div>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Disposable
              </span>
            </div>

            <ul className="mt-5 space-y-3.5">
              {PAPER_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[10px] font-bold text-zinc-500"
                    aria-hidden="true"
                  >
                    ✕
                  </span>
                  <span className="text-[13px] leading-relaxed text-zinc-400">{point}</span>
                </li>
              ))}
            </ul>
          </article>

          {/* Right Card: TapVinci (gold glow Bento) */}
          <article className="rounded-[24px] border border-[#D4AF37]/40 bg-[#121214]/95 p-6 sm:p-7 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.5),0_0_50px_rgba(212,175,55,0.12),inset_0_1px_0_rgba(212,175,55,0.12)]">
            <div className="flex items-center justify-between gap-3 border-b border-[#D4AF37]/15 pb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                  Modern Standard
                </p>
                <h3 className="pv-serif mt-1 text-xl font-semibold text-white">
                  TapVinci
                </h3>
              </div>
              <span className="rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#E8C766]">
                Lifetime Craft
              </span>
            </div>

            <ul className="mt-5 space-y-3.5">
              {TAPVINCI_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[10px] font-bold text-[#D4AF37]"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <span className="text-[13px] leading-relaxed text-zinc-100">{point}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>

        {/* Bottom: Built for people who meet people strip */}
        <div className="mt-6 rounded-2xl border border-white/[0.08] bg-[#121214]/80 px-5 py-5 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="flex flex-col items-center gap-3.5 text-center sm:flex-row sm:justify-between sm:text-left">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D4AF37] shrink-0">
              Built for people who meet people
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
              {AUDIENCES.map((role) => (
                <span
                  key={role}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold text-zinc-200 transition hover:border-[#D4AF37]/40 hover:text-[#E8C766]"
                >
                  {role}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
