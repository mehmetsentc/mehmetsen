/**
 * GET /api/admin/social/reels/api-voices → API Merkezi'ne bağlı sağlayıcıların sesleri, kalan kotaları ve
 * haber videosunda kullanılabilirliği. Anahtar, hesap kimliği veya adres dönmez; sağlayıcıya çağrı yapılmaz.
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { listApiVoices } from '@/lib/reels/apiVoices'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  try {
    return json(await listApiVoices())
  } catch (err) {
    console.error('[reels] API Merkezi sesleri okunamadı:', err instanceof Error ? err.name : 'hata')
    return json({ error: 'API Merkezi sesleri okunamadı' }, 503)
  }
}
