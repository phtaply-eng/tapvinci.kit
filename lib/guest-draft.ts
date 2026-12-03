export const GUEST_PROFILE_DRAFT_KEY = 'tapvinci_guest_profile_draft_v1'
export const GUEST_PAYMENT_DRAFT_KEY = 'tapvinci_guest_payment_draft_v1'

export type GuestDeliveryDraft = {
  name: string
  phone: string
  address: string
  courier: string
  note: string
}

export type GuestPaymentDraft = {
  planTier: 'digital' | 'card'
  planAmount: 399 | 799
  paymentMethod: 'gcash' | 'maya'
  paymentReference: string
  delivery: GuestDeliveryDraft | null
  receiptDataUrl: string | null
  receiptFileName: string | null
  receiptFileType: string | null
  savedAt: string
}

export function loadGuestProfileDraft(): Record<string, any> | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(GUEST_PROFILE_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : null
  } catch {
    return null
  }
}

export function saveGuestProfileDraft(profile: Record<string, any>): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(GUEST_PROFILE_DRAFT_KEY, JSON.stringify(profile))
  } catch {}
}

export function loadGuestPaymentDraft(): GuestPaymentDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(GUEST_PAYMENT_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as GuestPaymentDraft) : null
  } catch {
    return null
  }
}

export function saveGuestPaymentDraft(draft: GuestPaymentDraft): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(GUEST_PAYMENT_DRAFT_KEY, JSON.stringify(draft))
    return true
  } catch {
    try {
      const stripped: GuestPaymentDraft = {
        ...draft,
        receiptDataUrl: null,
        receiptFileName: null,
        receiptFileType: null,
      }
      window.localStorage.setItem(GUEST_PAYMENT_DRAFT_KEY, JSON.stringify(stripped))
      return true
    } catch {
      return false
    }
  }
}

export function clearGuestDrafts(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(GUEST_PROFILE_DRAFT_KEY)
    window.localStorage.removeItem(GUEST_PAYMENT_DRAFT_KEY)
  } catch {}
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not read receipt image.'))
    }
    reader.onerror = () => reject(new Error('Could not read receipt image.'))
    reader.readAsDataURL(file)
  })
}

export async function fileToCompressedDataUrl(file: File): Promise<{
  dataUrl: string
  fileName: string
  fileType: string
}> {
  if (file.size <= 900 * 1024) {
    const dataUrl = await readFileAsDataUrl(file)
    return {
      dataUrl,
      fileName: file.name || 'receipt.jpg',
      fileType: file.type || 'image/jpeg',
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Could not decode receipt image.'))
      image.src = objectUrl
    })

    const maxWidth = 1400
    let width = img.naturalWidth || 800
    let height = img.naturalHeight || 800
    if (width > maxWidth) {
      height = Math.round((maxWidth / width) * height)
      width = maxWidth
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      const fallbackUrl = await readFileAsDataUrl(file)
      return {
        dataUrl: fallbackUrl,
        fileName: file.name || 'receipt.jpg',
        fileType: file.type || 'image/jpeg',
      }
    }

    ctx.drawImage(img, 0, 0, width, height)
    const compressedUrl = canvas.toDataURL('image/jpeg', 0.8)
    const baseName = (file.name || 'receipt').replace(/\.[^/.]+$/, '') || 'receipt'
    return {
      dataUrl: compressedUrl,
      fileName: `${baseName}.jpg`,
      fileType: 'image/jpeg',
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function dataUrlToFile(
  dataUrl: string,
  fileName: string,
  fileType: string
): File {
  const parts = dataUrl.split(',')
  const header = parts[0] || ''
  const body = parts[1] || ''
  const mimeMatch = /data:([^;]+);/i.exec(header)
  const mime = mimeMatch?.[1] || fileType || 'image/jpeg'
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new File([bytes], fileName || 'receipt.jpg', { type: mime })
}
