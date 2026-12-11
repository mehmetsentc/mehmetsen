/**
 * ŞABLON TERCİHLERİ (9 Ara 2026) — GET: oturumdaki editörün kategori / il bazında şablon seçim geçmişi.
 * Galeri «Bu haber için» önerisini bununla sıralar (templatePrefs.suggestTemplates).
 */
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json } from '@/lib/social/accounts/connect/routeHelpers'
import { readTemplatePrefs } from '@/lib/reels/templatePrefsStore'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  return json({ prefs: await readTemplatePrefs(auth.actor.uid) })
}
