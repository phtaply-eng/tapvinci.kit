import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { PAYMENT_QR_CONFIG, type PaymentQrEntry, type TapVinciPaymentMethod } from '@/lib/payment-qr-config'

export const dynamic = 'force-dynamic'

function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed || null
}

export async function GET() {
  const result: Record<TapVinciPaymentMethod, PaymentQrEntry> = {
    gcash: { ...PAYMENT_QR_CONFIG.gcash },
    maya: { ...PAYMENT_QR_CONFIG.maya },
  }

  try {
    const supabase = createClient()
    const { data } = await supabase
      .from('profiles')
      .select('gcash_qr_url, gcash_name, gcash_number, maya_qr_url, maya_name, maya_number')
      .eq('username', 'tapvinci')
      .maybeSingle()

    if (data) {
      const gcashQr = cleanText((data as Record<string, unknown>).gcash_qr_url)
      const gcashName = cleanText((data as Record<string, unknown>).gcash_name)
      const gcashNumber = cleanText((data as Record<string, unknown>).gcash_number)

      const mayaQr = cleanText((data as Record<string, unknown>).maya_qr_url)
      const mayaName = cleanText((data as Record<string, unknown>).maya_name)
      const mayaNumber = cleanText((data as Record<string, unknown>).maya_number)

      if (gcashQr) result.gcash.qrSrc = gcashQr
      if (gcashName) result.gcash.accountName = gcashName
      if (gcashNumber) result.gcash.accountNumber = gcashNumber

      if (mayaQr) result.maya.qrSrc = mayaQr
      if (mayaName) result.maya.accountName = mayaName
      if (mayaNumber) result.maya.accountNumber = mayaNumber
    }
  } catch (error) {
    console.error('[GET /api/payment-config] failed:', error)
  }

  return NextResponse.json(result, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  })
}
