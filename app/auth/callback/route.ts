import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { claimCardForVerifiedUser } from '@/lib/claim-card'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  const cookieStore = cookies()
  // Prefer the explicit ?next= param. Fall back to the legacy popup cookie.
  const next = safeRedirectPath(
    searchParams.get('next') ?? cookieStore.get('auth_next')?.value
  )

  if (code) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          get(name: string) { return cookieStore.get(name)?.value },
          set(name: string, value: string, options: CookieOptions) { cookieStore.set({ name, value, ...options }) },
          remove(name: string, options: CookieOptions) { cookieStore.set({ name, value: '', ...options }) },
        },
      }
    )

    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      // Clear the legacy cookie now that we've used it
      cookieStore.set('auth_next', '', { maxAge: 0 })

      const forwardedHost = request.headers.get('x-forwarded-host')
      const isLocalEnv = process.env.NODE_ENV === 'development'
      const baseUrl =
        isLocalEnv || !forwardedHost ? origin : `https://${forwardedHost}`

      const claimMatch = /^\/c\/([A-Za-z0-9_-]+)(?:\?(.*))?$/i.exec(next)
      if (claimMatch) {
        const nextQuery = new URLSearchParams(claimMatch[2] || '')
        if (nextQuery.get('claim') === '1') {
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
                  ? `/dashboard?edit=${encodeURIComponent(claimed.username)}`
                  : '/dashboard'
                return NextResponse.redirect(new URL(dashPath, baseUrl))
              }
              if (claimed.code === 'already_claimed') {
                return NextResponse.redirect(
                  new URL(`/c/${encodeURIComponent(cardCode)}?msg=already_claimed`, baseUrl)
                )
              }
            } else if (cardStatus?.found && cardStatus.claimed && cardStatus.owned_by_me) {
              const dashPath = cardStatus.username
                ? `/dashboard?edit=${encodeURIComponent(cardStatus.username)}`
                : '/dashboard'
              return NextResponse.redirect(new URL(dashPath, baseUrl))
            }
          }
        }
      }

      return NextResponse.redirect(new URL(next, baseUrl))
    }
  }

  return NextResponse.redirect(`${origin}/?error=auth-failed`)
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
