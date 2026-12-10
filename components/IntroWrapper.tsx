'use client'
import { useState, useEffect, useCallback } from 'react'
import { AnimatePresence } from 'framer-motion'
import IntroOverlay from './IntroOverlay'

const INTRO_STORAGE_KEY = 'tapvinci_intro_seen'

export default function IntroWrapper({ children }: { children: React.ReactNode }) {
  // Default to false on SSR/first paint so crawlers and users immediately see real HTML.
  const [showIntro, setShowIntro] = useState(false)

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) return

    let alreadySeen = false
    try {
      alreadySeen = window.sessionStorage.getItem(INTRO_STORAGE_KEY) === '1'
    } catch {
      alreadySeen = false
    }

    if (!alreadySeen) {
      setShowIntro(true)
    }
  }, [])

  const handleIntroComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, '1')
    } catch {
      // Ignore storage errors in private browsing.
    }
    setShowIntro(false)
  }, [])

  return (
    <>
      <AnimatePresence>
        {showIntro && <IntroOverlay onComplete={handleIntroComplete} />}
      </AnimatePresence>

      <div
        className="min-h-screen"
        style={{ overflowX: 'clip', width: '100%', maxWidth: '100vw' }}
      >
        {children}
      </div>
    </>
  )
}
