/**
 * Shared profile options for the dashboard editor and public profile.
 * Keeping these in one place means the edit form and live preview can never
 * drift apart (same social keys, same visibility defaults, same themes).
 */

export const DEFAULT_SOCIALS: Record<string, string> = {
  facebook: 'https://facebook.com/',
  instagram: 'https://instagram.com/',
  tiktok: 'https://www.tiktok.com/',
  messenger: 'https://m.me/',
  linkedin: '',
  youtube: '',
  whatsapp: '',
  twitter: '',
  threads: '',
  snapchat: '',
  website: '',
}

export const DEFAULT_VISIBLE: Record<string, boolean> = {
  facebook: true,
  instagram: true,
  tiktok: true,
  messenger: true,
  linkedin: true,
  youtube: true,
  whatsapp: true,
  twitter: true,
  threads: true,
  snapchat: true,
  website: true,
  google_maps: true,
  gallery_views: true,
  floating_music: true,
  call: true,
  text: true,
  email_btn: true,
  save_contact: true,
  share_card: true,
  my_qr: true,
  gcash_qr: true,
  maya_qr: true,
}

export type StatusTone = 'green' | 'gold' | 'blue' | 'amber'

export const STATUS_PRESETS = [
  'Available for projects',
  'Open for bookings',
  'At an event today',
  'Replies within 1 hr',
] as const

export const STATUS_TONES: readonly {
  id: StatusTone
  label: string
  dot: string
}[] = [
  { id: 'green', label: 'Green', dot: '#22C55E' },
  { id: 'gold', label: 'Gold', dot: '#D4AF37' },
  { id: 'blue', label: 'Blue', dot: '#3B82F6' },
  { id: 'amber', label: 'Amber', dot: '#F59E0B' },
]

export function resolveStatusTone(value?: string | null) {
  const clean = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return STATUS_TONES.find((t) => t.id === clean) || STATUS_TONES[0]
}

export const SOCIALS_CONFIG = [
  { key: 'facebook', label: 'Facebook', icon: 'fa-brands fa-facebook-f', color: 'text-blue-400', placeholder: 'https://facebook.com/...' },
  { key: 'instagram', label: 'Instagram', icon: 'fa-brands fa-instagram', color: 'text-pink-400', placeholder: 'https://instagram.com/...' },
  { key: 'tiktok', label: 'TikTok', icon: 'fa-brands fa-tiktok', color: 'text-white', placeholder: 'https://tiktok.com/@...' },
  { key: 'messenger', label: 'Messenger', icon: 'fa-brands fa-facebook-messenger', color: 'text-blue-400', placeholder: 'https://m.me/...' },
  { key: 'linkedin', label: 'LinkedIn', icon: 'fa-brands fa-linkedin-in', color: 'text-blue-300', placeholder: 'https://linkedin.com/in/...' },
  { key: 'youtube', label: 'YouTube', icon: 'fa-brands fa-youtube', color: 'text-red-400', placeholder: 'https://youtube.com/@...' },
  { key: 'whatsapp', label: 'WhatsApp', icon: 'fa-brands fa-whatsapp', color: 'text-green-400', placeholder: 'https://wa.me/639...' },
  { key: 'twitter', label: 'X (Twitter)', icon: 'fa-brands fa-x-twitter', color: 'text-white', placeholder: 'https://x.com/...' },
  { key: 'threads', label: 'Threads', icon: 'fa-brands fa-threads', color: 'text-white', placeholder: 'https://www.threads.net/@...' },
  { key: 'snapchat', label: 'Snapchat', icon: 'fa-brands fa-snapchat', color: 'text-yellow-300', placeholder: 'https://snapchat.com/add/...' },
  { key: 'website', label: 'Website', icon: 'fa-solid fa-globe', color: 'text-zinc-400', placeholder: 'https://yourwebsite.com' },
]

export type ThemeToken = {
  id: string
  name: string
  hex: string
  desc: string
  gradient: string
  buttonText: string
  secondary: string
  lightSecondary: string
  glow: string
  glowAlpha?: number
  glowOpacity?: number
  buttonShadow?: string
  legacyHexes: string[]
}

export const THEMES: readonly ThemeToken[] = [
  {
    id: 'gold',
    name: 'Black Gold',
    hex: '#D4AF37',
    desc: 'Default luxury',
    gradient: '#D4AF37',
    buttonText: '#0A0A0A',
    secondary: '#D4AF37',
    lightSecondary: '#8F6A00',
    glow: '#D4AF37',
    glowAlpha: 16,
    glowOpacity: 0.16,
    buttonShadow: 'none',
    legacyHexes: ['#d4af37', '#e8c766'],
  },
  {
    id: 'purple',
    name: 'Midnight Purple',
    hex: '#9333EA',
    desc: 'Amethyst & Silver',
    gradient: 'linear-gradient(135deg, #C084FC 0%, #9333EA 55%, #7E22CE 100%)',
    buttonText: '#0A0A0A',
    secondary: '#D8B4FE',
    lightSecondary: '#7E22CE',
    glow: '#A855F7',
    legacyHexes: ['#9333ea', '#a855f7'],
  },
  {
    id: 'blue',
    name: 'Ocean Blue',
    hex: '#2563EB',
    desc: 'Royal Blue Glow',
    gradient: '#2563EB',
    buttonText: '#0A0A0A',
    secondary: '#60A5FA',
    lightSecondary: '#1D4ED8',
    glow: '#2563EB',
    glowAlpha: 26,
    glowOpacity: 0.24,
    buttonShadow: '0 0 22px rgba(37, 99, 235, 0.65), 0 6px 18px -4px rgba(37, 99, 235, 0.7)',
    legacyHexes: ['#2563eb', '#1d4ed8', '#3b82f6'],
  },
  {
    id: 'green',
    name: 'Forest Green',
    hex: '#22FF66',
    desc: 'Fresh / Nature',
    gradient: '#22FF66',
    buttonText: '#0A0A0A',
    secondary: '#D4AF37',
    lightSecondary: '#8F6A00',
    glow: '#22FF66',
    glowAlpha: 16,
    glowOpacity: 0.16,
    buttonShadow: 'none',
    legacyHexes: ['#22ff66', '#22c55e', '#10b981'],
  },
  {
    id: 'pink',
    name: 'Sunset Pink',
    hex: '#EC4899',
    desc: 'Rose & Blush',
    gradient: 'linear-gradient(135deg, #F472B6 0%, #EC4899 55%, #DB2777 100%)',
    buttonText: '#0A0A0A',
    secondary: '#F9A8D4',
    lightSecondary: '#BE185D',
    glow: '#EC4899',
    legacyHexes: ['#ec4899', '#f472b6'],
  },
  {
    id: 'orange',
    name: 'Sunrise Orange',
    hex: '#F97316',
    desc: 'Copper & Amber',
    gradient: 'linear-gradient(135deg, #FB923C 0%, #F97316 55%, #EA580C 100%)',
    buttonText: '#0A0A0A',
    secondary: '#FDBA74',
    lightSecondary: '#C2410C',
    glow: '#F97316',
    legacyHexes: ['#f97316', '#fb923c'],
  },
]

export function resolveProfileTheme(
  profile?: { theme?: unknown; accent_color?: string | null } | null
): ThemeToken {
  const rawTheme = profile?.theme
  const themeId =
    typeof rawTheme === 'string'
      ? rawTheme.trim().toLowerCase()
      : rawTheme && typeof rawTheme === 'object' && 'pack' in rawTheme
        ? String((rawTheme as { pack?: unknown }).pack || '')
            .trim()
            .toLowerCase()
        : ''

  if (themeId) {
    const byId = THEMES.find((item) => item.id === themeId)
    if (byId) return byId
  }

  const accentHex =
    typeof profile?.accent_color === 'string' ? profile.accent_color.trim().toLowerCase() : ''
  if (accentHex) {
    const byAccent = THEMES.find(
      (item) => item.hex.toLowerCase() === accentHex || item.legacyHexes.includes(accentHex)
    )
    if (byAccent) return byAccent
  }

  return THEMES[0]
}

export const SPOTIFY_URL_PATTERN =
  /^(spotify:(track|album|playlist|episode|show|artist):[A-Za-z0-9]+|https?:\/\/(?:open|play)\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|episode|show|artist)\/[A-Za-z0-9]+)/i

export const isValidSpotifyUrl = (value: string) =>
  !value.trim() || SPOTIFY_URL_PATTERN.test(value.trim())

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/

/**
 * Extracts an 11-char YouTube video ID from standard YouTube, youtu.be,
 * YouTube Music, Shorts, or embed URLs.
 */
export function extractYouTubeVideoId(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const parsed = new URL(normalized)
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || ''
      return YOUTUBE_ID_RE.test(seg) ? seg : null
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const pathParts = parsed.pathname.split('/').filter(Boolean)
      if (pathParts[0] === 'watch' || parsed.pathname === '/' || pathParts.length === 0) {
        const v = parsed.searchParams.get('v') || ''
        return YOUTUBE_ID_RE.test(v) ? v : null
      }
      if (['embed', 'shorts', 'live', 'v'].includes(pathParts[0])) {
        const id = pathParts[1] || ''
        return YOUTUBE_ID_RE.test(id) ? id : null
      }
    }
  } catch {
    return null
  }
  return null
}

export const isValidYouTubeUrl = (value: string) =>
  !value.trim() || Boolean(extractYouTubeVideoId(value))
