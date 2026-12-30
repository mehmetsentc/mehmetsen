/**
 * MÜZİK DEPOSU — saf model (I/O yok). Editörün yüklediği müzikler kategori görünümlerine
 * (categoryLook) atanır; şablonsuz ve otomatik paylaşılan haber videoları, stüdyoda müzik
 * seçilmediyse haberin kategorisinin müziğini konuşmanın altında çalar.
 */
import type { CategoryLookId } from './categoryLook'

export const MUSIC_CATEGORY_IDS = ['tum', 'gundem', 'sondakika', 'asayis', 'yerel', 'spor', 'ekonomi', 'siyaset', 'dunya', 'magazin', 'teknoloji', 'saglik', 'egitim', 'hava', 'kultur', 'tarim', 'anma', 'etkinlik', 'turizm'] as const
export type MusicCategoryId = (typeof MUSIC_CATEGORY_IDS)[number]

export const MUSIC_CATEGORY_LABEL: Record<MusicCategoryId, string> = {
  tum: 'Tüm kategoriler', gundem: 'Gündem', sondakika: 'Son Dakika', asayis: 'Asayiş', yerel: 'Yerel', spor: 'Spor', ekonomi: 'Ekonomi',
  siyaset: 'Siyaset', dunya: 'Dünya', magazin: 'Magazin', teknoloji: 'Teknoloji', saglik: 'Sağlık', egitim: 'Eğitim', hava: 'Hava durumu',
  kultur: 'Kültür & Sanat', tarim: 'Tarım', anma: 'Anma / vefat', etkinlik: 'Etkinlik', turizm: 'Turizm',
}

export type LibraryTrack = {
  id: string
  name: string
  url: string
  storagePath: string
  durationMs: number
  /** Yüklenen dosyada müziğin başladığı yer (kesme) */
  startMs: number
  /** Konuşmanın altındaki ses düzeyi çarpanı (0.3–1.6; 1 = stok altyapı düzeyi) */
  volume: number
  categories: MusicCategoryId[]
  active: boolean
  /** Varsayılan müzik (tek): kategoriye özel müzik yoksa bütün haber videolarında bu çalar; stok altyapının yerine geçer */
  isDefault?: boolean
  /** Yapay zekâ ile üretilen parçanın kaydı; elle yüklenende yoktur. */
  origin?: TrackOrigin
  createdBy: string
  createdAt: number
  updatedAt: number
}
export type TrackOrigin = { kind: 'muzik' | 'jingle' | 'efekt'; provider: string; model: string; commercialUse: string; generatedAt: number; jobId: string }

export const isTrackId = (v: unknown): v is string => typeof v === 'string' && /^mu[a-f0-9]{16}$/.test(v)

export type TrackPatch = Partial<Pick<LibraryTrack, 'name' | 'volume' | 'categories' | 'active' | 'isDefault'>>

export function parseTrackPatch(raw: unknown): TrackPatch {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: TrackPatch = {}
  if (typeof r.name === 'string') out.name = r.name.replace(/[^\p{L}\p{N} ._&()'-]/gu, '').trim().slice(0, 80) || 'Müzik'
  const v = Number(r.volume)
  if (r.volume !== undefined && Number.isFinite(v)) out.volume = Math.round(Math.min(1.6, Math.max(0.3, v)) * 100) / 100
  if (Array.isArray(r.categories)) out.categories = [...new Set(r.categories.filter((c): c is MusicCategoryId => typeof c === 'string' && (MUSIC_CATEGORY_IDS as readonly string[]).includes(c)))]
  if (typeof r.active === 'boolean') out.active = r.active
  if (typeof r.isDefault === 'boolean') out.isDefault = r.isDefault
  return out
}

/**
 * Haberin görünümü için aday müzikler: önce o kategoriye atanmış, yoksa editörün «Varsayılan»
 * yaptığı müzik, o da yoksa «Tüm kategoriler»e atananlar (hiçbiri yoksa stok altyapı çalar).
 */
export function candidatesFor(tracks: LibraryTrack[], look: CategoryLookId): LibraryTrack[] {
  const live = tracks.filter((t) => t.active && t.url)
  const own = live.filter((t) => t.categories.includes(look))
  if (own.length) return own
  const def = live.filter((t) => t.isDefault)
  if (def.length) return def.slice(0, 1)
  return live.filter((t) => t.categories.includes('tum'))
}

/**
 * Ayarlarda seçilen depo müziği bu şablonda kendiliğinden çalar mı? Haberin kendi sesinin duyulduğu ve
 * müziksiz kurgulanan şablonlarda çalmaz; kategori kartı (null) ve kategori tasarımlarında çalar.
 */
export const settingsTrackFits = (t: { music: string; textStyle: string } | null): boolean => !t || t.music !== 'none' || t.textStyle === 'tasarim'

/** Aynı haber hep aynı müziği alır (yeniden üretimde değişmez); haberler arasında sırayla dağılır. */
export function pickTrack(tracks: LibraryTrack[], look: CategoryLookId, seed: string): LibraryTrack | null {
  const c = candidatesFor(tracks, look).sort((a, b) => a.createdAt - b.createdAt)
  if (!c.length) return null
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return c[(h >>> 0) % c.length]!
}
