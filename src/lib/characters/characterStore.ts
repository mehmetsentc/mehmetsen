import 'server-only'
/**
 * KARAKTER STÜDYOSU — Firestore `videoCharacters` + Storage `characters/{id}/…`.
 * Aday çizimler Metinden Video'nun aylık çizim bütçesinden düşülür (STORY_IMAGE_BUDGET_USD).
 */
import { randomBytes } from 'node:crypto'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { generateImage, type RefImage } from '@/lib/story/storyAi'
import { characterSheetPrompt, type CharacterPatch, type VideoCharacter, CHARACTER_LIMITS, newCharacter } from './characterModel'

const COL = 'videoCharacters'
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
const publicUrl = (name: string) => `https://storage.googleapis.com/${BUCKET}/${name}`
const col = () => getAdminFirestore().collection(COL)

export async function listCharacters(opts: { status?: 'onayli' | 'taslak' | 'all' } = {}): Promise<VideoCharacter[]> {
  const snap = await col().orderBy('updatedAt', 'desc').limit(200).get()
  const all = snap.docs.map((d) => d.data() as VideoCharacter)
  return opts.status && opts.status !== 'all' ? all.filter((c) => c.status === opts.status) : all.filter((c) => c.status !== 'arsiv')
}

export async function getCharacter(id: string): Promise<VideoCharacter | null> {
  const s = await col().doc(id).get()
  return s.exists ? (s.data() as VideoCharacter) : null
}

export async function getCharacters(ids: string[]): Promise<VideoCharacter[]> {
  const uniq = [...new Set(ids)].slice(0, 8)
  if (!uniq.length) return []
  const db = getAdminFirestore()
  const snaps = await db.getAll(...uniq.map((id) => col().doc(id)))
  return snaps.filter((s) => s.exists).map((s) => s.data() as VideoCharacter)
}

export async function createCharacter(by: string, p: CharacterPatch): Promise<VideoCharacter> {
  const c = newCharacter(`ch${randomBytes(8).toString('hex')}`, by, Date.now(), p)
  await col().doc(c.id).set(c)
  return c
}

export async function updateCharacter(id: string, p: Partial<VideoCharacter>): Promise<VideoCharacter | null> {
  const ref = col().doc(id)
  await ref.set({ ...p, updatedAt: Date.now() }, { merge: true })
  return getCharacter(id)
}

/** Yeni aday çizim(ler); varsa seçili görsel referans verilir (aynı karaktere yakın kalsın diye). */
export async function generateCandidates(c: VideoCharacter, n: number): Promise<{ character: VideoCharacter; errors: string[] }> {
  const bucket = getAdminStorage().bucket(BUCKET)
  const refs: RefImage[] = []
  if (c.image) {
    const b = await loadRef(c.image.path).catch(() => null)
    if (b) refs.push(b)
  }
  const made: VideoCharacter['candidates'] = []
  const errors: string[] = []
  const aspect = c.role === 'sunucu' ? '3:4' : '3:4'
  const { translateForImage } = await import('./freeImage')
  const english = await translateForImage(c.description)
  for (let i = 0; i < Math.max(1, Math.min(3, n)); i++) {
    try {
      const img = await generateImage(characterSheetPrompt(c, english) + (refs.length ? ' Keep the same character as in the reference image; only vary the pose slightly.' : ''), aspect, refs)
      const ext = img.mime.includes('jpeg') ? 'jpg' : img.mime.includes('webp') ? 'webp' : 'png'
      const name = `characters/${c.id}/${Date.now().toString(36)}-${i}.${ext}`
      await bucket.file(name).save(img.bytes, { resumable: false, metadata: { contentType: img.mime, cacheControl: 'public, max-age=31536000' } })
      await bucket.file(name).makePublic()
      made.push({ path: name, url: publicUrl(name) })
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Çizim üretilemedi')
      break
    }
  }
  const candidates = [...made, ...c.candidates].slice(0, CHARACTER_LIMITS.candidates)
  const character = (await updateCharacter(c.id, { candidates })) ?? { ...c, candidates }
  return { character, errors }
}

/**
 * FOTOĞRAFTAN AVATAR: AI Stüdyo'ya yüklenen fotoğraf (ai-studio/uploads/…) karakterin klasörüne
 * kopyalanır, herkese açık yapılır ve karakterin seçili görseli olur. Ücretsiz (çizim yapılmaz);
 * onaylanınca sunucu kartı ve AI Stüdyo konuşan avatarı olarak kullanılabilir.
 */
export async function setCharacterPhoto(c: VideoCharacter, uploadPath: string): Promise<VideoCharacter> {
  if (!/^ai-studio\/uploads\/[A-Za-z0-9._\/-]{4,200}$/.test(uploadPath) || uploadPath.includes('..')) throw new Error('Fotoğraf yolu geçersiz')
  const bucket = getAdminStorage().bucket(BUCKET)
  const src = bucket.file(uploadPath)
  const [exists] = await src.exists()
  if (!exists) throw new Error('Yüklenen fotoğraf bulunamadı')
  const ext = (uploadPath.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z]/g, '') || 'jpg'
  const name = `characters/${c.id}/foto-${Date.now().toString(36)}.${ext}`
  await src.copy(bucket.file(name))
  await bucket.file(name).makePublic()
  const img = { path: name, url: publicUrl(name) }
  return (await updateCharacter(c.id, { image: img, candidates: [img, ...c.candidates].slice(0, CHARACTER_LIMITS.candidates) })) ?? { ...c, image: img }
}

const refCache = new Map<string, RefImage>()
export async function loadRef(path: string): Promise<RefImage | null> {
  const hit = refCache.get(path)
  if (hit) return hit
  const f = getAdminStorage().bucket(BUCKET).file(path)
  const [buf] = await f.download()
  const mime = path.endsWith('.jpg') ? 'image/jpeg' : path.endsWith('.webp') ? 'image/webp' : 'image/png'
  const r = { bytes: buf, mime }
  if (refCache.size > 40) refCache.clear()
  refCache.set(path, r)
  return r
}

/** Hikâye sahnesi için karakter referansları (onaylı + görselli olanlar). */
export async function refsForCharacters(list: VideoCharacter[]): Promise<RefImage[]> {
  const out: RefImage[] = []
  for (const c of list) {
    if (!c.image) continue
    const r = await loadRef(c.image.path).catch(() => null)
    if (r) out.push(r)
  }
  return out
}
