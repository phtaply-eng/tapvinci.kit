'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

const ASSISTIVE_SIZE = 52
const ASSISTIVE_MARGIN = 12

function clampAssistivePos(x: number, y: number) {
  if (typeof window === 'undefined') return { x, y }
  const maxX = Math.max(ASSISTIVE_MARGIN, window.innerWidth - ASSISTIVE_SIZE - ASSISTIVE_MARGIN)
  const maxY = Math.max(ASSISTIVE_MARGIN, window.innerHeight - ASSISTIVE_SIZE - ASSISTIVE_MARGIN)
  return {
    x: Math.min(Math.max(ASSISTIVE_MARGIN, x), maxX),
    y: Math.min(Math.max(ASSISTIVE_MARGIN, y), maxY),
  }
}

export type FloatingAssistiveButtonProps = {
  storageKey: string
  defaultAnchor?: 'bottom-left' | 'bottom-right'
  color: string
  glowColor: string
  activeGlowColor?: string
  activeBorderColor: string
  iconTextClass?: string
  isActive: boolean
  ariaLabel: string
  title: string
  onActivate: () => void
  children: ReactNode
}

/**
 * Draggable iPhone AssistiveTouch-style floating circular action button.
 * Can be dragged anywhere within the viewport via touch or mouse while
 * ignoring click activation immediately after a drag gesture.
 */
export default function FloatingAssistiveButton({
  storageKey,
  defaultAnchor = 'bottom-left',
  color,
  glowColor,
  activeGlowColor,
  activeBorderColor,
  iconTextClass = 'text-white',
  isActive,
  ariaLabel,
  title,
  onActivate,
  children,
}: FloatingAssistiveButtonProps) {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 500 }
    try {
      const saved = window.sessionStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return clampAssistivePos(parsed.x, parsed.y)
        }
      }
    } catch {}
    const defaultX =
      defaultAnchor === 'bottom-right' ? window.innerWidth - ASSISTIVE_SIZE - 16 : 16
    return clampAssistivePos(defaultX, window.innerHeight - ASSISTIVE_SIZE - 24)
  })
  const [isDragging, setIsDragging] = useState(false)

  const posRef = useRef(pos)
  posRef.current = pos
  const dragStateRef = useRef<{
    pointerId: number
    startClientX: number
    startClientY: number
    startX: number
    startY: number
    moved: boolean
  } | null>(null)
  const suppressClickRef = useRef(false)

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => clampAssistivePos(prev.x, prev.y))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      const dx = e.clientX - drag.startClientX
      const dy = e.clientY - drag.startClientY
      if (!drag.moved && Math.hypot(dx, dy) > 5) {
        drag.moved = true
        setIsDragging(true)
      }
      if (drag.moved) {
        setPos(clampAssistivePos(drag.startX + dx, drag.startY + dy))
      }
    }

    const onPointerEnd = (e: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      dragStateRef.current = null
      setIsDragging(false)
      if (drag.moved) {
        suppressClickRef.current = true
        setTimeout(() => {
          suppressClickRef.current = false
        }, 120)
        try {
          window.sessionStorage.setItem(storageKey, JSON.stringify(posRef.current))
        } catch {}
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
    }
  }, [storageKey])

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: posRef.current.x,
      startY: posRef.current.y,
      moved: false,
    }
  }

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    onActivate()
  }

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      aria-label={ariaLabel}
      title={`${title} (drag to move)`}
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        width: `${ASSISTIVE_SIZE}px`,
        height: `${ASSISTIVE_SIZE}px`,
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${isDragging ? 1.07 : 1})`,
        touchAction: 'none',
        zIndex: 55,
        borderColor: isActive ? activeBorderColor : undefined,
        transition: isDragging ? 'none' : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="inline-flex items-center justify-center rounded-full border border-white/20 hover:border-white/35 p-0 leading-none select-none cursor-grab active:cursor-grabbing bg-[#121214]/90 backdrop-blur-xl shadow-[0_10px_28px_rgba(0,0,0,0.68)]"
    >
      <span
        className={`inline-flex h-[38px] w-[38px] items-center justify-center rounded-full ${iconTextClass}`}
        style={{
          background: color,
          boxShadow: isActive ? (activeGlowColor || glowColor) : glowColor,
        }}
      >
        {children}
      </span>
    </button>
  )
}
