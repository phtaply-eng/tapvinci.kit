'use client'

import { useId } from 'react'

/** Google-style softly rounded 5-point star SVG path (24x24 viewBox). */
const ROUNDED_STAR_PATH =
  'M12 2.4c.42 0 .81.24 1 .62l2.32 4.7c.16.32.46.54.82.59l5.18.75c.92.13 1.29 1.26.62 1.91l-3.75 3.65c-.26.25-.38.61-.31.97l.88 5.16c.16.92-.81 1.62-1.63 1.19l-4.63-2.44a1.12 1.12 0 0 0-1.04 0l-4.63 2.44c-.82.43-1.79-.27-1.63-1.19l.88-5.16a1.12 1.12 0 0 0-.31-.97L2.1 10.97c-.67-.65-.3-1.78.62-1.91l5.18-.75c.36-.05.66-.27.82-.59l2.32-4.7c.19-.38.58-.62 1-.62Z'

export function SingleStarSVG({
  size = 14,
  color = '#D4AF37',
  filled = true,
  stroke,
  strokeWidth = 1.6,
  className = '',
}: {
  size?: number
  color?: string
  filled?: boolean
  stroke?: string
  strokeWidth?: number
  className?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? color : 'none'}
      stroke={stroke ?? (filled ? 'none' : color)}
      strokeWidth={stroke || !filled ? strokeWidth : 0}
      strokeLinejoin="round"
      strokeLinecap="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d={ROUNDED_STAR_PATH} />
    </svg>
  )
}

export function StarRatingSVG({
  rating,
  size = 14,
  isDark = true,
  fillColor = '#D4AF37',
  gap = 2,
}: {
  rating: number
  size?: number
  isDark?: boolean
  fillColor?: string
  gap?: number
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const clamped = Math.max(0, Math.min(5, Number(rating) || 0))
  const emptyColor = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(17, 24, 39, 0.14)'

  return (
    <span
      className="inline-flex items-center"
      style={{ gap: `${gap}px` }}
      aria-label={`${clamped.toFixed(1)} out of 5 stars`}
    >
      {[0, 1, 2, 3, 4].map((index) => {
        const fillRatio = Math.max(0, Math.min(1, clamped - index))
        const fillPct = Math.round(fillRatio * 100)
        const gradId = `${uid}-s-${index}`

        return (
          <svg
            key={index}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            className="shrink-0"
            aria-hidden="true"
          >
            {fillPct > 0 && fillPct < 100 ? (
              <>
                <defs>
                  <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset={`${fillPct}%`} stopColor={fillColor} />
                    <stop offset={`${fillPct}%`} stopColor={emptyColor} />
                  </linearGradient>
                </defs>
                <path d={ROUNDED_STAR_PATH} fill={`url(#${gradId})`} />
              </>
            ) : (
              <path
                d={ROUNDED_STAR_PATH}
                fill={fillPct === 100 ? fillColor : emptyColor}
              />
            )}
          </svg>
        )
      })}
    </span>
  )
}
