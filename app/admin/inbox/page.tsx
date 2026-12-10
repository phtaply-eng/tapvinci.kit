'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useAdmin } from '@/components/admin/AdminContext'
import {
  linkInboxUsernameAction,
  listInboxMessagesAction,
  markThreadReadAction,
  type InboxMessageRecord,
} from '@/app/admin/actions'

type InboxThread = {
  sender_psid: string
  sender_name: string
  platform: 'facebook' | 'instagram'
  tapvinci_username: string | null
  messages: InboxMessageRecord[]
  lastMessage: InboxMessageRecord
  lastIncomingAt: string | null
  unreadCount: number
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000

function formatShortTime(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  if (sameDay) {
    return d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
  }
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })
}

function formatMessageTime(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function isWithin24h(lastIncomingAt: string | null): boolean {
  if (!lastIncomingAt) return false
  const ms = Date.now() - new Date(lastIncomingAt).getTime()
  return Number.isFinite(ms) && ms >= 0 && ms <= TWENTY_FOUR_HOURS_MS
}

export default function AdminInboxPage() {
  const { authed, authChecked } = useAdmin()
  const [messages, setMessages] = useState<InboxMessageRecord[]>([])
  const [tableMissing, setTableMissing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const [selectedPsid, setSelectedPsid] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [platformFilter, setPlatformFilter] = useState<'all' | 'facebook' | 'instagram' | 'unread'>('all')

  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)

  const [linkingOpen, setLinkingOpen] = useState(false)
  const [linkDraft, setLinkDraft] = useState('')
  const [linkingBusy, setLinkingBusy] = useState(false)

  const chatEndRef = useRef<HTMLDivElement>(null)

  const showToast = useCallback((m: string) => {
    setToast(m)
    setTimeout(() => setToast(''), 2500)
  }, [])

  const notifySidebar = () => {
    try {
      window.dispatchEvent(new Event('tv-inbox-updated'))
    } catch {}
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const res = await listInboxMessagesAction().catch(() => ({
      ok: false as const,
      error: 'Could not load inbox messages.',
    }))
    if (!res.ok) {
      setError(res.error)
    } else {
      setTableMissing(Boolean(res.tableMissing))
      setMessages(res.messages)
    }
    setLoading(false)
    notifySidebar()
  }, [])

  useEffect(() => {
    if (authed) void load()
  }, [authed, load])

  const threads = useMemo<InboxThread[]>(() => {
    const byPsid = new Map<string, InboxMessageRecord[]>()
    for (const m of messages) {
      const key = m.sender_psid
      const arr = byPsid.get(key)
      if (arr) arr.push(m)
      else byPsid.set(key, [m])
    }

    const built: InboxThread[] = []
    for (const [psid, msgs] of Array.from(byPsid.entries())) {
      const sorted = [...msgs].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
      const lastMessage = sorted[sorted.length - 1]
      const named = [...sorted].reverse().find((m) => m.sender_name && m.sender_name.trim())
      const linked = [...sorted].reverse().find((m) => m.tapvinci_username && m.tapvinci_username.trim())
      const lastIn = [...sorted].reverse().find((m) => m.direction === 'in')
      const unreadCount = sorted.filter((m) => m.direction === 'in' && !m.is_read).length

      built.push({
        sender_psid: psid,
        sender_name: named?.sender_name?.trim() || `Customer ${psid.slice(-6)}`,
        platform: lastMessage.platform === 'instagram' ? 'instagram' : 'facebook',
        tapvinci_username: linked?.tapvinci_username?.trim() || null,
        messages: sorted,
        lastMessage,
        lastIncomingAt: lastIn?.created_at || null,
        unreadCount,
      })
    }

    return built.sort(
      (a, b) =>
        new Date(b.lastMessage.created_at).getTime() -
        new Date(a.lastMessage.created_at).getTime()
    )
  }, [messages])

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase()
    return threads.filter((t) => {
      if (platformFilter === 'facebook' && t.platform !== 'facebook') return false
      if (platformFilter === 'instagram' && t.platform !== 'instagram') return false
      if (platformFilter === 'unread' && t.unreadCount === 0) return false
      if (!q) return true
      return (
        t.sender_name.toLowerCase().includes(q) ||
        t.sender_psid.toLowerCase().includes(q) ||
        (t.tapvinci_username || '').toLowerCase().includes(q) ||
        t.lastMessage.message_text.toLowerCase().includes(q)
      )
    })
  }, [threads, search, platformFilter])

  useEffect(() => {
    if (!selectedPsid && threads.length > 0) {
      setSelectedPsid(threads[0].sender_psid)
    } else if (selectedPsid && threads.length > 0 && !threads.some((t) => t.sender_psid === selectedPsid)) {
      setSelectedPsid(threads[0].sender_psid)
    }
  }, [threads, selectedPsid])

  const activeThread = useMemo(
    () => threads.find((t) => t.sender_psid === selectedPsid) || null,
    [threads, selectedPsid]
  )

  const handleSelectThread = useCallback(
    async (thread: InboxThread) => {
      setSelectedPsid(thread.sender_psid)
      setLinkingOpen(false)
      setLinkDraft(thread.tapvinci_username || '')
      if (thread.unreadCount > 0) {
        setMessages((prev) =>
          prev.map((m) =>
            m.sender_psid === thread.sender_psid && m.direction === 'in'
              ? { ...m, is_read: true }
              : m
          )
        )
        const res = await markThreadReadAction(thread.sender_psid).catch(() => null)
        if (res?.ok) notifySidebar()
      }
    },
    []
  )

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [activeThread?.sender_psid, activeThread?.messages.length])

  const canReply = isWithin24h(activeThread?.lastIncomingAt || null)
  const totalUnread = useMemo(
    () => threads.reduce((sum, t) => sum + t.unreadCount, 0),
    [threads]
  )

  async function sendReply() {
    if (!activeThread || sending || !canReply) return
    const cleanText = replyText.trim()
    if (!cleanText) return

    setSending(true)
    try {
      const res = await fetch('/api/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender_psid: activeThread.sender_psid,
          platform: activeThread.platform,
          message_text: cleanText,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json?.ok) {
        showToast(json?.error || 'Could not send reply.')
        return
      }
      if (json.message) {
        setMessages((prev) => [
          ...prev.map((m) =>
            m.sender_psid === activeThread.sender_psid && m.direction === 'in'
              ? { ...m, is_read: true }
              : m
          ),
          json.message as InboxMessageRecord,
        ])
      }
      setReplyText('')
      notifySidebar()
    } catch {
      showToast('Could not reach the server.')
    } finally {
      setSending(false)
    }
  }

  function handleReplySubmit(e: FormEvent) {
    e.preventDefault()
    void sendReply()
  }

  function handleReplyKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      void sendReply()
    }
  }

  async function handleSaveUsernameLink(e: FormEvent) {
    e.preventDefault()
    if (!activeThread || linkingBusy) return
    setLinkingBusy(true)
    const res = await linkInboxUsernameAction(activeThread.sender_psid, linkDraft).catch(() => ({
      ok: false as const,
      error: 'Could not link username.',
    }))
    setLinkingBusy(false)
    if (!res.ok) return showToast(res.error)
    setMessages((prev) =>
      prev.map((m) =>
        m.sender_psid === activeThread.sender_psid
          ? { ...m, tapvinci_username: res.username }
          : m
      )
    )
    setLinkingOpen(false)
    showToast(res.username ? `Linked thread to /${res.username}` : 'Unlinked profile')
  }

  if (!authChecked || !authed) return <div className="min-h-screen bg-[#050505]" />

  return (
    <div className="min-h-screen bg-[#050505] text-white p-4 md:p-8">
      <div className="max-w-[1400px] mx-auto space-y-5">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <h1 className="ac-title text-2xl md:text-[28px] font-bold flex items-center gap-2.5">
              Unified Inbox
              {totalUnread > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-xs font-bold text-[#FFC21C]">
                  {totalUnread} unread
                </span>
              )}
            </h1>
            <p className="text-[12px] text-[#A1A1A1] mt-1">
              Messenger &amp; Instagram replies directly from the TapVinci Page
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/overview" className="ac-pill">
              Overview
            </Link>
            <Link href="/admin" className="ac-pill">
              Orders &amp; Sales
            </Link>
            <button type="button" onClick={() => void load()} className="ac-pill">
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {tableMissing && (
          <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-4 text-xs text-[#E8C766]">
            Run <code className="font-mono text-white">supabase-messages-phase5.sql</code> in Supabase
            SQL Editor first to create <code className="font-mono text-white">public.messages</code>.
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm px-4 py-3" role="alert">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[600px]">
          {/* Left pane: conversations grouped by sender_psid */}
          <aside className="lg:col-span-4 bg-[#121214] border border-[#1E1E1E] rounded-2xl flex flex-col overflow-hidden max-h-[720px]">
            <div className="p-3.5 border-b border-[#1E1E1E] space-y-2.5">
              <div className="relative">
                <i
                  className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-[#6B7280]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search sender, handle, or message..."
                  className="w-full h-9 rounded-xl bg-[#1A1A1C] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none pl-8 pr-3 text-xs text-white"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'unread', 'facebook', 'instagram'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setPlatformFilter(tab)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border transition ${
                      platformFilter === tab
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#FFC21C]'
                        : 'border-[#2A2A2A] bg-[#0A0A0C] text-[#A1A1A1] hover:text-white'
                    }`}
                  >
                    {tab === 'facebook' ? 'Messenger' : tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#1E1E1E]">
              {loading && threads.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6B7280]">Loading messages...</div>
              ) : filteredThreads.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-white">No conversations yet</p>
                  <p className="text-xs text-[#A1A1A1]">
                    Incoming Facebook Messenger and Instagram messages will appear here automatically.
                  </p>
                </div>
              ) : (
                filteredThreads.map((t) => {
                  const selected = t.sender_psid === activeThread?.sender_psid
                  return (
                    <button
                      key={t.sender_psid}
                      type="button"
                      onClick={() => void handleSelectThread(t)}
                      className={`w-full text-left p-3.5 transition flex items-start gap-3 ${
                        selected ? 'bg-[#D4AF37]/10 border-l-2 border-l-[#D4AF37]' : 'hover:bg-[#1A1A1C]'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-full bg-[#1E1E20] border border-[#2A2A2A] flex items-center justify-center shrink-0">
                        <i
                          className={
                            t.platform === 'instagram'
                              ? 'fa-brands fa-instagram text-pink-400 text-sm'
                              : 'fa-brands fa-facebook-messenger text-[#0084FF] text-sm'
                          }
                          aria-hidden="true"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            {t.unreadCount > 0 && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#D4AF37] shrink-0"
                                title={`${t.unreadCount} unread`}
                              />
                            )}
                            <span className="truncate">{t.sender_name}</span>
                          </p>
                          <span className="text-[10px] text-[#6B7280] whitespace-nowrap">
                            {formatShortTime(t.lastMessage.created_at)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A1A1A1] truncate mt-0.5">
                          {t.lastMessage.direction === 'out' ? 'You: ' : ''}
                          {t.lastMessage.message_text}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          {t.tapvinci_username ? (
                            <span className="text-[10px] font-semibold text-[#D4AF37]">
                              /{t.tapvinci_username}
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#6B7280]">No linked profile</span>
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </aside>

          {/* Right pane: active conversation chat + reply box */}
          <section className="lg:col-span-8 bg-[#121214] border border-[#1E1E1E] rounded-2xl flex flex-col overflow-hidden max-h-[720px]">
            {!activeThread ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#1E1E20] border border-[#2A2A2A] flex items-center justify-center text-[#D4AF37]">
                  <i className="fa-solid fa-inbox" aria-hidden="true" />
                </div>
                <p className="text-sm font-bold text-white">Select a conversation</p>
                <p className="text-xs text-[#A1A1A1] max-w-sm">
                  Choose a thread from the left to read customer messages, check their TapVinci account status, and reply.
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="p-4 border-b border-[#1E1E1E] flex flex-wrap items-center justify-between gap-3 bg-[#0A0A0C]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <i
                        className={
                          activeThread.platform === 'instagram'
                            ? 'fa-brands fa-instagram text-pink-400'
                            : 'fa-brands fa-facebook-messenger text-[#0084FF]'
                        }
                        aria-hidden="true"
                      />
                      <h2 className="text-base font-bold text-white truncate">
                        {activeThread.sender_name}
                      </h2>
                      <span className="text-[10px] font-mono text-[#6B7280]">
                        PSID: {activeThread.sender_psid}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {activeThread.tapvinci_username ? (
                        <>
                          <Link
                            href={`/admin/profiles?profile=${encodeURIComponent(activeThread.tapvinci_username)}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#FFC21C] hover:bg-[#D4AF37]/25"
                          >
                            /{activeThread.tapvinci_username} · Open Checklist →
                          </Link>
                          <a
                            href={`/${encodeURIComponent(activeThread.tapvinci_username)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-[#A1A1A1] hover:text-white underline"
                          >
                            View profile
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setLinkDraft(activeThread.tapvinci_username || '')
                              setLinkingOpen((v) => !v)
                            }}
                            className="text-[10px] text-[#6B7280] hover:text-white"
                          >
                            Change
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                            No TapVinci account yet
                          </span>
                          <Link
                            href="/create"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center rounded-full bg-[#D4AF37] px-2.5 py-0.5 text-[11px] font-bold text-black hover:bg-[#E8C766] transition"
                          >
                            Create account for them
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setLinkDraft('')
                              setLinkingOpen((v) => !v)
                            }}
                            className="text-[11px] text-[#A1A1A1] hover:text-white underline"
                          >
                            Link existing @username
                          </button>
                        </>
                      )}
                    </div>

                    {linkingOpen && (
                      <form onSubmit={handleSaveUsernameLink} className="mt-2.5 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={linkDraft}
                          onChange={(e) => setLinkDraft(e.target.value)}
                          placeholder="Existing username (leave empty to unlink)"
                          className="h-8 rounded-lg bg-[#1A1A1C] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none px-2.5 text-xs text-white"
                        />
                        <button
                          type="submit"
                          disabled={linkingBusy}
                          className="h-8 px-3 rounded-lg bg-[#D4AF37] text-black text-xs font-bold disabled:opacity-50"
                        >
                          {linkingBusy ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setLinkingOpen(false)}
                          className="h-8 px-2.5 rounded-lg border border-[#2A2A2A] text-xs text-[#A1A1A1]"
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </div>
                </div>

                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#08080A]">
                  {activeThread.messages.map((m) => {
                    const isOut = m.direction === 'out'
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            isOut
                              ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-white rounded-br-sm'
                              : 'bg-[#1A1A1E] border border-[#2A2A2A] text-white rounded-bl-sm'
                          }`}
                        >
                          {m.message_text}
                        </div>
                        <span className="mt-1 text-[10px] text-[#6B7280] px-1">
                          {isOut ? 'TapVinci Page · ' : ''}
                          {formatMessageTime(m.created_at)}
                        </span>
                      </div>
                    )
                  })}
                  <div ref={chatEndRef} />
                </div>

                {/* Reply Box / Facebook 24h Window Rule */}
                <div className="p-4 border-t border-[#1E1E1E] bg-[#0A0A0C]">
                  {canReply ? (
                    <form onSubmit={handleReplySubmit} className="flex items-end gap-2.5">
                      <textarea
                        rows={2}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        onKeyDown={handleReplyKeyDown}
                        placeholder={`Reply as TapVinci Page to ${activeThread.sender_name}... (Ctrl+Enter to send)`}
                        className="flex-1 rounded-xl bg-[#1A1A1E] border border-[#2A2A2A] focus:border-[#D4AF37] outline-none px-3.5 py-2.5 text-sm text-white resize-none"
                      />
                      <button
                        type="submit"
                        disabled={sending || !replyText.trim()}
                        className="h-11 px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C766] disabled:opacity-45 text-black font-bold text-xs transition shrink-0"
                      >
                        {sending ? 'Sending...' : 'Send Reply'}
                      </button>
                    </form>
                  ) : (
                    <div
                      role="status"
                      className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-300 flex items-center gap-2"
                    >
                      <i className="fa-regular fa-clock" aria-hidden="true" />
                      <span>Customer must message again first - Facebook 24h rule</span>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {toast && (
        <div className="success-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
