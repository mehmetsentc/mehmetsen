/**
 * POST /api/admin/social/studio/avatars { ids: string[] } → { avatars: { [id]: url | null } }
 *
 * Profile pictures of accounts the user may see, read from the platform with the account's
 * own token only for the ids the screen is showing (≤ 24 per call, 4 at a time) and cached
 * 12 h on the server. Read-only; POST only because the id list is a body.
 */
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json, readJsonBody } from '@/lib/social/accounts/connect/routeHelpers'
import { accountsForActor } from '@/lib/social/actorSocial'
import { isCustomerWorkspaceOwnership } from '@/lib/social/workspace/platformBoundary'
import { accountAvatars } from '@/lib/social/studio/platformReads'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(request: Request) {
  const auth = await requireActor(request, { mutation: true })
  if ('response' in auth) return auth.response
  const b = await readJsonBody(request)
  const asked = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === 'string').slice(0, 24) : []
  if (!asked.length) return json({ avatars: {} })
  const visible = new Set((await accountsForActor(auth.actor)).filter((a) => !isCustomerWorkspaceOwnership(a.ownership)).map((a) => a.id))
  const ids = asked.filter((id) => visible.has(id))
  return json({ avatars: await accountAvatars(ids, Date.now()) })
}
