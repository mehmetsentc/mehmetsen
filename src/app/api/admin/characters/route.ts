/**
 * KARAKTER STÜDYOSU
 *   GET  /api/admin/characters?status=onayli|taslak|all → karakterler (+ ücretsiz çizim açık mı)
 *   POST /api/admin/characters { name, description, personality?, style, role, voice?, generate? } → taslak karakter
 *        (generate: true → hemen 2 aday çizim)
 * Yalnız sosyal hesap / medya yöneticileri.
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { parseCharacterPatch } from '@/lib/characters/characterModel'
import { createCharacter, generateCandidates, setCharacterPhoto, listCharacters } from '@/lib/characters/characterStore'
import { freeImageReady, imageProvider } from '@/lib/characters/freeImage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const st = new URL(request.url).searchParams.get('status')
  const status = st === 'onayli' || st === 'taslak' || st === 'all' ? st : undefined
  return json({ characters: await listCharacters({ status }), provider: imageProvider(), free: freeImageReady() })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const p = parseCharacterPatch(body)
  if (!p.ok) return json({ error: p.error, code: 'invalid' }, 400)
  if (!p.value.name || !p.value.description) return json({ error: 'Ad ve tarif gerekli', code: 'invalid' }, 400)
  let c = await createCharacter(auth.ctx.uid, p.value)
  let errors: string[] = []
  // FOTOĞRAFTAN AVATAR: yüklenen fotoğraf doğrudan karakterin görseli olur (çizim yok, ücretsiz)
  if (typeof body.photoPath === 'string' && body.photoPath) {
    try {
      c = await setCharacterPhoto(c, body.photoPath)
    } catch (e) {
      errors.push(e instanceof Error ? e.message : 'Fotoğraf eklenemedi')
    }
  } else if (body.generate === true) {
    const r = await generateCandidates(c, 2)
    c = r.character
    errors = r.errors
  }
  return json({ character: c, errors })
}
