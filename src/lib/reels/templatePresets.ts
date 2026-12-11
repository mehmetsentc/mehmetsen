/**
 * ŞABLON AYARLARI (Aralık 2026) — her şablonun kaydedilebilir ayarı (ses, hız, müzik, giriş / kapanış, sunucu).
 *
 *  • Kategori tasarımları: bir kategori için birkaç hazır tasarım (ör. Turizm: Keşif / Kartpostal / Rota;
 *    Asayiş: Dosya / Ajans Bülteni / Saha Kartı / Kutulu Özet), her biri kendi sesi ve müziğiyle.
 *  • Şablonun kayıtlı ayarı: herhangi bir şablon seçilip ayarları değiştirilir, «Kaydet» denir
 *    (kimlik `tpl_<şablon>`); o şablon her seçildiğinde (stüdyo, paylaşım onayı) aynı ayarlar gelir.
 *  • Hazır tasarımlar düzenlenebilir (aynı kimlikle kaydedilir), «Varsayılana dön» ile geri alınır.
 *
 * Hazır tasarımlar yalnız Standard / WaveNet sesleri kullanır (yeni ücretli ses yok). Saf modül.
 */
import { lookIdFor, type CategoryLookId } from './categoryLook'
import { isReelIntro, isReelMusic, isReelOutro, type ReelIntro, type ReelMusic, type ReelOutro } from './reelOptions'
import { isReelTemplateId, reelTemplate, type ReelTemplateId } from './reelTemplates'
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

/** Hazır kategori tasarımları. */
export const BUILTIN_PRESETS: TemplatePreset[] = [
  // ── TURİZM ──
  P({ id: 'turizm-kesif', name: 'Keşif', base: 'kesif', looks: ['turizm'], note: 'Tam ekran manzara, büyük başlık, yer · süre çipleri', voice: 'tr-TR-Wavenet-A', rate: 1, music: 'akustik', intro: 'zoom', outro: 'follow' }),
  P({ id: 'turizm-kartpostal', name: 'Kartpostal', base: 'kartpostal', looks: ['turizm'], note: 'Fotoğraf beyaz çerçeveli kartpostalda, pul ve damga', voice: 'tr-TR-Standard-C', rate: 0.95, music: 'lofi', intro: 'soft', outro: 'mini' }),
  P({ id: 'turizm-rota', name: 'Rota', base: 'rota', looks: ['turizm'], note: 'Konum iğnesi, noktalı rota çizgisi, durak durak anlatım', voice: 'tr-TR-Wavenet-B', rate: 1.05, music: 'modern', intro: 'slide', outro: 'follow' }),
  P({ id: 'turizm-sektor', name: 'Sektör Panosu', base: 'sektor_panosu', looks: ['turizm'], note: 'Turizm geliri, yüzde değişim, geçen yılla karşılaştırma', voice: 'tr-TR-Standard-E', rate: 1, music: 'kurumsal', intro: 'slide', outro: 'mini' }),
  P({ id: 'turizm-doluluk', name: 'Doluluk', base: 'doluluk', looks: ['turizm'], note: 'Doluluk göstergesi, bölge ve dönem', voice: 'tr-TR-Wavenet-D', rate: 1.02, music: 'modern', intro: 'zoom', outro: 'mini' }),
  P({ id: 'turizm-yatirim', name: 'Yatırım Kartı', base: 'yatirim', looks: ['turizm'], note: 'Kendini çizen bina, tutar, yatak ve açılış yılı', voice: 'tr-TR-Standard-B', rate: 0.98, music: 'kurumsal', intro: 'soft', outro: 'mini' }),
  P({ id: 'turizm-kalkis', name: 'Kalkış Panosu', base: 'kalkis_panosu', looks: ['turizm'], note: 'Harfleri dönen pano: varış yeri ve durum', voice: 'tr-TR-Wavenet-C', rate: 1.06, music: 'modern', intro: 'slide', outro: 'follow' }),
  P({ id: 'turizm-binis', name: 'Biniş Kartı', base: 'binis_karti', looks: ['turizm'], note: 'Nereden → nereye, tarih, ulaşım türü', voice: 'tr-TR-Wavenet-E', rate: 1.03, music: 'enerjik', intro: 'slide', outro: 'follow' }),
  P({ id: 'turizm-tabela', name: 'Turistik Tabela', base: 'turistik_tabela', looks: ['turizm'], note: 'Kahverengi tabela, ziyaret saatleri', voice: 'tr-TR-Standard-A', rate: 1, music: 'akustik', intro: 'soft', outro: 'mini' }),
  P({ id: 'turizm-polaroid', name: 'Polaroid', base: 'polaroid', looks: ['turizm'], note: 'Düşen üç polaroid kare, el yazısı notlar', voice: 'tr-TR-Standard-D', rate: 1, music: 'lofi', intro: 'soft', outro: 'follow' }),
  P({ id: 'turizm-rehber', name: 'Gezi Rehberi', base: 'gezi_rehberi', looks: ['turizm'], note: 'Gör / ye / kal maddeleri', voice: 'tr-TR-Wavenet-A', rate: 1.05, music: 'akustik', intro: 'zoom', outro: 'follow' }),
  P({ id: 'turizm-afis', name: 'Retro Afiş', base: 'retro_afis', looks: ['turizm'], note: 'Eski seyahat afişi, iri yer adı', voice: 'tr-TR-Standard-E', rate: 0.96, music: 'sakin', intro: 'soft', outro: 'mini' }),
  // ── SPOR ──
  P({ id: 'spor-macsonucu', name: 'Maç Sonucu', base: 'mac_sonucu', looks: ['spor'], note: 'Çim zemin, beyaz çerçeveli fotoğraf, sayan skor tabelası', voice: 'tr-TR-Wavenet-B', rate: 1.05, music: 'enerjik', intro: 'slide', outro: 'follow' }),
  P({ id: 'spor-analiz', name: 'Futbol Analiz', base: 'futbol_analiz', looks: ['spor'], note: 'Taktik tahtası, tebeşir okları, numaralı maddeler', voice: 'tr-TR-Wavenet-E', rate: 0.95, music: 'sakin', intro: 'soft', outro: 'mini' }),
  P({ id: 'spor-flas', name: 'Spor Flaş', base: 'spor_flas', looks: ['spor'], note: 'Yeşil-sarı çapraz bantlar, eğik büyük başlık («son dakika» yazısı yok)', voice: 'tr-TR-Wavenet-B', rate: 1.08, music: 'enerjik', intro: 'zoom', outro: 'follow' }),
  // ── ASAYİŞ ──
  P({ id: 'asayis-dosya', name: 'Dosya', base: 'dosya', looks: ['asayis'], note: 'Lacivert dosya kartı, «DOSYA» damgası, daktilo satırları', voice: 'tr-TR-Wavenet-E', rate: 0.95, music: 'sakin', intro: 'minimal', outro: 'mini' }),
  P({ id: 'asayis-ajans', name: 'Ajans Bülteni', base: 'ajans', looks: ['asayis'], note: 'Koyu bant, alt şerit (yer · tarih), erkek spiker', voice: 'tr-TR-Standard-B', rate: 1, music: 'kurumsal', intro: 'minimal', outro: 'mini' }),
  P({ id: 'asayis-saha', name: 'Saha Kartı', base: 'cerceve', looks: ['asayis'], note: 'Görüntü çerçeveli kartta, büyük harf başlık, kadın spiker, müziksiz', voice: 'tr-TR-Wavenet-C', rate: 1, music: 'none', intro: 'soft', outro: 'mini' }),
  P({ id: 'asayis-ozet', name: 'Kutulu Özet', base: 'kutulu', looks: ['asayis'], note: 'Satır satır kutulu altyazı, sakin anlatım', voice: 'tr-TR-Standard-D', rate: 0.95, music: 'sakin', intro: 'soft', outro: 'mini' }),
  P({ id: 'asayis-olayyeri', name: 'Olay Yeri', base: 'olay_yeri', looks: ['asayis'], note: 'Gri tonlu görüntü, sarı «olay yeri» şeritleri, ciddi kadın spiker', voice: 'tr-TR-Wavenet-C', rate: 0.97, music: 'sakin', intro: 'minimal', outro: 'mini' }),
  P({ id: 'asayis-akis', name: 'Olay Akışı', base: 'olay_akisi', looks: ['asayis'], note: 'Lacivert pano, saatli zaman çizelgesi, adım adım anlatım', voice: 'tr-TR-Wavenet-B', rate: 1, music: 'sakin', intro: 'soft', outro: 'mini' }),
  P({ id: 'asayis-harita', name: 'Olay Haritası', base: 'olay_haritasi', looks: ['asayis'], note: 'Temsili harita, düşen iğne, yer · sokak kartı', voice: 'tr-TR-Wavenet-A', rate: 1, music: 'sakin', intro: 'zoom', outro: 'mini' }),
  P({ id: 'asayis-operasyon', name: 'Operasyon Raporu', base: 'operasyon', looks: ['asayis'], note: 'Kehribar rakam kartları, resmî erkek spiker', voice: 'tr-TR-Wavenet-E', rate: 0.98, music: 'kurumsal', intro: 'slide', outro: 'mini' }),
  P({ id: 'asayis-mahkeme', name: 'Mahkeme Kararı', base: 'mahkeme', looks: ['asayis'], note: 'Krem kâğıt, bordo serif, karar rozeti; müziksiz, ağırbaşlı', voice: 'tr-TR-Wavenet-C', rate: 0.93, music: 'none', intro: 'minimal', outro: 'mini' }),
  P({ id: 'asayis-uyari', name: 'Uyarı', base: 'uyari', looks: ['asayis'], note: 'Turuncu «dikkat» bandı, örnek mesaj, korunma maddeleri', voice: 'tr-TR-Wavenet-B', rate: 1.02, music: 'sakin', intro: 'slide', outro: 'follow' }),
  // ── DÜNYA ── (her şablonun ayrı sesi)
  P({ id: 'dunya-kure', name: 'Küre', base: 'kure', looks: ['dunya'], note: 'Dönen küre, ülke ve İstanbul\'a uzaklık; ciddi erkek spiker', voice: 'tr-TR-Wavenet-B', rate: 1, music: 'kurumsal', intro: 'zoom', outro: 'mini' }),
  P({ id: 'dunya-canli', name: 'Canlı Bağlantı', base: 'canli_baglanti', looks: ['dunya'], note: 'Yerel saat ve Türkiye saati; canlı muhabir sesi', voice: 'tr-TR-Wavenet-C', rate: 1.06, music: 'none', intro: 'minimal', outro: 'mini' }),
  P({ id: 'dunya-zirve', name: 'Zirve', base: 'zirve', looks: ['dunya'], note: 'İki ülke karşılıklı; resmi erkek spiker', voice: 'tr-TR-Standard-E', rate: 0.97, music: 'kurumsal', intro: 'soft', outro: 'mini' }),
  P({ id: 'dunya-neler', name: 'Neler Biliyoruz', base: 'neler_biliyoruz', looks: ['dunya'], note: 'Üç kısa madde; açıklayıcı kadın spiker', voice: 'tr-TR-Standard-A', rate: 1, music: 'sakin', intro: 'soft', outro: 'mini' }),
  P({ id: 'dunya-turkiye', name: "Türkiye'ye Etkisi", base: 'turkiye_etkisi', looks: ['dunya'], note: "Dünyadan Türkiye'ye etkisi; net kadın spiker", voice: 'tr-TR-Standard-D', rate: 1.02, music: 'modern', intro: 'slide', outro: 'mini' }),
  P({ id: 'dunya-kriz', name: 'Kriz Masası', base: 'kriz_masasi', looks: ['dunya'], note: 'Radar ve gerilim göstergesi; derin erkek spiker', voice: 'tr-TR-Wavenet-E', rate: 0.95, music: 'sakin', intro: 'minimal', outro: 'mini' }),
  // ── MAGAZİN · KÜLTÜR ── (her şablonun ayrı sesi)
  P({ id: 'magazin-paparazzi', name: 'Paparazzi', base: 'paparazzi', looks: ['magazin'], note: 'Foto flaşları, pembe çerçeve; neşeli kadın spiker', voice: 'tr-TR-Wavenet-A', rate: 1.08, music: 'modern', intro: 'zoom', outro: 'follow' }),
  P({ id: 'magazin-dizi', name: 'Bölüm Kartı', base: 'dizi_tv', looks: ['magazin'], note: 'TV ekranı çerçevesi, bölüm ve yayın saati; sıcak erkek anlatıcı', voice: 'tr-TR-Wavenet-E', rate: 1, music: 'modern', intro: 'slide', outro: 'follow' }),
  P({ id: 'magazin-sanatci', name: 'Sanatçı Profili', base: 'sanatci', looks: ['magazin', 'kultur'], note: 'Yuvarlak portre, serif ad, alıntı; sakin kadın spiker', voice: 'tr-TR-Standard-C', rate: 0.97, music: 'akustik', intro: 'soft', outro: 'mini' }),
  P({ id: 'kultur-konser', name: 'Sahne Bileti', base: 'konser', looks: ['kultur', 'etkinlik'], note: 'Sahne ışıkları, bilet kartı; enerjik erkek spiker', voice: 'tr-TR-Wavenet-B', rate: 1.1, music: 'enerjik', intro: 'zoom', outro: 'follow' }),
  P({ id: 'kultur-sinema', name: 'Vizyon', base: 'sinema', looks: ['kultur'], note: 'Film şeridi, afiş başlığı; derin fragman sesi', voice: 'tr-TR-Standard-B', rate: 0.95, music: 'sakin', intro: 'minimal', outro: 'mini' }),
  P({ id: 'kultur-tiyatro', name: 'Perde', base: 'tiyatro', looks: ['kultur', 'etkinlik'], note: 'Açılan perde, oyun programı; ağırbaşlı kadın spiker, müziksiz', voice: 'tr-TR-Wavenet-D', rate: 0.95, music: 'none', intro: 'soft', outro: 'mini' }),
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
  const id = isPresetId(r.id) ? r.id : fallbackId && isPresetId(fallbackId) ? fallbackId : null
  if (!id || !isReelTemplateId(r.base)) return null
  const base = r.base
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
  const byId = new Map(saved.map((p) => [p.id, p]))
  const out = BUILTIN_PRESETS.map((b) => byId.get(b.id) ?? b)
  for (const p of saved) if (!BUILTIN_PRESETS.some((b) => b.id === p.id)) out.push(p)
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
