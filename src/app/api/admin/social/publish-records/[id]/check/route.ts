/**
 * POST /api/admin/social/publish-records/{recordId}/check  { attemptId }
 *
 * Belirsiz ya da yarıda kalmış TEK video paylaşımını platformdan okuyarak netleştirir (K80).
 * Platforma hiçbir şey göndermez. Merkez yönetici + aynı köken; işlem günlüğüne yazılır.
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { checkVideoRecord } from '@/lib/social/accounts/reconcileVideo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 90

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const { id } = await ctx.params
  const body = await readJsonBody(request)
  const attemptId = typeof body.attemptId === 'string' && /^[0-9a-f-]{1,64}$/i.test(body.attemptId) ? body.attemptId : ''
  if (!attemptId) return json({ error: 'Kayıt denemesi belirtilmeli — listeyi yenileyin', code: 'attempt_required' }, 400)
  const out = await checkVideoRecord({ recordId: String(id ?? ''), attemptId, actorUid: auth.ctx.uid, now: Date.now() })
  if (!out.ok) return json({ error: out.message, code: out.code }, out.status)
  return json({ state: out.state, code: out.code, permalink: out.permalink, message: out.message })
}
