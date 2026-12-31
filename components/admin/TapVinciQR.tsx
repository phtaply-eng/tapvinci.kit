'use client'

import { forwardRef, type CSSProperties } from 'react'
import { QRCodeSVG } from 'qrcode.react'

/** 1x1 transparent PNG so QRCodeSVG excavates a clean quiet zone behind the center badge. */
const TRANSPARENT_1PX_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

type BadgeMetrics = {
  badgeW: number
  badgeH: number
  borderW: number
  radius: number
  padX: number
  padY: number
  excW: number
  excH: number
}

function getBadgeMetrics(size: number): BadgeMetrics {
  const badgeW = Math.max(18, Math.round(size * 0.4))
  const badgeH = Math.max(8, Math.round(size * 0.165))
  const borderW = size >= 120 ? 1.5 : 1
  const radius = size >= 120 ? 8 : 4
  const padX = Math.max(2, Math.round(size * 0.032))
  const padY = Math.max(1, Math.round(size * 0.018))
  return {
    badgeW,
    badgeH,
    borderW,
    radius,
    padX,
    padY,
    excW: Math.round(badgeW * 1.08),
    excH: Math.round(badgeH * 1.15),
  }
}

export type TapVinciQRProps = {
  value: string
  size?: number
  dataPqQr?: string
  dataClientQr?: string
  className?: string
}

/**
 * High-error-correction (`level="H"`) QR code with the TapVinci wordmark centered
 * inside a dark `#050505` badge bordered in TapVinci gold (`#D4AF37`).
 */
export const TapVinciQR = forwardRef<SVGSVGElement, TapVinciQRProps>(function TapVinciQR(
  { value, size = 228, dataPqQr, dataClientQr, className = '' },
  ref
) {
  const m = getBadgeMetrics(size)
  const svgDataAttrs: Record<string, string | undefined> = {
    ...(dataPqQr ? { 'data-pq-qr': dataPqQr } : {}),
    ...(dataClientQr ? { 'data-client-qr': dataClientQr } : {}),
  }

  const badgeStyle: CSSProperties = {
    width: `${m.badgeW}px`,
    height: `${m.badgeH}px`,
    padding: `${m.padY}px ${m.padX}px`,
    borderWidth: `${m.borderW}px`,
    borderStyle: 'solid',
    borderColor: '#D4AF37',
    borderRadius: `${m.radius}px`,
    backgroundColor: '#050505',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
    printColorAdjust: 'exact',
    WebkitPrintColorAdjust: 'exact',
  }

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <QRCodeSVG
        ref={ref}
        value={value}
        size={size}
        level="H"
        bgColor="#ffffff"
        fgColor="#050505"
        imageSettings={{
          src: TRANSPARENT_1PX_PNG,
          width: m.excW,
          height: m.excH,
          excavate: true,
        }}
        {...svgDataAttrs}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <span className="inline-flex items-center justify-center overflow-hidden" style={badgeStyle}>
          {/* Use plain img so print cloning and clipboard PNG capture never lag on Next optimization */}
          <img
            src="/logo.png"
            alt="TapVinci"
            className="h-full w-full object-contain"
          />
        </span>
      </div>
    </div>
  )
})

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Could not load image: ${src}`))
    img.src = src
  })
}

/**
 * Renders a mounted TapVinci QR `<svg>` onto an `outputSize` PNG Blob
 * complete with the centered dark `#050505` badge, `#D4AF37` gold border, and TapVinci logo.
 */
export async function renderTapVinciQrPngBlob(svg: SVGSVGElement, outputSize = 1024): Promise<Blob> {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(outputSize))
  clone.setAttribute('height', String(outputSize))
  const source = new XMLSerializer().serializeToString(clone)
  const svgUrl = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }))

  try {
    const [qrImg, logoImg] = await Promise.all([loadImage(svgUrl), loadImage('/logo.png')])
    const canvas = document.createElement('canvas')
    canvas.width = outputSize
    canvas.height = outputSize
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is unavailable in this browser.')

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, outputSize, outputSize)
    ctx.drawImage(qrImg, 0, 0, outputSize, outputSize)

    const m = getBadgeMetrics(outputSize)
    const bx = (outputSize - m.badgeW) / 2
    const by = (outputSize - m.badgeH) / 2
    const borderW = Math.max(4, Math.round(outputSize * 0.006))

    drawRoundedRect(ctx, bx, by, m.badgeW, m.badgeH, m.radius)
    ctx.fillStyle = '#050505'
    ctx.fill()
    ctx.lineWidth = borderW
    ctx.strokeStyle = '#D4AF37'
    ctx.stroke()

    const innerW = m.badgeW - m.padX * 2
    const innerH = m.badgeH - m.padY * 2
    const scale = Math.min(innerW / (logoImg.naturalWidth || 1200), innerH / (logoImg.naturalHeight || 340))
    const drawW = (logoImg.naturalWidth || 1200) * scale
    const drawH = (logoImg.naturalHeight || 340) * scale
    ctx.drawImage(logoImg, (outputSize - drawW) / 2, (outputSize - drawH) / 2, drawW, drawH)

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Could not create the PNG.')
    return blob
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

/**
 * Downloads a crisp 1024px PNG of a TapVinci QR code (with dark + gold center badge).
 */
export async function downloadTapVinciQrPng(
  svg: SVGSVGElement | null,
  filename: string,
  toast: (message: string) => void
) {
  if (!svg) {
    toast('The QR code is not ready yet.')
    return
  }
  try {
    const blob = await renderTapVinciQrPngBlob(svg, 1024)
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(href)
    toast('QR downloaded')
  } catch {
    toast('Could not export the QR image. Please try again.')
  }
}

/**
 * Produces self-contained print HTML markup for a TapVinci QR code + centered dark/gold badge.
 */
export function buildQrPrintMarkup(svg: SVGSVGElement, sizePx: number, origin: string): string {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(sizePx))
  clone.setAttribute('height', String(sizePx))
  const svgMarkup = new XMLSerializer().serializeToString(clone)
  const m = getBadgeMetrics(sizePx)
  const logoSrc = `${origin.replace(/\/+$/, '')}/logo.png`

  return `<div style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:${sizePx}px;height:${sizePx}px;">
    ${svgMarkup}
    <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;">
      <span style="display:inline-flex;align-items:center;justify-content:center;width:${m.badgeW}px;height:${m.badgeH}px;padding:${m.padY}px ${m.padX}px;background:#050505;border:${m.borderW}px solid #D4AF37;border-radius:${m.radius}px;-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box;">
        <img src="${logoSrc}" alt="TapVinci" style="width:100%;height:100%;object-fit:contain;display:block;margin:0;" />
      </span>
    </div>
  </div>`
}
