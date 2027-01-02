'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import NextImage from 'next/image'
import type { ContactLead } from '@/lib/types'
import { getStreakCount, getTapCount } from '@/lib/profile-display'
import { formatCompactCount, normalizeGalleryItems } from '@/lib/gallery-utils'
import { isOptimizableImageSrc } from '@/lib/image-utils'
import {
  deleteContactLeadAction,
  fetchOwnContactLeadsAction,
  markContactLeadReadAction,
} from '@/app/dashboard/actions'

type DashboardInsightsAndLeadsProps = {
  profile: Record<string, any>
  showToast: (message: string) => void
}

export function DashboardInsightsAndLeads({
  profile,
  showToast,
}: DashboardInsightsAndLeadsProps) {
  const [leads, setLeads] = useState<ContactLead[]>([])
  const [loading, setLoading] = useState(true)
  const [schemaMissing, setSchemaMissing] = useState(false)
  const [leadsOpen, setLeadsOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const profileId = typeof profile?.id === 'string' ? profile.id.trim() : ''

  const loadLeads = useCallback(async () => {
    if (!profileId) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await fetchOwnContactLeadsAction(profileId)
      if (res.schemaMissing) {
        setSchemaMissing(true)
        setLeads([])
      } else if (res.ok) {
        setSchemaMissing(false)
        setLeads(res.leads)
      }
    } finally {
      setLoading(false)
    }
  }, [profileId])

  useEffect(() => {
    void loadLeads()
  }, [loadLeads])

  const views = Math.max(0, Math.floor(Number(profile?.views) || 0))
  const taps = getTapCount(profile || {})
  const streak = getStreakCount(profile || {})

  const topPhoto = useMemo(() => {
    const items = normalizeGalleryItems(profile?.gallery)
    if (items.length === 0) return null
    let best = items[0]
    for (const item of items) {
      if ((item.views || 0) > (best.views || 0)) best = item
    }
    return best
  }, [profile?.gallery])

  const newLeadsCount = useMemo(
    () => leads.filter((l) => !l.is_read).length,
    [leads]
  )

  const handleCopyLead = async (lead: ContactLead) => {
    const lines = [
      lead.visitor_name,
      lead.visitor_phone ? `Phone: ${lead.visitor_phone}` : '',
      lead.visitor_email ? `Email: ${lead.visitor_email}` : '',
      lead.visitor_social ? `Social: ${lead.visitor_social}` : '',
      lead.note ? `Note: ${lead.note}` : '',
    ].filter(Boolean)

    try {
      await navigator.clipboard?.writeText(lines.join('\n'))
      showToast(`Copied ${lead.visitor_name}'s details`)
    } catch {
      showToast('Copy failed — please copy manually.')
    }
  }

  const handleDownloadVcard = (lead: ContactLead) => {
    const vcardLines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${lead.visitor_name}`,
      lead.visitor_phone ? `TEL;TYPE=CELL:${lead.visitor_phone}` : '',
      lead.visitor_email ? `EMAIL;TYPE=WORK:${lead.visitor_email}` : '',
      lead.note || lead.visitor_social
        ? `NOTE:${[lead.visitor_social ? `Social: ${lead.visitor_social}` : '', lead.note || ''].filter(Boolean).join(' | ')}`
        : '',
      'END:VCARD',
    ].filter(Boolean)

    const blob = new Blob([vcardLines.join('\r\n')], { type: 'text/vcard;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${lead.visitor_name.replace(/[^a-z0-9]+/gi, '_') || 'contact'}.vcf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    showToast(`Saved ${lead.visitor_name}.vcf`)
  }

  const handleToggleRead = async (lead: ContactLead) => {
    if (busyId) return
    setBusyId(lead.id)
    const nextRead = !lead.is_read
    const res = await markContactLeadReadAction(lead.id, nextRead)
    setBusyId(null)
    if (!res.ok) {
      showToast(res.error || 'Could not update lead')
      return
    }
    setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, is_read: nextRead } : l)))
  }

  const handleDelete = async (lead: ContactLead) => {
    if (busyId) return
    setBusyId(lead.id)
    const res = await deleteContactLeadAction(lead.id)
    setBusyId(null)
    if (!res.ok) {
      showToast(res.error || 'Could not delete contact')
      return
    }
    setLeads((prev) => prev.filter((l) => l.id !== lead.id))
    showToast('Shared contact removed')
  }

  return (
    <div className="space-y-3 rounded-2xl border border-zinc-800 bg-[#121214]/90 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
            Card Insights
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Live activity &amp; contacts shared with your TapVinci card.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLeadsOpen((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition ${
            leadsOpen
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#E8C766]'
              : 'border-zinc-700 bg-zinc-950/70 text-zinc-200 hover:border-zinc-500'
          }`}
        >
          <i className="fa-solid fa-address-book text-[11px] text-[#D4AF37]" aria-hidden="true" />
          <span>Shared Contacts ({leads.length})</span>
          {newLeadsCount > 0 && (
            <span className="rounded-full bg-[#D4AF37] px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-black">
              {newLeadsCount} new
            </span>
          )}
          <i
            className={`fa-solid ${leadsOpen ? 'fa-chevron-up' : 'fa-chevron-down'} text-[9px] opacity-70`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Bento Metrics Row */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Views
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
            {formatCompactCount(views)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            NFC Taps
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
            {formatCompactCount(taps)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Streak
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-amber-300">
            {streak}d
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Top Photo
          </p>
          {topPhoto ? (
            <div className="mt-1 flex items-center gap-2">
              <div className="relative h-6 w-6 shrink-0 overflow-hidden rounded-md border border-zinc-700 bg-zinc-900">
                <NextImage
                  src={topPhoto.src}
                  alt={topPhoto.alt || 'Top viewed photo'}
                  fill
                  sizes="24px"
                  className="object-cover"
                  unoptimized={!isOptimizableImageSrc(topPhoto.src)}
                />
              </div>
              <span className="truncate text-xs font-bold tabular-nums text-white">
                {formatCompactCount(topPhoto.views || 0)} views
              </span>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] font-medium text-zinc-500">No photos</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setLeadsOpen(true)}
          className="col-span-2 sm:col-span-1 rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5 text-left transition hover:border-[#D4AF37]/40"
        >
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            New Leads
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-lg font-extrabold tabular-nums text-[#E8C766]">
            <span>{loading ? '—' : newLeadsCount}</span>
            {newLeadsCount > 0 && (
              <span className="h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
            )}
          </p>
        </button>
      </div>

      {/* Collapsible Shared Contacts / Leads Inbox */}
      {leadsOpen && (
        <div className="space-y-2.5 border-t border-zinc-800/90 pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-300">
              Shared Contacts &amp; Leads
            </p>
            <button
              type="button"
              onClick={() => void loadLeads()}
              disabled={loading}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[10px] font-semibold text-zinc-400 hover:border-zinc-600 hover:text-white disabled:opacity-50"
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {schemaMissing ? (
            <p className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-3 text-xs text-zinc-400">
              Run <code className="text-[#E8C766]">supabase-contact-leads.sql</code> in Supabase SQL Editor to enable lead capture storage.
            </p>
          ) : leads.length === 0 ? (
            <p className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-3 text-xs text-zinc-400">
              No shared contacts yet. When someone taps <b className="text-zinc-200">Exchange Contact</b> on your public card, their details appear here.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {leads.map((lead) => {
                const dateLabel = lead.created_at
                  ? new Date(lead.created_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : ''
                return (
                  <div
                    key={lead.id}
                    className={`rounded-xl border p-3 transition ${
                      lead.is_read
                        ? 'border-zinc-800 bg-zinc-950/50'
                        : 'border-[#D4AF37]/35 bg-[#D4AF37]/[0.05]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-xs font-bold text-white">
                          {!lead.is_read && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-[#D4AF37]"
                              title="New unread contact"
                            />
                          )}
                          <span className="truncate">{lead.visitor_name}</span>
                        </p>
                        {dateLabel && (
                          <p className="mt-0.5 text-[10px] text-zinc-500">{dateLabel}</p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleRead(lead)}
                          disabled={busyId === lead.id}
                          title={lead.is_read ? 'Mark as unread' : 'Mark as read'}
                          className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:border-zinc-600 hover:text-white"
                        >
                          {lead.is_read ? 'Unread' : 'Mark Read'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(lead)}
                          disabled={busyId === lead.id}
                          title="Delete contact"
                          className="rounded-md border border-red-500/20 bg-red-500/10 px-2 py-1 text-[10px] font-semibold text-red-300 hover:bg-red-500/20"
                        >
                          ×
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 space-y-1 text-[11px] text-zinc-300">
                      {lead.visitor_phone && (
                        <p className="truncate">
                          <span className="text-zinc-500">Phone:</span> {lead.visitor_phone}
                        </p>
                      )}
                      {lead.visitor_email && (
                        <p className="truncate">
                          <span className="text-zinc-500">Email:</span> {lead.visitor_email}
                        </p>
                      )}
                      {lead.visitor_social && (
                        <p className="truncate">
                          <span className="text-zinc-500">Social:</span> {lead.visitor_social}
                        </p>
                      )}
                      {lead.note && (
                        <p className="mt-1 rounded-lg bg-black/40 px-2.5 py-1.5 text-[10.5px] italic text-zinc-300">
                          &ldquo;{lead.note}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyLead(lead)}
                        className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 text-[10.5px] font-semibold text-zinc-200 hover:border-zinc-600 hover:text-white"
                      >
                        <i className="fa-regular fa-copy mr-1.5" aria-hidden="true" />
                        Copy Contact
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadVcard(lead)}
                        className="flex-1 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 py-1.5 text-[10.5px] font-semibold text-[#E8C766] hover:bg-[#D4AF37]/20"
                      >
                        <i className="fa-solid fa-address-card mr-1.5" aria-hidden="true" />
                        Save vCard
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
