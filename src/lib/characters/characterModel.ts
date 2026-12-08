/**
 * KARAKTER STÜDYOSU — metinden karakter: ad + tarif + çizim tarzı + rol + ses.
 * Taslak → aday görseller (AI) → birini seç → onayla. Onaylı karakterler hikâye / video / haber
 * sunucusu olarak kullanılır; her çizimde karakterin onaylı görseli referans verilir (tutarlılık).
 */
export const CHARACTER_STYLES = ['3d-animasyon', 'cizgi-2d', 'anime', 'kil', 'karikatur', 'gercekci'] as const
export type CharacterStyle = (typeof CHARACTER_STYLES)[number]
export const CHARACTER_STYLE_INFO: Record<CharacterStyle, { label: string; prompt: string }> = {
  '3d-animasyon': { label: '3D animasyon (sinema filmi tarzı)', prompt: 'high-quality 3D animated feature-film character render, soft cinematic lighting, expressive face, stylised proportions' },
  'cizgi-2d': { label: '2D çizgi film', prompt: 'clean 2D cartoon character, bold outlines, flat colours, TV animation style' },
  anime: { label: 'Anime', prompt: 'anime style character, cel shading, clean line art' },
  kil: { label: 'Kil / stop-motion', prompt: 'claymation stop-motion character, plasticine texture, handmade look' },
  karikatur: { label: 'Karikatür', prompt: 'humorous caricature illustration, exaggerated features, ink and watercolour' },
  gercekci: { label: 'Gerçekçi', prompt: 'photorealistic, lifelike rendering with natural studio lighting (keep the exact species/creature described — it need not be a human)' },
}

export const CHARACTER_ROLES = ['hikaye', 'sunucu', 'vlog', 'genclik', 'maskot'] as const
export type CharacterRole = (typeof CHARACTER_ROLES)[number]
export const CHARACTER_ROLE_LABEL: Record<CharacterRole, string> = { hikaye: 'Hikâye karakteri', sunucu: 'Haber sunucusu', vlog: 'Vlog · içerik üretici', genclik: 'Gençlik · müzik', maskot: 'Kanal maskotu' }

export type CharacterStatus = 'taslak' | 'onayli' | 'arsiv'
export type CharacterImage = { path: string; url: string }

export interface VideoCharacter {
  id: string
  name: string
  /** Kullanıcının metni: görünüş, kıyafet, aksesuar, yaş, tür (insan / hayvan / böcek …) */
  description: string
  /** Kişilik ve konuşma tarzı (senaryo yazarken kullanılır) */
  personality: string
  style: CharacterStyle
  role: CharacterRole
  voice: { name: string | null; rate: number | null }
  /** Seçilen (onaylanan) karakter görseli — her sahne çiziminde referans */
  image: CharacterImage | null
  /** Onayda üretilir: zemini ayıklanmış PNG (sahnelere yerleştirilir) */
  cutout: CharacterImage | null
  candidates: CharacterImage[]
  status: CharacterStatus
  createdBy: string
  createdAt: number
  updatedAt: number
  approvedBy: string | null
  approvedAt: number | null
}

export const CHARACTER_LIMITS = { name: 40, description: 800, personality: 400, candidates: 6 }
export const isCharacterId = (v: unknown): v is string => typeof v === 'string' && /^ch[a-f0-9]{16}$/.test(v)
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v)

/** Karakter kartı çizimi: tek karakter, tam boy, düz zemin, yazısız — referans olarak kullanılacak. */
export function characterSheetPrompt(c: Pick<VideoCharacter, 'name' | 'description' | 'style' | 'role'>, englishDescription?: string): string {
  const desc = (englishDescription || c.description).trim()
  const pose =
    c.role === 'sunucu'
      ? 'waist-up, facing the camera like a TV news presenter (the described creature itself presents; never replace it with a human), friendly expression'
      : c.role === 'vlog'
        ? 'chest-up, looking straight into the camera like a casual vlogger talking to followers, relaxed friendly expression, natural daylight'
        : c.role === 'genclik'
          ? 'waist-up, facing the camera, energetic and trendy youth / music presenter look, confident smile, vivid colours'
          : 'full body, standing, three-quarter view, neutral pose, whole character visible head to toe'
  return [
    // Konu en başta: FLUX ilk sözcüklere en çok ağırlık verir. Ad bilerek verilmez (köşeye yazı basıyordu).
    `${desc}.`,
    'Single clean illustration of ONE original character exactly as described above — same species, body, clothes and accessories; if it is an animal or insect, draw that animal or insect (anthropomorphic is fine), not a person.',
    `${pose}. Plain light-grey seamless background, no other characters. Absolutely no text, letters, captions, name tags, labels, logos, watermarks or real brands anywhere in the image.`,
    `Style: ${CHARACTER_STYLE_INFO[c.style].prompt}.`,
    'Clear silhouette, distinctive colours and accessories (this image is reused as the reference for the same character).',
  ].join(' ')
}

/** Senaryo yazarına verilen karakter listesi. */
export function charactersForPrompt(list: Array<Pick<VideoCharacter, 'name' | 'description' | 'personality' | 'role'>>): string {
  return list.map((c) => `- ${c.name} (${CHARACTER_ROLE_LABEL[c.role]}): görünüş: ${c.description}${c.personality ? ` · kişilik / konuşma: ${c.personality}` : ''}`).join('\n')
}

/** Tarifte ya da konuşanda geçen karakterler (çizime referans olarak eklenir; en fazla 3). */
export function charactersInScene<T extends Pick<VideoCharacter, 'id' | 'name'>>(list: T[], prompt: string, speakerId: string | null | undefined): T[] {
  const low = prompt.toLocaleLowerCase('tr-TR')
  // tam ad ya da ilk ad (≥ 3 harf) geçiyorsa sahnede say
  const named = (name: string) => {
    const n = name.toLocaleLowerCase('tr-TR')
    const first = n.split(/\s+/)[0] ?? ''
    return low.includes(n) || (first.length >= 3 && new RegExp(`(^|[^\\p{L}])${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(low))
  }
  const out = list.filter((c) => c.id === speakerId || named(c.name))
  return out.slice(0, 3)
}

export type CharacterPatch = Partial<Pick<VideoCharacter, 'name' | 'description' | 'personality' | 'style' | 'role' | 'voice'>>

export function parseCharacterPatch(raw: unknown): { ok: true; value: CharacterPatch } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Geçersiz istek' }
  const r = raw as Record<string, unknown>
  const v: CharacterPatch = {}
  if ('name' in r) {
    v.name = clean(r.name, CHARACTER_LIMITS.name)
    if (!v.name) return { ok: false, error: 'Karakter adı gerekli' }
  }
  if ('description' in r) {
    v.description = clean(r.description, CHARACTER_LIMITS.description)
    if (v.description.length < 10) return { ok: false, error: 'Karakteri biraz daha ayrıntılı tarif edin (en az 10 harf)' }
  }
  if ('personality' in r) v.personality = clean(r.personality, CHARACTER_LIMITS.personality)
  if ('style' in r) {
    if (!isOneOf(CHARACTER_STYLES, r.style)) return { ok: false, error: 'Çizim tarzı geçersiz' }
    v.style = r.style
  }
  if ('role' in r) {
    if (!isOneOf(CHARACTER_ROLES, r.role)) return { ok: false, error: 'Rol geçersiz' }
    v.role = r.role
  }
  if ('voice' in r) {
    const vo = (r.voice && typeof r.voice === 'object' ? r.voice : {}) as Record<string, unknown>
    const name = typeof vo.name === 'string' && /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9-]{2,60}$/.test(vo.name) ? vo.name : null
    const rate = typeof vo.rate === 'number' && Number.isFinite(vo.rate) ? Math.min(1.4, Math.max(0.7, vo.rate)) : null
    v.voice = { name, rate }
  }
  return { ok: true, value: v }
}

export function newCharacter(id: string, by: string, now: number, p: CharacterPatch): VideoCharacter {
  return {
    id,
    name: p.name ?? 'Yeni karakter',
    description: p.description ?? '',
    personality: p.personality ?? '',
    style: p.style ?? '3d-animasyon',
    role: p.role ?? 'hikaye',
    voice: p.voice ?? { name: null, rate: null },
    image: null,
    cutout: null,
    candidates: [],
    status: 'taslak',
    createdBy: by,
    createdAt: now,
    updatedAt: now,
    approvedBy: null,
    approvedAt: null,
  }
}

/** Sahne tarifinden yalnız ortam: «Characters: …» eki ve karakter adları (tam ad, ilk ad) atılır. */
export function backgroundPrompt(prompt: string, names: string[]): string {
  let t = prompt.replace(/\s*\.?\s*characters?\s*:.*$/i, '')
  for (const n of names) {
    const parts = [n, n.split(/\s+/)[0] ?? ''].filter((x) => x.length >= 3)
    for (const x of parts) t = t.replace(new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu'), 'the place')
  }
  return t.replace(/\s{2,}/g, ' ').trim().slice(0, 600) || 'an empty scene'
}
