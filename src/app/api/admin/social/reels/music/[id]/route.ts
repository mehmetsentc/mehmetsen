/**
 * POST   /api/admin/social/reels/music/{id} — { name?, volume?, categories?, active? }
 * DELETE /api/admin/social/reels/music/{id} — müziği depodan siler
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { removeTrack, updateTrack } from '@/lib/reels/musicLibrary'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const t = await updateTrack(auth.ctx.uid, (await params).id, await readJsonBody(request))
  return t ? json({ track: t }) : json({ error: 'Müzik bulunamadı', code: 'not_found' }, 404)
}

export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  return (await removeTrack(auth.ctx.uid, (await params).id)) ? json({ ok: true }) : json({ error: 'Müzik bulunamadı', code: 'not_found' }, 404)
}
