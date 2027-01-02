'use client'

import { useState, useEffect, useRef, useCallback, useId } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import LoginModal from '@/components/LoginModal'
import ProfileReviewModal from '@/components/ProfileReviewModal'
import ExchangeContactModal from '@/components/ExchangeContactModal'
import { SingleStarSVG, StarRatingSVG } from '@/components/StarRating'
import SpotifyPlayer from '@/components/SpotifyPlayer'
import YouTubePlayer from '@/components/YouTubePlayer'
import { EWalletLogo } from '@/components/EWalletLogo'
import { TapVinciQR, downloadTapVinciQrPng } from '@/components/admin/TapVinciQR'
import type { ProfileReview } from '../lib/types'
import { getStreakCount, getTapCount, getVisibleEducation } from '../lib/profile-display'
import { resolveProfileTheme, resolveStatusTone } from '../lib/profile-config'
import { isProfileOwner } from '../lib/profile-ownership'
import { isOptimizableImageSrc } from '../lib/image-utils'
import { formatCompactCount, sanitizeGalleryViews } from '../lib/gallery-utils'
import { sanitizeCustomLinksForSave } from '../lib/custom-links'
import { createClient } from '../lib/supabase-browser'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import ToastView from '@/components/ToastView'
import { resetMyViewsAction } from '@/app/actions'
import { type AuthChangeEvent } from '@supabase/supabase-js'

const EditDrawer = dynamic(() => import('@/components/EditDrawer'), { ssr: false })

function GoogleMapsPinSVG({ size = 14 }: { size?: number }) {
  const clipId = useId()
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x="4" y="1.5" width="16" height="21" fill="#34A853" />
        <path d="M4 7.8L12 10.5L7.5 17.5L4 16Z" fill="#FBBC04" />
        <path d="M4 1.5H14.2L10.2 10.2L4 7.8Z" fill="#EA4335" />
        <path d="M14.2 1.5H20V12.2L10.2 10.2Z" fill="#4285F4" />
      </g>
      <circle cx="12" cy="9" r="2.7" fill="#FFFFFF" />
    </svg>
  )
}

function ReviewVerifiedBadgeSVG() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="13"
      height="13"
      className="shrink-0 drop-shadow-[0_0_5px_rgba(37,211,102,0.4)]"
      aria-label="Verified reviewer"
      role="img"
    >
      <path
        fill="#25D366"
        d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34Z"
      />
      <path
        fill="#FFFFFF"
        d="M10.45 15.85a.9.9 0 0 1-.64-.26l-2.6-2.6a.9.9 0 1 1 1.27-1.27l1.96 1.96 5.08-5.08a.9.9 0 1 1 1.27 1.27l-5.7 5.72a.9.9 0 0 1-.64.26Z"
      />
    </svg>
  )
}

function GalleryViewsPill({
  views,
  lightbox = false,
}: {
  views: number
  lightbox?: boolean
}) {
  return (
    <span
      className={`taply-gallery-views-pill ${lightbox ? 'is-lightbox' : ''}`}
      aria-label={`${views} photo views`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="taply-gallery-views-icon"
        aria-hidden="true"
      >
        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <span>{formatCompactCount(views)}</span>
    </span>
  )
}

export default function TaplyTemplate({
  profile,
  isOwner: serverIsOwner = false,
  isLivePreview = false,
  reviews = [],
}: {
  profile: any
  isOwner?: boolean
  isLivePreview?: boolean
  reviews?: ProfileReview[]
}) {
  // Local state for real-time live preview
  const [localProfile, setLocalProfile] = useState(profile)
  
  // Sync with server props ONLY when the server sends new data
  useEffect(() => {
    setLocalProfile(profile)
  }, [profile])

  const [isDark, setIsDark] = useState(true)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const [currentGalleryIndex, setCurrentGalleryIndex] = useState(0) // State for 1-5 image slider
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [mounted, setMounted] = useState(false)

  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [activeTab, setActiveTab] = useState<'gcash' | 'maya'>('gcash')
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [showExchangeModal, setShowExchangeModal] = useState(false)
  const [showAllReviewsModal, setShowAllReviewsModal] = useState(false)
  const [showQrPassModal, setShowQrPassModal] = useState(false)
  const [qrCopied, setQrCopied] = useState(false)
  const myQrSvgRef = useRef<SVGSVGElement | null>(null)

  useEffect(() => {
    if (!showAllReviewsModal && !showQrPassModal) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAllReviewsModal(false)
        setShowQrPassModal(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [showAllReviewsModal, showQrPassModal])

  const router = useRouter()
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false)
  // Seeded from the strict server check, then re-verified against the browser
  // session below. Being signed in is never enough to become an owner.
  const [isOwner, setIsOwner] = useState(serverIsOwner === true)
  const [authReady, setAuthReady] = useState(false)
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false)
  const [drawerMounted, setDrawerMounted] = useState(false)
  const [notice, setNotice] = useState('')
  const [resettingViews, setResettingViews] = useState(false)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const awaitingSignIn = useRef(false)

  const showNotice = (message: string) => {
    setNotice(message)
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 3500)
  }

  const openEditor = () => {
    setDrawerMounted(true)
    setIsEditDrawerOpen(true)
  }

  // Owner-only: the server action re-verifies the session and only resets
  // this profile after confirming the caller owns it or is an admin.
  const handleResetViews = async () => {
    if (resettingViews) return
    if (!window.confirm('Reset your view count to 0?')) return

    setResettingViews(true)
    try {
      const profileId = String(localProfile.id || '').trim()
      if (!profileId) {
        showNotice('This profile cannot be reset.')
        return
      }
      const result = await resetMyViewsAction(profileId)
      if (!result.ok) {
        showNotice(result.error)
        return
      }
      setLocalProfile((prev: any) => ({ ...prev, views: 0 }))
      showNotice('View count reset to 0.')
    } catch {
      showNotice('Could not reset views. Please try again.')
    } finally {
      setResettingViews(false)
    }
  }

  const handleCloseDrawer = useCallback(() => {
    setIsEditDrawerOpen(false)
  }, [])

  const handlePreviewChange = useCallback((draftProfile: any) => {
    setLocalProfile(draftProfile)
  }, [])

  const handleAuthResult = async () => {
    try {
      const supabase = createClient()
      const { data } = await supabase.auth.getUser()
      const user = data?.user ?? null
      if (!user) {
        setIsOwner(false)
        return
      }
      // Strict check against the profile row — never "a user is signed in".
      const owner = isProfileOwner(user.id, localProfile, user.email)
      setIsOwner(owner)
      if (awaitingSignIn.current) {
        setIsLoginModalOpen(false)
        if (owner) openEditor()
        else showNotice('You are not the owner of this profile.')
      }
    } catch (error) {
      console.error('[Auth] ownership check failed:', error)
      setIsOwner(false)
    } finally {
      awaitingSignIn.current = false
    }
  }
  const authResultRef = useRef(handleAuthResult)
  authResultRef.current = handleAuthResult

  useEffect(() => {
    let alive = true
    const params = new URLSearchParams(window.location.search)
    const wantsEdit =
      params.get('edit_profile') === '1' || params.get('edit') === '1'

    const run = async () => {
      try {
        const supabase = createClient()
        const { data } = await supabase.auth.getUser()
        if (!alive) return
        const user = data?.user ?? null

        const owner = user ? isProfileOwner(user.id, localProfile, user.email) : false
        if (!alive) return
        setIsOwner(owner)

        if (wantsEdit) {
          params.delete('edit_profile')
          params.delete('edit')
          const qs = params.toString()
          window.history.replaceState(
            null,
            '',
            window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash
          )
          
          if (!user) {
            awaitingSignIn.current = true
            setIsLoginModalOpen(true)
          } else if (owner) {
            openEditor()
          } else {
            showNotice('You are not the owner of this profile.')
          }
        }
      } catch {
        // If the session cannot be read, fail closed: never leave owner UI
        // unlocked from the server hint alone.
        if (alive) setIsOwner(false)
      } finally {
        if (alive) setAuthReady(true)
      }
    }
    void run()

    return () => {
      alive = false
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localProfile.id])

  useEffect(() => {
    const supabase = createClient()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent) => {
      if (event === 'SIGNED_OUT') {
        setIsOwner(false)
        setIsEditDrawerOpen(false)
        return
      }
      if (event === 'SIGNED_IN' && awaitingSignIn.current) {
        setTimeout(() => void authResultRef.current(), 0)
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localProfile.id])

  // Ownership is strictly verified from the browser session's user id against
  // this profile row. The server hint is only the initial value, so a stale
  // render or a different Google account can never keep editing unlocked.
  const canEdit = authReady && isOwner === true

  const themeTokens = resolveProfileTheme(localProfile)
  const accent = themeTokens.hex
  const secondary = isDark ? themeTokens.secondary : themeTokens.lightSecondary
  const primaryBtnStyle: React.CSSProperties = {
    background: themeTokens.gradient,
    color: themeTokens.buttonText,
    borderColor: 'transparent',
    boxShadow: themeTokens.buttonShadow ?? `0 6px 20px -6px ${themeTokens.glow}66`,
  }
  const pillBtnStyle: React.CSSProperties = {
    background: themeTokens.gradient,
    color: themeTokens.buttonText,
    boxShadow: 'none',
  }

  const visiblePhone = localProfile.show_phone !== false && localProfile.phone ? String(localProfile.phone) : ''
  const visibleEmail = localProfile.show_email !== false && localProfile.email ? String(localProfile.email) : ''
  const visibleAddress =
    localProfile.show_address !== false && localProfile.address ? String(localProfile.address) : ''
  const visibleEducation = getVisibleEducation(localProfile)
  const taps = getTapCount(localProfile)
  const streak = getStreakCount(localProfile)
  const showStats = localProfile.show_stats !== false
  const showViews = localProfile.show_views !== false
  const showBio = localProfile.show_bio !== false && Boolean(String(localProfile.bio || '').trim())
  const showAbout = Boolean(String(localProfile.about || '').trim()) && localProfile.show_about !== false
  const showEducation = Boolean(String(localProfile.school || '').trim()) && visibleEducation.hasAny
  const showSpotify = Boolean(localProfile.spotify_url) && localProfile.show_spotify !== false
  const showYouTube = Boolean(localProfile.youtube_url) && localProfile.show_youtube !== false
  const showNowPlaying = showSpotify || showYouTube
  const showVerifiedBadge = localProfile.show_verified_badge !== false
  const rawStatusText =
    typeof localProfile.status_text === 'string' ? localProfile.status_text.trim() : ''
  const showStatusPill = localProfile.show_status !== false && rawStatusText.length > 0
  const statusToneObj = resolveStatusTone(localProfile.status_tone)
  const showMyQrBtn =
    localProfile.socials_visible?.my_qr !== false &&
    !isLivePreview &&
    Boolean(String(localProfile.username || '').trim())
  const showExchangeContact =
    localProfile.show_exchange_contact !== false &&
    !isLivePreview &&
    Boolean(String(localProfile.username || '').trim())
  const customLinks = sanitizeCustomLinksForSave(localProfile.custom_links).filter(
    (item) => item.visible !== false
  )
  const publicProfileUrl = (() => {
    const uname = String(localProfile.username || '').trim()
    if (!uname) return ''
    if (mounted && typeof window !== 'undefined') {
      return `${window.location.origin}/${uname}`
    }
    return `https://tapvinci.vercel.app/${uname}`
  })()

  const mapsVisible =
    localProfile.socials_visible?.google_maps !== false && localProfile.show_google_maps !== false

  useEffect(() => {
    setMounted(true)
    const saved = localStorage.getItem('tapvinci-theme-mode')
    if (saved) setIsDark(saved === 'dark')
  }, [])

  const toggleMode = () => {
    const newMode = !isDark
    setIsDark(newMode)
    localStorage.setItem('tapvinci-theme-mode', newMode ? 'dark' : 'light')
  }

  const gallery = (localProfile.gallery || [])
    .map((item: any) => {
      if (typeof item === 'string') return { src: item, alt: 'Gallery', views: 0 }
      return {
        src: item.src,
        alt: item.alt || 'Gallery',
        views: sanitizeGalleryViews(item.views),
      }
    })
    .filter((g: any) => g.src)

  const heroImg = localProfile.hero_image || localProfile.avatar_url || ''
  const socials = localProfile.socials || {}
  const socialsVisible = localProfile.socials_visible || {}

  const isVisible = (key: string) => {
    if (key === 'floating_music' || key === 'gallery_views') return socialsVisible[key] !== false
    if (socialsVisible[key] === false) return false
    return !!socials[key]
  }
  const showGalleryViews = isVisible('gallery_views')

  const socialButtons: Array<{ id: string; href: string; icon: string; label: string }> = []
  if (isVisible('facebook')) socialButtons.push({ id: 'facebook', href: socials.facebook, icon: 'fa-facebook-f', label: 'Facebook' })
  if (isVisible('instagram')) socialButtons.push({ id: 'instagram', href: socials.instagram, icon: 'fa-instagram', label: 'Instagram' })
  if (isVisible('tiktok')) socialButtons.push({ id: 'tiktok', href: socials.tiktok, icon: 'fa-tiktok', label: 'TikTok' })
  if (isVisible('messenger')) socialButtons.push({ id: 'messenger', href: socials.messenger, icon: 'fa-facebook-messenger', label: 'Messenger' })
  if (isVisible('linkedin')) socialButtons.push({ id: 'linkedin', href: socials.linkedin, icon: 'fa-linkedin-in', label: 'LinkedIn' })
  if (isVisible('youtube')) socialButtons.push({ id: 'youtube', href: socials.youtube, icon: 'fa-youtube', label: 'YouTube' })
  if (isVisible('whatsapp')) socialButtons.push({ id: 'whatsapp', href: socials.whatsapp, icon: 'fa-whatsapp', label: 'WhatsApp' })
  if (isVisible('twitter') || (socialsVisible.twitter !== false && isVisible('x'))) {
    socialButtons.push({ id: 'twitter', href: socials.twitter || socials.x, icon: 'fa-x-twitter', label: 'X (Twitter)' })
  }
  if (isVisible('threads')) socialButtons.push({ id: 'threads', href: socials.threads, icon: 'fa-threads', label: 'Threads' })
  if (isVisible('snapchat')) socialButtons.push({ id: 'snapchat', href: socials.snapchat, icon: 'fa-snapchat', label: 'Snapchat' })
  if (isVisible('website')) socialButtons.push({ id: 'website', href: socials.website, icon: 'fa-globe', label: 'Website' })

  const gcashQR = (localProfile as any).gcash_qr_url || (localProfile as any).gcash_qr
  const mayaQR = (localProfile as any).maya_qr_url || (localProfile as any).maya_qr

  useEffect(() => {
    if (!gcashQR && mayaQR) setActiveTab('maya')
    if (gcashQR && !mayaQR) setActiveTab('gcash')
  }, [gcashQR, mayaQR])

  const handleSaveQR = async (url: string, type: string) => {
    try {
      const res = await fetch(url)
      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = objectUrl
      a.download = `${type}-QR-${localProfile.name || 'TapVinci'}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(objectUrl)
    } catch {
      window.open(url, '_blank')
    }
  }

  const handleShareQR = async (url: string, type: string) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${type} QR - ${localProfile.name}`,
          text: `Scan my ${type} QR to pay`,
          url,
        })
      } catch {}
    } else {
      navigator.clipboard.writeText(url).then(() => alert(`${type} QR link copied!`))
    }
  }

  const getTheme = () => {
    if (!isDark) {
      return {
        bg: '#f1f5f9',
        card: '#ffffff',
        glow: `radial-gradient(600px circle at 50% -10%, ${accent}22, transparent 60%)`,
        shadow: '0 10px 40px rgba(0,0,0,0.08)',
        light: true,
      }
    }
    return {
      bg: '#050505',
      card: '#151515',
      glow: `radial-gradient(600px circle at 50% -10%, ${accent}44, transparent 60%)`,
      shadow: `0 20px 80px rgba(0,0,0,0.8), 0 0 60px ${accent}30`,
      light: false,
    }
  }
  const th = getTheme()

  const trackedGallerySetRef = useRef<Set<number>>(new Set())

  const trackGalleryPhotoView = useCallback(
    (index: number) => {
      if (isLivePreview) return
      const target = gallery[index]
      const uname = String(localProfile.username || '').trim().toLowerCase()
      if (!target || !uname) return

      const sessionKey = `tapvinci_gv:${uname}:${index}`
      let alreadyViewed = trackedGallerySetRef.current.has(index)
      if (!alreadyViewed) {
        try {
          alreadyViewed = sessionStorage.getItem(sessionKey) === '1'
        } catch {
          alreadyViewed = false
        }
      }
      if (alreadyViewed) return

      trackedGallerySetRef.current.add(index)
      try {
        sessionStorage.setItem(sessionKey, '1')
      } catch {
        // Ignore restricted storage contexts; trackedGallerySetRef still dedups this session.
      }

      setLocalProfile((prev: any) => {
        const prevGallery = Array.isArray(prev?.gallery) ? prev.gallery : []
        if (index < 0 || index >= prevGallery.length) return prev
        const updatedGallery = prevGallery.map((g: any, idx: number) => {
          if (idx !== index) return g
          if (typeof g === 'string') {
            return { src: g, alt: 'Gallery', views: 1 }
          }
          return { ...g, views: sanitizeGalleryViews(g?.views) + 1 }
        })
        return { ...prev, gallery: updatedGallery }
      })

      void fetch('/api/track-gallery-view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: uname,
          imageIndex: index,
          imageUrl: target.src,
        }),
        keepalive: true,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.ok && typeof data.views === 'number') {
            const syncedIdx =
              typeof data.imageIndex === 'number' ? data.imageIndex : index
            setLocalProfile((prev: any) => {
              const prevGallery = Array.isArray(prev?.gallery) ? prev.gallery : []
              if (syncedIdx < 0 || syncedIdx >= prevGallery.length) return prev
              return {
                ...prev,
                gallery: prevGallery.map((g: any, idx: number) => {
                  if (idx !== syncedIdx) return g
                  if (typeof g === 'string') {
                    return { src: g, alt: 'Gallery', views: data.views }
                  }
                  return { ...g, views: data.views }
                }),
              }
            })
          }
        })
        .catch(() => {
          // Keep optimistic count silently if background request fails
        })
    },
    [gallery, isLivePreview, localProfile.username]
  )

  const openLightbox = (index: number) => {
    setLightboxIndex(index)
    setLightboxOpen(true)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    document.body.style.overflow = 'hidden'
    trackGalleryPhotoView(index)
  }
  const closeLightbox = () => {
    setLightboxOpen(false)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    document.body.style.overflow = ''
  }
  const nextImage = () => {
    const nextIdx = (lightboxIndex + 1) % gallery.length
    setLightboxIndex(nextIdx)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    trackGalleryPhotoView(nextIdx)
  }
  const prevImage = () => {
    const prevIdx = (lightboxIndex - 1 + gallery.length) % gallery.length
    setLightboxIndex(prevIdx)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    trackGalleryPhotoView(prevIdx)
  }
  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.5, 4))
  const handleZoomOut = () =>
    setZoom((z) => {
      const newZoom = Math.max(z - 0.5, 1)
      if (newZoom === 1) setPan({ x: 0, y: 0 })
      return newZoom
    })
  const handleReset = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }
  const handleMouseDown = (e: any) => {
    if (zoom === 1) return
    setIsDragging(true)
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y })
  }
  const handleMouseMove = (e: any) => {
    if (!isDragging || zoom === 1) return
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y })
  }
  const handleMouseUp = () => setIsDragging(false)
  const handleTouchStart = (e: any) => {
    if (zoom === 1) return
    const touch = e.touches[0]
    setIsDragging(true)
    setDragStart({ x: touch.clientX - pan.x, y: touch.clientY - pan.y })
  }
  const handleTouchMove = (e: any) => {
    if (!isDragging || zoom === 1) return
    const touch = e.touches[0]
    setPan({ x: touch.clientX - dragStart.x, y: touch.clientY - dragStart.y })
  }

  const saveContact = async () => {
    const cleanUsername = String(localProfile.username || '').trim().toLowerCase()
    if (!isLivePreview && cleanUsername && typeof window !== 'undefined') {
      window.location.assign(`/api/vcard/${encodeURIComponent(cleanUsername)}`)
      return
    }

    let photoLine = ''
    
    // Try to fetch the image and convert it to Base64 for the vCard
    if (heroImg) {
      try {
        const imageUrl = heroImg.startsWith('http') 
          ? heroImg 
          : (typeof window !== 'undefined' ? window.location.origin + heroImg : '')
          
        const res = await fetch(imageUrl)
        const blob = await res.blob()

        if (blob.type.toLowerCase().includes('webp')) {
          photoLine = `PHOTO;VALUE=URI:${imageUrl}`
        } else {
          const base64data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onloadend = () => resolve(reader.result as string)
            reader.onerror = reject
            reader.readAsDataURL(blob)
          })

          // Extract just the raw base64 string
          const base64String = base64data.split(',')[1]
          if (base64String) {
            const vcardType = blob.type.toLowerCase().includes('png') ? 'PNG' : 'JPEG'
            photoLine = `PHOTO;ENCODING=B;TYPE=${vcardType}:${base64String}`
          }
        }
      } catch (error) {
        console.warn('Could not embed photo in vCard:', error)
        // Fallback: Just pass the URL if fetching fails (CORS issues, etc.)
        const fallbackUrl = heroImg.startsWith('http') ? heroImg : window.location.origin + heroImg
        photoLine = `PHOTO;VALUE=URI:${fallbackUrl}`
      }
    }

    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${localProfile.name}`,
      `ORG:${localProfile.title || ''}`,
      photoLine, // Add the photo line here
      localProfile.phone ? `TEL;TYPE=CELL:${localProfile.phone}` : '',
      localProfile.email ? `EMAIL;TYPE=WORK:${localProfile.email}` : '',
      visibleAddress ? `ADR;TYPE=WORK:;;${visibleAddress}` : '',
      `URL:${mounted && typeof window !== 'undefined' ? window.location.href : ''}`,
      'END:VCARD',
    ].filter(Boolean)
    
    // vCard standard requires \r\n (Carriage Return + Line Feed) for line breaks
    const vcard = lines.join('\r\n')
    const blob = new Blob([vcard], { type: 'text/vcard;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${localProfile.name.replace(/\s+/g, '_')}.vcf`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const shareCard = async () => {
    if (typeof window === 'undefined') return
    const url = window.location.href
    const shareData = {
      title: localProfile.name || 'My TapVinci card',
      text: localProfile.title || 'Tap my TapVinci card',
      url,
    }
    if (navigator.share) {
      try {
        await navigator.share(shareData)
        return
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(url)
      alert('Link copied!')
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  const socialsSection =
    socialButtons.length > 0 ? (
      <section className="taply-section" id="socials">
        <h2 style={{ color: secondary }}>
          <i className="fa-solid fa-link" style={{ color: secondary }}></i> Social Media
        </h2>
        
        <div className="mt-4 flex w-full flex-row flex-nowrap gap-4 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-mandatory scroll-px-4 px-4 pb-2 touch-pan-x [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {socialButtons.map((s) => {
            let bgStyle: React.CSSProperties = { background: '#1E1E20' }
            if (s.id === 'facebook') bgStyle = { background: '#1877F2' }
            else if (s.id === 'instagram')
              bgStyle = {
                background:
                  'linear-gradient(45deg, #f09433 0%,#e6683c 25%,#dc2743 50%,#cc2366 75%,#bc1888 100%)',
              }
            else if (s.id === 'tiktok') bgStyle = { background: '#000000', border: '1px solid #333' }
            else if (s.id === 'messenger')
              bgStyle = { background: 'linear-gradient(45deg, #0084FF, #7a5cff)' }
            else if (s.id === 'linkedin') bgStyle = { background: '#0A66C2' }
            else if (s.id === 'youtube') bgStyle = { background: '#FF0000' }
            else if (s.id === 'whatsapp') bgStyle = { background: '#25D366' }
            else if (s.id === 'twitter') bgStyle = { background: '#000000', border: '1px solid #333' }
            else if (s.id === 'threads') bgStyle = { background: '#000000', border: '1px solid #333' }
            else if (s.id === 'snapchat') bgStyle = { background: '#FFFC00', color: '#000000' }
            else if (s.id === 'website') bgStyle = { background: '#3f3f46' }

            const iconClass = s.id === 'website' ? 'fa-solid' : 'fa-brands'

            return (
              <a
                key={s.id}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                aria-label={s.label}
                title={s.label}
                className="flex h-16 w-16 flex-shrink-0 snap-center snap-always cursor-pointer items-center justify-center rounded-2xl text-white shadow-sm transition-transform hover:scale-105 active:scale-95"
                style={bgStyle}
              >
                <i className={`${iconClass} ${s.icon} text-3xl`}></i>
              </a>
            )
          })}
        </div>
      </section>
    ) : null

  // UPDATED: Dynamic Gallery Layout
  const gallerySection =
    gallery.length > 0 ? (
      <section className="taply-section">
        <h2 style={{ color: secondary }}>
          <i className="fa-regular fa-images" style={{ color: secondary }}></i> Gallery
        </h2>
        
        {gallery.length <= 5 ? (
          // CONDITION 1: 1 to 5 Images (Downsized Slider with Outside Arrows)
          <div className="flex items-center justify-between gap-3 mt-4 w-full">
            {/* Left Arrow */}
            {gallery.length > 1 ? (
              <button
                onClick={() => setCurrentGalleryIndex((prev) => (prev - 1 + gallery.length) % gallery.length)}
                className="flex-shrink-0 w-10 h-10 rounded-full bg-[#1E1E20] text-white flex items-center justify-center border border-white/10 hover:border-[var(--sg-sec)] hover:text-[var(--sg-sec)] transition-all shadow-md active:scale-95"
                aria-label="Previous image"
              >
                <i className="fa-solid fa-chevron-left text-sm" />
              </button>
            ) : (
              <div className="w-10 h-10 flex-shrink-0" /> // Spacer if only 1 image
            )}

            {/* Image Container */}
            <div className="relative flex-1 h-[250px] sm:h-[280px] rounded-2xl overflow-hidden group border border-white/5">
              <Image
                src={gallery[currentGalleryIndex].src}
                alt={gallery[currentGalleryIndex].alt || 'Gallery Image'}
                fill
                sizes="(max-width: 640px) 85vw, 400px"
                loading="lazy"
                className="object-cover cursor-pointer transition-transform duration-500 hover:scale-105"
                onClick={() => openLightbox(currentGalleryIndex)}
                unoptimized={!isOptimizableImageSrc(gallery[currentGalleryIndex].src)}
              />

              {showGalleryViews && (
                <GalleryViewsPill views={gallery[currentGalleryIndex].views} />
              )}
              
              {/* Dots Indicator - FIXED TYPES HERE */}
              {gallery.length > 1 && (
                <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 pointer-events-none z-10">
                  {gallery.map((_: any, i: number) => (
                    <div
                      key={i}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        i === currentGalleryIndex ? 'w-4' : 'bg-white/40 w-1.5'
                      }`}
                      style={i === currentGalleryIndex ? { backgroundColor: secondary } : undefined}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Right Arrow */}
            {gallery.length > 1 ? (
              <button
                onClick={() => setCurrentGalleryIndex((prev) => (prev + 1) % gallery.length)}
                className="flex-shrink-0 w-10 h-10 rounded-full bg-[#1E1E20] text-white flex items-center justify-center border border-white/10 hover:border-[var(--sg-sec)] hover:text-[var(--sg-sec)] transition-all shadow-md active:scale-95"
                aria-label="Next image"
              >
                <i className="fa-solid fa-chevron-right text-sm" />
              </button>
            ) : (
              <div className="w-10 h-10 flex-shrink-0" /> // Spacer if only 1 image
            )}
          </div>
        ) : (
          // CONDITION 2: 6 or More Images (2x2 Horizontal Scroll)
          <div className="mt-4 w-full overflow-x-auto snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <div className="grid grid-rows-2 grid-flow-col gap-2 auto-cols-[calc(50%-0.25rem)] pb-2">
              {gallery.map((item: any, i: number) => (
                <button
                  key={i}
                  onClick={() => openLightbox(i)}
                  className="group relative w-full aspect-square snap-start overflow-hidden rounded-xl border border-white/5"
                >
                  <Image
                    src={item.src}
                    alt={item.alt || `Gallery ${i + 1}`}
                    fill
                    sizes="(max-width: 640px) 45vw, 220px"
                    loading="lazy"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                    unoptimized={!isOptimizableImageSrc(item.src)}
                  />
                  {showGalleryViews && <GalleryViewsPill views={item.views} />}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    ) : null

  const INITIAL_VISIBLE_REVIEWS = 4
  const reviewsEnabled = localProfile.show_reviews !== false
  const approvedReviews = reviewsEnabled
    ? (Array.isArray(reviews) ? reviews : [])
        .filter((r) => r && r.approved !== false && Number(r.rating) >= 1 && Number(r.rating) <= 5)
        .sort(
          (a, b) =>
            new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        )
    : []
  const reviewCount = approvedReviews.length
  const visibleReviews = approvedReviews.slice(0, INITIAL_VISIBLE_REVIEWS)
  const hasMoreReviews = reviewCount > INITIAL_VISIBLE_REVIEWS
  const averageRating =
    reviewCount > 0
      ? (approvedReviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviewCount).toFixed(1)
      : null

  const renderReviewBentoCard = (rev: ProfileReview) => {
    const safeRating = Math.min(5, Math.max(1, Math.round(Number(rev.rating) || 5)))
    const showComment =
      localProfile.show_review_comments !== false &&
      rev.hide_comment !== true &&
      Boolean(String(rev.comment || '').trim())
    const revDate = rev.created_at
      ? new Date(rev.created_at).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : ''
    return (
      <article
        key={rev.id}
        className={`taply-bento-card ${showComment ? '' : 'is-star-only'}`}
      >
        <div className="flex items-center justify-between gap-2">
          <StarRatingSVG
            rating={safeRating}
            size={showComment ? 12 : 14}
            isDark={isDark}
            fillColor="#D4AF37"
          />
          {showComment && (
            <span className="taply-bento-quote-mark" aria-hidden="true">
              &ldquo;
            </span>
          )}
        </div>
        {showComment ? (
          <p className="taply-bento-quote">{rev.comment}</p>
        ) : (
          <p className="taply-bento-verified-label">Verified rating</p>
        )}
        <div className="taply-bento-footer">
          <div className="taply-bento-author-row">
            <span className="taply-bento-author">{rev.name}</span>
            <ReviewVerifiedBadgeSVG />
          </div>
          {revDate && <span className="taply-bento-date">{revDate}</span>}
        </div>
      </article>
    )
  }

  const reviewsSection = reviewsEnabled && (!isLivePreview || reviewCount > 0) ? (
    <section className="taply-section" id="reviews">
      <h2 style={{ color: secondary }}>
        <SingleStarSVG size={12} color={secondary} /> Reviews
      </h2>

      {/* Top Summary Bento Tile */}
      <div className="taply-bento-summary">
        {reviewCount > 0 && averageRating ? (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <span className="taply-bento-score">{averageRating}</span>
              <div className="min-w-0 space-y-1">
                <StarRatingSVG
                  rating={Number(averageRating)}
                  size={14}
                  isDark={isDark}
                  fillColor="#D4AF37"
                />
                <p className="taply-bento-sub">
                  Based on {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
                </p>
              </div>
            </div>
            {!isLivePreview && localProfile.username && (
              <button
                type="button"
                onClick={() => setShowReviewModal(true)}
                className="taply-bento-cta"
                style={{
                  borderColor: `${secondary}55`,
                  color: secondary,
                }}
              >
                Leave a Review
              </button>
            )}
          </>
        ) : (
          <>
            <div className="min-w-0 space-y-0.5 text-left">
              <div className="flex items-center gap-1.5">
                <StarRatingSVG rating={5} size={12} isDark={isDark} fillColor="#D4AF37" />
                <span className="taply-bento-empty-title">Verified Reviews</span>
              </div>
              <p className="taply-bento-sub">Be the first to leave feedback</p>
            </div>
            {!isLivePreview && localProfile.username && (
              <button
                type="button"
                onClick={() => setShowReviewModal(true)}
                className="taply-bento-cta"
                style={{
                  borderColor: `${secondary}55`,
                  color: secondary,
                }}
              >
                Leave a Review
              </button>
            )}
          </>
        )}
      </div>

      {/* Bento Review Cards (1 = full width; 2+ = 2-col Bento on desktop, snap carousel on mobile; capped at 4 newest) */}
      {reviewCount > 0 && (
        <>
          <div
            className={`taply-bento-grid ${visibleReviews.length === 1 ? 'is-single' : 'is-multi'} [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]`}
          >
            {visibleReviews.map((rev) => renderReviewBentoCard(rev))}
          </div>

          {hasMoreReviews && (
            <div className="mt-3.5 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllReviewsModal(true)}
                className="taply-bento-see-all"
              >
                See all {reviewCount} reviews
              </button>
            </div>
          )}
        </>
      )}
    </section>
  ) : null

  const contactSection =
    visiblePhone || visibleEmail || visibleAddress ? (
      <section className="taply-contact">
        <h2 style={{ color: secondary }}>
          <i className="fa-solid fa-address-book" style={{ color: secondary }}></i> Contact
        </h2>
        {visiblePhone && (
          <div className="taply-contact-item">
            <span className="taply-contact-icon">
              <i className="fa-solid fa-mobile-screen-button"></i>
            </span>
            <div>
              <small>Phone</small>
              <a href={`tel:${visiblePhone}`}>{visiblePhone}</a>
            </div>
          </div>
        )}
        {visibleEmail && (
          <div className="taply-contact-item">
            <span className="taply-contact-icon">
              <i className="fa-regular fa-envelope"></i>
            </span>
            <div>
              <small>Email</small>
              <a href={`mailto:${visibleEmail}`}>{visibleEmail}</a>
            </div>
          </div>
        )}
        {visibleAddress && (
          <div className="taply-contact-item">
            <span className="taply-contact-icon">
              <i className="fa-solid fa-location-dot"></i>
            </span>
            <div>
              <small>Address</small>
              <p>{visibleAddress}</p>
            </div>
          </div>
        )}
      </section>
    ) : null

  const quickActionsSection = (
    <section className="taply-section">
      <h2 style={{ color: secondary }}>
        <i className="fa-solid fa-bolt" style={{ color: secondary }}></i> Quick Actions
      </h2>

      {/* ──────────────────────────────────────────────── */}
      {/* ROW 1 — Call / Text / Email · downsized squircle */}
      {/* ──────────────────────────────────────────────── */}
      {(localProfile.phone || localProfile.email) && (
        <div className="mt-4 grid grid-cols-3 gap-3">
          {localProfile.phone && (
            <>
              <a
                href={`tel:${String(localProfile.phone).replace(/[^\d+]/g, '')}`}
                aria-label="Call"
                className="taply-quick-tile group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#1A1A1D] px-2 py-4 shadow-lg shadow-black/50 transition-all duration-200 hover:bg-[#222225] active:scale-[0.97]"
              >
                <i
                  className="fa-solid fa-phone text-xl transition-transform duration-200 group-hover:scale-110"
                  style={{ color: secondary }}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold tracking-wide text-gray-300">
                  Call
                </span>
              </a>

              <a
                href={`sms:${String(localProfile.phone).replace(/[^\d+]/g, '')}`}
                aria-label="Text"
                className="taply-quick-tile group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#1A1A1D] px-2 py-4 shadow-lg shadow-black/50 transition-all duration-200 hover:bg-[#222225] active:scale-[0.97]"
              >
                <i
                  className="fa-solid fa-comment-sms text-xl transition-transform duration-200 group-hover:scale-110"
                  style={{ color: secondary }}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold tracking-wide text-gray-300">
                  Text
                </span>
              </a>
            </>
          )}

          {localProfile.email && (
            <a
              href={`mailto:${localProfile.email}`}
              aria-label="Email"
              className="taply-quick-tile group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#1A1A1D] px-2 py-4 shadow-lg shadow-black/50 transition-all duration-200 hover:bg-[#222225] active:scale-[0.97]"
            >
              <i
                className="fa-solid fa-envelope text-xl transition-transform duration-200 group-hover:scale-110"
                style={{ color: secondary }}
                aria-hidden="true"
              />
              <span className="text-[11px] font-semibold tracking-wide text-gray-300">
                Email
              </span>
            </a>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────── */}
      {/* ROW 2 — Maps / Save / Pay / Share · scrollable   */}
      {/* ──────────────────────────────────────────────── */}
      <div
        className={`${
          localProfile.phone || localProfile.email ? 'mt-3' : 'mt-4'
        } flex w-full flex-nowrap items-center gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]`}
      >
        {(localProfile.mapsLink || localProfile.address) && mapsVisible && (
          <a
            href={
              localProfile.mapsLink ||
              `https://maps.google.com/?q=${encodeURIComponent(localProfile.address || '')}`
            }
            target="_blank"
            rel="noreferrer"
            aria-label="Open in Google Maps"
            className="flex flex-shrink-0 flex-row items-center justify-center gap-1.5 rounded-full border border-[#4285F4]/35 bg-white py-2 px-4 text-[#1F1F1F] shadow-[0_2px_10px_rgba(66,133,244,0.12)] transition-all duration-150 hover:border-[#4285F4]/65 active:scale-95"
          >
            <GoogleMapsPinSVG size={14} />
            <span className="whitespace-nowrap text-[11px] font-semibold leading-none">Google Maps</span>
          </a>
        )}

        <button
          type="button"
          onClick={saveContact}
          className="flex flex-shrink-0 flex-row items-center justify-center gap-1.5 rounded-full border-0 py-2.5 px-4 shadow-sm transition-transform duration-150 active:scale-95"
          style={pillBtnStyle}
        >
          <i className="fa-solid fa-address-card text-sm shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap text-[11px] font-semibold leading-none">Save Contact</span>
        </button>

        {showExchangeContact && (
          <button
            type="button"
            onClick={() => setShowExchangeModal(true)}
            className="flex flex-shrink-0 flex-row items-center justify-center gap-1.5 rounded-full border-0 py-2.5 px-4 shadow-sm transition-transform duration-150 active:scale-95"
            style={pillBtnStyle}
          >
            <i className="fa-solid fa-handshake text-sm shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap text-[11px] font-semibold leading-none">
              Exchange Contact
            </span>
          </button>
        )}

        {(gcashQR || mayaQR) && (
          <button
            type="button"
            onClick={() => setShowPaymentModal(true)}
            className="flex flex-shrink-0 flex-row items-center justify-center gap-1.5 rounded-full border-0 py-2.5 px-4 shadow-sm transition-transform duration-150 active:scale-95"
            style={pillBtnStyle}
          >
            <i className="fa-solid fa-qrcode text-sm shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap text-[11px] font-semibold leading-none">Pay</span>
          </button>
        )}

        {showMyQrBtn && (
          <button
            type="button"
            onClick={() => {
              setQrCopied(false)
              setShowQrPassModal(true)
            }}
            className="flex flex-shrink-0 flex-row items-center justify-center gap-1.5 rounded-full border-0 py-2.5 px-4 shadow-sm transition-transform duration-150 active:scale-95"
            style={pillBtnStyle}
            aria-label="Open My QR Pass"
          >
            <i className="fa-solid fa-qrcode text-sm shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap text-[11px] font-semibold leading-none">My QR</span>
          </button>
        )}

        <button
          type="button"
          onClick={shareCard}
          className="flex flex-shrink-0 flex-row items-center justify-center gap-1.5 rounded-full border-0 py-2.5 px-4 shadow-sm transition-transform duration-150 active:scale-95"
          style={pillBtnStyle}
        >
          <i className="fa-solid fa-share-nodes text-sm shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap text-[11px] font-semibold leading-none">Share</span>
        </button>
      </div>

      {customLinks.length > 0 && (
        <div className="mt-4 space-y-2" aria-label="Custom quick links">
          {customLinks.map((cta) => {
            const isExternal = /^https?:\/\//i.test(cta.url)
            return (
              <a
                key={cta.id}
                href={cta.url}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                className="taply-custom-cta-btn"
              >
                <span className="truncate">{cta.label}</span>
                <span
                  className="taply-custom-cta-arrow"
                  style={{ color: secondary }}
                  aria-hidden="true"
                >
                  ↗
                </span>
              </a>
            )
          })}
        </div>
      )}
    </section>
  )

  const footerSection = (
    <footer
      className="taply-footer"
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}
    >
      <p suppressHydrationWarning style={{ margin: 0 }}>
        Powered by{' '}
        <Link href="/" className="taply-footer-credit">
          TapVinci
        </Link>{' '}
        © {new Date().getFullYear()}.
      </p>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
        {showViews && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '10px',
              color: secondary,
              opacity: 0.8,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <i className="fa-regular fa-eye"></i>
              <span suppressHydrationWarning>
                {localProfile.views || 0} {localProfile.views === 1 ? 'view' : 'views'}
              </span>
            </span>

            {canEdit && (
              <button
                type="button"
                onClick={handleResetViews}
                disabled={resettingViews}
                title="Reset view count to 0"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '9px',
                  fontWeight: 600,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: resettingViews ? 'default' : 'pointer',
                  color: secondary,
                  textDecoration: 'underline',
                  textUnderlineOffset: '2px',
                  opacity: resettingViews ? 0.5 : 1,
                }}
              >
                <i className="fa-solid fa-rotate-left" style={{ fontSize: '9px' }} />
                {resettingViews ? 'Resetting' : 'Reset'}
              </button>
            )}
          </div>
        )}

        {showViews && authReady && <span style={{ color: '#333', fontSize: '10px' }}>|</span>}

        {authReady &&
          (canEdit === true ? (
            <button
              type="button"
              onClick={openEditor}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '10px',
                fontWeight: 600,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                background: 'transparent',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                color: secondary,
              }}
            >
              <i className="fa-solid fa-pen-to-square" style={{ fontSize: '9px' }} />
              Edit Profile
            </button>
          ) : (
            <button
              onClick={() => setIsLoginModalOpen(true)}
              style={{
                fontSize: '10px',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                textDecoration: 'none',
                background: 'transparent',
                border: 'none',
                color: 'var(--muted, #71717a)',
                opacity: 0.85,
                cursor: 'pointer',
              }}
            >
              Sign in to edit
            </button>
          ))}
      </div>
    </footer>
  )

  return (
    <>
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => {
          awaitingSignIn.current = false
          setIsLoginModalOpen(false)
        }}
        onSignInStart={() => {
          awaitingSignIn.current = true
        }}
        onAuthComplete={() => void authResultRef.current()}
      />

      {drawerMounted && (
        <EditDrawer
          isOpen={isEditDrawerOpen}
          isOwner={canEdit === true}
          onClose={handleCloseDrawer}
          profile={profile}
          onPreviewChange={handlePreviewChange}
          onSaved={(newData) => {
            setLocalProfile(newData)
            router.refresh()
          }}
        />
      )}

      <ToastView message={notice} />

      <div
        suppressHydrationWarning
        data-theme={themeTokens.id}
        className={`taply-gold-wrapper ${!isDark ? 'light-mode' : ''}`}
        style={{
          background: '#050505',
          ['--sg' as any]: accent,
          ['--sg-ink' as any]: themeTokens.buttonText,
          ['--sg-sec' as any]: secondary,
          ['--sg-text' as any]: secondary,
          ['--sg-glow' as any]: themeTokens.glow,
          ['--sg-glow-alpha' as any]: `${themeTokens.glowAlpha ?? 18}%`,
          ['--sg-glow-opacity' as any]: themeTokens.glowOpacity ?? 0.16,
          ['--sg-grad' as any]: themeTokens.gradient,
        } as any}
      >
        <div className="phone-wrap">
          <div className="glow-behind" style={{ background: themeTokens.glow }} />
          <main
            suppressHydrationWarning
            className={`taply-card ${th.light || !isDark ? 'light-mode' : ''}`}
            style={{
              width: '100%',
              maxWidth: '390px',
            } as any}
          >
            {profile.username === 'shuashushu' && (
              <Link
                href="/"
                aria-label="Back to TapVinci home"
                className="taply-top-pill"
              >
                <i className="fa-solid fa-house text-[11px]" aria-hidden="true" />
                <span>HOME</span>
              </Link>
            )}

            <button className="taply-theme-toggle" onClick={toggleMode} aria-label="Toggle dark mode">
              <i className={`fa-solid ${isDark ? 'fa-sun' : 'fa-moon'}`}></i>
            </button>

            <section suppressHydrationWarning className="taply-profile">
              <div className="taply-hero">
                {heroImg ? (
                  <Image
                    src={heroImg}
                    alt={`${localProfile.name || localProfile.username || 'Profile'} photo`}
                    fill
                    priority
                    sizes="(max-width: 640px) 100vw, 480px"
                    className="taply-profile-img"
                    style={{ objectPosition: localProfile.photoFocus || 'center 30%' }}
                    unoptimized={!isOptimizableImageSrc(heroImg)}
                  />
                ) : (
                  <div className="h-full w-full bg-[#151518]" aria-hidden="true" />
                )}
              </div>
              <div suppressHydrationWarning className="taply-profile-body text-center">
                <h1
                  className="name-font-taply"
                  style={{
                    fontFamily: "var(--font-playfair), 'Playfair Display', Georgia, serif",
                    fontSize: 'clamp(30px, 7vw, 36px)',
                    fontWeight: 700,
                    lineHeight: '1.08',
                    letterSpacing: '0.5px',
                    color: '#FFF8E7',
                    textAlign: 'center',
                    marginBottom: '3px',
                    textWrap: 'balance',
                    textShadow: '0 2px 20px rgba(0,0,0,0.6), 0 2px 10px rgba(0,0,0,0.5)',
                  }}
                >
                  <span>{localProfile.name || 'TapVinci'}</span>
                  {showVerifiedBadge && (
                    <span
                      className="ml-1.5 inline-flex align-middle -mt-0.5 shrink-0"
                      title="Verified profile"
                      aria-label="Verified profile"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        style={{ width: '0.62em', height: '0.62em' }}
                        className="drop-shadow-[0_2px_6px_rgba(24,119,242,0.45)]"
                        aria-hidden="true"
                      >
                        <path
                          fill="#1877F2"
                          d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34Z"
                        />
                        <path
                          fill="#FFFFFF"
                          d="M10.45 15.85a.9.9 0 0 1-.64-.26l-2.6-2.6a.9.9 0 1 1 1.27-1.27l1.96 1.96 5.08-5.08a.9.9 0 1 1 1.27 1.27l-5.7 5.72a.9.9 0 0 1-.64.26Z"
                        />
                      </svg>
                    </span>
                  )}
                </h1>
                <p
                  className="subtitle-gold job-title"
                  style={{
                    fontFamily: "var(--font-montserrat), 'Montserrat', 'Inter', system-ui, sans-serif",
                    fontSize: '8px',
                    fontWeight: 500,
                    lineHeight: '1.4',
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    color: secondary,
                    textShadow:
                      themeTokens.id === 'blue' && isDark
                        ? '0 0 12px rgba(59, 130, 246, 0.55)'
                        : undefined,
                    textAlign: 'center',
                    margin: '0 auto 14px',
                    maxWidth: '420px',
                  }}
                >
                  {localProfile.title || 'Your Title'}
                </p>

                <div
                  className="gold-line-divider"
                  style={{
                    width: '60px',
                    height: '1.5px',
                    background: `linear-gradient(90deg, transparent 0%, ${secondary} 20%, ${secondary} 50%, ${secondary} 80%, transparent 100%)`,
                    margin: '12px auto 0 auto',
                    borderRadius: '2px',
                    boxShadow:
                      themeTokens.id === 'blue'
                        ? `0 0 12px ${secondary}CC`
                        : `0 0 8px ${secondary}80`,
                    opacity: 0.9,
                  }}
                />

                {(showStats || (reviewCount > 0 && Boolean(averageRating))) && (
                  <div className="mt-2.5 mb-1 flex justify-center">
                    <div className="taply-hero-glass-bar" aria-label="Card activity">
                      {showStats && (
                        <>
                          <span className="taply-hero-glass-item">
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="h-3 w-3 shrink-0 opacity-85"
                              aria-hidden="true"
                            >
                              <path d="M6 8.32a7.43 7.43 0 0 1 0 7.36" />
                              <path d="M9.46 6.21a11.76 11.76 0 0 1 0 11.58" />
                              <path d="M12.91 4.1a16.09 16.09 0 0 1 0 15.8" />
                              <path d="M16.37 2a20.42 20.42 0 0 1 0 20" />
                            </svg>
                            <span>
                              {taps} {taps === 1 ? 'tap' : 'taps'}
                            </span>
                          </span>
                          <span className="taply-hero-glass-divider" aria-hidden="true" />
                          <span className="taply-hero-glass-item">
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="#f97316"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            >
                              <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
                            </svg>
                            <span>{streak} day streak</span>
                          </span>
                        </>
                      )}
                      {showStats && reviewCount > 0 && averageRating && (
                        <span className="taply-hero-glass-divider" aria-hidden="true" />
                      )}
                      {reviewCount > 0 && averageRating && (
                        <a
                          href="#reviews"
                          className="taply-hero-glass-item taply-hero-glass-link"
                          title={`${reviewCount} verified reviews`}
                        >
                          <SingleStarSVG size={11.5} color="#D4AF37" />
                          <span>
                            {averageRating} ({reviewCount})
                          </span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {showBio && (
                  <div
                    className="taply-bio"
                    style={{
                      marginTop:
                        showStats || (reviewCount > 0 && Boolean(averageRating)) ? '14px' : '20px',
                      marginBottom: 0,
                    }}
                  >
                    {localProfile.bio}
                  </div>
                )}

                {showStatusPill && (
                  <div className="mt-3.5 flex justify-center">
                    <span
                      className={`taply-status-pill is-${statusToneObj.id}`}
                      aria-label={`Availability status: ${rawStatusText}`}
                    >
                      <span className="taply-status-dot-wrap" aria-hidden="true">
                        <span
                          className="taply-status-dot-halo"
                          style={{ backgroundColor: statusToneObj.dot }}
                        />
                        <span
                          className="taply-status-dot"
                          style={{ backgroundColor: statusToneObj.dot }}
                        />
                      </span>
                      <span className="max-w-[250px] truncate">{rawStatusText}</span>
                    </span>
                  </div>
                )}

                {socialButtons.length > 0 && (
                  <a
                    href="#socials"
                    className="taply-primary-btn"
                    style={{
                      ...primaryBtnStyle,
                      marginTop: showStatusPill || showBio ? '14px' : '16px',
                      display: 'inline-flex',
                    }}
                  >
                    Let&apos;s Connect ↓
                  </a>
                )}
              </div>
            </section>

            {showAbout && (
              <section className="taply-section">
                <h2 style={{ color: secondary }}>
                  <i className="fa-regular fa-user" style={{ color: secondary }}></i> About Me
                </h2>
                <p>{localProfile.about}</p>
              </section>
            )}

            {showEducation && (
              <section className="taply-section">
                <h2 style={{ color: secondary }}>
                  <i className="fa-solid fa-graduation-cap" style={{ color: secondary }}></i>{' '}
                  Education
                </h2>
                <div className="taply-education-card">
                  {visibleEducation.school && (
                    <div className="taply-education-head">
                      <span className="taply-education-icon" aria-hidden="true">
                        <i className="fa-solid fa-school" />
                      </span>
                      <div className="min-w-0">
                        <p className="taply-education-eyebrow">School</p>
                        <p className="taply-education-school">{visibleEducation.school}</p>
                      </div>
                    </div>
                  )}

                  {(visibleEducation.course || visibleEducation.yearLevel) && (
                    <div className="taply-education-grid">
                      {visibleEducation.course && (
                        <div className="taply-education-item">
                          <span>Course</span>
                          <strong>{visibleEducation.course}</strong>
                        </div>
                      )}
                      {visibleEducation.yearLevel && (
                        <div className="taply-education-item">
                          <span>Year Level</span>
                          <strong>{visibleEducation.yearLevel}</strong>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {showNowPlaying && (
              <section className="taply-section">
                <h2 style={{ color: secondary }}>
                  <i
                    className={showSpotify && !showYouTube ? 'fa-brands fa-spotify' : 'fa-solid fa-music'}
                    style={{ color: secondary }}
                  ></i>{' '}
                  Now Playing
                </h2>
                <div className="space-y-2.5">
                  {showSpotify && (
                    <SpotifyPlayer
                      spotifyUrl={localProfile.spotify_url}
                      accentColor={secondary}
                      compact
                      showFloatingPill={!isLivePreview && isVisible('floating_music')}
                    />
                  )}
                  {showYouTube && (
                    <YouTubePlayer
                      youtubeUrl={localProfile.youtube_url}
                      accentColor={secondary}
                      compact
                      showFloatingPill={!isLivePreview && isVisible('floating_music')}
                    />
                  )}
                </div>
              </section>
            )}

            {gallerySection}
            {quickActionsSection}
            {socialsSection}
            {contactSection}
            {reviewsSection}
            {footerSection}
          </main>
        </div>
      </div>

      {showQrPassModal &&
        publicProfileUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="my-qr-pass-modal-title"
            onClick={() => setShowQrPassModal(false)}
            className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`relative w-full max-w-[360px] rounded-3xl border p-6 backdrop-blur-xl transition-colors ${
                isDark
                  ? 'border-white/[0.09] bg-[#121214]/92 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_28px_80px_rgba(0,0,0,0.78)]'
                  : 'border-gray-900/[0.08] bg-white/95 text-gray-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_24px_70px_rgba(0,0,0,0.14)]'
              }`}
            >
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                    My QR Pass
                  </p>
                  <h3
                    id="my-qr-pass-modal-title"
                    className="mt-0.5 truncate text-lg font-bold tracking-tight"
                  >
                    {localProfile.name || 'TapVinci Profile'}
                  </h3>
                  <p className={`truncate text-xs ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
                    @{localProfile.username}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrPassModal(false)}
                  aria-label="Close My QR Pass"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs transition ${
                    isDark
                      ? 'border-white/10 bg-white/[0.05] text-zinc-400 hover:bg-white/[0.1] hover:text-white'
                      : 'border-gray-200 bg-gray-100/80 text-gray-500 hover:bg-gray-200/80 hover:text-gray-900'
                  }`}
                >
                  ✕
                </button>
              </div>

              <div className="flex flex-col items-center">
                <div className="rounded-2xl bg-white p-4 shadow-[0_12px_32px_rgba(0,0,0,0.22)] ring-1 ring-black/5">
                  <TapVinciQR ref={myQrSvgRef} value={publicProfileUrl} size={208} />
                </div>
                <p
                  className={`mt-3 max-w-full truncate text-[11px] font-medium ${
                    isDark ? 'text-zinc-400' : 'text-gray-500'
                  }`}
                >
                  {publicProfileUrl.replace(/^https?:\/\//, '')}
                </p>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      void navigator.clipboard?.writeText(publicProfileUrl)
                      setQrCopied(true)
                      setTimeout(() => setQrCopied(false), 2000)
                    } catch {
                      showNotice('Copy failed — please copy from address bar.')
                    }
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-full border py-2.5 px-3 text-xs font-semibold transition active:scale-95 ${
                    isDark
                      ? 'border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12]'
                      : 'border-gray-200 bg-gray-100 text-gray-900 hover:bg-gray-200'
                  }`}
                >
                  <i
                    className={`fa-solid ${qrCopied ? 'fa-check text-emerald-400' : 'fa-link'} text-[11px]`}
                    aria-hidden="true"
                  />
                  {qrCopied ? 'Copied!' : 'Copy Link'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void downloadTapVinciQrPng(
                      myQrSvgRef.current,
                      `${String(localProfile.username || 'tapvinci')}-qr-pass.png`,
                      showNotice
                    )
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-full py-2.5 px-3 text-xs font-bold shadow-sm transition hover:brightness-105 active:scale-95"
                  style={pillBtnStyle}
                >
                  <i className="fa-solid fa-download text-[11px]" aria-hidden="true" />
                  Save PNG
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ExchangeContactModal
        isOpen={showExchangeModal}
        onClose={() => setShowExchangeModal(false)}
        profileUsername={String(localProfile.username || '')}
        profileName={String(localProfile.name || localProfile.username || 'TapVinci')}
        isDark={isDark}
        accentColor={secondary}
        buttonGradient={themeTokens.gradient}
        buttonText={themeTokens.buttonText}
      />

      <ProfileReviewModal
        isOpen={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        profileUsername={String(localProfile.username || '')}
        profileName={String(localProfile.name || localProfile.username || 'TapVinci')}
        isDark={isDark}
        accentColor={secondary}
        buttonGradient={themeTokens.gradient}
        buttonText={themeTokens.buttonText}
      />

      {showAllReviewsModal &&
        reviewCount > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="all-reviews-modal-title"
            onClick={() => setShowAllReviewsModal(false)}
            className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={
                {
                  '--sg-sec': secondary,
                } as React.CSSProperties
              }
              className={`taply-all-reviews-surface relative flex w-full max-w-[540px] max-h-[85vh] flex-col rounded-3xl border backdrop-blur-xl transition-colors ${
                isDark
                  ? 'is-dark border-white/[0.09] bg-[#121214]/92 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_28px_80px_rgba(0,0,0,0.78)]'
                  : 'is-light border-gray-900/[0.08] bg-white/95 text-gray-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_24px_70px_rgba(0,0,0,0.14)]'
              }`}
            >
              <div
                className={`flex items-center justify-between gap-4 border-b px-6 py-5 ${
                  isDark ? 'border-white/[0.08]' : 'border-gray-900/[0.08]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {averageRating && (
                    <span className="taply-bento-score">{averageRating}</span>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <h3
                        id="all-reviews-modal-title"
                        className="text-sm font-bold tracking-tight"
                      >
                        All Reviews
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {averageRating && (
                        <StarRatingSVG
                          rating={Number(averageRating)}
                          size={14}
                          isDark={isDark}
                          fillColor="#D4AF37"
                        />
                      )}
                      <span className="taply-bento-sub">
                        Based on {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllReviewsModal(false)}
                  aria-label="Close all reviews"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs transition ${
                    isDark
                      ? 'border-white/10 bg-white/[0.05] text-zinc-400 hover:bg-white/[0.1] hover:text-white'
                      : 'border-gray-200 bg-gray-100/80 text-gray-500 hover:bg-gray-200/80 hover:text-gray-900'
                  }`}
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-3">
                {approvedReviews.map((rev) => renderReviewBentoCard(rev))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {showPaymentModal &&
        (gcashQR || mayaQR) &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={() => setShowPaymentModal(false)}
          >
            <div
              className="relative w-full max-w-[340px] overflow-hidden rounded-3xl border border-[#2A2A2A] bg-[#121214] shadow-[0_0_80px_rgba(0,0,0,0.8)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative p-6 pb-2">
                <h3 className="mb-1 text-xl font-bold tracking-wide text-white">Scan to Pay</h3>
                <p className="text-[11px] text-[#A1A1A1]">Secure payment via e-wallet</p>
                <button
                  onClick={() => setShowPaymentModal(false)}
                  className="absolute right-6 top-6 flex h-8 w-8 items-center justify-center rounded-full bg-[#1E1E20] text-gray-400 transition-colors hover:text-white"
                >
                  ✕
                </button>
              </div>
              <div className="mb-4 px-6">
                <div className="flex gap-1 rounded-xl border border-[#1E1E1E] bg-[#050505] p-1">
                  {gcashQR && (
                    <button
                      onClick={() => setActiveTab('gcash')}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${
                        activeTab === 'gcash'
                          ? 'bg-[#007DFE] text-white shadow-lg'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      <EWalletLogo brand="gcash" size={16} />
                      GCash
                    </button>
                  )}
                  {mayaQR && (
                    <button
                      onClick={() => setActiveTab('maya')}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${
                        activeTab === 'maya'
                          ? 'bg-[#00D632] text-black shadow-lg'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      <EWalletLogo brand="maya" size={16} />
                      Maya
                    </button>
                  )}
                </div>
              </div>
              <div className="px-6 pb-6">
                <div className="mb-3 flex items-center justify-between">
                  <p
                    className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
                      activeTab === 'gcash' ? 'text-[#007DFE]' : 'text-[#00D632]'
                    }`}
                  >
                    <EWalletLogo brand={activeTab} size={14} />
                    {activeTab === 'gcash' ? 'GCash QR' : 'Maya QR'}
                  </p>
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-[#00D632]">
                    <i className="fa-solid fa-circle-check"></i> Verified
                  </span>
                </div>
                <div className="mb-4 flex justify-center rounded-2xl bg-white p-3">
                  <Image
                    src={activeTab === 'gcash' ? gcashQR : mayaQR}
                    alt={`${activeTab} QR`}
                    width={200}
                    height={200}
                    loading="lazy"
                    className="h-[200px] w-[200px] rounded-xl object-contain"
                    unoptimized={!isOptimizableImageSrc(activeTab === 'gcash' ? gcashQR : mayaQR)}
                  />
                </div>
                <p className="mb-6 text-center text-[11px] leading-relaxed text-[#A1A1A1]">
                  Open your {activeTab === 'gcash' ? 'GCash' : 'Maya'} app, scan this code,
                  <br />
                  and enter the amount to pay.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() =>
                      handleSaveQR(
                        activeTab === 'gcash' ? gcashQR : mayaQR,
                        activeTab === 'gcash' ? 'GCash' : 'Maya'
                      )
                    }
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#1E1E20] py-3 text-xs font-bold text-white transition-colors hover:bg-[#2A2A2A]"
                  >
                    <i className="fa-solid fa-download"></i> Save
                  </button>
                  <button
                    onClick={() =>
                      handleShareQR(
                        activeTab === 'gcash' ? gcashQR : mayaQR,
                        activeTab === 'gcash' ? 'GCash' : 'Maya'
                      )
                    }
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition hover:brightness-110"
                    style={{ background: themeTokens.gradient, color: themeTokens.buttonText }}
                  >
                    <i className="fa-solid fa-share-nodes"></i> Share
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {lightboxOpen &&
        gallery[lightboxIndex] &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 99999,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            className="bg-[#050505]/95 p-4 backdrop-blur-[16px]"
            onClick={closeLightbox}
          >
            <button
              onClick={closeLightbox}
              style={{ position: 'fixed', top: '20px', right: '20px', zIndex: 100000 }}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#2A2A2A] bg-[#121214] text-white hover:border-white/50"
            >
              ×
            </button>
            <div
              className="relative flex items-center justify-center"
              style={{ width: '90vw', maxWidth: '900px', height: '70vh', margin: '0 auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border border-[#1E1E1E] bg-[#121214]"
                style={{ boxShadow: `0 0 80px ${themeTokens.glow}26` }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleMouseUp}
                onDoubleClick={() => (zoom === 1 ? handleZoomIn() : handleReset())}
              >
                <Image
                  src={gallery[lightboxIndex].src}
                  alt={gallery[lightboxIndex].alt || 'Gallery image'}
                  width={900}
                  height={700}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    width: 'auto',
                    height: 'auto',
                    objectFit: 'contain',
                    transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
                    transition: isDragging ? 'none' : 'transform 0.2s ease',
                  }}
                  draggable={false}
                  unoptimized={!isOptimizableImageSrc(gallery[lightboxIndex].src)}
                />
                {showGalleryViews && (
                  <GalleryViewsPill views={gallery[lightboxIndex].views} lightbox />
                )}
              </div>
              {gallery.length > 1 && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      prevImage()
                    }}
                    className="absolute left-0 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#2A2A2A] bg-[#121214] text-white hover:border-white/50 md:-left-12"
                  >
                    ‹
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      nextImage()
                    }}
                    className="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#2A2A2A] bg-[#121214] text-white hover:border-white/50 md:-right-12"
                  >
                    ›
                  </button>
                </>
              )}
            </div>
            <div
              className="mt-6 flex items-center gap-2 rounded-full border border-[#1E1E1E] bg-[#121214] px-4 py-2"
              style={{ boxShadow: '0 8px 32px rgba(0,0,0,0.6)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-xs text-[#A1A1A1]">
                {lightboxIndex + 1} / {gallery.length}
              </span>
              <div className="h-4 w-px bg-[#2A2A2A]" />
              <span className="text-xs text-white/50">{Math.round(zoom * 100)}%</span>
              <button
                onClick={handleZoomOut}
                disabled={zoom <= 1}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E1E1E] text-white disabled:opacity-30"
              >
                −
              </button>
              <button
                onClick={handleZoomIn}
                disabled={zoom >= 4}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E1E1E] text-white disabled:opacity-30"
              >
                +
              </button>
              <button
                onClick={handleReset}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E1E1E] text-white"
              >
                ⛶
              </button>
              <button
                onClick={closeLightbox}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-red-500/30 bg-red-500/20 text-red-400"
              >
                ×
              </button>
            </div>
            <p className="mt-3 text-[11px] text-white/30">
              Tap + to zoom • Arrows to navigate • Esc to close
            </p>
            {gallery.length > 1 && (
              <div className="mt-4 flex max-w-[90vw] justify-center gap-2 overflow-x-auto">
                {gallery.map((img: any, i: number) => (
                  <Image
                    key={i}
                    src={img.src}
                    alt={img.alt || `Gallery thumbnail ${i + 1}`}
                    width={56}
                    height={56}
                    loading="lazy"
                    onClick={() => {
                      setLightboxIndex(i)
                      trackGalleryPhotoView(i)
                    }}
                    className={`h-14 w-14 flex-shrink-0 cursor-pointer rounded-lg border-2 object-cover ${
                      i === lightboxIndex ? '' : 'border-transparent opacity-60'
                    }`}
                    style={i === lightboxIndex ? { borderColor: secondary } : undefined}
                    unoptimized={!isOptimizableImageSrc(img.src)}
                  />
                ))}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  )
}