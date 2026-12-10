const OPTIMIZABLE_HOSTS = [
  '.supabase.co',
  '.supabase.in',
  'lh3.googleusercontent.com',
  'tapvinci.vercel.app',
]

/**
 * Returns true when `src` is a local static asset or matches a configured
 * `images.remotePatterns` host so `next/image` can optimize it safely without
 * throwing on custom external URLs, `data:` URIs, or `blob:` previews.
 */
export function isOptimizableImageSrc(src: unknown): boolean {
  if (typeof src !== 'string') return false
  const trimmed = src.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//')
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return false

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    return OPTIMIZABLE_HOSTS.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix
    )
  } catch {
    return false
  }
}
