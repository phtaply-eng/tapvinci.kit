'use client'

import type { CustomLinkItem } from '@/lib/types'
import {
  MAX_CUSTOM_LINKS,
  MAX_CUSTOM_LINK_LABEL,
  isValidCustomLinkUrl,
  normalizeCustomLinks,
} from '@/lib/custom-links'
import { InfoIconButton, VisibilityToggle, inputCls } from './FormControls'

type CustomLinksEditorProps = {
  value: unknown
  onChange: (next: CustomLinkItem[]) => void
  onInfo?: () => void
  accentBorder?: boolean
}

export function CustomLinksEditor({
  value,
  onChange,
  onInfo,
  accentBorder = false,
}: CustomLinksEditorProps) {
  const links = normalizeCustomLinks(value)
  const canAddMore = links.length < MAX_CUSTOM_LINKS

  const handleAdd = () => {
    if (!canAddMore) return
    const nextItem: CustomLinkItem = {
      id: `cta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: '',
      url: '',
      visible: true,
    }
    onChange([...links, nextItem])
  }

  const updateItem = (idx: number, patch: Partial<CustomLinkItem>) => {
    const next = links.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    onChange(next)
  }

  const removeItem = (idx: number) => {
    onChange(links.filter((_, i) => i !== idx))
  }

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ${
        accentBorder
          ? 'border-[#D4AF37]/25 bg-zinc-950/60'
          : 'border-white/[0.08] bg-[#121214]/85'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
            Custom CTA Buttons
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Add up to 4 custom action buttons (book a call, rate card, menu, portfolio).
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onInfo && <InfoIconButton onClick={onInfo} label="Custom CTA Buttons" />}
          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-300">
            {links.length} / {MAX_CUSTOM_LINKS}
          </span>
        </div>
      </div>

      {links.length > 0 && (
        <div className="space-y-2.5">
          {links.map((item, idx) => {
            const hasUrl = Boolean(item.url.trim())
            const validUrl = !hasUrl || isValidCustomLinkUrl(item.url)
            return (
              <div
                key={item.id}
                className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                    Button #{idx + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <VisibilityToggle
                      visible={item.visible !== false}
                      onToggle={() => updateItem(idx, { visible: item.visible === false })}
                      label={item.label || `Custom Button ${idx + 1}`}
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      aria-label={`Remove custom button ${idx + 1}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-red-500/20 bg-red-500/10 text-xs text-red-300 transition hover:bg-red-500/20"
                    >
                      ×
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      maxLength={MAX_CUSTOM_LINK_LABEL}
                      value={item.label}
                      onChange={(e) =>
                        updateItem(idx, {
                          label: e.target.value.slice(0, MAX_CUSTOM_LINK_LABEL),
                        })
                      }
                      placeholder="Label (e.g. Book a Call)"
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="url"
                      maxLength={300}
                      value={item.url}
                      onChange={(e) => updateItem(idx, { url: e.target.value })}
                      placeholder="https://... or mailto: / tel:"
                      inputMode="url"
                      className={inputCls}
                    />
                  </div>
                </div>

                {!validUrl && (
                  <p className="text-[10.5px] text-amber-300">
                    URL must start with https://, http://, mailto:, or tel:
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {canAddMore ? (
        <button
          type="button"
          onClick={handleAdd}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] px-4 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-[#D4AF37]/45 hover:bg-white/[0.06] hover:text-white"
        >
          <i className="fa-solid fa-plus text-[10px] text-[#D4AF37]" aria-hidden="true" />
          <span>Add Custom CTA Button</span>
        </button>
      ) : (
        <p className="text-center text-[10.5px] text-zinc-500">
          Maximum of {MAX_CUSTOM_LINKS} custom CTA buttons reached.
        </p>
      )}
    </div>
  )
}
