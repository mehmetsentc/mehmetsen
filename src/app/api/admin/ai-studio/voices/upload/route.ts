/**
 * SES KLONLAMA — örnek kayıt yükleme. Gövde: ham ses (wav, mp3, ogg, webm, m4a), en çok 4 MB.
 * Storage kovası tarayıcıdan PUT kabul etmediği için yükleme sunucu üzerinden.
 *   POST /api/admin/ai-studio/voices/upload → { path, url }
 */
import { randomBytes } from 'node:crypto'
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { getAdminStorage } from '@/lib/firebase/admin'
import { readUrl } from '@/lib/aiStudio/store'
import { sniffAudio } from '@/lib/aiStudio/voices'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** Tek istek yolu (eski): Vercel gövde sınırı. Büyük dosyalar /upload-part ile parça parça gelir. */
const MAX = 4 * 1024 * 1024
const TOO_LARGE = 'Bu yol 4 MB’a kadar; büyük kayıt parça parça yüklenir'

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const len = Number(request.headers.get('content-length') || 0)
  if (len > MAX) return json({ error: TOO_LARGE, code: 'too_large' }, 413)
  const buf = Buffer.from(await request.arrayBuffer())
  if (buf.length > MAX) return json({ error: TOO_LARGE, code: 'too_large' }, 413)
  if (buf.length < 8_000) return json({ error: 'Kayıt çok kısa', code: 'invalid' }, 400)
  const kind = sniffAudio(buf)
  if (!kind) return json({ error: 'Yalnız WAV, MP3, OGG, WEBM ya da M4A', code: 'invalid' }, 400)
  const path = `ai-studio/voices/${Date.now()}-${randomBytes(4).toString('hex')}.${kind.ext}`
  await getAdminStorage()
    .bucket()
    .file(path)
    .save(buf, { contentType: kind.type, resumable: false, metadata: { cacheControl: 'private, max-age=3600' } })
  return json({ path, url: await readUrl(path, 60) })
}
