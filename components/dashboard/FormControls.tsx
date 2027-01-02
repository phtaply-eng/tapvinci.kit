'use client'

import type { ReactNode } from 'react'

/**
 * Shared design-system primitives for the dashboard edit form.
 *
 * The unified editor (`components/dashboard/UnifiedEditForm.tsx`) imports
 * these so inputs, labels and visibility pills can never drift apart.
 */

/** Translucent dark glass input style for every dashboard field. */
export const inputCls =
  'w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none transition focus:border-[#D4AF37]/65 focus:bg-white/[0.06] focus:ring-2 focus:ring-[#D4AF37]/15'

/** Single label style for every dashboard field. */
export const labelCls =
  'mb-1.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400'

/**
 * iOS-style pill toggle switch shown next to a field or section row.
 * ON  = TapVinci Gold (#D4AF37) with white sliding knob
 * OFF = Translucent muted slate (zinc-700/80)
 */
export function VisibilityToggle({
  visible,
  onToggle,
  label,
}: {
  visible: boolean
  onToggle: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={visible}
      aria-pressed={visible}
      onClick={onToggle}
      aria-label={`${visible ? 'Hide' : 'Show'} ${label} on the public profile`}
      title={visible ? `Hide ${label} from the public card` : `Show ${label} on the public card`}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ${
        visible
          ? 'border-[#D4AF37]/70 bg-[#D4AF37]'
          : 'border-white/10 bg-zinc-700/80 hover:bg-zinc-600/80'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          visible ? 'translate-x-[18px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  )
}

/**
 * Neutral info button (`i`) that opens a short visual tutorial for a field.
 */
export function InfoIconButton({
  onClick,
  label,
}: {
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`How ${label} works`}
      title={`See what ${label} does`}
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-[10px] font-bold text-zinc-300 transition hover:border-[#D4AF37]/50 hover:bg-white/[0.12] hover:text-white"
    >
      i
    </button>
  )
}

/**
 * Label row + optional info button / visibility switch + field body.
 */
export function Field({
  label,
  visible,
  onToggle,
  onInfo,
  hint,
  children,
}: {
  label: string
  visible?: boolean
  onToggle?: () => void
  onInfo?: () => void
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className={labelCls}>{label}</span>
        {(onInfo || (onToggle && typeof visible === 'boolean')) && (
          <div className="mb-1.5 flex items-center gap-2">
            {onInfo && <InfoIconButton onClick={onInfo} label={label} />}
            {onToggle && typeof visible === 'boolean' && (
              <VisibilityToggle visible={visible} onToggle={onToggle} label={label} />
            )}
          </div>
        )}
      </div>
      {children}
      {hint ? <p className="mt-1.5 text-[10.5px] text-zinc-500">{hint}</p> : null}
    </div>
  )
}
