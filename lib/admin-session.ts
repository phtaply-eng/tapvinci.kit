export const ADMIN_COOKIE_NAME = 'tapvinci_admin_session'
export const ADMIN_SESSION_MAX_AGE_MS = 60 * 60 * 8 * 1000 // Must match /api/admin/login (8 hours).

function toHex(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0')
  }
  return out
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

/**
 * Verify the HMAC-SHA256 `tapvinci_admin_session` cookie signed by
 * `/api/admin/login` using `process.env.ADMIN_PASSWORD`.
 * Uses Web Crypto so it works identically in Edge Middleware and Node.js.
 */
export async function verifyAdminSessionToken(
  rawToken: string | null | undefined
): Promise<boolean> {
  const secret = process.env.ADMIN_PASSWORD
  if (!secret || !rawToken) return false

  const parts = rawToken.split('.')
  if (parts.length !== 3) return false
  const [issuedAt, nonce, signatureHex] = parts
  if (!issuedAt || !nonce || !signatureHex) return false

  const age = Date.now() - Number(issuedAt)
  if (!Number.isFinite(age) || age < 0 || age > ADMIN_SESSION_MAX_AGE_MS) {
    return false
  }

  try {
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const digest = await crypto.subtle.sign(
      'HMAC',
      key,
      encoder.encode(`${issuedAt}.${nonce}`)
    )
    const expectedHex = toHex(new Uint8Array(digest))
    return constantTimeHexEqual(signatureHex.toLowerCase(), expectedHex)
  } catch {
    return false
  }
}
