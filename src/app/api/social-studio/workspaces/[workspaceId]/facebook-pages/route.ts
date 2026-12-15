/**
 * Facebook girişinden sonra sayfa seçimi. Oturum kaydı: aynı kullanıcı + HttpOnly
 * çerez + AYNI çalışma alanı + süre + tek kullanım. Sayfa anahtarı tarayıcıya gelmez.
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { readBody, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'
import { applyCookies, json } from '@/lib/social/accounts/connect/routeHelpers'
import { clearCookie } from '@/lib/social/accounts/connect/flows'
import { SELECT_COOKIE_DEV, SELECT_COOKIE_SECURE } from '@/lib/social/accounts/connect/connectSessions'
import { connectGate, workspaceActor } from '@/lib/social/studio/guard'
import { providerAdapter } from '@/lib/social/providers/adapters'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const gone = () => wsJson({ error: 'Seçim oturumu geçersiz ya da süresi doldu. Bağlantıyı yeniden başlatın.', code: 'session_invalid' }, 410)

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'accounts:connect', { mutation: false })
  if ('response' in g) return g.response
  const actor = await workspaceActor(g.access)
  if (!actor) return gone()
  const sp = new URL(request.url).searchParams
  const r = await providerAdapter('facebook')!.selection!.list({
    actor,
    workspaceId: g.access.workspace.id,
    sessionId: sp.get('session'),
    cookieHeader: request.headers.get('cookie'),
    offset: Number(sp.get('offset') ?? 0),
  })
  return r.ok ? wsJson({ pages: r.pages, total: r.total, nextOffset: r.nextOffset, expiresAt: r.expiresAt }) : gone()
}

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'accounts:connect', { mutation: true })
  if ('response' in g) return g.response
  const closed = connectGate(g.access)
  if (closed) return closed
  const actor = await workspaceActor(g.access)
  if (!actor) return gone()
  const body = await readBody(request)
  const r = await providerAdapter('facebook')!.selection!.select({
    actor,
    workspaceId: g.access.workspace.id,
    sessionId: body.session,
    pageId: body.pageId,
    cookieHeader: request.headers.get('cookie'),
  })
  if (r.ok) return applyCookies(json({ ok: true, accountId: r.accountId }), [clearCookie(SELECT_COOKIE_SECURE), clearCookie(SELECT_COOKIE_DEV)])
  if (r.status === 410) return gone()
  const text: Record<string, string> = {
    owned_elsewhere: 'Bu sayfa başka bir sahibe bağlı; taşınmadı.',
    forbidden: 'Bu çalışma alanına hesap bağlama yetkiniz yok.',
    page_not_eligible: 'Bu sayfada içerik oluşturma yetkiniz yok.',
    account_not_allowlisted: 'Bu sayfa inceleme için izinli test hesapları arasında değil; bağlanmadı.',
    page_not_in_session: 'Sayfa bu girişte listelenmedi.',
  }
  return wsJson({ error: text[r.code] ?? 'Sayfa bağlanamadı', code: r.code }, r.status)
}
