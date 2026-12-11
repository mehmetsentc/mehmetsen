/**
 * KENDİ ŞABLONUN (9 Ara 2026) — stüdyodaki sürükle-bırak oluşturucunun kayıtları
 * GET    → { templates }
 * POST   { id?, name, bg, backdrop, audio, elements } → { template, templates }
 * DELETE ?id=c_… → { templates }
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { deleteCustomTemplate, listCustomTemplates, saveCustomTemplate } from '@/lib/reels/customTemplateStore'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  return json({ templates: await listCustomTemplates() })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const b = await readJsonBody(request)
  try {
    const template = await saveCustomTemplate(b, auth.ctx.uid)
    return json({ template, templates: await listCustomTemplates() })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Kaydedilemedi' }, 400)
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const id = new URL(request.url).searchParams.get('id') ?? ''
  try {
    await deleteCustomTemplate(id)
    return json({ templates: await listCustomTemplates() })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Silinemedi' }, 400)
  }
}
