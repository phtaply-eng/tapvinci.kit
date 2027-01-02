import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import { RESERVED_USERNAMES } from '@/lib/reserved-usernames'

export const dynamic = 'force-dynamic'

const GUARANTEED_PUBLIC_DEMOS = ['shuashushu', 'tapvinci'] as const

type SitemapProfileRow = {
  username?: string | null
  created_at?: string | null
  is_active?: boolean | null
  is_demo?: boolean | null
  payment_status?: string | null
  deactivated_at?: string | null
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')
  const now = new Date()

  const profileDates = new Map<string, Date>()
  for (const demo of GUARANTEED_PUBLIC_DEMOS) {
    profileDates.set(demo, now)
  }

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (url && anonKey) {
      const supabase = createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })

      const { data: profiles } = await supabase
        .from('profiles')
        .select('username, created_at, is_active, is_demo, payment_status, deactivated_at')
        .eq('is_active', true)
        .is('deactivated_at', null)

      for (const profile of (profiles || []) as SitemapProfileRow[]) {
        const handle = String(profile.username || '').trim().toLowerCase()
        if (!handle || RESERVED_USERNAMES.has(handle)) continue
        if (!/^[a-z0-9_-]{1,64}$/.test(handle)) continue

        const pay = String(profile.payment_status || '').trim().toLowerCase()
        const isDemo =
          profile.is_demo === true || (GUARANTEED_PUBLIC_DEMOS as readonly string[]).includes(handle)
        const isPublicPaid = pay !== 'pending' && pay !== 'unpaid' && pay !== 'failed'
        if (!isDemo && !isPublicPaid) continue

        const modified = profile.created_at ? new Date(profile.created_at) : now
        profileDates.set(handle, Number.isNaN(modified.getTime()) ? now : modified)
      }
    }
  } catch {
    // Keep static routes and guaranteed public demos if database lookup fails.
  }

  const profileUrls: MetadataRoute.Sitemap = Array.from(profileDates.entries()).map(
    ([handle, lastModified]) => ({
      url: `${base}/${encodeURIComponent(handle)}`,
      lastModified,
      changeFrequency: 'weekly',
      priority: (GUARANTEED_PUBLIC_DEMOS as readonly string[]).includes(handle) ? 0.7 : 0.6,
    })
  )

  return [
    {
      url: `${base}/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${base}/card`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${base}/reviews`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${base}/privacy`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: `${base}/terms`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    ...profileUrls,
  ]
}
