import { handleProfileTrackRequest } from '@/lib/tracking-guard'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  return handleProfileTrackRequest(req, 'view')
}
