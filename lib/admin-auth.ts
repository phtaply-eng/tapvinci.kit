/**
 * Shared Edge-safe admin & profile ownership resolver.
 *
 * Strictly checks `profiles.is_admin === true` AND
 * (`profiles.id === user.id` OR `profiles.owner_id === user.id`).
 * Never matches by `profiles.email` (which is a public contact email).
 */

export type AuthUserLike = {
  id?: string | null
}

export type ResolvedAdminProfile = {
  isAdmin: boolean
  username: string | null
}

type ProfileAdminRow = {
  id?: string | null
  owner_id?: string | null
  username?: string | null
  is_admin?: boolean | null
}

type SupabaseLike = {
  from: (table: string) => any
}

export async function resolveAdminProfile(
  supabase: SupabaseLike,
  user: AuthUserLike | null | undefined
): Promise<ResolvedAdminProfile> {
  const userId = typeof user?.id === 'string' ? user.id.trim() : ''
  if (!userId) {
    return { isAdmin: false, username: null }
  }

  try {
    const { data: rows } = await supabase
      .from('profiles')
      .select('id, owner_id, username, is_admin')
      .or(`id.eq.${userId},owner_id.eq.${userId}`)

    const list = (rows || []) as ProfileAdminRow[]
    const adminRow = list.find(
      (row) =>
        row?.is_admin === true &&
        (String(row.id || '').trim() === userId || String(row.owner_id || '').trim() === userId)
    )

    const isAdmin = Boolean(adminRow)
    const rawUsername = adminRow?.username ?? list[0]?.username ?? null
    const username =
      typeof rawUsername === 'string' && rawUsername.trim() ? rawUsername.trim() : null

    return { isAdmin, username }
  } catch {
    return { isAdmin: false, username: null }
  }
}
