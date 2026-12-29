/** KURGU — POST /api/admin/video/projects/{id}/draw { prompt, style } : ücretsiz görsel çizer ve projeye ekler. */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { DrawError } from '@/lib/draw/freeDraw'
import { drawForProject } from '@/lib/draw/projectDraw'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 600) : ''
  if (prompt.length < 3) return json({ error: 'Ne çizileceğini yazın.', code: 'INVALID' }, 400)
  try {
    const r = await drawForProject(auth.ctx.uid, (await params).id, prompt, body.style === 'cizim' ? 'cizim' : 'foto')
    return r.ok ? json({ project: r.value.project, added: r.value.added }) : json({ error: r.message, code: r.code }, r.status)
  } catch (e) {
    if (e instanceof DrawError) return json({ error: e.message, code: e.code }, e.code === 'QUOTA' ? 429 : e.code === 'OFF' ? 409 : 502)
    throw e
  }
}
