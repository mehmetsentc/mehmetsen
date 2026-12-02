/**
 * GET  /api/admin/social/reels/music — müzik deposu (kategori atamalarıyla)
 * POST /api/admin/social/reels/music — { url, name, startMs, volume, categories } yüklenen dosyayı depoya ekler
 * Merkez sosyal hesap yöneticileri; değişiklikler aynı kaynaktan.
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { addTrack, listTracks } from '@/lib/reels/musicLibrary'
import { MUSIC_CATEGORY_IDS, MUSIC_CATEGORY_LABEL } from '@/lib/reels/musicModel'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const tracks = await listTracks(true)
  return json({ tracks, categories: MUSIC_CATEGORY_IDS.map((id) => ({ id, label: MUSIC_CATEGORY_LABEL[id] })) })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const r = await addTrack(auth.ctx.uid, await readJsonBody(request))
  if (!r.ok) return json({ error: r.message, code: 'music' }, r.status)
  return json({ track: r.track }, 201)
}
