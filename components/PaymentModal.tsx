'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Image from 'next/image'
import { isOptimizableImageSrc } from '@/lib/image-utils'
import { PAYMENT_QR_CONFIG, type PaymentQrEntry, type TapVinciPaymentMethod } from '@/lib/payment-qr-config'

export type PlanTier = 'digital' | 'card'
export type PlanAmount = 399 | 799

export const DELIVERY_COURIERS = [
  'Lalamove',
  'J&T Express',
  'LBC',
  'Flash Express',
] as const
export type DeliveryCourier = (typeof DELIVERY_COURIERS)[number]

export interface DeliveryDetails {
  name: string
  phone: string
  address: string
  courier: DeliveryCourier
  note: string
}

export interface PaymentSubmission {
  planTier: PlanTier
  planAmount: PlanAmount
  paymentMethod: TapVinciPaymentMethod
  paymentReference: string
  receiptFile: File | null
  delivery: DeliveryDetails | null
}

const PLANS = [
  {
    tier: 'digital' as const,
    amount: 399 as const,
    label: 'Digital Only',
    note: 'For digital profile only',
  },
  {
    tier: 'card' as const,
    amount: 799 as const,
    label: 'Card + Digital',
    note: 'For digital profile + NFC PVC card shipped',
  },
] as const

const MAX_FILE_BYTES = 2 * 1024 * 1024 // 2 MB max
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp']

interface PaymentModalProps {
  isOpen: boolean
  username: string
  initialPlanTier?: PlanTier
  initialDelivery?: {
    name?: string
    phone?: string
    courier?: string
    note?: string
  }
  requireGoogleLogin?: boolean
  onClose: () => void
  onConfirm: (submission: PaymentSubmission) => Promise<void>
}

function Icon({ className = 'h-4 w-4', children }: { className?: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

const CloseIcon = ({ className }: { className?: string }) => (
  <Icon className={className}><path d="M18 6 6 18M6 6l12 12" /></Icon>
)
const CopyIcon = ({ className }: { className?: string }) => (
  <Icon className={className}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></Icon>
)
const CheckIcon = ({ className }: { className?: string }) => (
  <Icon className={className}><path d="m5 12 4.5 4.5L19 7" /></Icon>
)
const UploadIcon = ({ className }: { className?: string }) => (
  <Icon className={className}><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></Icon>
)

const formatBytes = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const input = document.createElement('textarea')
  input.value = text
  input.style.position = 'fixed'
  input.style.opacity = '0'
  document.body.appendChild(input)
  input.select()
  document.execCommand('copy')
  document.body.removeChild(input)
}

export default function PaymentModal({
  isOpen,
  username,
  initialPlanTier = 'card',
  initialDelivery,
  requireGoogleLogin = false,
  onClose,
  onConfirm,
}: PaymentModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<PlanAmount>(initialPlanTier === 'digital' ? 399 : 799)
  const [selectedMethod, setSelectedMethod] = useState<TapVinciPaymentMethod>('gcash')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [deliveryName, setDeliveryName] = useState('')
  const [deliveryPhone, setDeliveryPhone] = useState('')
  const [addrHouse, setAddrHouse] = useState('')
  const [addrStreet, setAddrStreet] = useState('')
  const [addrBarangay, setAddrBarangay] = useState('')
  const [addrCity, setAddrCity] = useState('')
  const [addrProvince, setAddrProvince] = useState('')
  const [addrZip, setAddrZip] = useState('')
  const [deliveryCourier, setDeliveryCourier] = useState<DeliveryCourier>('Lalamove')
  const [deliveryNote, setDeliveryNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedNumber, setCopiedNumber] = useState(false)
  const [paymentConfig, setPaymentConfig] = useState<Record<TapVinciPaymentMethod, PaymentQrEntry>>(() => ({
    gcash: { ...PAYMENT_QR_CONFIG.gcash },
    maya: { ...PAYMENT_QR_CONFIG.maya },
  }))

  const fileInputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyNumberTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const submitLockRef = useRef(false)
  const closeRef = useRef(onClose)

  const qrInfo = paymentConfig[selectedMethod]
  const selectedPlanDetails = PLANS.find((plan) => plan.amount === selectedPlan) ?? PLANS[1]
  const orderCode = (username || 'tapvinci-order').trim().toLowerCase()

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    const matchedCourier = DELIVERY_COURIERS.find(
      (c) => c.toLowerCase() === String(initialDelivery?.courier || '').trim().toLowerCase()
    )
    setSelectedPlan(initialPlanTier === 'digital' ? 399 : 799)
    setSelectedMethod('gcash')
    setReferenceNumber('')
    setDeliveryName(String(initialDelivery?.name || '').trim())
    setDeliveryPhone(String(initialDelivery?.phone || '').trim())
    setAddrHouse('')
    setAddrStreet('')
    setAddrBarangay('')
    setAddrCity('')
    setAddrProvince('')
    setAddrZip('')
    setDeliveryCourier(matchedCourier ?? 'Lalamove')
    setDeliveryNote(String(initialDelivery?.note || '').trim())
    setFile(null)
    setPreviewUrl(null)
    setIsDragging(false)
    setIsSubmitting(false)
    setError('')
    setCopiedCode(false)
    setCopiedNumber(false)
    submitLockRef.current = false
    if (fileInputRef.current) fileInputRef.current.value = ''

    let alive = true
    fetch('/api/payment-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!alive || !data) return
        setPaymentConfig({
          gcash: { ...PAYMENT_QR_CONFIG.gcash, ...(data.gcash || {}) },
          maya: { ...PAYMENT_QR_CONFIG.maya, ...(data.maya || {}) },
        })
      })
      .catch(() => {})

    const focusTimer = setTimeout(() => dialogRef.current?.focus(), 50)
    return () => {
      alive = false
      clearTimeout(focusTimer)
    }
  }, [isOpen, initialPlanTier, initialDelivery?.name, initialDelivery?.phone, initialDelivery?.courier, initialDelivery?.note])

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  useEffect(() => {
    if (!isOpen) return
    const { body, documentElement } = document
    const previousBodyOverflow = body.style.overflow
    const previousBodyPaddingRight = body.style.paddingRight
    const previousHtmlOverflow = documentElement.style.overflow
    const scrollbarWidth = window.innerWidth - documentElement.clientWidth

    body.style.overflow = 'hidden'
    documentElement.style.overflow = 'hidden'
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`

    return () => {
      body.style.overflow = previousBodyOverflow
      body.style.paddingRight = previousBodyPaddingRight
      documentElement.style.overflow = previousHtmlOverflow
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) closeRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, isSubmitting])

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
      if (copyNumberTimer.current) clearTimeout(copyNumberTimer.current)
    },
    []
  )

  if (!isOpen) return null

  const selectFile = (nextFile: File | null) => {
    setError('')
    if (!nextFile) return

    const validType =
      ACCEPTED_TYPES.includes(nextFile.type) || /\.(png|jpe?g|webp)$/i.test(nextFile.name)

    if (!validType) {
      setError('Receipt screenshot must be PNG, JPG, or WEBP.')
      return
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setError('Receipt image is too large. Maximum size is 2 MB.')
      return
    }

    setFile(nextFile)
    try {
      setPreviewUrl(URL.createObjectURL(nextFile))
    } catch {
      setPreviewUrl(null)
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const removeFile = () => {
    setFile(null)
    setPreviewUrl(null)
    setError('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleCopyOrderCode = async () => {
    try {
      await copyText(orderCode)
      setCopiedCode(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      setError('Could not copy order code. Please copy it manually.')
    }
  }

  const handleCopyPayNumber = async (num: string) => {
    try {
      await copyText(num)
      setCopiedNumber(true)
      if (copyNumberTimer.current) clearTimeout(copyNumberTimer.current)
      copyNumberTimer.current = setTimeout(() => setCopiedNumber(false), 2000)
    } catch {
      setError('Could not copy mobile number. Please copy it manually.')
    }
  }

  const needsDelivery = selectedPlan === 799
  const cleanDeliveryName = deliveryName.trim()
  const cleanDeliveryPhone = deliveryPhone.trim()
  const cleanAddrHouse = addrHouse.trim()
  const cleanAddrStreet = addrStreet.trim()
  const cleanAddrBarangay = addrBarangay.trim()
  const cleanAddrCity = addrCity.trim()
  const cleanAddrProvince = addrProvince.trim()
  const cleanAddrZip = addrZip.trim()
  const isDeliveryValid =
    !needsDelivery ||
    Boolean(
      cleanDeliveryName &&
        cleanDeliveryPhone &&
        cleanAddrHouse &&
        cleanAddrStreet &&
        cleanAddrBarangay &&
        cleanAddrCity &&
        cleanAddrProvince &&
        cleanAddrZip &&
        deliveryCourier
    )

  const handleSubmit = async () => {
    if (needsDelivery && !isDeliveryValid) {
      setError('Please fill in all required delivery details for your NFC card.')
      return
    }
    const cleanRef = referenceNumber.trim()
    if (!cleanRef) {
      setError('Please enter your GCash or Maya reference number.')
      return
    }
    if (isSubmitting || submitLockRef.current) return

    const composedAddress = [
      cleanAddrHouse,
      cleanAddrStreet,
      cleanAddrBarangay,
      cleanAddrCity,
      cleanAddrProvince,
      cleanAddrZip,
    ].join(', ')

    submitLockRef.current = true
    setError('')
    setIsSubmitting(true)
    try {
      await onConfirm({
        planTier: selectedPlanDetails.tier,
        planAmount: selectedPlan,
        paymentMethod: selectedMethod,
        paymentReference: cleanRef,
        receiptFile: file,
        delivery: needsDelivery
          ? {
              name: cleanDeliveryName,
              phone: cleanDeliveryPhone,
              address: composedAddress,
              courier: deliveryCourier,
              note: deliveryNote.trim(),
            }
          : null,
      })
    } catch (err) {
      console.error('[PaymentModal] Payment submission failed:', err)
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not submit your payment. Please try again.'
      )
    } finally {
      submitLockRef.current = false
      setIsSubmitting(false)
    }
  }

  const cleanRef = referenceNumber.trim()
  const canSubmit = Boolean(cleanRef) && isDeliveryValid && !isSubmitting
  const payStepNumber = needsDelivery ? 3 : 2
  const proofStepNumber = needsDelivery ? 4 : 3

  return (
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-black/80 backdrop-blur-sm"
      onClick={() => {
        if (!isSubmitting) closeRef.current()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      style={{
        fontFamily:
          "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      }}
    >
      <div className="flex min-h-full items-center justify-center p-4 sm:p-6">
        <div
          ref={dialogRef}
          tabIndex={-1}
          onClick={(event) => event.stopPropagation()}
          className="relative flex max-h-[92vh] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111113] shadow-[0_24px_80px_rgba(0,0,0,0.7)] outline-none"
        >
          <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
            <div>
              <h2
                id="payment-modal-title"
                className="text-lg font-semibold tracking-tight text-white sm:text-xl"
              >
                Activate Your Profile
              </h2>
              <p className="mt-1 text-[13px] text-zinc-400">
                {requireGoogleLogin
                  ? 'Choose your plan, complete GCash / Maya payment, then sign in with Google to save and submit.'
                  : 'Draft saved. Complete your one-time GCash / Maya payment to publish.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => closeRef.current()}
              disabled={isSubmitting}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/5 hover:text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C766]"
              aria-label="Close payment dialog"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            {/* Step 1: Choose Plan */}
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                Step 1 · Choose Plan
              </p>
              <div role="radiogroup" aria-label="Choose Plan" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {PLANS.map((plan) => {
                  const active = selectedPlan === plan.amount
                  return (
                    <button
                      key={plan.tier}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setSelectedPlan(plan.amount)
                        setError('')
                      }}
                      className={`rounded-xl border px-3.5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C766] ${
                        active
                          ? 'border-[#E8C766] bg-[#E8C766]/10'
                          : 'border-white/10 bg-[#0C0C0E] hover:border-white/25'
                      }`}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold text-white">
                            {plan.label}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-zinc-400">
                            {plan.note}
                          </span>
                        </span>
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            active ? 'border-[#E8C766] bg-[#E8C766] text-black' : 'border-zinc-600'
                          }`}
                        >
                          {active && <CheckIcon className="h-3 w-3" />}
                        </span>
                      </span>
                      <span className="mt-2.5 block text-lg font-bold leading-none text-[#E8C766]">
                        ₱{plan.amount}{' '}
                        <span className="text-[11px] font-normal text-zinc-400">one-time</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-[11px] text-[#D4AF37]/90">
                First 200 real paid customers get Founders Club lifetime.
              </p>
            </div>

            {/* Conditional Step 2 (799 Card + Digital only): Delivery Details */}
            {needsDelivery && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                    Step 2 · Delivery Details
                  </p>
                  <span className="text-[10px] text-zinc-500">Required for NFC card shipping</span>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0A0A0C] p-4 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="delivery-name-input"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        Receiver Full Name <span className="text-[#E8C766]">*</span>
                      </label>
                      <input
                        id="delivery-name-input"
                        type="text"
                        required
                        value={deliveryName}
                        onChange={(e) => {
                          setDeliveryName(e.target.value)
                          if (error) setError('')
                        }}
                        placeholder="Juan Dela Cruz"
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-sm text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="delivery-phone-input"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        Mobile Number for Courier <span className="text-[#E8C766]">*</span>
                      </label>
                      <input
                        id="delivery-phone-input"
                        type="tel"
                        required
                        value={deliveryPhone}
                        onChange={(e) => {
                          setDeliveryPhone(e.target.value)
                          if (error) setError('')
                        }}
                        placeholder="0917 123 4567"
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-sm text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="delivery-house-input"
                        className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        House / Building <span className="text-[#E8C766]">*</span>
                      </label>
                      <input
                        id="delivery-house-input"
                        type="text"
                        required
                        value={addrHouse}
                        onChange={(e) => {
                          setAddrHouse(e.target.value)
                          if (error) setError('')
                        }}
                        placeholder="Unit 4B / 123"
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-xs text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="delivery-street-input"
                        className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        Street <span className="text-[#E8C766]">*</span>
                      </label>
                      <input
                        id="delivery-street-input"
                        type="text"
                        required
                        value={addrStreet}
                        onChange={(e) => {
                          setAddrStreet(e.target.value)
                          if (error) setError('')
                        }}
                        placeholder="Mabini St."
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-xs text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="delivery-barangay-input"
                        className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        Barangay <span className="text-[#E8C766]">*</span>
                      </label>
                      <input
                        id="delivery-barangay-input"
                        type="text"
                        required
                        value={addrBarangay}
                        onChange={(e) => {
                          setAddrBarangay(e.target.value)
                          if (error) setError('')
                        }}
                        placeholder="Brgy. San Antonio"
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-xs text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="delivery-city-input"
                        className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        City <span className="text-[#E8C766]">*</span>
                      </label>
                      <input
                        id="delivery-city-input"
                        type="text"
                        required
                        value={addrCity}
                        onChange={(e) => {
                          setAddrCity(e.target.value)
                          if (error) setError('')
                        }}
                        placeholder="Quezon City"
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-xs text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="delivery-province-input"
                        className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        Province <span className="text-[#E8C766]">*</span>
                      </label>
                      <input
                        id="delivery-province-input"
                        type="text"
                        required
                        value={addrProvince}
                        onChange={(e) => {
                          setAddrProvince(e.target.value)
                          if (error) setError('')
                        }}
                        placeholder="Metro Manila"
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-xs text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="delivery-zip-input"
                        className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        Zip Code <span className="text-[#E8C766]">*</span>
                      </label>
                      <input
                        id="delivery-zip-input"
                        type="text"
                        required
                        value={addrZip}
                        onChange={(e) => {
                          setAddrZip(e.target.value)
                          if (error) setError('')
                        }}
                        placeholder="1105"
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-xs text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="delivery-courier-select"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        Courier Choice <span className="text-[#E8C766]">*</span>
                      </label>
                      <select
                        id="delivery-courier-select"
                        value={deliveryCourier}
                        onChange={(e) => {
                          setDeliveryCourier(e.target.value as DeliveryCourier)
                          if (error) setError('')
                        }}
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-sm text-white outline-none focus:border-[#E8C766]"
                      >
                        {DELIVERY_COURIERS.map((courier) => (
                          <option key={courier} value={courier}>
                            {courier}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="delivery-note-input"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                      >
                        Note / Landmark <span className="text-zinc-500">(Optional)</span>
                      </label>
                      <input
                        id="delivery-note-input"
                        type="text"
                        value={deliveryNote}
                        onChange={(e) => setDeliveryNote(e.target.value)}
                        placeholder="Near gate / call on arrival"
                        className="h-10 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-xs text-white outline-none focus:border-[#E8C766]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Pay via GCash / Maya */}
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                Step {payStepNumber} · Pay via GCash / Maya
              </p>
              <div role="tablist" aria-label="Payment method tabs" className="grid grid-cols-2 gap-2 mb-3">
                {(['gcash', 'maya'] as const).map((id) => {
                  const active = selectedMethod === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedMethod(id)
                        setError('')
                      }}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition ${
                        active
                          ? 'border-[#E8C766] bg-[#E8C766]/15 text-white'
                          : 'border-white/10 bg-[#0C0C0E] text-zinc-400 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                          id === 'gcash' ? 'bg-[#007DFE] text-white' : 'bg-[#00D632] text-black'
                        }`}
                      >
                        {id === 'gcash' ? 'G' : 'M'}
                      </span>
                      {PAYMENT_QR_CONFIG[id].label}
                    </button>
                  )
                })}
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#0A0A0C] p-4 space-y-4">
                <div className="flex flex-col items-center space-y-3">
                  {qrInfo.qrSrc ? (
                    <>
                      <div className="h-48 w-48 rounded-xl bg-white p-3 shadow-[0_10px_35px_rgba(0,0,0,0.45)]">
                        <Image
                          src={qrInfo.qrSrc}
                          alt={`${qrInfo.label} QR code`}
                          width={168}
                          height={168}
                          className="w-full h-full object-contain rounded-lg"
                          unoptimized={!isOptimizableImageSrc(qrInfo.qrSrc)}
                        />
                      </div>
                      {(qrInfo.accountName || qrInfo.accountNumber) && (
                        <div className="w-full rounded-xl border border-white/10 bg-[#111114] px-3 py-2.5 text-center space-y-1">
                          {qrInfo.accountName && (
                            <p className="text-xs font-semibold text-white">{qrInfo.accountName}</p>
                          )}
                          {qrInfo.accountNumber && (
                            <div className="flex items-center justify-center gap-2">
                              <span className="font-mono text-sm font-bold text-[#E8C766]">
                                {qrInfo.accountNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyPayNumber(qrInfo.accountNumber!)}
                                className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:border-[#D4AF37]"
                              >
                                {copiedNumber ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  ) : qrInfo.accountName || qrInfo.accountNumber ? (
                    <div className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#121214] p-4 text-center space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                        Pay to this number ({qrInfo.label})
                      </p>
                      {qrInfo.accountName && (
                        <p className="text-sm font-bold text-white">{qrInfo.accountName}</p>
                      )}
                      {qrInfo.accountNumber && (
                        <div className="flex items-center justify-center gap-2">
                          <span className="font-mono text-lg font-extrabold tracking-wide text-[#E8C766]">
                            {qrInfo.accountNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyPayNumber(qrInfo.accountNumber!)}
                            className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-zinc-300 hover:border-[#D4AF37]"
                          >
                            {copiedNumber ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      )}
                      <p className="text-[11px] text-zinc-400">
                        Send ₱{selectedPlan} to this {qrInfo.label} account, then enter your reference number below.
                      </p>
                    </div>
                  ) : (
                    <div className="h-44 w-44 rounded-xl border-2 border-dashed border-[#D4AF37]/45 bg-[#121214] flex flex-col items-center justify-center text-center p-4">
                      <i className="fa-solid fa-qrcode text-2xl text-[#D4AF37] mb-2" aria-hidden="true" />
                      <span className="text-sm font-bold text-white">{qrInfo.placeholderText}</span>
                      <span className="text-[10px] text-zinc-500 mt-1">{qrInfo.accountHint}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#111114] p-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                      Amount to pay
                    </p>
                    <p className="mt-0.5 text-base font-bold text-[#E8C766]">₱{selectedPlan}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                      Order code
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <p className="truncate font-mono text-xs font-semibold text-white">
                        {orderCode}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleCopyOrderCode()}
                        aria-label="Copy order code"
                        className="shrink-0 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:border-[#D4AF37]"
                      >
                        {copiedCode ? (
                          <span className="inline-flex items-center gap-1 text-green-400">
                            <CheckIcon className="h-3 w-3" /> Copied
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <CopyIcon className="h-3 w-3" /> Copy
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <ol className="space-y-1 text-xs text-zinc-300 list-decimal list-inside">
                  <li>
                    Pay ₱{selectedPlan} in your {qrInfo.label} app using{' '}
                    {qrInfo.qrSrc ? 'this QR' : qrInfo.accountNumber ? 'the number above' : 'GCash / Maya'}.
                  </li>
                  <li>Copy the reference number from your receipt.</li>
                  <li>Come back here and enter it below.</li>
                </ol>
              </div>
            </div>

            {/* Submit proof */}
            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                Step {proofStepNumber} · Submit Proof
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="payment-method-select"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                  >
                    Payment Method
                  </label>
                  <select
                    id="payment-method-select"
                    value={selectedMethod}
                    onChange={(e) => setSelectedMethod(e.target.value as TapVinciPaymentMethod)}
                    className="h-11 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-sm text-white outline-none focus:border-[#E8C766]"
                  >
                    <option value="gcash">GCash</option>
                    <option value="maya">Maya</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="payment-ref-input"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                  >
                    Reference Number <span className="text-[#E8C766]">*</span>
                  </label>
                  <input
                    id="payment-ref-input"
                    type="text"
                    required
                    value={referenceNumber}
                    onChange={(e) => {
                      setReferenceNumber(e.target.value)
                      if (error) setError('')
                    }}
                    placeholder="e.g. 13-digit GCash ref"
                    className="h-11 w-full rounded-xl border border-white/15 bg-[#0C0C0E] px-3 text-sm text-white outline-none focus:border-[#E8C766]"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Receipt Screenshot (Optional)
                  </p>
                  <span className="text-[10px] text-zinc-500">PNG, JPG, WEBP · max 2MB</span>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  aria-label={file ? 'Replace receipt screenshot' : 'Upload receipt screenshot'}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === 'Enter' || event.key === ' ')
                    ) {
                      event.preventDefault()
                      fileInputRef.current?.click()
                    }
                  }}
                  onDragEnter={(event) => {
                    event.preventDefault()
                    setIsDragging(true)
                  }}
                  onDragOver={(event) => {
                    event.preventDefault()
                    setIsDragging(true)
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                      setIsDragging(false)
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    setIsDragging(false)
                    selectFile(event.dataTransfer.files?.[0] ?? null)
                  }}
                  className={`cursor-pointer rounded-xl border-2 border-dashed p-3.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C766] ${
                    isDragging
                      ? 'border-[#E8C766] bg-[#E8C766]/10'
                      : file
                        ? 'border-green-500/40 bg-green-500/5'
                        : 'border-white/15 bg-[#0C0C0E] hover:border-white/30'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
                  />

                  {file ? (
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        {previewUrl ? (
                          <Image
                            src={previewUrl}
                            alt="Receipt preview"
                            width={48}
                            height={48}
                            className="h-12 w-12 rounded-lg border border-white/10 object-cover"
                            unoptimized
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-white/10 bg-[#1A1A1E] text-zinc-400">
                            <UploadIcon className="h-5 w-5" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            removeFile()
                          }}
                          className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-[#18181B] text-zinc-300 shadow hover:border-red-500 hover:bg-red-500 hover:text-white"
                          aria-label="Remove receipt"
                        >
                          <CloseIcon className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="min-w-0 flex-1 text-left">
                        <p className="truncate text-xs font-medium text-white">{file.name}</p>
                        <p className="mt-0.5 text-[11px] text-zinc-500">{formatBytes(file.size)}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2.5 py-1 text-center">
                      <UploadIcon className="h-4 w-4 text-zinc-400" />
                      <span className="text-xs text-zinc-300">
                        <span className="font-semibold text-[#E8C766]">Click to upload</span> or drag
                        receipt image
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 bg-[#0E0E10] px-5 py-4 sm:px-6">
            {error && (
              <p
                className="mb-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-center text-[11px] text-red-400"
                role="alert"
              >
                {error}
              </p>
            )}
            {requireGoogleLogin && (
              <p className="mb-2.5 text-center text-[11px] text-[#E8C766]">
                Next: Sign in with Google to save your profile &amp; payment proof.
              </p>
            )}
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!canSubmit}
              className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C766] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E0E10] ${
                isSubmitting
                  ? 'cursor-wait bg-[#1F1F23] text-white'
                  : !canSubmit
                    ? 'cursor-not-allowed bg-[#27272A] text-[#71717A]'
                    : 'bg-[#E8C766] text-black hover:bg-[#D4AF37]'
              }`}
            >
              {isSubmitting ? (
                <>
                  <span
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-[#E8C766]"
                    aria-hidden="true"
                  />
                  {requireGoogleLogin ? 'Opening Google...' : 'Submitting...'}
                </>
              ) : requireGoogleLogin ? (
                <>
                  <i className="fa-brands fa-google" aria-hidden="true" />
                  Log in with Google &amp; Submit
                </>
              ) : (
                'I Paid, Submit for Verification'
              )}
            </button>
            <p className="mt-2 text-center text-[10px] text-zinc-500">
              {needsDelivery && !isDeliveryValid
                ? 'Complete the required delivery details and reference number to submit.'
                : 'Manual verification via Admin Console · No automatic charges'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
