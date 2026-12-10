export const ADMIN_COOKIE_NAME = 'tapvinci_admin_session'
export const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8 // 8 hours
export const ADMIN_SESSION_MAX_AGE_MS = ADMIN_SESSION_MAX_AGE_SECONDS * 1000

const ADMIN_HMAC_DOMAIN = 'tapvinci:admin-session-hmac-key:v1:'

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
 * Derive a dedicated 256-bit HMAC signing key from `ADMIN_PASSWORD` using a
 * domain-separated SHA-256 digest so the raw password is never used directly
 * as the HMAC key. Uses Web Crypto so Edge Middleware and Node.js match.
 */
async function importDerivedAdminHmacKey(adminPassword: string): Promise<CryptoKey> {
  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(`${ADMIN_HMAC_DOMAIN}${adminPassword}`)
  )
  return crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
}

/**
 * Mint a signed `tapvinci_admin_session` cookie token using the derived HMAC key.
 */
export async function createAdminSessionToken(): Promise<string | null> {
  const secret = process.env.ADMIN_PASSWORD
  if (!secret) return null

  const nonceBytes = new Uint8Array(16)
  crypto.getRandomValues(nonceBytes)
  const payload = `${Date.now()}.${toHex(nonceBytes)}`

  const encoder = new TextEncoder()
  const key = await importDerivedAdminHmacKey(secret)
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return `${payload}.${toHex(new Uint8Array(digest))}`
}

/**
 * Verify the HMAC-SHA256 `tapvinci_admin_session` cookie signed by
 * `/api/admin/login`. Uses Web Crypto so it works identically in Edge Middleware and Node.js.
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
    const key = await importDerivedAdminHmacKey(secret)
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
