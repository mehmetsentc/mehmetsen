/**
 * MEDYA MERKEZİ — GET  /api/admin/video/folders — proje klasörleri + proje→klasör eşlemesi
 *                 POST /api/admin/video/folders — tek işlem: create | update | delete | move
 * Yalnız merkez sosyal hesap yöneticileri; değişiklikler same-origin.
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { applyFolderChange, getFolderState } from '@/lib/media/projectFolderStore'
import { parseFolderOp } from '@/lib/media/projectFolders'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  return json({ state: await getFolderState() })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const op = parseFolderOp(await readJsonBody(request))
  if (!op.ok) return json({ error: op.message, code: 'invalid' }, 400)
  const r = await applyFolderChange(auth.ctx.uid, op.value, Date.now())
  if (!r.ok) return json({ error: r.message, code: 'rejected' }, 409)
  return json({ state: r.value })
}
