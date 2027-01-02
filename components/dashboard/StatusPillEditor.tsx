'use client'

import {
  STATUS_PRESETS,
  STATUS_TONES,
  resolveStatusTone,
  type StatusTone,
} from '@/lib/profile-config'
import { InfoIconButton, VisibilityToggle, inputCls } from './FormControls'

type StatusPillEditorProps = {
  statusText: string
  statusTone: string | null | undefined
  showStatus: boolean
  onChangeText: (nextText: string) => void
  onChangeTone: (nextTone: StatusTone) => void
  onToggleShow: () => void
  onInfo?: () => void
  accentBorder?: boolean
}

export function StatusPillEditor({
  statusText,
  statusTone,
  showStatus,
  onChangeText,
  onChangeTone,
  onToggleShow,
  onInfo,
  accentBorder = false,
}: StatusPillEditorProps) {
  const activeTone = resolveStatusTone(statusTone)
  const cleanText = String(statusText || '')

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-3 ${
        accentBorder
          ? 'border-[#D4AF37]/25 bg-zinc-950/60'
          : 'border-white/[0.08] bg-white/[0.03]'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-zinc-200">
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{
                backgroundColor: activeTone.dot,
                boxShadow: `0 0 8px ${activeTone.dot}`,
              }}
              aria-hidden="true"
            />
            Live Status Pill
          </p>
          <p className="mt-0.5 text-[10px] text-zinc-500">
            Optional live badge under your hero bio (leave empty to hide).
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onInfo && <InfoIconButton onClick={onInfo} label="Live Status Pill" />}
          <VisibilityToggle
            visible={showStatus}
            onToggle={onToggleShow}
            label="Live Status Pill"
          />
        </div>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-1.5">
        {STATUS_PRESETS.map((preset) => {
          const isSelected = cleanText.trim() === preset
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeText(isSelected ? '' : preset)}
              className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ${
                isSelected
                  ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E8C766]'
                  : 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:border-white/20 hover:text-white'
              }`}
            >
              {preset}
            </button>
          )
        })}
      </div>

      {/* Custom Input + Clear + Counter */}
      <div className="relative">
        <input
          type="text"
          maxLength={48}
          value={cleanText}
          onChange={(e) => onChangeText(e.target.value.slice(0, 48))}
          placeholder="Or type custom status (max 48 chars)..."
          className={`${inputCls} pr-16`}
        />
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          <span className="text-[9.5px] font-semibold tabular-nums text-zinc-500">
            {cleanText.length}/48
          </span>
          {cleanText.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeText('')}
              aria-label="Clear status text"
              className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-[10px] text-zinc-400 hover:bg-zinc-700 hover:text-white"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Tone Dot Picker */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
          Status Color
        </span>
        <div className="flex items-center gap-2" role="radiogroup" aria-label="Status color tone">
          {STATUS_TONES.map((tone) => {
            const selected = activeTone.id === tone.id
            return (
              <button
                key={tone.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={tone.label}
                title={tone.label}
                onClick={() => onChangeTone(tone.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold transition ${
                  selected
                    ? 'border-white/40 bg-white/10 text-white'
                    : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: tone.dot,
                    boxShadow: selected ? `0 0 8px ${tone.dot}` : undefined,
                  }}
                />
                <span className="hidden sm:inline">{tone.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
