import type { GalleryItem } from './types'

export function sanitizeGalleryViews(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num) || num < 0) return 0
  return Math.floor(num)
}

export function normalizeGalleryItems(raw: unknown): GalleryItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): GalleryItem | null => {
      if (typeof item === 'string') {
        const src = item.trim()
        return src ? { src, alt: 'Gallery photo', views: 0 } : null
      }
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>
        const src = typeof obj.src === 'string' ? obj.src.trim() : ''
        if (!src) return null
        const alt = typeof obj.alt === 'string' && obj.alt.trim() ? obj.alt.trim() : 'Gallery photo'
        return {
          src,
          alt,
          views: sanitizeGalleryViews(obj.views),
        }
      }
      return null
    })
    .filter((item): item is GalleryItem => item !== null)
}

/**
 * Preserves existing per-photo view counts on unchanged gallery URLs so edits
 * in /create, /dashboard, or /admin never overwrite or reset live view counts.
 */
export function mergeGalleryWithExistingViews(
  incomingGallery: unknown,
  existingGallery: unknown
): GalleryItem[] {
  const normalizedIncoming = normalizeGalleryItems(incomingGallery)
  const normalizedExisting = normalizeGalleryItems(existingGallery)

  const existingViewsBySrc = new Map<string, number>()
  for (const item of normalizedExisting) {
    const prev = existingViewsBySrc.get(item.src) ?? 0
    existingViewsBySrc.set(item.src, Math.max(prev, sanitizeGalleryViews(item.views)))
  }

  return normalizedIncoming.map((item) => {
    const existingViews = existingViewsBySrc.get(item.src) ?? 0
    const incomingViews = sanitizeGalleryViews(item.views)
    return {
      ...item,
      views: Math.max(existingViews, incomingViews),
    }
  })
}

export function formatCompactCount(value: unknown): string {
  const n = sanitizeGalleryViews(value)
  if (n < 1000) return String(n)
  if (n < 1_000_000) {
    const k = n / 1000
    const fixed = k >= 100 ? Math.round(k).toString() : k.toFixed(1).replace(/\.0$/, '')
    return `${fixed}k`
  }
  const m = n / 1_000_000
  const fixed = m >= 100 ? Math.round(m).toString() : m.toFixed(1).replace(/\.0$/, '')
  return `${fixed}m`
}
