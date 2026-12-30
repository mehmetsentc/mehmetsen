/**
 * AI STÜDYO — büyük dosya yükleme (en çok 50 MB), parça parça.
 *   PUT  /api/admin/ai-studio/upload-part?u=<16 hex>&i=<sıra>   gövde: ham parça (≤ 3 MB)
 *   POST /api/admin/ai-studio/upload-part { u, parts, purpose: 'voice' | 'media' | 'record' }
 *        → parçalar depolamada birleştirilir, tür dosya başından denetlenir → { path, url, kind, bytes }
 * voice: ses klonlama örneği (ai-studio/voices/…). media: video ya da görsel (ai-studio/uploads/…).
 * Depolama kovası tarayıcıdan doğrudan yazmaya kapalı (CORS) olduğu için parçalar sunucu üzerinden geçer.
 */
import { randomBytes } from 'node:crypto'
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { getAdminStorage } from '@/lib/firebase/admin'
import { readUrl } from '@/lib/aiStudio/store'
import { UPLOAD_LIMITS } from '@/lib/aiStudio/model'
import { acceptFor, isUploadId, maxParts, sniffMedia, type UploadPurpose } from '@/lib/aiStudio/upload'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const bucket = () => getAdminStorage().bucket()
const tmpDir = (u: string) => `ai-studio/tmp/${u}/`

export async function PUT(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const q = new URL(request.url).searchParams
  const u = q.get('u')
  const i = Number(q.get('i'))
  if (!isUploadId(u) || !Number.isInteger(i) || i < 0 || i >= maxParts()) return json({ error: 'Geçersiz parça', code: 'invalid' }, 400)
  const buf = Buffer.from(await request.arrayBuffer())
  if (!buf.length || buf.length > UPLOAD_LIMITS.partBytes + 1024) return json({ error: 'Parça boyutu geçersiz', code: 'invalid' }, 400)
  await bucket().file(`${tmpDir(u)}${String(i).padStart(3, '0')}`).save(buf, { resumable: false, contentType: 'application/octet-stream' })
  return json({ ok: true })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const u = body.u
  const parts = Number(body.parts)
  const purpose: UploadPurpose = body.purpose === 'voice' || body.purpose === 'record' ? body.purpose : 'media'
  if (!isUploadId(u) || !Number.isInteger(parts) || parts < 1 || parts > maxParts()) return json({ error: 'Geçersiz yükleme', code: 'invalid' }, 400)
  const b = bucket()
  const cleanup = () => b.deleteFiles({ prefix: tmpDir(u) }).catch(() => undefined)
  const [files] = await b.getFiles({ prefix: tmpDir(u) })
  const names = Array.from({ length: parts }, (_, i) => `${tmpDir(u)}${String(i).padStart(3, '0')}`)
  const have = new Set(files.map((f) => f.name))
  if (names.some((n) => !have.has(n))) {
    await cleanup()
    return json({ error: 'Parçalar eksik geldi; yeniden yükleyin', code: 'invalid' }, 400)
  }
  const all = b.file(`${tmpDir(u)}all`)
  await b.combine(names.map((n) => b.file(n)), all)
  const [meta] = await all.getMetadata()
  const bytes = Number(meta.size) || 0
  if (bytes > UPLOAD_LIMITS.maxBytes) {
    await cleanup()
    return json({ error: 'Dosya 50 MB’dan büyük olamaz', code: 'too_large' }, 413)
  }
  if (purpose === 'voice' && bytes < 8_000) {
    await cleanup()
    return json({ error: 'Kayıt çok kısa', code: 'invalid' }, 400)
  }
  const [head] = await all.download({ start: 0, end: 63 })
  const kind = acceptFor(purpose, sniffMedia(head))
  if (!kind) {
    await cleanup()
    return json({ error: purpose === 'voice' ? 'Yalnız WAV, MP3, OGG, WEBM ya da M4A' : purpose === 'record' ? 'Yalnız MP4, MOV, WEBM video ya da MP3, M4A, WAV, OGG ses' : 'Yalnız MP4, MOV, WEBM video ya da PNG, JPEG, WEBP görsel', code: 'invalid' }, 400)
  }
  const path = `ai-studio/${purpose === 'voice' ? 'voices' : 'uploads'}/${Date.now()}-${randomBytes(4).toString('hex')}.${kind.ext}`
  await all.move(path)
  await b.file(path).setMetadata({ contentType: kind.type, cacheControl: 'private, max-age=3600' })
  await cleanup()
  return json({ path, url: await readUrl(path, 60), kind: kind.kind, bytes })
}
