/**
 * AI STÜDYO — portre yükleme. Gövde: ham görsel (image/png | image/jpeg | image/webp), en çok 4 MB.
 * Storage kovası tarayıcıdan PUT kabul etmediği (CORS yalnız GET) için yükleme sunucu üzerinden.
 *   POST /api/admin/ai-studio/upload → { path, url }
 */
import { randomBytes } from 'node:crypto'
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { getAdminStorage } from '@/lib/firebase/admin'
import { readUrl } from '@/lib/aiStudio/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const MAX = 4 * 1024 * 1024

function sniff(b: Buffer): string | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const len = Number(request.headers.get('content-length') || 0)
  if (len > MAX) return json({ error: 'Görsel 4 MB’dan küçük olmalı', code: 'too_large' }, 413)
  const buf = Buffer.from(await request.arrayBuffer())
  if (buf.length > MAX) return json({ error: 'Görsel 4 MB’dan küçük olmalı', code: 'too_large' }, 413)
  const type = sniff(buf)
  if (!type) return json({ error: 'Yalnız PNG, JPEG ya da WEBP', code: 'invalid' }, 400)
  const path = `ai-studio/uploads/${Date.now()}-${randomBytes(4).toString('hex')}.${TYPES[type]}`
  await getAdminStorage().bucket().file(path).save(buf, { contentType: type, resumable: false, metadata: { cacheControl: 'private, max-age=3600' } })
  return json({ path, url: await readUrl(path, 60) })
}
