/**
 * KARAKTER STÜDYOSU — tek karakter
 *   GET  → karakter
 *   POST { action: 'update', ...alanlar }      → ad / tarif / kişilik / tarz / rol / ses
 *        { action: 'generate', count? }         → yeni aday çizim(ler) (seçili görsel varsa ona benzer)
 *        { action: 'choose', path }             → adaylardan birini karakter görseli yapar
 *        { action: 'approve' }                  → onay: zemini ayıklanmış kesit (sahnelere yerleştirilir) üretilir
 *        { action: 'archive' } / { action: 'restore' }
 *        { action: 'presenter' }                → onaylı karakteri Reels haber sunucusu (persona) olarak ekler
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { isCharacterId, parseCharacterPatch } from '@/lib/characters/characterModel'
import { generateCandidates, getCharacter, loadRef, updateCharacter } from '@/lib/characters/characterStore'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

type Ctx = { params: Promise<{ id: string }> }
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`

export async function GET(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const id = (await params).id
  if (!isCharacterId(id)) return json({ error: 'Karakter bulunamadı' }, 404)
  const c = await getCharacter(id)
  return c ? json({ character: c }) : json({ error: 'Karakter bulunamadı' }, 404)
}

export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const id = (await params).id
  if (!isCharacterId(id)) return json({ error: 'Karakter bulunamadı' }, 404)
  const c = await getCharacter(id)
  if (!c) return json({ error: 'Karakter bulunamadı' }, 404)
  const body = await readJsonBody(request)
  const uid = auth.ctx.uid

  switch (body.action) {
    case 'update': {
      const p = parseCharacterPatch(body)
      if (!p.ok) return json({ error: p.error, code: 'invalid' }, 400)
      // görünüşü değişen onaylı karakter yeniden onay ister (eski görsel referans kalır)
      const looks = (p.value.description !== undefined && p.value.description !== c.description) || (p.value.style !== undefined && p.value.style !== c.style)
      return json({ character: await updateCharacter(id, { ...p.value, ...(looks && c.status === 'onayli' ? { status: 'taslak' as const } : {}) }) })
    }
    case 'generate': {
      const r = await generateCandidates(c, typeof body.count === 'number' ? body.count : 2)
      return json({ character: r.character, errors: r.errors }, r.errors.length && !r.character.candidates.length ? 502 : 200)
    }
    case 'choose': {
      const hit = c.candidates.find((x) => x.path === body.path)
      if (!hit) return json({ error: 'Aday görsel bulunamadı' }, 400)
      return json({ character: await updateCharacter(id, { image: hit, ...(c.status === 'onayli' ? { status: 'taslak' as const } : {}) }) })
    }
    case 'approve': {
      if (!c.image) return json({ error: 'Önce bir karakter görseli seçin' }, 409)
      try {
        const [{ cutoutCharacter }, { getAdminStorage }] = await Promise.all([import('@/lib/characters/characterCompose'), import('@/lib/firebase/admin')])
        const src = await loadRef(c.image.path)
        if (!src) throw new Error('Görsel okunamadı')
        const png = await cutoutCharacter(src.bytes)
        const name = `characters/${c.id}/cutout-${Date.now().toString(36)}.png`
        const f = getAdminStorage().bucket(BUCKET).file(name)
        await f.save(png, { resumable: false, metadata: { contentType: 'image/png', cacheControl: 'public, max-age=31536000' } })
        await f.makePublic()
        const cutout = { path: name, url: `https://storage.googleapis.com/${BUCKET}/${name}` }
        return json({ character: await updateCharacter(id, { cutout, status: 'onayli', approvedBy: uid, approvedAt: Date.now() }) })
      } catch (err) {
        console.warn('[characters] approve failed:', err instanceof Error ? err.message : 'unknown')
        return json({ error: 'Karakter onaylanamadı (görsel işlenemedi)' }, 500)
      }
    }
    case 'archive':
      return json({ character: await updateCharacter(id, { status: 'arsiv' }) })
    case 'restore':
      return json({ character: await updateCharacter(id, { status: c.cutout ? 'onayli' : 'taslak' }) })
    case 'presenter': {
      if (c.status !== 'onayli' || !c.image) return json({ error: 'Önce karakteri onaylayın' }, 409)
      if (!c.voice.name) return json({ error: 'Sunucu için karaktere bir ses seçin' }, 409)
      const [{ getReelVoiceSettings, saveReelVoiceSettings }, { parsePersonas }] = await Promise.all([import('@/lib/reels/voiceSettings'), import('@/lib/reels/personas')])
      const cur = await getReelVoiceSettings()
      const list = parsePersonas(cur.personas)
      const pid = `k${c.id.slice(2, 18)}`
      const persona = {
        id: pid,
        name: c.name.slice(0, 32),
        title: 'Haber sunucusu',
        styles: ['haber'],
        voice: c.voice.name,
        rate: c.voice.rate ?? 1.05,
        writingStyle: c.personality.slice(0, 400),
        geminiStyle: '',
        geminiVoice: 'Kore',
        useGemini: false,
        photoUrl: c.image.url,
        showCard: true,
      }
      const next = [...list.filter((x) => x.id !== pid), persona].slice(0, 12)
      await saveReelVoiceSettings({ personas: next }, uid)
      return json({ ok: true, personaId: pid })
    }
    default:
      return json({ error: 'İşlem geçersiz' }, 400)
  }
}
