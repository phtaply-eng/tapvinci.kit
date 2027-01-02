import type { CustomLinkItem, LeadStatus } from './types'

export const MAX_CUSTOM_LINKS = 4
export const MAX_CUSTOM_LINK_LABEL = 32
export const VALID_LEAD_STATUSES = ['new', 'contacted', 'won'] as const

const SAFE_LINK_SCHEME_RE = /^(https?:\/\/|mailto:|tel:)/i

export function isValidCustomLinkUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (!SAFE_LINK_SCHEME_RE.test(trimmed)) return false
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      return Boolean(parsed.hostname)
    } catch {
      return false
    }
  }
  return trimmed.length > 5
}

export function normalizeCustomLinks(raw: unknown): CustomLinkItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .slice(0, MAX_CUSTOM_LINKS)
    .map((item, idx): CustomLinkItem | null => {
      if (!item || typeof item !== 'object') return null
      const obj = item as Record<string, unknown>
      const id =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 48)
          : `cta-${idx + 1}`
      const label =
        typeof obj.label === 'string'
          ? obj.label.slice(0, MAX_CUSTOM_LINK_LABEL)
          : ''
      const url = typeof obj.url === 'string' ? obj.url.trim().slice(0, 300) : ''
      return {
        id,
        label,
        url,
        visible: obj.visible !== false,
      }
    })
    .filter((item): item is CustomLinkItem => item !== null)
}

export function sanitizeCustomLinksForSave(raw: unknown): CustomLinkItem[] {
  return normalizeCustomLinks(raw)
    .map((item) => ({
      ...item,
      label: item.label.trim().slice(0, MAX_CUSTOM_LINK_LABEL),
      url: item.url.trim(),
    }))
    .filter((item) => item.label.length > 0 && isValidCustomLinkUrl(item.url))
}

export function normalizeLeadStatus(value: unknown): LeadStatus {
  const clean = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return clean === 'contacted' || clean === 'won' ? clean : 'new'
}
