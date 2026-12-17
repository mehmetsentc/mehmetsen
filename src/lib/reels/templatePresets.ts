/**
 * ŞABLON AYARLARI (Aralık 2026) — her şablonun kaydedilebilir ayarı (ses, hız, müzik, giriş / kapanış, sunucu).
 *
 *  • Kategori tasarımları: kategorinin tasarımı, kendi sesi ve müziğiyle.
 *  • Şablonun kayıtlı ayarı: herhangi bir şablon seçilip ayarları değiştirilir, «Kaydet» denir
 *    (kimlik `tpl_<şablon>`); o şablon her seçildiğinde (stüdyo, paylaşım onayı) aynı ayarlar gelir.
 *  • Hazır tasarımlar düzenlenebilir (aynı kimlikle kaydedilir), «Varsayılana dön» ile geri alınır.
 *
 * Hazır tasarımlar yalnız Standard / WaveNet sesleri kullanır (yeni ücretli ses yok). Saf modül.
 */
import { lookIdFor, type CategoryLookId } from './categoryLook'
import { isReelIntro, isReelMusic, isReelOutro, type ReelIntro, type ReelMusic, type ReelOutro } from './reelOptions'
import { reelTemplate, resolveTemplateId, type ReelTemplateId } from './reelTemplates'
import { clampRate, isValidVoiceName } from './voiceRules'

export const TEMPLATE_PRESET_COLLECTION = 'reelTemplatePresets'

export type TemplatePreset = {
  id: string
  name: string
  /** hangi şablonun üstüne kurulu */
  base: ReelTemplateId
  /** hangi kategorilerde «kategori tasarımı» olarak önerilir (boş = yalnız şablon ayarı) */
  looks: CategoryLookId[]
  /** kısa açıklama (galeride) */
  note: string
  voice: string | null
  rate: number | null
  music: ReelMusic | null
  /** müzik deposundan sabit parça */
  musicTrackId: string | null
  intro: ReelIntro | null
  outro: ReelOutro | null
  personaId: string | null
  builtin: boolean
  /** hazır tasarım kaydedilip değiştirildi */
  edited: boolean
  updatedAt: number | null
  updatedBy: string | null
}

const P = (p: Omit<TemplatePreset, 'builtin' | 'edited' | 'updatedAt' | 'updatedBy' | 'musicTrackId' | 'personaId'> & Partial<Pick<TemplatePreset, 'musicTrackId' | 'personaId'>>): TemplatePreset => ({
  musicTrackId: null,
  personaId: null,
  ...p,
  builtin: true,
  edited: false,
  updatedAt: null,
  updatedBy: null,
})

/** Hazır kategori tasarımları: her görünümden bir tane, kendi sesiyle. Kimlikler eski kayıtlarla uyumlu kalır. */
export const BUILTIN_PRESETS: TemplatePreset[] = [
  P({ id: 'turizm-kesif', name: 'Gezi & Rota', base: 'd_turizm', looks: ['turizm'], note: 'Petrol mavisi zemin, altta mektup kenarı', voice: 'tr-TR-Wavenet-A', rate: 1, music: 'akustik', intro: 'zoom', outro: 'follow' }),
  P({ id: 'spor-macsonucu', name: 'Futbol', base: 'd_futbol', looks: ['spor'], note: 'Koyu saha zemini; haberde skor varsa skor tabelası', voice: 'tr-TR-Wavenet-B', rate: 1.05, music: 'enerjik', intro: 'slide', outro: 'follow' }),
  P({ id: 'spor-flas', name: 'Spor', base: 'd_spor', looks: ['spor'], note: 'Lacivert zemin, kırmızı hız şeritleri', voice: 'tr-TR-Wavenet-B', rate: 1.08, music: 'enerjik', intro: 'zoom', outro: 'follow' }),
  P({ id: 'asayis-dosya', name: 'Asayiş', base: 'd_asayis', looks: ['asayis'], note: 'Siyah zemin, güvenlik şeridi, sakin erkek spiker', voice: 'tr-TR-Wavenet-E', rate: 0.95, music: 'sakin', intro: 'minimal', outro: 'mini' }),
  P({ id: 'dunya-kure', name: 'Dünya', base: 'd_dunya', looks: ['dunya'], note: 'Küre çizgileri, ciddi erkek spiker', voice: 'tr-TR-Wavenet-B', rate: 1, music: 'kurumsal', intro: 'zoom', outro: 'mini' }),
  P({ id: 'magazin-paparazzi', name: 'Magazin', base: 'd_magazin', looks: ['magazin'], note: 'Kırmızıdan mora zemin, altın çizgiler; neşeli kadın spiker', voice: 'tr-TR-Wavenet-A', rate: 1.08, music: 'modern', intro: 'zoom', outro: 'follow' }),
  P({ id: 'kultur-konser', name: 'Müzik & Konser', base: 'd_muzik', looks: ['kultur', 'etkinlik'], note: 'Ses çubukları; enerjik erkek spiker', voice: 'tr-TR-Wavenet-B', rate: 1.1, music: 'enerjik', intro: 'zoom', outro: 'follow' }),
  P({ id: 'kultur-sinema', name: 'Sinema & Dizi', base: 'd_sinema', looks: ['kultur'], note: 'Film şeridi kenarı; derin fragman sesi', voice: 'tr-TR-Standard-B', rate: 0.95, music: 'sakin', intro: 'minimal', outro: 'mini' }),
  P({ id: 'kultur-tiyatro', name: 'Kültür & Sanat', base: 'd_kultur', looks: ['kultur', 'etkinlik'], note: 'Altın çizgiler, serif başlık; ağırbaşlı kadın spiker', voice: 'tr-TR-Wavenet-D', rate: 0.95, music: 'none', intro: 'soft', outro: 'mini' }),
]

export const templateDefaultId = (base: ReelTemplateId) => `tpl_${base}`
export const isTemplateDefaultId = (id: string) => id.startsWith('tpl_')

const LOOK_IDS: CategoryLookId[] = ['gundem', 'sondakika', 'asayis', 'yerel', 'spor', 'ekonomi', 'siyaset', 'dunya', 'magazin', 'teknoloji', 'saglik', 'egitim', 'hava', 'kultur', 'tarim', 'anma', 'etkinlik', 'turizm']

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/** Kimlik: hazır tasarım kimliği, `tpl_<şablon>` ya da `p_<rastgele>` (özel). */
export function isPresetId(v: unknown): v is string {
  return typeof v === 'string' && /^(tpl_[a-z_]{2,32}|p_[a-z0-9]{6,24}|[a-z]+-[a-z]+)$/.test(v)
}

/** Gelen (istemci / Firestore) veriyi güvenli ön ayara çevirir; geçersizse null. */
export function sanitizePreset(raw: unknown, fallbackId?: string): TemplatePreset | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  let id = isPresetId(r.id) ? r.id : fallbackId && isPresetId(fallbackId) ? fallbackId : null
  const base = resolveTemplateId(r.base)
  if (!id || !base) return null
  // kaldırılan şablonun kayıtlı ayarı, yerine geçen şablonun ayarı olur
  if (base !== r.base && id === `tpl_${String(r.base)}`) id = templateDefaultId(base)
  if (isTemplateDefaultId(id) && id !== templateDefaultId(base)) return null
  const builtin = BUILTIN_PRESETS.find((b) => b.id === id)
  const looks = Array.isArray(r.looks) ? (r.looks.filter((x) => LOOK_IDS.includes(x as CategoryLookId)) as CategoryLookId[]).slice(0, 6) : []
  return {
    id,
    name: str(r.name, 40) ?? builtin?.name ?? reelTemplate(base).label,
    base: builtin ? builtin.base : base,
    looks: isTemplateDefaultId(id) ? [] : looks.length ? looks : builtin?.looks ?? [],
    note: str(r.note, 120) ?? builtin?.note ?? '',
    voice: isValidVoiceName(r.voice) ? r.voice : null,
    rate: r.rate == null ? null : clampRate(r.rate),
    music: isReelMusic(r.music) ? r.music : null,
    musicTrackId: str(r.musicTrackId, 20),
    intro: isReelIntro(r.intro) ? r.intro : null,
    outro: isReelOutro(r.outro) ? r.outro : null,
    personaId: str(r.personaId, 40),
    builtin: !!builtin,
    edited: !!builtin,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : null,
    updatedBy: str(r.updatedBy, 64),
  }
}

/** Hazır tasarımlar + kayıtlılar (aynı kimlikli kayıt hazır tasarımın yerine geçer). */
export function mergePresets(saved: TemplatePreset[]): TemplatePreset[] {
  // birkaç eski kayıt aynı şablona yönlenebilir: en son kaydedilen kalır
  const byId = new Map<string, TemplatePreset>()
  for (const p of saved) if ((byId.get(p.id)?.updatedAt ?? -1) <= (p.updatedAt ?? 0)) byId.set(p.id, p)
  const out = BUILTIN_PRESETS.map((b) => byId.get(b.id) ?? b)
  for (const p of byId.values()) if (!BUILTIN_PRESETS.some((b) => b.id === p.id)) out.push(p)
  return out
}

/** Bir haberin kategorisi için önerilen tasarımlar (kategori tasarımları, şablon ayarları hariç). */
export function presetsForCategory(all: TemplatePreset[], categoryId: string | null | undefined): TemplatePreset[] {
  const look = lookIdFor(categoryId)
  return all.filter((p) => !isTemplateDefaultId(p.id) && p.looks.includes(look))
}

export type PresetFillable = {
  voice?: string | null
  rate?: number | null
  music?: string | null
  musicTrackId?: string | null
  intro?: string | null
  outro?: string | null
  personaId?: string | null
}

/** Ön ayarı seçeneklere uygular: yalnız boş alanları doldurur (elle seçilen her zaman önce gelir). */
export function fillFromPreset<T extends PresetFillable>(opts: T, p: TemplatePreset | null): T {
  if (!p) return opts
  const o: T = { ...opts }
  if (!o.voice && p.voice) o.voice = p.voice
  if (o.rate == null && p.rate != null) o.rate = p.rate
  if ((!o.music || o.music === 'auto') && p.music) o.music = p.music
  if (!o.musicTrackId && p.musicTrackId) o.musicTrackId = p.musicTrackId
  if (!o.intro && p.intro) o.intro = p.intro
  if (!o.outro && p.outro) o.outro = p.outro
  if (!o.personaId && p.personaId) o.personaId = p.personaId
  return o
}
