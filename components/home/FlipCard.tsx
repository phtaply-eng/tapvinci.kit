'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import Image from 'next/image'

const TAGLINE = 'A NEW STANDARD OF INTRODUCTION • MADE TO CONNECT • PHILIPPINES 2026'
const DURATION = 1800 // ms - keep in sync with --flip-ms in globals.css

const TECH_SPECS = [
  { label: 'Chip', value: 'NTAG215 · 504 Bytes' },
  { label: 'Frequency', value: '13.56 MHz · No App' },
  { label: 'Size', value: '8.5 × 5.3 cm · PVC' },
  { label: 'Finish', value: 'Black & White · QR Back' },
] as const

function XRayBlueprintOverlay({ active }: { active: boolean }) {
  const uid = useId()
  const gradId = `tv-copper-grad-${uid}`
  const glowId = `tv-copper-glow-${uid}`

  return (
    <div
      className={`tv-xray-overlay ${active ? 'is-active' : ''}`}
      aria-hidden="true"
    >
      <div className="tv-xray-grid" />
      <div className="tv-xray-scan" />
      <svg
        viewBox="0 0 360 227"
        fill="none"
        className="tv-xray-svg"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFE082" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#B8860B" />
          </linearGradient>
          <filter id={glowId} x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle corner blueprint registration marks */}
        <path
          d="M12 22V12H22 M338 12H348V22 M12 205V215H22 M338 215H348V205"
          stroke="#D4AF37"
          strokeOpacity="0.35"
          strokeWidth="1"
        />

        {/* 5 tight concentric copper NFC antenna windings around the perimeter */}
        <g filter={`url(#${glowId})`} stroke={`url(#${gradId})`} strokeLinecap="round" strokeLinejoin="round">
          <rect x="16" y="16" width="328" height="195" rx="16" strokeWidth="1.45" strokeOpacity="0.95" />
          <rect x="21.5" y="21.5" width="317" height="184" rx="13" strokeWidth="1.3" strokeOpacity="0.85" />
          <rect x="27" y="27" width="306" height="173" rx="10.5" strokeWidth="1.15" strokeOpacity="0.72" />
          <rect x="32.5" y="32.5" width="295" height="162" rx="8.5" strokeWidth="1.05" strokeOpacity="0.6" />
          <rect x="38" y="38" width="284" height="151" rx="6.5" strokeWidth="0.95" strokeOpacity="0.48" />
        </g>

        {/* Real backlit hairpin leads & crossover bridge connected to upper-right die */}
        <g filter={`url(#${glowId})`} stroke="#E8C766" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Upper horizontal hairpin loop extending left from die */}
          <path d="M236 47 H192 C187 47 187 51 192 51 H236" strokeOpacity="0.9" />
          {/* Lower horizontal hairpin loop extending left from die */}
          <path d="M236 62 H192 C187 62 187 66 192 66 H236" strokeOpacity="0.9" />
          {/* Crossover bridge curving cleanly from right of die into the coil windings */}
          <path d="M254 49 H269 C275 49 280 42 280 35" strokeOpacity="0.85" />
          <path d="M254 62 H271 C279 62 287 54 287 40" strokeOpacity="0.75" />
          <path d="M245 70 C248 77 254 80 264 80" strokeOpacity="0.75" />
        </g>

        {/* Real NTAG215 dark rectangular microchip die on upper-right edge */}
        <g filter={`url(#${glowId})`}>
          <rect
            x="236"
            y="43"
            width="18"
            height="27"
            rx="4.5"
            fill="#0D0E12"
            stroke="#E8C766"
            strokeWidth="1.25"
          />
          <rect
            x="239.5"
            y="46.5"
            width="11"
            height="20"
            rx="2.5"
            fill="rgba(212, 175, 55, 0.1)"
            stroke="#D4AF37"
            strokeWidth="0.6"
            strokeOpacity="0.55"
          />
        </g>

        {/* Micro blueprint telemetry label */}
        <text
          x="245"
          y="96"
          textAnchor="middle"
          fill="#E8C766"
          fillOpacity="0.78"
          fontSize="6.2"
          fontWeight="700"
          letterSpacing="1.4"
        >
          NTAG215 DIE · 13.56 MHz
        </text>
        <text
          x="180"
          y="200"
          textAnchor="middle"
          fill="#D4AF37"
          fillOpacity="0.68"
          fontSize="5.8"
          fontWeight="600"
          letterSpacing="1.5"
        >
          5-TURN COPPER NFC COIL
        </text>
      </svg>
    </div>
  )
}

function Face({ back, xray }: { back?: boolean; xray: boolean }) {
  return (
    <div
      className={`tv-flip-face ${back ? 'tv-flip-back' : 'tv-flip-front'} ${
        xray ? 'is-xray' : ''
      }`}
      aria-hidden={back ? true : undefined}
    >
      <span className="tv-nfc-sheen" />
      <XRayBlueprintOverlay active={xray} />
      <div className="tv-nfc-top relative z-10">
        <span className="tv-nfc-logo">
          <Image
            src="/logo.png"
            alt=""
            width={140}
            height={32}
            className="h-7 md:h-8 w-auto object-contain"
          />
        </span>
      </div>
      <p className="tv-nfc-foot relative z-10">{TAGLINE}</p>
    </div>
  )
}

/** TapVinci card: click / Enter / Space -> spins 2-4 full turns and lands on the other side (black <-> white). */
export default function FlipCard() {
  const [mode, setMode] = useState<'craft' | 'xray'>('craft')
  const [rot, setRot] = useState(0) // total degrees turned; every click adds 180 + 360 * spins
  const [spinning, setSpinning] = useState(false)
  const [flippedOnce, setFlippedOnce] = useState(false)
  const [ms, setMs] = useState(DURATION)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  const flip = () => {
    if (spinning) return
    const spins = 2 + Math.floor(Math.random() * 3) // 2, 3 or 4
    setMs(DURATION)
    setRot((r) => r + 180 + spins * 360)
    setSpinning(true)
    setFlippedOnce(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setSpinning(false), DURATION)
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      flip()
    }
  }

  const showingWhite = (rot / 180) % 2 === 1
  const isXRay = mode === 'xray'

  return (
    <div className="tv-flip-wrap">
      {/* Craft vs X-Ray Tech Mode Switcher */}
      <div
        role="tablist"
        aria-label="Card inspection mode"
        className="inline-flex items-center rounded-full border border-white/10 bg-[#121214]/90 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'craft'}
          onClick={() => setMode('craft')}
          className={`rounded-full px-4 py-1.5 text-[11px] font-bold tracking-[0.06em] transition-all ${
            mode === 'craft'
              ? 'bg-[#D4AF37] text-black shadow-[0_2px_12px_rgba(212,175,55,0.4)]'
              : 'text-white/60 hover:text-white'
          }`}
        >
          Craft
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'xray'}
          onClick={() => setMode('xray')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[11px] font-bold tracking-[0.06em] transition-all ${
            mode === 'xray'
              ? 'bg-[#D4AF37] text-black shadow-[0_2px_12px_rgba(212,175,55,0.4)]'
              : 'text-white/60 hover:text-white'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              mode === 'xray' ? 'bg-black/80' : 'bg-[#D4AF37]'
            }`}
            aria-hidden="true"
          />
          X-Ray Tech
        </button>
      </div>

      {/* Physical Card / X-Ray Blueprint Card */}
      <div
        className={`tv-flip ${spinning ? 'is-spinning' : ''} ${isXRay ? 'is-xray-mode' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={
          showingWhite
            ? `TapVinci card, white side${isXRay ? ' in X-Ray mode' : ''}. Activate to flip.`
            : `TapVinci card, black side${isXRay ? ' in X-Ray mode' : ''}. Activate to flip.`
        }
        onClick={flip}
        onKeyDown={onKey}
      >
        <div className="tv-flip-pop">
          <div
            className="tv-flip-inner"
            style={{
              transform: `perspective(1200px) rotateY(${rot}deg)`,
              transition:
                rot === 0 ? 'none' : `transform ${ms}ms cubic-bezier(0.16,1,0.3,1)`,
            }}
          >
            <Face xray={isXRay} />
            <Face back xray={isXRay} />
          </div>
        </div>
      </div>

      {!isXRay ? (
        <p className={`tv-flip-hint ${flippedOnce ? 'is-gone' : ''}`} aria-hidden="true">
          Tap to flip
        </p>
      ) : (
        <div
          className="grid w-full max-w-[360px] grid-cols-2 gap-2 animate-in fade-in duration-300"
          aria-label="Card technical specifications"
        >
          {TECH_SPECS.map((spec) => (
            <div
              key={spec.label}
              className="flex flex-col justify-center gap-0.5 rounded-xl border border-[#D4AF37]/25 bg-[#121214]/90 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-md"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4AF37] shadow-[0_0_8px_rgba(212,175,55,0.85)]"
                  aria-hidden="true"
                />
                <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#D4AF37]/90">
                  {spec.label}
                </span>
              </div>
              <span className="text-[10.5px] sm:text-[11px] font-semibold leading-tight text-white/90">
                {spec.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
