export type SocialKey = 'facebook'|'instagram'|'tiktok'|'messenger'|'linkedin'|'youtube'|'whatsapp'|'website'|'twitter'|'threads'|'snapchat'
export type GalleryItem = { src: string; alt?: string; views?: number }

export type LeadStatus = 'new' | 'contacted' | 'won'

export type CustomLinkItem = {
  id: string
  label: string
  url: string
  visible: boolean
}

export type ContactLead = {
  id: string
  profile_id: string
  profile_username: string
  visitor_name: string
  visitor_phone?: string | null
  visitor_email?: string | null
  visitor_social?: string | null
  note?: string | null
  is_read: boolean
  lead_status?: LeadStatus | null
  owner_note?: string | null
  created_at: string
}

export type ProfileReview = {
  id: string
  name: string
  rating: number
  comment: string
  created_at?: string | null
  profile_id?: string | null
  profile_username?: string | null
  approved?: boolean | null
  hide_comment?: boolean | null
}

export type Profile = {
  id?: string
  owner_id?: string | null
  views?: number | null
  /** Public-profile visibility for the footer view counter. */
  show_views?: boolean
  /** Admin-controlled visibility for per-profile 5-star reviews. */
  show_reviews?: boolean
  /** Admin-controlled visibility for review comments (stars stay visible). */
  show_review_comments?: boolean
  username: string
  name: string
  title?: string
  bio?: string
  about?: string
  hero_image?: string
  avatar_url?: string
  photoFocus?: string
  phone?: string
  email?: string
  address?: string
  mapsLink?: string
  accent_color?: string
  theme?: string
  galleryTitle?: string
  gallerySubtitle?: string
  gallery?: (GalleryItem|string)[]
  socials?: Partial<Record<SocialKey,string>>
  socials_visible?: Record<string, boolean>
  custom_links?: CustomLinkItem[] | null
  spotify_url?: string | null
  youtube_url?: string | null
  is_admin?: boolean
  role?: string | null
  tier?: string | null
  school?: string | null
  course?: string | null
  year_level?: string | null
  /** Public-profile visibility flags. Missing/null means visible. */
  show_phone?: boolean
  show_email?: boolean
  show_address?: boolean
  show_school?: boolean
  show_year_level?: boolean
  show_course?: boolean
  show_bio?: boolean
  show_about?: boolean
  show_spotify?: boolean
  show_youtube?: boolean
  show_verified_badge?: boolean
  show_stats?: boolean
  show_exchange_contact?: boolean
  status_text?: string | null
  status_tone?: string | null
  show_status?: boolean
  taps?: number | null
  streak?: number | null
  tap_count?: number | null
  streak_count?: number | null
  is_active?: boolean
  payment_status?: string | null
  created_at?: string
}

export { THEMES, type ThemeToken } from './profile-config'