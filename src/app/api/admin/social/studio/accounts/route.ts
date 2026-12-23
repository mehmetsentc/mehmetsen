/**
 * GET /api/admin/social/studio/accounts — Social Studio «Hesaplarım».
 *
 * Accounts the signed-in user may see (same server rule as /api/social/accounts), each with:
 *  - capability matrix (granted / missing / unknown / unsupported — never guessed)
 *  - workload counts (unread messages, conversations and comments awaiting reply, scheduled)
 *    ONLY for central social managers; everyone else gets `workload: null` (shown as «—», never 0)
 *  - a cached profile picture when one was already read (`avatarUrl` undefined = not read yet)
 * Customer-workspace accounts (incl. the Meta reviewer workspace) are never listed here.
 * No platform call is made by this route; counts come from three bounded, cached queries.
 */
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json } from '@/lib/social/accounts/connect/routeHelpers'
import { accountsForActor } from '@/lib/social/actorSocial'
import { studioCapabilities, studioVideoFormats, studioPublishBlocker } from '@/lib/social/accounts/studioCapabilities'
import { isCustomerWorkspaceOwnership } from '@/lib/social/workspace/platformBoundary'
import { cachedAvatar } from '@/lib/social/studio/platformReads'
import { workloadByAccount } from '@/lib/social/studio/library'
import { errorLogFields, socialLog } from '@/lib/social/safeLog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  const now = Date.now()
  const rows = (await accountsForActor(auth.actor)).filter((a) => !isCustomerWorkspaceOwnership(a.ownership))
  let workload: Awaited<ReturnType<typeof workloadByAccount>> | null = null
  if (auth.actor.central) {
    workload = await workloadByAccount(now).catch((err) => {
      socialLog('error', 'cron', 'studio_workload_error', errorLogFields(err))
      return null
    })
  }
  const empty = { unreadMessages: 0, awaitingMessages: 0, awaitingComments: 0, scheduled: 0 }
  return json({
    generatedAt: now,
    central: auth.actor.central,
    workloadAt: workload?.at ?? null,
    accounts: rows.map((a) => ({
      id: a.id,
      platform: a.platform,
      displayName: a.displayName,
      username: a.username,
      ownerKind: a.ownerKind,
      ownership: { citySlug: a.ownership.citySlug, publisherId: a.ownership.publisherId, central: a.ownership.central === true },
      connectionMethod: a.connectionMethod,
      status: a.status,
      statusReason: a.statusReason,
      platformAccountType: a.platformAccountType,
      tokenExpiresAt: a.tokenExpiresAt,
      tokenWarning: a.health.tokenWarning,
      // Yönetim paneli: hesabın alabildiği HER biçim sınanır (yalnız video yayımlayan hesaplar dahil).
      publishBlocker: studioPublishBlocker(a, now),
      permissionsVerifiedAt: a.permissionsVerifiedAt,
      connectionCheckedAt: a.connectionCheckedAt,
      tokenRefreshedAt: a.tokenRefreshedAt,
      canManage: a.canManage,
      canPublish: a.canPublish,
      formats: a.formats,
      // Reels / video hikâye: gönderi-hikâye listesinden ayrı tutulur; kaynak capabilities.ts (supportsReel)
      videoFormats: studioVideoFormats(a),
      scope: a.publishScope ? { geo: a.publishScope.geo, allCategories: a.publishScope.allCategories, categoryIds: a.publishScope.categoryIds } : null,
      capabilities: studioCapabilities(a).map((c) => ({ key: c.key, state: c.state, missing: c.missing })),
      avatarUrl: cachedAvatar(a.id, now),
      workload: workload ? workload.byAccount[a.id] ?? empty : null,
    })),
  })
}
