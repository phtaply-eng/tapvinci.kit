'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

const ASSISTIVE_SIZE = 52
const ASSISTIVE_MARGIN = 12
const HOLD_DURATION_MS = 420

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
 * - Quick single tap/click: toggles playback (`onActivate`).
 * - Press and hold (without dragging): reveals the compact Hide pill without triggering playback.
 * - Drag: moves anywhere within viewport and ignores click release.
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
  const [showHidePill, setShowHidePill] = useState(false)
  const [isHidden, setIsHidden] = useState(false)

  const posRef = useRef(pos)
  posRef.current = pos
  const dragStateRef = useRef<{
    pointerId: number
    startClientX: number
    startClientY: number
    startX: number
    startY: number
    moved: boolean
    held: boolean
  } | null>(null)
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const suppressClickRef = useRef(false)

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => clampAssistivePos(prev.x, prev.y))
    }
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      clearHoldTimer()
    }
  }, [])

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      const dx = e.clientX - drag.startClientX
      const dy = e.clientY - drag.startClientY
      if (!drag.moved && Math.hypot(dx, dy) > 5) {
        drag.moved = true
        clearHoldTimer()
        setIsDragging(true)
      }
      if (drag.moved) {
        setPos(clampAssistivePos(drag.startX + dx, drag.startY + dy))
      }
    }

    const onPointerEnd = (e: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      clearHoldTimer()
      dragStateRef.current = null
      setIsDragging(false)
      if (drag.moved || drag.held) {
        suppressClickRef.current = true
        setTimeout(() => {
          suppressClickRef.current = false
        }, 180)
      }
      if (drag.moved) {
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

  if (isHidden) return null

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    suppressClickRef.current = false
    clearHoldTimer()
    const dragEntry = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: posRef.current.x,
      startY: posRef.current.y,
      moved: false,
      held: false,
    }
    dragStateRef.current = dragEntry
    holdTimerRef.current = setTimeout(() => {
      if (dragStateRef.current !== dragEntry || dragEntry.moved) return
      dragEntry.held = true
      suppressClickRef.current = true
      setShowHidePill(true)
    }, HOLD_DURATION_MS)
  }

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    onActivate()
  }

  const placeHideLeft =
    typeof window !== 'undefined' && pos.x + ASSISTIVE_SIZE / 2 > window.innerWidth / 2

  return (
    <div
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        width: `${ASSISTIVE_SIZE}px`,
        height: `${ASSISTIVE_SIZE}px`,
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${isDragging ? 1.07 : 1})`,
        zIndex: 55,
        transition: isDragging ? 'none' : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="select-none"
    >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onClick={handleClick}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={ariaLabel}
        title={`${title} (click to play, hold to hide, drag to move)`}
        style={{
          width: `${ASSISTIVE_SIZE}px`,
          height: `${ASSISTIVE_SIZE}px`,
          touchAction: 'none',
          borderColor: isActive ? activeBorderColor : undefined,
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

      {showHidePill && !isDragging && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            setIsHidden(true)
          }}
          aria-label={`Hide ${title} floating button`}
          title="Hide floating button"
          className={`absolute top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#121214]/95 px-2.5 py-1 text-[10px] font-semibold text-zinc-200 shadow-[0_6px_18px_rgba(0,0,0,0.65)] backdrop-blur-xl transition hover:border-white/40 hover:bg-zinc-800 hover:text-white ${
            placeHideLeft ? 'right-[calc(100%+8px)]' : 'left-[calc(100%+8px)]'
          }`}
        >
          <i className="fa-solid fa-eye-slash text-[9px]" aria-hidden="true" />
          Hide
        </button>
      )}
    </div>
  )
}
