/**
 * GET /api/admin/social/reels/voice-source?newsId= — elle yazılan seslendirme metninin karşılaştırılacağı haber metni.
 * Salt okunur; yapay zekâ ve ses çağrısı yapmaz.
 */
import { json } from '@/lib/social/accounts/connect/routeHelpers'
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { newsVoiceSource } from '@/lib/reels/reelService'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  const newsId = new URL(request.url).searchParams.get('newsId') ?? ''
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(newsId)) return json({ error: 'Geçersiz haber' }, 400)
  try {
    const source = await newsVoiceSource(newsId)
    return source ? json({ source }) : json({ error: 'Haber bulunamadı' }, 404)
  } catch (err) {
    console.error('[reels] haber metni okunamadı', newsId, err instanceof Error ? err.message : err)
    return json({ error: 'Haber metni okunamadı' }, 500)
  }
}
