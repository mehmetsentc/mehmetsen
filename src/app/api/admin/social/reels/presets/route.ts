/**
 * ŞABLON AYARLARI (Aralık 2026)
 * GET    /api/admin/social/reels/presets            → { presets } (hazır + kayıtlı)
 * POST   /api/admin/social/reels/presets { id?, name, base, looks?, voice?, rate?, music?, musicTrackId?, intro?, outro?, personaId? }
 *        → kaydeder (id yoksa yeni özel ayar), { preset, presets }
 * DELETE /api/admin/social/reels/presets?id=…        → özel ayarı siler / hazır tasarımı varsayılana döndürür
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { deleteTemplatePreset, listTemplatePresets, saveTemplatePreset } from '@/lib/reels/templatePresetStore'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  return json({ presets: await listTemplatePresets(true) })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const b = await readJsonBody(request)
  try {
    const preset = await saveTemplatePreset(b, auth.ctx.uid)
    return json({ preset, presets: await listTemplatePresets(true) })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Kaydedilemedi' }, 400)
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const id = new URL(request.url).searchParams.get('id') ?? ''
  try {
    await deleteTemplatePreset(id)
    return json({ presets: await listTemplatePresets(true) })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Silinemedi' }, 400)
  }
}
