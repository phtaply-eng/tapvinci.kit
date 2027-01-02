import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { claimCardForVerifiedUser } from '@/lib/claim-card'
import { claimProfileByVerifiedEmail } from '@/lib/claim-by-email'
import { ensureUserProfileExists } from '@/lib/ensure-profile'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  const cookieStore = cookies()
  // Prefer the explicit ?next= param. Fall back to the legacy popup cookie.
  const next = safeRedirectPath(
    searchParams.get('next') ?? cookieStore.get('auth_next')?.value
  )

  const forwardedHost = request.headers.get('x-forwarded-host')
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https'
  const isLocalEnv = process.env.NODE_ENV === 'development'
  const baseUrl =
    isLocalEnv || !forwardedHost ? origin : `${forwardedProto}://${forwardedHost}`

  if (code) {
    const pendingCookies: { name: string; value: string; options: CookieOptions }[] = []
    const pendingHeaders: Record<string, string> = {}

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet, headers) {
            for (const entry of cookiesToSet) {
              pendingCookies.push(entry)
              try {
                cookieStore.set(entry.name, entry.value, entry.options)
              } catch {
                // Cookie will still be applied to the NextResponse.redirect response below.
              }
            }
            if (headers) {
              Object.assign(pendingHeaders, headers)
            }
          },
        },
      }
    )

    const redirectWithCookies = (target: string | URL) => {
      const res = NextResponse.redirect(target)
      for (const { name, value, options } of pendingCookies) {
        res.cookies.set(name, value, {
          ...options,
          path: options?.path ?? '/',
        })
      }
      // Clear the legacy cookie now that we've used it
      res.cookies.set('auth_next', '', { maxAge: 0, path: '/' })
      for (const [key, value] of Object.entries(pendingHeaders)) {
        res.headers.set(key, value)
      }
      return res
    }

    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      const claimMatch = /^\/c\/([A-Za-z0-9_-]+)(?:\?(.*))?$/i.exec(next)
      let handledClaimRoute = false

      if (claimMatch) {
        const nextQuery = new URLSearchParams(claimMatch[2] || '')
        if (nextQuery.get('claim') === '1') {
          handledClaimRoute = true
          const cardCode = decodeURIComponent(claimMatch[1]).trim().toUpperCase()
          const user = data?.user ?? (await supabase.auth.getUser()).data.user

          if (user && cardCode) {
            const { data: cardStatus } = await supabase.rpc('get_card_status', {
              p_code: cardCode,
            })

            if (cardStatus?.found && cardStatus.activated && !cardStatus.claimed) {
              const claimed = await claimCardForVerifiedUser(
                user,
                cardCode,
                cardStatus.username ?? null
              )
              if (claimed.ok) {
                const dashPath = claimed.username
                  ? `/dashboard?edit=${encodeURIComponent(claimed.username)}&claimed=${encodeURIComponent(cardCode)}`
                  : `/dashboard?claimed=${encodeURIComponent(cardCode)}`
                return redirectWithCookies(new URL(dashPath, baseUrl))
              }
              if (claimed.code === 'already_claimed') {
                return redirectWithCookies(
                  new URL(`/c/${encodeURIComponent(cardCode)}?msg=already_claimed`, baseUrl)
                )
              }
            } else if (cardStatus?.found && cardStatus.claimed && cardStatus.owned_by_me) {
              const dashPath = cardStatus.username
                ? `/dashboard?edit=${encodeURIComponent(cardStatus.username)}&claimed=${encodeURIComponent(cardCode)}`
                : `/dashboard?claimed=${encodeURIComponent(cardCode)}`
              return redirectWithCookies(new URL(dashPath, baseUrl))
            }
          }
        }
      }

      if (!handledClaimRoute && !next.startsWith('/create')) {
        try {
          const user = data?.user ?? (await supabase.auth.getUser()).data.user
          if (user) {
            await claimProfileByVerifiedEmail(user)
            await ensureUserProfileExists(supabase, user)
          }
        } catch (bootstrapError) {
          console.error('[auth/callback] ensureUserProfileExists failed:', bootstrapError)
        }
      }

      return redirectWithCookies(new URL(next, baseUrl))
    }
  }

  return NextResponse.redirect(`${baseUrl}/?error=auth-failed`)
}

/**
 * Keep redirects on this origin. Accepts a same-origin absolute URL (as sent by
 * the profile sign-in flow) or a path starting with a single "/".
 */
function safeRedirectPath(raw: string | null | undefined): string {
  if (!raw) return '/'
  const value = raw.trim()
  if (!value) return '/'

  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value)
      return `${url.pathname}${url.search}${url.hash}` || '/'
    } catch {
      return '/'
    }
  }

  // Reject protocol-relative (//evil.com), backslash tricks, and non-path values.
  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /[\u0000-\u001F]/.test(value)
  ) {
    return '/'
  }
  return value
}
