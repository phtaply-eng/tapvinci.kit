'use client'

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { THEMES } from '@/lib/profile-config'
import { RESERVED_USERNAMES } from '@/lib/reserved-usernames'
import { DEMO_USERNAMES, type AdminCardRow } from '@/lib/admin-helpers'
import {
  adminBulkCreateTeamProfilesAction,
  adminCreateClientProfileAction,
  type AdminBulkSkippedRow,
  type AdminCardRecord,
  type AdminCreatedProfileSummary,
} from '@/app/admin/actions'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tapvinci.vercel.app').replace(/\/+$/, '')

const SAMPLE_CSV = [
  'Name,Email,Role,Phone',
  'Maria Santos,maria.santos@gmail.com,Senior Property Specialist,+63 917 555 0101',
  'Carlos Reyes,carlos.reyes@gmail.com,Sales Director,+63 917 555 0102',
  'Angela Cruz,angela.cruz@gmail.com,Client Relations,+63 917 555 0103',
].join('\n')

function slugifyHandle(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if ((ch === ',' || ch === '\t') && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function getAvailableInventoryCards(cards: AdminCardRow[]): AdminCardRow[] {
  return cards.filter((c) => {
    const status = String(c.status || '').trim().toLowerCase()
    const isUnclaimedStatus = !status || status === 'unclaimed' || status === 'shipped'
    return isUnclaimedStatus && !c.profile_id && !c.claimed_by
  })
}

function checkHandleClientIssue(
  username: string,
  existingUsernames?: Set<string>
): string | null {
  const clean = username.trim().toLowerCase().replace(/^@/, '')
  if (!clean) return 'Handle required'
  if (!/^[a-z0-9_-]{2,40}$/.test(clean)) return 'Use a-z, 0-9, -, _ (2–40)'
  if (RESERVED_USERNAMES.has(clean) || (DEMO_USERNAMES as readonly string[]).includes(clean)) {
    return 'Reserved'
  }
  if (existingUsernames?.has(clean)) return 'Already taken'
  return null
}

function ThemeSwatchSelector({
  value,
  onChange,
}: {
  value: string
  onChange: (themeId: string) => void
}) {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
      {THEMES.map((t) => {
        const selected = value === t.id
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
              selected
                ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-white'
                : 'border-[#2A2A2A] bg-[#0B0B0D] text-zinc-400 hover:border-zinc-600'
            }`}
          >
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20"
              style={{ background: t.hex }}
              aria-hidden="true"
            />
            <span className="truncate text-[10px] font-semibold">{t.name.split(' ')[1] || t.name}</span>
          </button>
        )
      })}
    </div>
  )
}

export type SingleOrderCreatedPayload = {
  profile: Record<string, unknown>
  assignedCard: AdminCardRecord | null
  created: AdminCreatedProfileSummary
}

export function AdminSingleOrderModal({
  open,
  onClose,
  cards,
  existingUsernames,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  cards: AdminCardRow[]
  existingUsernames?: Set<string>
  onCreated: (payload: SingleOrderCreatedPayload) => void
}) {
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [handleEdited, setHandleEdited] = useState(false)
  const [email, setEmail] = useState('')
  const [title, setTitle] = useState('')
  const [phone, setPhone] = useState('')
  const [theme, setTheme] = useState('gold')
  const [planTier, setPlanTier] = useState<'digital' | 'card'>('card')
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending' | 'failed'>('paid')
  const [cardCode, setCardCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [createdSummary, setCreatedSummary] = useState<{
    created: AdminCreatedProfileSummary
    warning?: string
  } | null>(null)
  const [copiedKey, setCopiedKey] = useState('')

  const unclaimedCards = useMemo(() => getAvailableInventoryCards(cards), [cards])

  const resetForm = () => {
    setName('')
    setUsername('')
    setHandleEdited(false)
    setEmail('')
    setTitle('')
    setPhone('')
    setTheme('gold')
    setPlanTier('card')
    setPaymentStatus('paid')
    setCardCode('')
    setBusy(false)
    setError('')
    setCreatedSummary(null)
    setCopiedKey('')
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])

  if (!open) return null

  const cleanHandle = username.trim().toLowerCase().replace(/^@/, '')
  const handleIssue = cleanHandle ? checkHandleClientIssue(cleanHandle, existingUsernames) : null

  const handleNameChange = (val: string) => {
    setName(val)
    if (!handleEdited) {
      setUsername(slugifyHandle(val))
    }
  }

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(''), 1800)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError('')

    if (!name.trim()) return setError('Client name is required.')
    const issue = checkHandleClientIssue(cleanHandle, existingUsernames)
    if (issue) return setError(`Handle error: ${issue}`)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      return setError('Enter a valid client Gmail / email address.')
    }

    setBusy(true)
    const res = await adminCreateClientProfileAction({
      name: name.trim(),
      username: cleanHandle,
      email: email.trim().toLowerCase(),
      title: title.trim() || null,
      phone: phone.trim() || null,
      theme,
      planTier,
      paymentStatus,
      cardCode: cardCode || null,
    }).catch(() => ({ ok: false as const, error: 'Could not reach the server.' }))
    setBusy(false)

    if (!res.ok) {
      setError(res.error)
      return
    }

    setCreatedSummary({ created: res.created, warning: res.warning })
    onCreated({
      created: res.created,
      profile: res.profile,
      assignedCard: res.assignedCard,
    })
  }

  const inputCls =
    'h-10 w-full rounded-xl border border-[#2A2A2A] bg-[#0B0B0D] px-3 text-sm text-white placeholder:text-zinc-600 focus:border-[#D4AF37] focus:outline-none'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="single-order-modal-title"
      onClick={() => !busy && onClose()}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#2A2A2A] bg-[#121214] p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              Admin Order Studio
            </p>
            <h2 id="single-order-modal-title" className="mt-1 text-lg font-bold text-white">
              Create Client Profile
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Client auto-claims full editing &amp; Lead CRM access on first Google Sign-In.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !busy && onClose()}
            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-400 hover:bg-white/5 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {createdSummary ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2">
              <p className="text-sm font-bold text-emerald-300">
                ✓ Profile Created: {createdSummary.created.name}
              </p>
              <p className="text-xs text-zinc-300">
                Live URL:{' '}
                <a
                  href={`/${createdSummary.created.username}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#D4AF37] underline"
                >
                  {SITE_URL}/{createdSummary.created.username}
                </a>
              </p>
              <p className="text-xs text-zinc-400">
                Auto-claim Gmail: <span className="text-white">{createdSummary.created.email}</span>
              </p>
              {createdSummary.created.cardCode && (
                <p className="text-xs text-zinc-300">
                  Linked Card:{' '}
                  <span className="font-mono font-bold text-[#D4AF37]">
                    /c/{createdSummary.created.cardCode}
                  </span>
                </p>
              )}
              {createdSummary.warning && (
                <p className="text-xs text-amber-300">{createdSummary.warning}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  copyText(
                    'link',
                    `${SITE_URL}/${createdSummary.created.username}${
                      createdSummary.created.cardCode
                        ? ` | NFC Claim: ${SITE_URL}/c/${createdSummary.created.cardCode}`
                        : ''
                    }`
                  )
                }
                className="flex-1 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/15 py-2.5 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/25"
              >
                {copiedKey === 'link' ? 'Copied!' : 'Copy Client Link'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/5"
              >
                Create Another
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm()
                  onClose()
                }}
                className="rounded-xl bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#E8C766]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Maria Santos"
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  TapVinci Handle *
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setHandleEdited(true)
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))
                  }}
                  placeholder="maria-santos"
                  className={`${inputCls} font-mono text-xs`}
                  required
                />
                <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                  <span className="truncate text-zinc-500">
                    {SITE_URL}/{cleanHandle || 'handle'}
                  </span>
                  {handleIssue ? (
                    <span className="shrink-0 font-semibold text-red-400">{handleIssue}</span>
                  ) : cleanHandle ? (
                    <span className="shrink-0 font-semibold text-emerald-400">Ready</span>
                  ) : null}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Client Gmail (for Auto-Claim) *
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@gmail.com"
                className={inputCls}
                required
              />
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Title / Role
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Real Estate Broker"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+63 917 ..."
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Theme
              </label>
              <ThemeSwatchSelector value={theme} onChange={setTheme} />
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Plan
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPlanTier('digital')}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      planTier === 'digital'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-white'
                        : 'border-[#2A2A2A] bg-[#0B0B0D] text-zinc-400'
                    }`}
                  >
                    <span className="block text-xs font-bold">Digital Only</span>
                    <span className="text-[10px] text-[#D4AF37]">₱399</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlanTier('card')}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      planTier === 'card'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-white'
                        : 'border-[#2A2A2A] bg-[#0B0B0D] text-zinc-400'
                    }`}
                  >
                    <span className="block text-xs font-bold">Card + Digital</span>
                    <span className="text-[10px] text-[#D4AF37]">₱799</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Payment Status
                </label>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'pending' | 'failed')}
                  className={inputCls}
                >
                  <option value="paid">Paid (Live immediately)</option>
                  <option value="pending">Pending Verification</option>
                  <option value="failed">Failed / Unpaid</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Optional Pre-Sale Unclaimed Card ({unclaimedCards.length} available)
              </label>
              <select
                value={cardCode}
                onChange={(e) => setCardCode(e.target.value)}
                className={inputCls}
              >
                <option value="">None (Digital / Assign physical card later)</option>
                {unclaimedCards.map((card) => (
                  <option key={card.id} value={card.card_code}>
                    {card.card_code} {card.is_nfc_programmed ? '· NFC Ready' : '· Blank NFC'}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-white/[0.07] pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#D4AF37] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-black shadow-[0_8px_24px_rgba(212,175,55,0.3)] hover:bg-[#E8C766] disabled:opacity-50"
              >
                {busy ? 'Creating...' : 'Create Client Profile'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

type EditableTeamRow = {
  id: string
  name: string
  username: string
  email: string
  title: string
  phone: string
}

export type BulkTeamCreatedPayload = {
  profiles: Record<string, unknown>[]
  assignedCards: AdminCardRecord[]
  created: AdminCreatedProfileSummary[]
}

export function AdminBulkTeamModal({
  open,
  onClose,
  cards,
  existingUsernames,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  cards: AdminCardRow[]
  existingUsernames?: Set<string>
  onCreated: (payload: BulkTeamCreatedPayload) => void
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [bio, setBio] = useState('')
  const [about, setAbout] = useState('')
  const [address, setAddress] = useState('')
  const [mapsLink, setMapsLink] = useState('')
  const [website, setWebsite] = useState('')
  const [theme, setTheme] = useState('gold')
  const [planTier, setPlanTier] = useState<'digital' | 'card'>('card')
  const [bulkPrice, setBulkPrice] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending' | 'failed'>('paid')
  const [autoAssignCards, setAutoAssignCards] = useState(true)

  const [rawCsv, setRawCsv] = useState('')
  const [rows, setRows] = useState<EditableTeamRow[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [doneResult, setDoneResult] = useState<{
    created: AdminCreatedProfileSummary[]
    skipped: AdminBulkSkippedRow[]
  } | null>(null)
  const [copiedKey, setCopiedKey] = useState('')

  const unclaimedCards = useMemo(() => getAvailableInventoryCards(cards), [cards])

  const resetAll = () => {
    setBio('')
    setAbout('')
    setAddress('')
    setMapsLink('')
    setWebsite('')
    setTheme('gold')
    setPlanTier('card')
    setBulkPrice('')
    setPaymentStatus('paid')
    setAutoAssignCards(true)
    setRawCsv('')
    setRows([])
    setBusy(false)
    setError('')
    setDoneResult(null)
    setCopiedKey('')
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])

  const parseTextToRows = (text: string) => {
    setRawCsv(text)
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)

    const usedHandles = new Set<string>(existingUsernames ? Array.from(existingUsernames) : [])
    const nextRows: EditableTeamRow[] = []

    lines.forEach((line, idx) => {
      const cells = parseCsvLine(line)
      if (cells.length === 0) return
      // Skip common CSV header row.
      if (
        idx === 0 &&
        /^name$/i.test(cells[0] || '') &&
        (/email/i.test(cells[1] || '') || /role|title/i.test(cells[2] || ''))
      ) {
        return
      }
      const memberName = (cells[0] || '').trim()
      const memberEmail = (cells[1] || '').trim().toLowerCase()
      const memberRole = (cells[2] || '').trim()
      const memberPhone = (cells[3] || '').trim()
      if (!memberName && !memberEmail) return

      const baseSlug = slugifyHandle(memberName) || `member-${nextRows.length + 1}`
      let candidate = baseSlug
      let suffix = 2
      while (usedHandles.has(candidate) || RESERVED_USERNAMES.has(candidate)) {
        candidate = `${baseSlug.slice(0, 26)}-${suffix}`
        suffix += 1
      }
      usedHandles.add(candidate)

      nextRows.push({
        id: `row_${idx}_${Date.now()}`,
        name: memberName,
        username: candidate,
        email: memberEmail,
        title: memberRole,
        phone: memberPhone,
      })
    })

    setRows(nextRows)
  }

  const handleCsvUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      if (text) parseTextToRows(text)
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const downloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'tapvinci-team-sample.csv'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const updateRowField = (id: string, field: keyof EditableTeamRow, val: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              [field]:
                field === 'username'
                  ? val.toLowerCase().replace(/[^a-z0-9_-]/g, '')
                  : val,
            }
          : row
      )
    )
  }

  const addBlankRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `row_manual_${Date.now()}_${prev.length}`,
        name: '',
        username: '',
        email: '',
        title: '',
        phone: '',
      },
    ])
  }

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id))
  }

  const duplicateInBatch = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of rows) {
      const h = r.username.trim().toLowerCase()
      if (h) counts.set(h, (counts.get(h) || 0) + 1)
    }
    return counts
  }, [rows])

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(''), 1800)
  }

  const handleCreateBatch = async () => {
    if (busy || rows.length === 0) return
    setError('')

    const parsedBulkPrice = bulkPrice.trim() ? Number(bulkPrice.trim()) : null
    if (
      bulkPrice.trim() &&
      (!Number.isFinite(parsedBulkPrice) || (parsedBulkPrice as number) < 0)
    ) {
      setError('Enter a valid non-negative bulk price per card, or leave blank for default.')
      return
    }

    setBusy(true)
    const res = await adminBulkCreateTeamProfilesAction({
      members: rows.map((r) => ({
        name: r.name,
        username: r.username,
        email: r.email,
        title: r.title || null,
        phone: r.phone || null,
      })),
      shared: {
        bio: bio.trim() || null,
        about: about.trim() || null,
        address: address.trim() || null,
        mapsLink: mapsLink.trim() || null,
        website: website.trim() || null,
        theme,
        planTier,
        planAmount: parsedBulkPrice,
        paymentStatus,
        autoAssignCards,
      },
    }).catch(() => ({ ok: false as const, error: 'Could not reach the server.' }))
    setBusy(false)

    if (!res.ok) {
      setError(res.error)
      return
    }

    setDoneResult({ created: res.created, skipped: res.skipped })
    onCreated({
      profiles: res.profiles,
      assignedCards: res.assignedCards,
      created: res.created,
    })
  }

  if (!open) return null

  const inputCls =
    'h-9 w-full rounded-xl border border-[#2A2A2A] bg-[#0B0B0D] px-3 text-xs text-white placeholder:text-zinc-600 focus:border-[#D4AF37] focus:outline-none'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-order-modal-title"
      onClick={() => !busy && onClose()}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#2A2A2A] bg-[#121214] p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              Bulk Team Provisioning
            </p>
            <h2 id="bulk-order-modal-title" className="mt-1 text-lg font-bold text-white">
              Bulk Team Orders
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Create multiple client profiles in one batch. Each member auto-claims on first Google Sign-In.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !busy && onClose()}
            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-400 hover:bg-white/5 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {doneResult ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-emerald-300">
                  ✓ Created {doneResult.created.length} Team Profile
                  {doneResult.created.length === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-zinc-300 mt-0.5">
                  Send these profile links to your team client. Each member can sign in with Google to customize further.
                </p>
              </div>
              {doneResult.created.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const summaryText = doneResult.created
                      .map(
                        (c) =>
                          `${c.name} (${c.email}): ${SITE_URL}/${c.username}${
                            c.cardCode ? ` | Card: ${SITE_URL}/c/${c.cardCode}` : ''
                          }`
                      )
                      .join('\n')
                    copyText('all', summaryText)
                  }}
                  className="rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-extrabold text-black hover:bg-[#E8C766]"
                >
                  {copiedKey === 'all' ? 'Copied All!' : 'Copy All Links & Codes'}
                </button>
              )}
            </div>

            {doneResult.created.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0B0B0D]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-3 py-2.5">Member</th>
                      <th className="px-3 py-2.5">Profile Link</th>
                      <th className="px-3 py-2.5">Gmail</th>
                      <th className="px-3 py-2.5">Card Code</th>
                      <th className="px-3 py-2.5 text-right">Copy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {doneResult.created.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5 font-semibold text-white">{item.name}</td>
                        <td className="px-3 py-2.5">
                          <a
                            href={`/${item.username}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-[#D4AF37] hover:underline"
                          >
                            /{item.username}
                          </a>
                        </td>
                        <td className="px-3 py-2.5 text-zinc-400">{item.email}</td>
                        <td className="px-3 py-2.5 font-mono text-zinc-300">
                          {item.cardCode ? `/c/${item.cardCode}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                item.id,
                                `${SITE_URL}/${item.username}${
                                  item.cardCode ? ` (${SITE_URL}/c/${item.cardCode})` : ''
                                }`
                              )
                            }
                            className="rounded-lg border border-white/15 px-2.5 py-1 text-[10px] font-semibold text-zinc-200 hover:bg-white/5"
                          >
                            {copiedKey === item.id ? 'Copied' : 'Copy'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {doneResult.skipped.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-1.5">
                <p className="text-xs font-bold text-amber-300">
                  Skipped ({doneResult.skipped.length})
                </p>
                <ul className="space-y-1 text-[11px] text-amber-200/90">
                  {doneResult.skipped.map((s) => (
                    <li key={`${s.rowNumber}-${s.username}`}>
                      Row {s.rowNumber} ({s.name || s.username || 'Unnamed'}): {s.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetAll}
                className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/5"
              >
                New Batch
              </button>
              <button
                type="button"
                onClick={() => {
                  resetAll()
                  onClose()
                }}
                className="rounded-xl bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#E8C766]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* 1. Shared Team Settings */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0D]/70 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                  1. Shared Team Settings (Applied to All)
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Company / Shared Bio
                  </label>
                  <input
                    type="text"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="e.g. Ayala Land Premier · Metro Manila"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Shared Website URL
                  </label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://company.com"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Shared Office Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="BGC, Taguig City"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Shared Google Maps Link
                  </label>
                  <input
                    type="text"
                    value={mapsLink}
                    onChange={(e) => setMapsLink(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Shared About Me
                </label>
                <textarea
                  rows={2}
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  placeholder="Optional company bio shown in About Me on every team member card..."
                  className="w-full rounded-xl border border-[#2A2A2A] bg-[#0B0B0D] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Shared Theme
                </label>
                <ThemeSwatchSelector value={theme} onChange={setTheme} />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Plan Tier
                  </label>
                  <select
                    value={planTier}
                    onChange={(e) => setPlanTier(e.target.value as 'digital' | 'card')}
                    className={inputCls}
                  >
                    <option value="card">Card + Digital (₱799 default)</option>
                    <option value="digital">Digital Only (₱399 default)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Bulk Price / Card (₱ Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={bulkPrice}
                    onChange={(e) => setBulkPrice(e.target.value)}
                    placeholder={planTier === 'card' ? 'Default ₱799' : 'Default ₱399'}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Payment Status
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'pending' | 'failed')}
                    className={inputCls}
                  >
                    <option value="paid">Paid (Active immediately)</option>
                    <option value="pending">Pending</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#121214] px-3.5 py-2.5 cursor-pointer">
                <div>
                  <span className="block text-xs font-semibold text-white">
                    Auto-assign available Pre-Sale Inventory cards
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    {unclaimedCards.length} unclaimed card{unclaimedCards.length === 1 ? '' : 's'} currently available in inventory
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={autoAssignCards}
                  onChange={(e) => setAutoAssignCards(e.target.checked)}
                  className="h-4 w-4 accent-[#D4AF37]"
                />
              </label>
            </div>

            {/* 2. Batch Member Input */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0D]/70 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                    2. Team Members (CSV Paste or Upload)
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Format: <code className="text-zinc-200">Name, Email, Role, Phone</code> (one person per line)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={downloadSampleCsv}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-zinc-300 hover:bg-white/5"
                  >
                    Download Sample CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-1.5 text-[11px] font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/20"
                  >
                    Upload .csv
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    className="hidden"
                    onChange={handleCsvUpload}
                  />
                </div>
              </div>

              <textarea
                rows={4}
                value={rawCsv}
                onChange={(e) => parseTextToRows(e.target.value)}
                placeholder={SAMPLE_CSV}
                className="w-full rounded-xl border border-[#2A2A2A] bg-[#121214] p-3 font-mono text-xs text-white placeholder:text-zinc-600 focus:border-[#D4AF37] focus:outline-none"
              />

              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-zinc-300">
                  Live Preview ({rows.length} member{rows.length === 1 ? '' : 's'})
                </p>
                <button
                  type="button"
                  onClick={addBlankRow}
                  className="text-[11px] font-semibold text-[#D4AF37] hover:underline"
                >
                  + Add Row Manually
                </button>
              </div>

              {rows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#121214]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-zinc-500">
                      <tr>
                        <th className="px-2.5 py-2">#</th>
                        <th className="px-2.5 py-2">Name</th>
                        <th className="px-2.5 py-2">Handle (@username)</th>
                        <th className="px-2.5 py-2">Email *</th>
                        <th className="px-2.5 py-2">Role / Title</th>
                        <th className="px-2.5 py-2">Phone</th>
                        <th className="px-2.5 py-2" aria-label="Remove" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {rows.map((row, idx) => {
                        const cleanH = row.username.trim().toLowerCase()
                        const clientIssue = checkHandleClientIssue(cleanH, existingUsernames)
                        const isBatchDup = (duplicateInBatch.get(cleanH) || 0) > 1
                        const issueText = clientIssue || (isBatchDup ? 'Duplicate in batch' : null)
                        return (
                          <tr key={row.id}>
                            <td className="px-2.5 py-2 text-zinc-500">{idx + 1}</td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={row.name}
                                onChange={(e) => updateRowField(row.id, 'name', e.target.value)}
                                placeholder="Full name"
                                className="h-8 w-36 rounded-lg border border-white/10 bg-[#0B0B0D] px-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={row.username}
                                onChange={(e) => updateRowField(row.id, 'username', e.target.value)}
                                placeholder="handle"
                                className={`h-8 w-36 rounded-lg border px-2 font-mono text-[11px] text-white focus:outline-none ${
                                  issueText
                                    ? 'border-amber-500/70 bg-amber-500/10'
                                    : 'border-white/10 bg-[#0B0B0D] focus:border-[#D4AF37]'
                                }`}
                              />
                              {issueText && (
                                <span className="block text-[9px] font-semibold text-amber-300 mt-0.5">
                                  {issueText}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="email"
                                value={row.email}
                                onChange={(e) => updateRowField(row.id, 'email', e.target.value)}
                                placeholder="email@gmail.com"
                                className="h-8 w-44 rounded-lg border border-white/10 bg-[#0B0B0D] px-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={row.title}
                                onChange={(e) => updateRowField(row.id, 'title', e.target.value)}
                                placeholder="Role"
                                className="h-8 w-32 rounded-lg border border-white/10 bg-[#0B0B0D] px-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={row.phone}
                                onChange={(e) => updateRowField(row.id, 'phone', e.target.value)}
                                placeholder="Phone"
                                className="h-8 w-28 rounded-lg border border-white/10 bg-[#0B0B0D] px-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => removeRow(row.id)}
                                className="rounded px-2 py-1 text-zinc-500 hover:bg-white/5 hover:text-red-400"
                                aria-label="Remove row"
                              >
                                ✕
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {error && (
              <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
              <p className="text-[11px] text-zinc-400">
                {autoAssignCards && rows.length > 0
                  ? `${Math.min(rows.length, unclaimedCards.length)} of ${rows.length} will receive Pre-Sale cards automatically`
                  : 'Existing/invalid rows are skipped safely without stopping valid members.'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || rows.length === 0}
                  onClick={handleCreateBatch}
                  className="rounded-xl bg-[#D4AF37] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-black shadow-[0_8px_24px_rgba(212,175,55,0.3)] hover:bg-[#E8C766] disabled:opacity-50"
                >
                  {busy
                    ? 'Provisioning...'
                    : `Create ${rows.length} Team Profile${rows.length === 1 ? '' : 's'}`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
