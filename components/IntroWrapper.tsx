'use client'
import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import IntroOverlay from './IntroOverlay'

export default function IntroWrapper({ children }: { children: React.ReactNode }) {
  // Always show on page load (no sessionStorage limit), while keeping children
  // mounted in SSR HTML for crawlers and immediate underlying paint.
  const [showIntro, setShowIntro] = useState(true)
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) {
      setShowIntro(false)
    }
    setIsMounted(true)
  }, [])

  // Lock horizontal scroll while intro is visible.
  useEffect(() => {
    if (!isMounted || !showIntro) return
    const html = document.documentElement
    const body = document.body
    const prevHtmlOverflow = html.style.overflowX
    const prevBodyOverflow = body.style.overflowX
    const prevBodyPosition = body.style.position
    html.style.overflowX = 'clip'
    body.style.overflowX = 'clip'
    body.style.position = 'relative'
    return () => {
      html.style.overflowX = prevHtmlOverflow
      body.style.overflowX = prevBodyOverflow
      body.style.position = prevBodyPosition
    }
  }, [showIntro, isMounted])

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false)
  }, [])

  return (
    <>
      <AnimatePresence>
        {showIntro && <IntroOverlay onComplete={handleIntroComplete} />}
      </AnimatePresence>

      <motion.div
        initial={false}
        animate={{ scale: showIntro ? 0.985 : 1 }}
        transition={{
          duration: 1.0,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="min-h-screen"
        style={{ overflowX: 'clip', width: '100%', maxWidth: '100vw' }}
      >
        {children}
      </motion.div>
    </>
  )
}
