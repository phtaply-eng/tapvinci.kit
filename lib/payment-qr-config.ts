/**
 * TapVinci GCash & Maya QR configuration (1-file swap).
 *
 * To add your real GCash / Maya QR images later:
 *   1. Put your QR image files inside `public/gallery/` (or `public/`).
 *      For example: `public/gallery/gcash-qr.jpg` and `public/gallery/maya-qr.jpg`.
 *   2. Replace `qrSrc: null` below with the path string, e.g. `qrSrc: '/gallery/gcash-qr.jpg'`.
 *
 * When `qrSrc` is `null`, the Payment Modal displays a clean placeholder box
 * ("GCash QR here" / "Maya QR here").
 */

export type TapVinciPaymentMethod = 'gcash' | 'maya'

export type PaymentQrEntry = {
  label: string
  qrSrc: string | null
  accountName: string | null
  accountNumber: string | null
  placeholderText: string
  accountHint: string
}

export const PAYMENT_QR_CONFIG: Record<TapVinciPaymentMethod, PaymentQrEntry> = {
  gcash: {
    label: 'GCash',
    qrSrc: null,
    accountName: null,
    accountNumber: null,
    placeholderText: 'GCash QR here',
    accountHint: 'Scan with your GCash app to pay TapVinci.',
  },
  maya: {
    label: 'Maya',
    qrSrc: null,
    accountName: null,
    accountNumber: null,
    placeholderText: 'Maya QR here',
    accountHint: 'Scan with your Maya app to pay TapVinci.',
  },
}
