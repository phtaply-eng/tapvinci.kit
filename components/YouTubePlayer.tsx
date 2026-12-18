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
import { extractYouTubeVideoId } from '@/lib/profile-config'

type ParsedYouTube = { videoId: string; url: string }

type YouTubeOEmbed = {
  title?: unknown
  author_name?: unknown
  thumbnail_url?: unknown
}

const OEMBED_TIMEOUT_MS = 8000
const YOUTUBE_RED = '#FF0000'

/** Normalizes any valid YouTube link into an embeddable reference. */
export function parseYouTubeUrl(raw?: string | null): ParsedYouTube | null {
  const videoId = extractYouTubeVideoId(raw)
  if (!videoId) return null
  return {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
  }
}

function asSafeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

type YouTubePlayerProps = {
  youtubeUrl?: string | null
  accentColor?: string
  className?: string
  compact?: boolean
  showFloatingPill?: boolean
}

export default function YouTubePlayer({
  youtubeUrl,
  accentColor = '#D4AF37',
  className,
  compact = false,
  showFloatingPill = false,
}: YouTubePlayerProps) {
  const parsed = useMemo(() => parseYouTubeUrl(youtubeUrl), [youtubeUrl])

  if (!parsed) return null

  return (
    <YouTubeBoundary key={parsed.videoId}>
      <YouTubePlayerCard
        parsed={parsed}
        accentColor={accentColor || '#D4AF37'}
        className={className}
        compact={compact}
        showFloatingPill={showFloatingPill}
      />
    </YouTubeBoundary>
  )
}

function YouTubePlayerCard({
  parsed,
  accentColor,
  className,
  compact,
  showFloatingPill,
}: {
  parsed: ParsedYouTube
  accentColor: string
  className?: string
  compact: boolean
  showFloatingPill: boolean
}) {
  const [meta, setMeta] = useState<YouTubeOEmbed | null>(null)
  const [loading, setLoading] = useState(true)
  const [metaFailed, setMetaFailed] = useState(false)
  const [artFailed, setArtFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const [mounted, setMounted] = useState(false)
  const [playerReady, setPlayerReady] = useState(false)
  const [iframeActivated, setIframeActivated] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [embedBlocked, setEmbedBlocked] = useState(false)

  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setMounted(true)
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin)
    }
  }, [])

  // Fetch metadata via YouTube's public oEmbed endpoint (client-only).
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let timedOut = false

    setLoading(true)
    setMetaFailed(false)
    setArtFailed(false)

    const debounceTimer = setTimeout(async () => {
      const timeoutTimer = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, OEMBED_TIMEOUT_MS)

      try {
        const res = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.url)}&format=json`,
          { signal: controller.signal, headers: { Accept: 'application/json' } }
        )
        if (!res.ok) throw new Error(`YouTube oEmbed responded ${res.status}`)
        const data = (await res.json()) as YouTubeOEmbed
        if (!active) return

        setMeta({
          title: asSafeString(data?.title),
          author_name: asSafeString(data?.author_name),
          thumbnail_url: asSafeString(data?.thumbnail_url),
        })
      } catch (err) {
        if (!active) return
        if ((err as Error)?.name === 'AbortError' && !timedOut) return
        setMetaFailed(true)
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

  const sendCommand = useCallback((func: 'playVideo' | 'pauseVideo' | 'mute' | 'unMute') => {
    const target = iframeRef.current?.contentWindow
    if (!target) return
    try {
      target.postMessage(
        JSON.stringify({ event: 'command', func, args: '' }),
        '*'
      )
    } catch {}
  }, [])

  // Register JS API listener once the hidden iframe finishes loading.
  const handleIframeLoad = useCallback(() => {
    const target = iframeRef.current?.contentWindow
    if (!target) return
    try {
      target.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        '*'
      )
    } catch {}
    setPlayerReady(true)
  }, [])

  // Listen to YouTube player state changes and embed-blocked errors.
  useEffect(() => {
    if (!iframeActivated) return

    const onMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === 'string' &&
        !/^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com$/i.test(event.origin)
      ) {
        return
      }

      let data: any = event.data
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data)
        } catch {
          return
        }
      }
      if (!data || typeof data !== 'object') return

      if (data.event === 'onReady') {
        setPlayerReady(true)
      }

      if (data.event === 'infoDelivery' && data.info) {
        if (typeof data.info.playerState === 'number') {
          const st = data.info.playerState
          if (st === 1 || st === 3) {
            setIsPlaying(true)
          } else if (st === 2 || st === 0 || st === 5) {
            setIsPlaying(false)
          }
        }
        if (typeof data.info.muted === 'boolean') {
          setIsMuted(data.info.muted)
        }
      }

      if (data.event === 'onStateChange' && typeof data.info === 'number') {
        if (data.info === 1 || data.info === 3) setIsPlaying(true)
        else if (data.info === 2 || data.info === 0) setIsPlaying(false)
      }

      if (data.event === 'onError') {
        const code = Number(data.info)
        if (code === 100 || code === 101 || code === 150) {
          setEmbedBlocked(true)
          setIsPlaying(false)
        }
      }
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [iframeActivated])

  const handleTogglePlay = useCallback(() => {
    if (embedBlocked) {
      window.open(parsed.url, '_blank', 'noopener,noreferrer')
      return
    }
    if (!iframeActivated) {
      setIframeActivated(true)
      setIsPlaying(true)
      return
    }
    if (isPlaying) {
      sendCommand('pauseVideo')
      setIsPlaying(false)
    } else {
      sendCommand('playVideo')
      setIsPlaying(true)
    }
  }, [embedBlocked, iframeActivated, isPlaying, parsed.url, sendCommand])

  const handleToggleMute = useCallback(() => {
    if (!iframeActivated || !playerReady) return
    if (isMuted) {
      sendCommand('unMute')
      setIsMuted(false)
    } else {
      sendCommand('mute')
      setIsMuted(true)
    }
  }, [iframeActivated, playerReady, isMuted, sendCommand])

  const displayTitle = asSafeString(meta?.title) || 'YouTube Audio'
  const subtitle = embedBlocked
    ? 'Embedding disabled by uploader'
    : asSafeString(meta?.author_name) || (metaFailed ? 'Tap play to listen' : 'YouTube')

  const thumbnail =
    asSafeString(meta?.thumbnail_url) || `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`
  const showArt = Boolean(thumbnail) && !artFailed

  const embedSrc = origin
    ? `https://www.youtube-nocookie.com/embed/${parsed.videoId}?autoplay=1&playsinline=1&enablejsapi=1&rel=0&modestbranding=1&loop=1&playlist=${parsed.videoId}&origin=${encodeURIComponent(origin)}`
    : `https://www.youtube-nocookie.com/embed/${parsed.videoId}?autoplay=1&playsinline=1&enablejsapi=1&rel=0&modestbranding=1&loop=1&playlist=${parsed.videoId}`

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
          aria-label="Loading YouTube track"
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
          aria-label={`YouTube player for ${displayTitle}`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(140px circle at 0% 0%, ${YOUTUBE_RED}1F, transparent 70%)`,
            }}
          />

          <div className={`relative flex items-center ${compact ? 'gap-2.5' : 'gap-3'}`}>
            {showArt ? (
              <img
                src={thumbnail}
                alt={`${displayTitle} thumbnail`}
                width={compact ? 40 : 56}
                height={compact ? 40 : 56}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setArtFailed(true)}
                className={`${artClass} shrink-0 object-cover shadow-[0_4px_14px_rgba(0,0,0,0.5)]`}
              />
            ) : (
              <div
                className={`${artClass} grid shrink-0 place-items-center border border-white/10 bg-white/5 text-[#FF0000]`}
                aria-hidden="true"
              >
                <YouTubeIcon className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p
                className={`mb-0.5 flex items-center gap-1.5 font-bold uppercase tracking-[0.18em] ${
                  compact ? 'text-[8px]' : 'text-[9px]'
                } text-[#FF4E45]`}
              >
                <YouTubeIcon className="h-2.5 w-2.5 shrink-0 text-[#FF0000]" />
                {isPlaying ? 'Now Playing' : 'YouTube'}
              </p>
              <p
                className={`truncate font-bold leading-tight text-white ${
                  compact ? 'text-[12px]' : 'text-[13px]'
                }`}
                title={displayTitle}
              >
                {displayTitle}
              </p>
              <p
                className={`mt-0.5 truncate font-medium ${
                  embedBlocked ? 'text-amber-300/90' : 'text-zinc-400'
                } ${compact ? 'text-[9.5px]' : 'text-[10px]'}`}
                title={subtitle}
              >
                {subtitle}
              </p>
            </div>

            {iframeActivated && !embedBlocked && (
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute YouTube audio' : 'Mute YouTube audio'}
                title={isMuted ? 'Unmute' : 'Mute'}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5 text-zinc-300 transition hover:border-white/25 hover:text-white"
              >
                {isMuted ? <MutedIcon /> : <VolumeIcon />}
              </button>
            )}

            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={
                embedBlocked
                  ? `Open ${displayTitle} on YouTube`
                  : isPlaying
                    ? 'Pause YouTube song'
                    : `Play ${displayTitle} on YouTube`
              }
              className={`${playClass} grid shrink-0 place-items-center rounded-full text-white transition-transform duration-200 hover:scale-105 active:scale-95`}
              style={{ background: YOUTUBE_RED, boxShadow: '0 6px 18px rgba(255, 0, 0, 0.45)' }}
            >
              {embedBlocked ? <ExternalIcon className="h-3.5 w-3.5" /> : isPlaying ? <PauseIcon /> : <PlayIcon />}
            </button>
          </div>

          {(embedBlocked || metaFailed) && (
            <div className="relative mt-2 flex items-center gap-3 border-t border-white/10 pt-2">
              <a
                href={parsed.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#FF4E45] transition-opacity hover:opacity-80"
              >
                Open on YouTube <ExternalIcon className="h-2.5 w-2.5" />
              </a>
              {!embedBlocked && (
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="text-[10px] font-semibold text-zinc-400 transition-colors hover:text-white"
                >
                  Retry info
                </button>
              )}
              <span className="ml-auto text-[9px] text-zinc-500">
                {embedBlocked ? 'Restricted by owner' : 'Full-track audio'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Hidden 1x1 YouTube audio player mounted ONLY after manual Play */}
      {iframeActivated && !embedBlocked && (
        <iframe
          ref={iframeRef}
          key={parsed.videoId}
          title={`YouTube audio player — ${displayTitle}`}
          src={embedSrc}
          width="1"
          height="1"
          onLoad={handleIframeLoad}
          allow="autoplay; encrypted-media; picture-in-picture"
          className="pointer-events-none fixed bottom-0 left-0 h-px w-px border-0 opacity-[0.001]"
          aria-hidden="true"
          tabIndex={-1}
        />
      )}

      {/* Synced floating mini Play/Pause/Sound pill on public profile */}
      {showFloatingPill &&
        mounted &&
        createPortal(
          <div
            className="fixed bottom-5 left-4 z-[45] flex max-w-[236px] items-center gap-2 rounded-full border bg-[#121214]/90 px-2.5 py-1.5 text-white shadow-[0_10px_30px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-all"
            style={{ borderColor: `${accentColor}4D` }}
            role="region"
            aria-label="Profile song mini player"
          >
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={
                embedBlocked
                  ? `Open ${displayTitle} on YouTube`
                  : isPlaying
                    ? 'Pause song'
                    : 'Play song'
              }
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white transition-transform hover:scale-105 active:scale-95"
              style={{ background: YOUTUBE_RED, boxShadow: '0 4px 12px rgba(255, 0, 0, 0.4)' }}
            >
              {embedBlocked ? (
                <ExternalIcon className="h-3 w-3" />
              ) : isPlaying ? (
                <PauseIcon className="h-3.5 w-3.5" />
              ) : (
                <PlayIcon className="h-3.5 w-3.5 translate-x-[0.5px]" />
              )}
            </button>

            <div className="min-w-0 flex-1 pr-1">
              <div className="flex items-center gap-1.5">
                {isPlaying && !isMuted && (
                  <span className="inline-flex items-end gap-[2px] h-2.5 shrink-0" aria-hidden="true">
                    <span className="w-[2px] h-2 animate-pulse rounded-full" style={{ background: YOUTUBE_RED }} />
                    <span className="w-[2px] h-2.5 animate-pulse rounded-full [animation-delay:150ms]" style={{ background: YOUTUBE_RED }} />
                    <span className="w-[2px] h-1.5 animate-pulse rounded-full [animation-delay:300ms]" style={{ background: YOUTUBE_RED }} />
                  </span>
                )}
                <p className="truncate text-[11px] font-semibold leading-tight text-white" title={displayTitle}>
                  {displayTitle}
                </p>
              </div>
              <p className="truncate text-[9px] text-zinc-400">
                {embedBlocked ? 'Open on YouTube' : isPlaying ? (isMuted ? 'Muted' : 'Playing') : 'Tap to play'}
              </p>
            </div>

            {iframeActivated && !embedBlocked && (
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                title={isMuted ? 'Unmute' : 'Mute'}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
              >
                {isMuted ? <MutedIcon className="h-3.5 w-3.5" /> : <VolumeIcon className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>,
          document.body
        )}
    </>
  )
}

class YouTubeBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[YouTubePlayer] Render failed and was isolated:', error, info)
  }

  render() {
    if (this.state.hasError) return null
    return this.props.children
  }
}

function PlayIcon({ className = 'h-4 w-4 translate-x-[1px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M8 5.14v13.72c0 .78.84 1.26 1.5.86l10.02-6.86a1 1 0 0 0 0-1.72L9.5 4.28A1 1 0 0 0 8 5.14Z" />
    </svg>
  )
}

function PauseIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  )
}

function VolumeIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4V5Z" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function MutedIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4V5Z" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m22 9-6 6M16 9l6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ExternalIcon({ className = 'h-2.5 w-2.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M14 4h6v6M20 4l-9 9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function YouTubeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814ZM9.545 15.568V8.432L15.818 12l-6.273 3.568Z" />
    </svg>
  )
}
