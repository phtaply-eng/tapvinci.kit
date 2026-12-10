import { createSupabaseAdmin } from '@/lib/supabase-admin'

type MemBucket = { count: number; resetAt: number }
const memStore = new Map<string, MemBucket>()

function checkMemoryRateLimit(key: string, max: number, windowSeconds: number): boolean {
  const now = Date.now()
  const existing = memStore.get(key)
  if (!existing || existing.resetAt <= now) {
    memStore.set(key, { count: 1, resetAt: now + windowSeconds * 1000 })
    if (memStore.size > 2000) {
      for (const [k, v] of memStore.entries()) {
        if (v.resetAt <= now) memStore.delete(k)
      }
    }
    return true
  }
  existing.count += 1
  return existing.count <= max
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  if (first) return first.slice(0, 64)
  const realIp = req.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp.slice(0, 64)
  return 'unknown'
}

/**
 * Server-side rate limiter backed by Supabase Postgres `public.check_rate_limit` RPC.
 * Falls back to in-memory limiting only when `check_rate_limit` is not yet installed
 * in the live database so deployments never crash before `supabase-rls-phase1.sql` is applied.
 */
export async function checkRateLimit(
  key: string,
  max: number,
  windowSeconds: number
): Promise<{ allowed: boolean; backend: 'postgres' | 'memory' }> {
  const cleanKey = key.trim().slice(0, 200)
  if (!cleanKey || max < 1 || windowSeconds < 1) {
    return { allowed: false, backend: 'memory' }
  }

  try {
    const admin = createSupabaseAdmin()
    const { data, error } = await admin.rpc('check_rate_limit', {
      p_key: cleanKey,
      p_max: max,
      p_window_seconds: windowSeconds,
    })

    if (!error && typeof data === 'boolean') {
      return { allowed: data, backend: 'postgres' }
    }

    if (error) {
      console.warn('[rate-limit] check_rate_limit RPC fallback:', error.message)
    }
  } catch (err) {
    console.warn('[rate-limit] RPC unavailable, using memory fallback:', err)
  }

  return {
    allowed: checkMemoryRateLimit(cleanKey, max, windowSeconds),
    backend: 'memory',
  }
}
