'use client'

import type { ReactNode } from 'react'
import {
  hasActiveAdminFilters,
  type AdminFilterState,
  type FulfillmentFilter,
  type PaymentFilter,
  type PlanFilter,
} from '@/lib/admin-helpers'

type Props = {
  value: AdminFilterState
  onChange: (next: AdminFilterState) => void
  onClear: () => void
  shownCount: number
  totalCount: number
  itemLabel: string
  searchPlaceholder?: string
  extraRight?: ReactNode
  compact?: boolean
}

export function FoundersBadge() {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2 py-0.5 text-[9px] font-bold text-[#FFC21C]">
      Founders Club
    </span>
  )
}

export function AdminEmptyFilterState({
  message,
  onClear,
  hasActiveFilters,
}: {
  message: string
  onClear: () => void
  hasActiveFilters: boolean
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#2A2A2A] p-6 text-center space-y-3">
      <p className="text-sm text-[#A1A1A1]">{message}</p>
      {hasActiveFilters && (
        <button type="button" onClick={onClear} className="ac-mini ac-mini-gold">
          Clear filters
        </button>
      )}
    </div>
  )
}

export default function AdminSearchFilterBar({
  value,
  onChange,
  onClear,
  shownCount,
  totalCount,
  itemLabel,
  searchPlaceholder = 'Search name, username, email, or card code...',
  extraRight,
  compact = false,
}: Props) {
  const active = hasActiveAdminFilters(value)
  const hCls = compact ? 'h-9 text-xs' : 'h-11 text-sm'
  const selectCls = compact ? 'ac-select h-9 px-2.5 rounded-xl text-xs' : 'ac-select h-11 px-3 rounded-xl'

  return (
    <div className={compact ? 'space-y-2 mb-3' : 'space-y-2.5 mb-4'}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <i
            className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-[11px] text-[#6B7280] pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={value.query}
            onChange={(e) => onChange({ ...value, query: e.target.value })}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className={`w-full ${hCls} bg-[#1A1A1D]/80 backdrop-blur-xl border border-white/10 focus:border-[#D4AF37] outline-none rounded-xl pl-9 pr-3 text-white`}
          />
        </div>

        <select
          value={value.plan}
          onChange={(e) => onChange({ ...value, plan: e.target.value as PlanFilter })}
          aria-label="Filter by plan"
          className={selectCls}
        >
          <option value="all">Plan: All</option>
          <option value="digital">Digital Only</option>
          <option value="card">Card + Digital</option>
          <option value="founders">Founders Club</option>
        </select>

        <select
          value={value.payment}
          onChange={(e) => onChange({ ...value, payment: e.target.value as PaymentFilter })}
          aria-label="Filter by payment status"
          className={selectCls}
        >
          <option value="all">Payment: All</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="unpaid">Unpaid / Rejected</option>
        </select>

        <select
          value={value.fulfillment}
          onChange={(e) =>
            onChange({ ...value, fulfillment: e.target.value as FulfillmentFilter })
          }
          aria-label="Filter by fulfillment status"
          className={selectCls}
        >
          <option value="all">Fulfillment: All</option>
          <option value="pending">Pending</option>
          <option value="printing">Printing</option>
          <option value="shipped">Shipped</option>
          <option value="completed">Fulfilled</option>
        </select>

        <button
          type="button"
          onClick={onClear}
          disabled={!active}
          className={`${compact ? 'h-9 px-3 text-xs' : 'h-11 px-4 text-xs'} rounded-xl border font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
            active
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#FFC21C] hover:bg-[#D4AF37] hover:text-black'
              : 'border-white/10 bg-[#1A1A1D]/70 text-[#A1A1A1]'
          }`}
        >
          Clear filters
        </button>

        {extraRight}
      </div>

      <p className="text-[11px] text-[#A1A1A1]">
        Showing <b className="text-white">{shownCount}</b> of{' '}
        <b className="text-white">{totalCount}</b> {itemLabel}
      </p>
    </div>
  )
}
