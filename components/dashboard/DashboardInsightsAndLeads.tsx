'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import NextImage from 'next/image'
import type { ContactLead, LeadStatus } from '@/lib/types'
import { getStreakCount, getTapCount } from '@/lib/profile-display'
import { formatCompactCount, normalizeGalleryItems } from '@/lib/gallery-utils'
import { normalizeLeadStatus } from '@/lib/custom-links'
import { isOptimizableImageSrc } from '@/lib/image-utils'
import {
  deleteContactLeadAction,
  fetchOwnContactLeadsAction,
  markContactLeadReadAction,
  updateContactLeadCrmAction,
} from '@/app/dashboard/actions'

type DashboardInsightsAndLeadsProps = {
  profile: Record<string, any>
  showToast: (message: string) => void
}

type LeadFilter = 'all' | LeadStatus

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  won: 'Won',
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r\n|\r|\n/g, ' ')
  return `"${raw.replace(/"/g, '""')}"`
}

export function DashboardInsightsAndLeads({
  profile,
  showToast,
}: DashboardInsightsAndLeadsProps) {
  const [leads, setLeads] = useState<ContactLead[]>([])
  const [loading, setLoading] = useState(true)
  const [schemaMissing, setSchemaMissing] = useState(false)
  const [crmSchemaMissing, setCrmSchemaMissing] = useState(false)
  const [leadsOpen, setLeadsOpen] = useState(false)
  const [filter, setFilter] = useState<LeadFilter>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})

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
        setCrmSchemaMissing(false)
        setLeads([])
      } else if (res.ok) {
        setSchemaMissing(false)
        setCrmSchemaMissing(Boolean(res.crmSchemaMissing))
        setLeads(res.leads)
        setNoteDrafts(
          Object.fromEntries(res.leads.map((l) => [l.id, String(l.owner_note || '')]))
        )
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

  const statusCounts = useMemo(() => {
    const counts = { new: 0, contacted: 0, won: 0 }
    for (const lead of leads) {
      counts[normalizeLeadStatus(lead.lead_status)] += 1
    }
    return counts
  }, [leads])

  const filteredLeads = useMemo(() => {
    if (filter === 'all') return leads
    return leads.filter((l) => normalizeLeadStatus(l.lead_status) === filter)
  }, [filter, leads])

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
      lead.note ? `Meeting Note: ${lead.note}` : '',
      lead.owner_note ? `Follow-up: ${lead.owner_note}` : '',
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

  const handleExportCsv = () => {
    if (leads.length === 0) {
      showToast('No leads to export yet.')
      return
    }
    const headers = [
      'Name',
      'Phone',
      'Email',
      'Social',
      'Status',
      'Meeting Note',
      'Follow-up Note',
      'Created At',
    ]
    const rows = leads.map((lead) => [
      escapeCsvCell(lead.visitor_name),
      escapeCsvCell(lead.visitor_phone || ''),
      escapeCsvCell(lead.visitor_email || ''),
      escapeCsvCell(lead.visitor_social || ''),
      escapeCsvCell(STATUS_LABELS[normalizeLeadStatus(lead.lead_status)]),
      escapeCsvCell(lead.note || ''),
      escapeCsvCell(lead.owner_note || ''),
      escapeCsvCell(lead.created_at || ''),
    ])
    const csvContent = `\uFEFF${headers.map(escapeCsvCell).join(',')}\r\n${rows
      .map((r) => r.join(','))
      .join('\r\n')}`

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const dayStamp = new Date().toISOString().slice(0, 10)
    a.download = `tapvinci-leads-${dayStamp}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    showToast(`Exported ${leads.length} lead${leads.length === 1 ? '' : 's'} CSV`)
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

  const handleChangeStatus = async (lead: ContactLead, nextStatus: LeadStatus) => {
    if (busyId) return
    const prevStatus = normalizeLeadStatus(lead.lead_status)
    if (prevStatus === nextStatus) return

    setBusyId(lead.id)
    setLeads((prev) =>
      prev.map((l) =>
        l.id === lead.id
          ? { ...l, lead_status: nextStatus, is_read: nextStatus !== 'new' ? true : l.is_read }
          : l
      )
    )
    const res = await updateContactLeadCrmAction(lead.id, { lead_status: nextStatus })
    setBusyId(null)
    if (!res.ok) {
      setLeads((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, lead_status: prevStatus } : l))
      )
      showToast(res.error || 'Could not update status')
      return
    }
    showToast(`Marked as ${STATUS_LABELS[nextStatus]}`)
  }

  const handleSaveFollowUpNote = async (lead: ContactLead) => {
    if (busyId) return
    const draft = (noteDrafts[lead.id] ?? '').trim().slice(0, 300)
    setBusyId(lead.id)
    const res = await updateContactLeadCrmAction(lead.id, { owner_note: draft })
    setBusyId(null)
    if (!res.ok) {
      showToast(res.error || 'Could not save follow-up note')
      return
    }
    setLeads((prev) =>
      prev.map((l) => (l.id === lead.id ? { ...l, owner_note: draft || null } : l))
    )
    showToast('Follow-up note saved')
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
    <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#121214]/85 p-4 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
            Card Insights
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Live activity &amp; CRM lead pipeline from your TapVinci card.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLeadsOpen((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition ${
            leadsOpen
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#E8C766]'
              : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:border-white/25'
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
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Views
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
            {formatCompactCount(views)}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            NFC Taps
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
            {formatCompactCount(taps)}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Streak
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-amber-300">
            {streak}d
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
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
          className="col-span-2 sm:col-span-1 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-left transition hover:border-[#D4AF37]/40"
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

      {/* Collapsible Shared Contacts / Mini-CRM Leads Inbox */}
      {leadsOpen && (
        <div className="space-y-3 border-t border-white/[0.07] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-300">
              Shared Contacts &amp; Pipeline
            </p>
            <div className="flex items-center gap-1.5">
              {leads.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-1 text-[10px] font-semibold text-[#E8C766] hover:bg-[#D4AF37]/20"
                >
                  <i className="fa-solid fa-file-csv text-[10px]" aria-hidden="true" />
                  Export CSV
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadLeads()}
                disabled={loading}
                className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-zinc-300 hover:border-white/25 hover:text-white disabled:opacity-50"
              >
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>

          {crmSchemaMissing && !schemaMissing && (
            <p className="rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.06] px-3 py-2 text-[11px] text-[#E8C766]">
              Run <code className="font-mono">supabase-crm-custom-links.sql</code> in Supabase SQL Editor to persist pipeline status &amp; follow-up notes.
            </p>
          )}

          {!schemaMissing && leads.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all' as const, label: 'All', count: leads.length },
                  { id: 'new' as const, label: 'New', count: statusCounts.new },
                  { id: 'contacted' as const, label: 'Contacted', count: statusCounts.contacted },
                  { id: 'won' as const, label: 'Won', count: statusCounts.won },
                ] as const
              ).map((pill) => {
                const active = filter === pill.id
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilter(pill.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition ${
                      active
                        ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#E8C766]'
                        : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span className="tabular-nums opacity-80">({pill.count})</span>
                  </button>
                )
              })}
            </div>
          )}

          {schemaMissing ? (
            <p className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3 text-xs text-zinc-400">
              Run <code className="text-[#E8C766]">supabase-contact-leads.sql</code> in Supabase SQL Editor to enable lead capture storage.
            </p>
          ) : leads.length === 0 ? (
            <p className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3 text-xs text-zinc-400">
              No shared contacts yet. When someone taps <b className="text-zinc-200">Exchange Contact</b> on your public card, their details appear here.
            </p>
          ) : filteredLeads.length === 0 ? (
            <p className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3 text-xs text-zinc-400">
              No leads in <b className="text-zinc-200">{STATUS_LABELS[filter as LeadStatus]}</b> yet.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {filteredLeads.map((lead) => {
                const currentStatus = normalizeLeadStatus(lead.lead_status)
                const noteDraft = noteDrafts[lead.id] ?? ''
                const noteChanged = noteDraft.trim() !== String(lead.owner_note || '').trim()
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
                    className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                      lead.is_read
                        ? 'border-white/[0.08] bg-white/[0.025]'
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
                          className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:border-white/25 hover:text-white"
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

                    {/* Pipeline Status Selector */}
                    <div className="flex items-center gap-1" role="group" aria-label="Lead pipeline stage">
                      {(['new', 'contacted', 'won'] as const).map((st) => {
                        const active = currentStatus === st
                        const activeStyles =
                          st === 'won'
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                            : st === 'contacted'
                              ? 'border-blue-500/50 bg-blue-500/15 text-blue-300'
                              : 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#E8C766]'
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => void handleChangeStatus(lead, st)}
                            disabled={busyId === lead.id}
                            className={`flex-1 rounded-lg border py-1 text-[10px] font-bold transition ${
                              active
                                ? activeStyles
                                : 'border-white/[0.07] bg-white/[0.02] text-zinc-500 hover:text-zinc-300'
                            }`}
                          >
                            {STATUS_LABELS[st]}
                          </button>
                        )
                      })}
                    </div>

                    {/* Lead Contact Details */}
                    <div className="space-y-1 text-[11px] text-zinc-300">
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

                    {/* Inline 1-line Follow-up Note */}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={300}
                        value={noteDraft}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [lead.id]: e.target.value }))
                        }
                        placeholder="Add follow-up note..."
                        className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-black/35 px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-500 outline-none focus:border-[#D4AF37]/50"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveFollowUpNote(lead)}
                        disabled={busyId === lead.id || !noteChanged}
                        className="shrink-0 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2.5 py-1.5 text-[10px] font-bold text-[#E8C766] transition hover:bg-[#D4AF37]/25 disabled:opacity-40"
                      >
                        Save
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyLead(lead)}
                        className="flex-1 rounded-lg border border-white/10 bg-white/[0.04] py-1.5 text-[10.5px] font-semibold text-zinc-200 hover:border-white/25 hover:text-white"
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
