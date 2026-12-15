/**
 * POST { provider } ya da { reconnectAccountId } — resmî platform girişini başlatır.
 * Sahiplik daima doğrulanmış çalışma alanıdır; istemcinin gönderdiği sahiplik okunmaz.
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { readBody, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'
import { applyCookies, json } from '@/lib/social/accounts/connect/routeHelpers'
import { connectGate, requireWorkspaceAccount, workspaceActor } from '@/lib/social/studio/guard'
import { providerAdapter } from '@/lib/social/providers/adapters'
import { isProviderId, type ProviderId } from '@/lib/social/providers/registry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'accounts:connect', { mutation: true })
  if ('response' in g) return g.response
  const closed = connectGate(g.access)
  if (closed) return closed
  const body = await readBody(request)
  let provider: ProviderId
  let reconnectAccountId: string | null = null
  if (typeof body.reconnectAccountId === 'string') {
    const a = await requireWorkspaceAccount(request, workspaceId, body.reconnectAccountId, 'accounts:connect', { mutation: true })
    if ('response' in a) return a.response
    reconnectAccountId = a.account.id
    provider = a.account.platform
  } else {
    if (!isProviderId(body.provider)) return wsJson({ error: 'Platform geçersiz', code: 'invalid_platform' }, 400)
    provider = body.provider
  }
  const closedPlatform = connectGate(g.access, provider)
  if (closedPlatform) return closedPlatform
  const adapter = providerAdapter(provider)
  if (!adapter) return wsJson({ error: 'Bu platform henüz bağlanamıyor', code: 'provider_not_available' }, 409)
  const actor = await workspaceActor(g.access)
  if (!actor) return wsJson({ error: 'Çalışma alanı bulunamadı', code: 'not_found' }, 404)
  const r = await adapter.start({ actor, workspaceId: g.access.workspace.id, reconnectAccountId })
  // Eksik ortam değişkeni adları müşteriye gösterilmez.
  if (!r.ok) return wsJson({ error: r.code === 'not_configured' ? 'Bu platform şu anda bağlanamıyor' : 'Bağlantı başlatılamadı', code: r.code }, r.status)
  return applyCookies(json({ authorizeUrl: r.authorizeUrl }), [r.cookie])
}
