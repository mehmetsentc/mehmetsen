/** GET brands (brands:view) · POST create / PATCH {id,…} update (brands:manage). */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { listBrands, upsertBrand } from '@/lib/social/workspace/store'
import { accountWorkspaceById } from '@/lib/social/workspace/complianceScope'
import { db, readBody, storeResult, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const accountWs = async (id: string) => {
  const ws = await accountWorkspaceById(id)
  return ws === 'gone' ? null : ws
}

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'brands:view', { mutation: false })
  if ('response' in g) return g.response
  return wsJson({ brands: await listBrands(db(), g.access.workspace.id) })
}

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'brands:manage', { mutation: true })
  if ('response' in g) return g.response
  return storeResult(await upsertBrand(db(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, raw: await readBody(request) }, accountWs))
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'brands:manage', { mutation: true })
  if ('response' in g) return g.response
  const body = await readBody(request)
  if (typeof body.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(body.id)) return wsJson({ error: 'Marka bulunamadı', code: 'not_found' }, 404)
  return storeResult(await upsertBrand(db(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, brandId: body.id, raw: body }, accountWs))
}
