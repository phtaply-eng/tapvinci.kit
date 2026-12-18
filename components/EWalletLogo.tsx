'use client'

type Props = {
  brand: 'gcash' | 'maya'
  size?: number
  className?: string
}

/**
 * Crisp scalable inline vector brand icons for GCash and Maya.
 * Rendered purely with SVG paths so icons stay sharp at any DPR or size.
 */
export function EWalletLogo({ brand, size = 18, className = '' }: Props) {
  if (brand === 'gcash') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="15"
          fill="#007DFE"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="2"
        />
        {/* Deep cobalt outer C arc */}
        <path
          d="M 40 18.6 A 18 18 0 1 0 40 45.4"
          stroke="#0033A8"
          strokeWidth="5.4"
          strokeLinecap="round"
        />
        {/* White geometric G */}
        <path
          d="M 36.2 24.8 A 10.8 10.8 0 1 0 38.8 32 H 30.5"
          stroke="#FFFFFF"
          strokeWidth="4.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Dual NFC tap signal arcs */}
        <path
          d="M 47.3 22.6 A 21.5 21.5 0 0 1 47.3 41.4"
          stroke="#7CC8FF"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M 52.7 19.9 A 27.5 27.5 0 0 1 52.7 44.1"
          stroke="#7CC8FF"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  const width = Math.round(size * 2.1)
  return (
    <svg
      width={width}
      height={size}
      viewBox="0 0 85 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="83"
        height="38"
        rx="9"
        fill="#1E1E22"
        stroke="rgba(255,255,255,0.2)"
        strokeWidth="1.75"
      />
      {/* Stylized lowercase m */}
      <path
        d="M 11 25.5 V 17.2 A 4.4 4.4 0 0 1 19.8 17.2 V 25.5 M 19.8 17.2 A 4.4 4.4 0 0 1 28.6 17.2 V 25.5"
        stroke="#2DF08B"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* First a */}
      <circle cx="38.2" cy="20.4" r="5.1" stroke="#2DF08B" strokeWidth="3.4" />
      <path d="M 43.3 15.6 V 25.5" stroke="#2DF08B" strokeWidth="3.4" strokeLinecap="round" />
      {/* y */}
      <path
        d="M 48.8 15.6 V 20.8 A 4.7 4.7 0 0 0 58.2 20.8 V 15.6 M 58.2 20.8 V 27.6 A 4.3 4.3 0 0 1 53.6 31.8 H 51.8"
        stroke="#2DF08B"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Second a */}
      <circle cx="68.8" cy="20.4" r="5.1" stroke="#2DF08B" strokeWidth="3.4" />
      <path d="M 73.9 15.6 V 25.5" stroke="#2DF08B" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  )
}
