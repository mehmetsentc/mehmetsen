/** POST — platforma tek salt okunur istekle bağlantı kontrolü (accounts:health). Yayın yapmaz. */
import { wsJson } from '@/lib/social/workspace/routeKit'
import { requireWorkspaceAccount, type AccountCtx } from '@/lib/social/studio/guard'
import { providerAdapter } from '@/lib/social/providers/adapters'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TEXT = {
  ok: 'Bağlantı çalışıyor.',
  token_rejected: 'Platform erişimi reddetti. Hesabı yeniden bağlayın.',
  unavailable: 'Bağlantı şu anda kontrol edilemedi; durum değişmedi.',
} as const

export async function POST(request: Request, { params }: AccountCtx) {
  const { workspaceId, accountId } = await params
  const g = await requireWorkspaceAccount(request, workspaceId, accountId, 'accounts:health', { mutation: true })
  if ('response' in g) return g.response
  const adapter = providerAdapter(g.account.platform)
  if (!adapter) return wsJson({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
  const r = await adapter.check(g.account.id, { by: g.access.uid, now: Date.now() })
  return wsJson({ state: r.state, message: TEXT[r.state] })
}
