/**
 * GET ?platform&status&q&brand&sort&limit&cursor — hesap sayfası (accounts:view).
 * Süzme ve sıralama sunucuda; her istek sınırlı belge okur (accountPages.ts).
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { Collections } from '@/lib/firebase/collections'
import { parseBrand } from '@/lib/social/workspace/store'
import { db, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'
import { listWorkspaceAccountPage, parseAccountPageQuery } from '@/lib/social/studio/accountPages'
import { toStudioAccount } from '@/lib/social/studio/view'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'accounts:view', { mutation: false })
  if ('response' in g) return g.response
  const ws = g.access.workspace.id
  const sp = new URL(request.url).searchParams
  let brandAccountIds: string[] | null = null
  const brandId = sp.get('brand')
  if (brandId) {
    const snap = /^[A-Za-z0-9_-]{1,64}$/.test(brandId) ? await db().collection(Collections.SOCIAL_WORKSPACE_BRANDS).doc(brandId).get() : null
    const brand = snap?.exists ? parseBrand(snap.id, snap.data() as Record<string, unknown>) : null
    if (!brand || brand.workspaceId !== ws) return wsJson({ error: 'Marka bulunamadı', code: 'not_found' }, 404)
    brandAccountIds = brand.accountIds
  }
  const r = await listWorkspaceAccountPage(db(), ws, { ...parseAccountPageQuery(sp), brandAccountIds })
  if (!r.ok) return wsJson({ error: r.code === 'invalid_cursor' ? 'Sayfa bağlantısı geçersiz' : 'Bu sıralama henüz kullanılamıyor', code: r.code }, r.code === 'invalid_cursor' ? 400 : 409)
  const now = Date.now()
  return wsJson({ accounts: r.accounts.map((a) => toStudioAccount(a, now)), nextCursor: r.nextCursor })
}
