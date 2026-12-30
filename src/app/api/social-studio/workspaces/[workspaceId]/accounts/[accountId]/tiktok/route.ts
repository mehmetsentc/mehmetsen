/**
 * POST — TikTok hesabının GÜNCEL paylaşım bilgisi (content:draft): ad, gizlilik seçenekleri,
 * kapalı etkileşimler, süre sınırı. TikTok kuralı gereği hesap her seçildiğinde yeniden okunur.
 * Yayın yapmaz; anahtar yanıta girmez. Bayrak kapalıyken platforma istek gitmez.
 */
import { wsJson } from '@/lib/social/workspace/routeKit'
import { requireWorkspaceAccount, type AccountCtx } from '@/lib/social/studio/guard'
import { isTikTokCustomerPublishingEnabled } from '@/lib/social/workspace/flags'
import { reviewerAccountAllowed } from '@/lib/social/workspace/reviewerGate'
import { resolvePublishTarget } from '@/lib/social/accounts/resolvePublishTarget'
import { markTokenRejected } from '@/lib/social/accounts/connectionCheck'
import { queryTikTokCreatorInfo } from '@/lib/social/accounts/connect/tiktokOAuth'
import { tiktokText } from '@/lib/social/tiktokPublish'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: AccountCtx) {
  const { workspaceId, accountId } = await params
  const g = await requireWorkspaceAccount(request, workspaceId, accountId, 'content:draft', { mutation: true })
  if ('response' in g) return g.response
  if (g.account.platform !== 'tiktok') return wsJson({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
  if (!isTikTokCustomerPublishingEnabled()) return wsJson({ error: 'TikTok’a yayın henüz açık değil', code: 'publishing_closed' }, 409)
  if (!reviewerAccountAllowed(g.access.workspace, g.access.reviewer, g.account.id)) return wsJson({ error: 'Bu hesap inceleme izin listesinde değil', code: 'account_not_allowlisted' }, 403)
  const now = Date.now()
  const t = await resolvePublishTarget(g.account.id, { expectedPlatform: 'tiktok', now })
  if (!t.ok) return wsJson({ error: t.message, code: t.code }, 409)
  const ci = await queryTikTokCreatorInfo(t.target.accessToken)
  if (ci.ok) return wsJson({ info: ci.info })
  if (ci.code === 'access_token_invalid') await markTokenRejected(g.account.id, { by: g.access.uid, now, source: 'creator_info:tiktok', code: 401, subcode: null }).catch(() => undefined)
  return wsJson({ error: tiktokText(ci.code, 'TikTok hesap bilgisi şu anda alınamadı'), code: ci.code }, 409)
}
