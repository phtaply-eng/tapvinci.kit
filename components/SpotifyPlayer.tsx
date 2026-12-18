'use client'

import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import FloatingAssistiveButton from '@/components/FloatingAssistiveButton'

const SPOTIFY_GREEN = '#1DB954'
const OEMBED_TIMEOUT_MS = 8000

const SPOTIFY_TYPES = ['track', 'album', 'playlist', 'episode', 'show', 'artist'] as const
type SpotifyType = (typeof SPOTIFY_TYPES)[number]

type ParsedSpotify = { type: SpotifyType; id: string; url: string; uri: string }

type SpotifyOEmbed = {
  title?: unknown
  thumbnail_url?: unknown
}

type SpotifyEmbedController = {
  togglePlay: () => void
  pause?: () => void
  resume?: () => void
  destroy?: () => void
  addListener: (event: string, cb: (event: { data?: any }) => void) => void
}

type SpotifyIFrameAPI = {
  createController: (
    element: HTMLElement,
    options: { uri: string; width?: number | string; height?: number | string; theme?: 'dark' | 'light' },
    callback: (controller: SpotifyEmbedController) => void
  ) => void
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIFrameAPI) => void
    __tapvinciSpotifyApi?: SpotifyIFrameAPI
  }
}

let spotifyApiPromise: Promise<SpotifyIFrameAPI> | null = null

function loadSpotifyIframeApi(): Promise<SpotifyIFrameAPI> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('SSR'))
  }
  if (window.__tapvinciSpotifyApi) {
    return Promise.resolve(window.__tapvinciSpotifyApi)
  }
  if (spotifyApiPromise) {
    return spotifyApiPromise
  }

  spotifyApiPromise = new Promise<SpotifyIFrameAPI>((resolve) => {
    const prevReady = window.onSpotifyIframeApiReady
    window.onSpotifyIframeApiReady = (api: SpotifyIFrameAPI) => {
      window.__tapvinciSpotifyApi = api
      try {
        prevReady?.(api)
      } catch {}
      resolve(api)
    }

    const existing = document.querySelector('script[data-tapvinci-spotify-iframe-api="1"]')
    if (!existing) {
      const script = document.createElement('script')
      script.src = 'https://open.spotify.com/embed/iframe-api/v1'
      script.async = true
      script.setAttribute('data-tapvinci-spotify-iframe-api', '1')
      document.head.appendChild(script)
    }
  })

  return spotifyApiPromise
}

const SPOTIFY_URL_RE =
  /^https?:\/\/(?:open|play)\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|episode|show|artist)\/([a-zA-Z0-9]+)/i
const SPOTIFY_URI_RE = /^spotify:(track|album|playlist|episode|show|artist):([a-zA-Z0-9]+)$/i

/** Normalizes any standard Spotify URL / URI into an embeddable reference. */
export function parseSpotifyUrl(raw?: string | null): ParsedSpotify | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const value = raw.trim()

  const uriMatch = value.match(SPOTIFY_URI_RE)
  if (uriMatch) {
    const type = uriMatch[1].toLowerCase() as SpotifyType
    const id = uriMatch[2]
    return {
      type,
      id,
      url: `https://open.spotify.com/${type}/${id}`,
      uri: `spotify:${type}:${id}`,
    }
  }

  const urlMatch = value.match(SPOTIFY_URL_RE)
  if (!urlMatch) return null

  const type = urlMatch[1].toLowerCase() as SpotifyType
  const id = urlMatch[2]
  return {
    type,
    id,
    url: `https://open.spotify.com/${type}/${id}`,
    uri: `spotify:${type}:${id}`,
  }
}

function contentTypeLabel(type: SpotifyType) {
  return type.charAt(0).toUpperCase() + type.slice(1)
}

function asSafeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

type SpotifyPlayerProps = {
  spotifyUrl?: string | null
  /** Matches the profile theme. Defaults to TapVinci gold. */
  accentColor?: string
  className?: string
  /** Smaller album art / padding, used inside compact card sections. */
  compact?: boolean
  showFloatingPill?: boolean
}

export default function SpotifyPlayer({
  spotifyUrl,
  accentColor = '#D4AF37',
  className,
  compact = false,
  showFloatingPill = false,
}: SpotifyPlayerProps) {
  const parsed = useMemo(() => parseSpotifyUrl(spotifyUrl), [spotifyUrl])

  // useMemo above always runs, so this early return is hooks-safe.
  if (!parsed) return null

  return (
    <SpotifyBoundary key={parsed.url}>
      <SpotifyPlayerCard
        parsed={parsed}
        accentColor={accentColor || '#D4AF37'}
        className={className}
        compact={compact}
        showFloatingPill={showFloatingPill}
      />
    </SpotifyBoundary>
  )
}

function SpotifyPlayerCard({
  parsed,
  accentColor,
  className,
  compact,
  showFloatingPill,
}: {
  parsed: ParsedSpotify
  accentColor: string
  className?: string
  compact: boolean
  showFloatingPill: boolean
}) {
  const [mounted, setMounted] = useState(false)
  const [meta, setMeta] = useState<SpotifyOEmbed | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [artFailed, setArtFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const [isPlaying, setIsPlaying] = useState(false)
  const [playerReady, setPlayerReady] = useState(false)
  const [playbackBlocked, setPlaybackBlocked] = useState(false)

  const embedWrapperRef = useRef<HTMLDivElement | null>(null)
  const controllerRef = useRef<SpotifyEmbedController | null>(null)
  const pendingPlayRef = useRef(false)
  const isPlayingRef = useRef(false)
  const blockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  isPlayingRef.current = isPlaying

  useEffect(() => {
    setMounted(true)
    return () => {
      if (blockTimerRef.current) clearTimeout(blockTimerRef.current)
    }
  }, [])

  // Fetch track title & album cover via Spotify's public oEmbed endpoint.
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let timedOut = false

    setLoading(true)
    setFailed(false)

    const debounceTimer = setTimeout(async () => {
      const timeoutTimer = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, OEMBED_TIMEOUT_MS)

      try {
        const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.url)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        })
        if (!res.ok) throw new Error(`Spotify oEmbed responded ${res.status}`)
        const data = (await res.json()) as SpotifyOEmbed
        if (!active) return

        setMeta({
          title: asSafeString(data?.title),
          thumbnail_url: asSafeString(data?.thumbnail_url),
        })
      } catch (err) {
        if (!active) return
        if ((err as Error)?.name === 'AbortError' && !timedOut) return
        setFailed(true)
      } finally {
        clearTimeout(timeoutTimer)
        if (active) setLoading(false)
      }
    }, 350)

    return () => {
      active = false
      clearTimeout(debounceTimer)
      controller.abort()
    }
  }, [parsed, attempt])

  // Pre-load the hidden Spotify Embed controller via Spotify's IFrame API so a
  // single tap on our green Play button starts/pauses audio without showing
  // Spotify's duplicate white play button.
  useEffect(() => {
    if (!mounted) return
    const wrapper = embedWrapperRef.current
    if (!wrapper) return

    let cancelled = false
    let localController: SpotifyEmbedController | null = null

    setPlayerReady(false)
    setIsPlaying(false)
    setPlaybackBlocked(false)
    controllerRef.current = null

    const target = document.createElement('div')
    wrapper.replaceChildren(target)

    loadSpotifyIframeApi()
      .then((api) => {
        if (cancelled) return
        api.createController(
          target,
          { uri: parsed.uri, width: 300, height: 80, theme: 'dark' },
          (ctrl) => {
            if (cancelled) {
              try {
                ctrl.destroy?.()
              } catch {}
              return
            }

            localController = ctrl
            controllerRef.current = ctrl

            ctrl.addListener('ready', () => {
              if (cancelled) return
              setPlayerReady(true)

              // Ensure the hidden iframe grants autoplay permission cleanly.
              const iframeEl = wrapper.querySelector('iframe')
              if (iframeEl) {
                iframeEl.setAttribute(
                  'allow',
                  'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture'
                )
                iframeEl.setAttribute('tabindex', '-1')
              }

              if (pendingPlayRef.current) {
                pendingPlayRef.current = false
                try {
                  ctrl.togglePlay()
                } catch {}
              }
            })

            ctrl.addListener('playback_update', (e) => {
              if (cancelled) return
              const isPaused = Boolean(e?.data?.isPaused)
              const nextPlaying = !isPaused
              if (nextPlaying) {
                setPlaybackBlocked(false)
                if (blockTimerRef.current) {
                  clearTimeout(blockTimerRef.current)
                  blockTimerRef.current = null
                }
              }
              setIsPlaying(nextPlaying)
            })
          }
        )
      })
      .catch(() => {})

    return () => {
      cancelled = true
      controllerRef.current = null
      pendingPlayRef.current = false
      if (blockTimerRef.current) {
        clearTimeout(blockTimerRef.current)
        blockTimerRef.current = null
      }
      try {
        localController?.destroy?.()
      } catch {}
      wrapper.replaceChildren()
    }
  }, [mounted, parsed.uri])

  const handleTogglePlay = useCallback(() => {
    const ctrl = controllerRef.current

    if (!ctrl || !playerReady) {
      // Controller is still initializing: queue play so it starts automatically
      // as soon as Spotify's ready event fires.
      const nextQueued = !pendingPlayRef.current
      pendingPlayRef.current = nextQueued
      setIsPlaying(nextQueued)
      return
    }

    const wantPlay = !isPlayingRef.current
    setPlaybackBlocked(false)
    setIsPlaying(wantPlay)

    try {
      if (wantPlay) {
        ctrl.togglePlay()
      } else if (typeof ctrl.pause === 'function') {
        ctrl.pause()
      } else {
        ctrl.togglePlay()
      }
    } catch {}

    if (blockTimerRef.current) {
      clearTimeout(blockTimerRef.current)
      blockTimerRef.current = null
    }

    if (wantPlay) {
      // If a strict mobile browser prevented cross-origin audio from starting,
      // expose a clean one-tap "Open in Spotify" link after 1.8s.
      blockTimerRef.current = setTimeout(() => {
        if (!isPlayingRef.current) {
          setPlaybackBlocked(true)
        }
      }, 1800)
    }
  }, [playerReady])

  const rawTitle = asSafeString(meta?.title)

  let trackTitle = rawTitle
  let artist = ''
  if (rawTitle && parsed.type === 'track') {
    const splitAt = rawTitle.lastIndexOf(' - ')
    if (splitAt > 0) {
      trackTitle = rawTitle.slice(0, splitAt).trim()
      artist = rawTitle.slice(splitAt + 3).trim()
    }
  }

  const displayTitle =
    trackTitle || (parsed.type === 'track' ? 'Spotify Track' : `Spotify ${contentTypeLabel(parsed.type)}`)
  const subtitle = artist || (parsed.type === 'track' ? 'Spotify' : contentTypeLabel(parsed.type))
  const thumbnail = asSafeString(meta?.thumbnail_url)
  const showArt = !!thumbnail && !artFailed

  const shellClass = [
    'relative w-full overflow-hidden border border-white/10 text-left backdrop-blur-xl',
    compact
      ? 'rounded-xl border-white/10 bg-[#121214]/80 p-2.5 shadow-[0_6px_22px_rgba(0,0,0,0.35)]'
      : 'rounded-2xl border-white/10 bg-[#121214]/80 p-3 shadow-[0_8px_30px_rgba(0,0,0,0.45)]',
    className || '',
  ]
    .filter(Boolean)
    .join(' ')

  const shellStyle = { borderColor: `${accentColor}33` }
  const artClass = compact ? 'h-10 w-10 rounded-lg' : 'h-14 w-14 rounded-xl'
  const playClass = compact ? 'h-9 w-9' : 'h-11 w-11'

  return (
    <>
      {loading ? (
        <div
          className={shellClass}
          style={shellStyle}
          aria-busy="true"
          aria-label="Loading Spotify track"
        >
          <div className={`flex items-center ${compact ? 'gap-2.5' : 'gap-3'}`}>
            <div className={`${artClass} shrink-0 animate-pulse bg-white/10`} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-2 w-16 animate-pulse rounded-full bg-white/10" />
              <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-white/10" />
              <div className="h-2.5 w-1/3 animate-pulse rounded-full bg-white/10" />
            </div>
            <div className={`${playClass} shrink-0 animate-pulse rounded-full bg-white/10`} />
          </div>
        </div>
      ) : (
        <div
          className={shellClass}
          style={shellStyle}
          aria-label={`Spotify player for ${displayTitle}`}
        >
          {/* Subtle Spotify-tinted glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: `radial-gradient(140px circle at 0% 0%, ${SPOTIFY_GREEN}1F, transparent 70%)` }}
          />

          <div className={`relative flex items-center ${compact ? 'gap-2.5' : 'gap-3'}`}>
            {/* Album art (falls back to the Spotify glyph if the CDN image fails) */}
            {showArt ? (
              <img
                src={thumbnail}
                alt={`${displayTitle} album art`}
                width={compact ? 40 : 56}
                height={compact ? 40 : 56}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setArtFailed(true)}
                className={`${artClass} shrink-0 object-cover shadow-[0_4px_14px_rgba(0,0,0,0.5)]`}
              />
            ) : (
              <div
                className={`${artClass} grid shrink-0 place-items-center border border-white/10 bg-white/5 text-[#1DB954]`}
                aria-hidden="true"
              >
                <SpotifyIcon className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
              </div>
            )}

            {/* Track info */}
            <div className="min-w-0 flex-1">
              <p
                className={`spotify-label mb-0.5 flex items-center gap-1.5 font-bold uppercase tracking-[0.18em] ${
                  compact ? 'text-[8px]' : 'text-[9px]'
                } text-[#1DB954]`}
              >
                <SpotifyIcon className="h-2.5 w-2.5 shrink-0 text-[#1DB954]" />
                {isPlaying ? 'Now Playing' : 'Spotify'}
              </p>
              <p
                className={`spotify-title truncate font-bold leading-tight text-white ${
                  compact ? 'text-[12px]' : 'text-[13px]'
                }`}
                title={displayTitle}
              >
                {displayTitle}
              </p>
              <p
                className={`spotify-subtitle mt-0.5 truncate font-medium text-zinc-400 ${
                  compact ? 'text-[9.5px]' : 'text-[10px]'
                }`}
                title={subtitle}
              >
                {failed ? 'Preview unavailable' : subtitle}
              </p>
            </div>

            {/* Single Spotify Play / Pause button — no second embed play button */}
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-pressed={isPlaying}
              aria-label={isPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle} on Spotify`}
              className={`${playClass} inline-flex shrink-0 items-center justify-center rounded-full p-0 leading-none text-[#050505] transition-transform duration-200 hover:scale-105 active:scale-95`}
              style={{ background: SPOTIFY_GREEN, boxShadow: '0 6px 18px rgba(29, 185, 84, 0.42)' }}
            >
              {isPlaying ? <PauseIcon /> : <PlayIcon />}
            </button>
          </div>

          {(failed || playbackBlocked) && (
            <div className="relative mt-2 flex items-center gap-3 border-t border-white/10 pt-2">
              <a
                href={parsed.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1DB954] transition-opacity hover:opacity-80"
              >
                Open in Spotify <ExternalIcon />
              </a>
              {failed && (
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="text-[10px] font-semibold text-zinc-400 transition-colors hover:text-white"
                >
                  Try again
                </button>
              )}
              <span className="ml-auto text-[9px] text-zinc-500">
                {playbackBlocked ? 'Browser paused embed audio' : 'Tap play to listen'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Hidden pre-loaded Spotify IFrame API player — mounted on load so one click plays */}
      {mounted &&
        createPortal(
          <div
            ref={embedWrapperRef}
            aria-hidden="true"
            className="pointer-events-none fixed bottom-0 left-0 -z-10 h-[80px] w-[300px] overflow-hidden opacity-[0.001]"
          />,
          document.body
        )}

      {/* Draggable iPhone AssistiveTouch-style floating Spotify button */}
      {showFloatingPill &&
        mounted &&
        createPortal(
          <FloatingAssistiveButton
            storageKey="tapvinci_spotify_assistive_pos"
            defaultAnchor="bottom-right"
            color={SPOTIFY_GREEN}
            glowColor="0 4px 12px rgba(29, 185, 84, 0.42)"
            activeGlowColor="0 0 18px rgba(29, 185, 84, 0.65)"
            activeBorderColor="rgba(29, 185, 84, 0.7)"
            iconTextClass="text-[#050505]"
            isActive={isPlaying}
            ariaLabel={isPlaying ? `Pause ${displayTitle}` : `Play ${displayTitle} on Spotify`}
            title={displayTitle}
            onActivate={handleTogglePlay}
          >
            {isPlaying ? <PauseIcon /> : <SpotifyIcon className="block h-5 w-5" />}
          </FloatingAssistiveButton>,
          document.body
        )}
    </>
  )
}

/**
 * Keeps a Spotify failure isolated from the profile page. Returns null instead
 * of propagating a render error that would blank the whole route.
 */
class SpotifyBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[SpotifyPlayer] Render failed and was isolated:', error, info)
  }

  render() {
    if (this.state.hasError) return null
    return this.props.children
  }
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="block h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M8.5 5.65a.75.75 0 0 1 1.14-.64l10.1 6.35a.75.75 0 0 1 0 1.28l-10.1 6.35a.75.75 0 0 1-1.14-.64V5.65Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="block h-4 w-4" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  )
}

function ExternalIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M14 4h6v6M20 4l-9 9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SpotifyIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0Zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.1-10.561-1.14-.4.12-.84-.12-.96-.48-.12-.42.12-.84.48-.96 4.56-1.02 8.52-.6 11.641 1.32.36.24.48.66.24 1.02Zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.02.6-1.14 4.38-1.32 9.84-.66 13.561 1.62.361.18.541.78.18 1.2Zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.6.18-1.2.72-1.38 4.26-1.26 11.28-1.02 15.721 1.62.54.3.72 1.02.42 1.56-.3.42-1.02.6-1.56.3Z" />
    </svg>
  )
}
