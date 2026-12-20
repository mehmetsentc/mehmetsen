/**
 * REELS-T1 — NaHaber Reels şablonları (pure; safe for client, services and tests).
 *
 * A template = how the sound runs (audioMode) + how the words appear (textStyle) +
 * the theme music. Every template uses the same NaHaber brand (logo, navy, red, fonts);
 * only the storytelling changes, so different kinds of news get different reels.
 */
import type { ReelMusic, ReelStyle } from './reelOptions'
import { CATEGORY_DESIGNS, designFor, type CategoryDesignId } from './categoryDesigns'
import type { MontajStyle } from './montageLayouts'

/**
 * - voice_then_video: the presenter tells the story, then the story's own video sound (≤ 12 s)
 * - video_then_voice: the video's original sound opens the reel, then it is turned down and the presenter tells the story
 * - video_only: no voice-over — the video's original sound only, the story on screen as text
 * - music_only: no voice-over — theme music under on-screen text (photos or muted video)
 */
/** video10_voice_video = Sosyal Haber: ilk 10 sn videonun kendi sesi → seslendirme → kısa orijinal ses → kapanış */
export type ReelAudioMode = 'voice_then_video' | 'video_then_voice' | 'video_only' | 'music_only' | 'video5_then_voice' | 'video10_voice_video'
/**
 * captions = the spoken sentence · typewriter = letters typed one by one · ticker = scrolling news band ·
 * intro = REELS-16: the headline only for the first 3 s, then the clean original video (the story is in the post text) ·
 * clean = REELS-T2: no text at all — full-frame picture with only the faint drifting NaHaber watermark, no end card
 */
/** scenes = (Aralık 2026) haberin bütün video ve fotoğrafları sahne sahne; her sahnede bir haber cümlesi (sol alt, kırmızı imleç) */
export type ReelTextStyle = 'captions' | 'typewriter' | 'ticker' | 'intro' | 'clean' | 'akis' | 'vurgu' | 'gazete' | 'scenes'
  | 'kutulu' | 'ajans' | 'cerceve' | 'bant' | 'skor' | 'magazin' | 'manset' | 'teknoloji'
  | 'kesif' | 'kartpostal' | 'rota' | 'dosya'
  | 'mac_sonucu' | 'futbol_analiz' | 'spor_flas'
  | 'olay_yeri' | 'olay_akisi' | 'olay_haritasi' | 'operasyon' | 'mahkeme' | 'uyari'
  | 'paparazzi' | 'dizi_tv' | 'sanatci' | 'konser' | 'sinema' | 'tiyatro'
  | 'kure' | 'canli_baglanti' | 'zirve' | 'neler_biliyoruz' | 'turkiye_etkisi' | 'kriz_masasi'
  | 'sektor_panosu' | 'doluluk' | 'yatirim' | 'kalkis_panosu' | 'binis_karti' | 'turistik_tabela' | 'polaroid' | 'gezi_rehberi' | 'retro_afis'
  /** KENDİ ŞABLONUN (sürükle-bırak oluşturucu) */
  | 'ozel'
  /** KALIP ŞABLONLARI (10 Ara 2026): ortak düzen + şablon tanımı (kalipCatalog) */
  | 'kalip'
  /** KATEGORİ TASARIMI (17 Ara 2026, categoryDesigns.ts) */
  | 'tasarim'

export type DesignTemplateId = `d_${CategoryDesignId}`
/** 17 Ara 2026: birbirinin aynı görünen 341 şablon kaldırıldı; eski kimlikler LEGACY ile yenisine gider. */
export type ReelTemplateId =
  | DesignTemplateId
  // ses seçenekleri: görünüm haberin kategori tasarımıdır
  | 'standart' | 'altyazili' | 'altyazili_orijinal'
  | 'sosyal_haber' | 'sahadan'
  | 'montaj_cizgili' | 'montaj_konusan' | 'montaj_halka' | 'montaj_gonderi' | 'montaj_hizli' | 'montaj_bolunmus' | 'montaj_kaynak'
  | 'orijinal' | 'temiz' | 'temiz_orijinal' | 'orijinal_filigran'

export type ReelTemplate = {
  id: ReelTemplateId
  label: string
  description: string
  audioMode: ReelAudioMode
  textStyle: ReelTextStyle
  /** Theme music for this template ('auto' = by story style). */
  music: ReelMusic
  /** Needs a story video with real sound; otherwise it falls back (see fallbackTemplate). */
  needsVideoAudio: boolean
  /** sahne şablonunun görünümü (yalnız textStyle 'scenes'): 'konum' = «81 İl / Konum» (harita açılışı, plaka, konum merceği) */
  sceneLook?: 'konum'
  /** MONTAJ (Aralık 2026): hızlı kesim / bölünmüş ekran / kaynak kartı; yalnız textStyle 'scenes' */
  montaj?: MontajStyle
  /** KATEGORİ TASARIMI (textStyle 'tasarim') */
  design?: CategoryDesignId
}

export const REEL_TEMPLATES: ReelTemplate[] = [
  // KATEGORİ TASARIMLARI: her kategoriye bir tane (seslendirmeli, kendi müziğiyle)
  ...CATEGORY_DESIGNS.map((d): ReelTemplate => ({
    id: `d_${d.id}`,
    label: d.name,
    description: `${d.note}. Uygun haber: ${d.when}.`,
    audioMode: 'voice_then_video',
    textStyle: 'tasarim',
    music: d.music,
    needsVideoAudio: false,
    design: d.id,
  })),
  {
    // SOSYAL HABER (12 Ara 2026): global haber sitelerinin sosyal video düzeni — videolu haberde ilk öneri
    id: 'sosyal_haber',
    label: 'Sosyal Haber (Orijinal Ses + Anlatım)',
    description: 'Video tam ekran. İlk 10 saniye haberin kendi sesi ve kalın başlık; başlık harf harf silinir, ardından spiker anlatır, cümleler 2–3 kelimelik altyazıyla akar; anlatım bitince videonun kendi sesiyle kısa bir bölüm ve kapanış. Sağ üstte dikey NaHaber.com.',
    audioMode: 'video10_voice_video',
    textStyle: 'scenes',
    music: 'none',
    needsVideoAudio: true,
    montaj: 'sosyal',
  },
  {
    // SAHADAN (18 Ara 2026 geri getirildi): önce videonun kendi sesi, ses kısılınca spiker anlatır
    id: 'sahadan',
    label: 'Sahadan',
    description: 'Önce videonun orijinal sesi duyulur; sonra ses kısılır ve haber anlatılır.',
    audioMode: 'video_then_voice',
    textStyle: 'captions',
    music: 'none',
    needsVideoAudio: true,
  },
  {
    id: 'montaj_cizgili',
    label: 'Çizgili Manşet',
    description: 'Görüntü tam ekran. Kırmızı çizgi çekilir, gazete yazısıyla başlık kelime kelime soldan gelir ve video boyunca kalır; altında spikerin cümleleri akar. Yatay görüntü kırpılmaz. Video varsa ilk 5 saniye kendi sesi.',
    audioMode: 'video5_then_voice',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'cizgili',
  },
  {
    id: 'montaj_konusan',
    label: 'Konuşan Kişi',
    description: 'Açıklama ve röportaj videosu için. Önce başlık, sonra kişinin adı ve unvanı gelir; ardından kadraj açılır ve haberin cümleleri altyazı olur. Ses videonun kendi sesi, seslendirme yok. Ad ve unvanı siz yazarsınız.',
    audioMode: 'video_only',
    textStyle: 'scenes',
    music: 'none',
    needsVideoAudio: true,
    montaj: 'konusan',
  },
  {
    id: 'montaj_halka',
    label: 'Dikkat Halkası',
    description: 'Haberin fotoğrafında sizin işaretlediğiniz ayrıntının çevresine kırmızı halka çizilir, görüntü oraya yaklaşır. Gazete yazısıyla başlık, seslendirmeli anlatım. Yer işaretlenmezse halka çizilmez.',
    audioMode: 'voice_then_video',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'halka',
  },
  {
    id: 'montaj_gonderi',
    label: 'Gönderi Kartı',
    description: 'Resmî açıklama ya da sosyal medya gönderisi, haber görüntüsünün üstünde beyaz kartta büyüyerek gelir; altında spikerin cümleleri akar. Gönderi metnini siz yazarsınız; boşsa kartta haberin özeti yer alır.',
    audioMode: 'video5_then_voice',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'gonderi',
  },
  {
    id: 'montaj_hizli',
    label: 'Hızlı Kesim + Kelime Altyazı',
    description: 'Seslendirme yok, haber müziği. Haberin videoları ve fotoğrafları hızlı kesimlerle akar; cümleler 2–3 kelimelik parçalar halinde belirir. Sağ üstte NaHaber.com filigranı.',
    audioMode: 'music_only',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'hizli',
  },
  {
    id: 'montaj_bolunmus',
    label: 'Bölünmüş Ekran',
    description: 'Seslendirme yok, haber müziği. İki görüntü üstten ve alttan gelip ortada beyaz çizgide birleşir; önce kalın başlık, sonra haber cümleleri. Sağ üstte NaHaber.com filigranı.',
    audioMode: 'music_only',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'bolunmus',
  },
  {
    id: 'montaj_kaynak',
    label: 'Kaynak Kartı',
    description: 'Seslendirme yok, haber müziği. Haber cümlesi beyaz alıntı kartında, görüntünün üstünde; kaynak verilmişse kartın altında. Sağ üstte NaHaber.com filigranı.',
    audioMode: 'music_only',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'kaynak',
  },
  {
    id: 'standart',
    label: 'Standart Haber',
    description: 'Seslendirmeli ve müzikli sahne haber. Video varsa ilk 5 saniye kendi sesi, sonra spiker anlatır. Fotoğraflarda hareketli Ken Burns geçişleri.',
    audioMode: 'video5_then_voice',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'altyazili',
    label: 'Altyazılı Haber',
    description: 'Seslendirme yok. Haberin bütün videoları ve fotoğrafları sahne sahne akar; her sahnede bir haber cümlesi, altta haber müziği.',
    audioMode: 'music_only',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'altyazili_orijinal',
    label: 'Orijinal Ses + Altyazı',
    description: 'Seslendirme yok. Haberin videoları kendi sesiyle sahne sahne akar, fotoğraflar araya girer; haber cümleleri ekranda.',
    audioMode: 'video_only',
    textStyle: 'scenes',
    music: 'none',
    needsVideoAudio: true,
  },
  {
    id: 'orijinal',
    label: 'Orijinal Ses',
    description: 'Seslendirme yok. İlk 3 saniye manşet, sonra haberin orijinal videosu yazısız ve net; haber gönderi açıklamasında.',
    audioMode: 'video_only',
    textStyle: 'intro',
    music: 'none',
    needsVideoAudio: true,
  },
  {
    id: 'temiz',
    label: 'Temiz · Seslendirmeli',
    description: 'Ekranda hiç yazı yok. Spiker haberi video üzerinde anlatır, ardından videonun kendi sesi.',
    audioMode: 'voice_then_video',
    textStyle: 'clean',
    music: 'none',
    needsVideoAudio: false,
  },
  {
    id: 'temiz_orijinal',
    label: 'Temiz · Orijinal Ses',
    description: 'Seslendirme ve yazı yok. Videonun tamamı orijinal sesiyle.',
    audioMode: 'video_only',
    textStyle: 'clean',
    music: 'none',
    needsVideoAudio: true,
  },
  {
    // ORİJİNAL VİDEO + FİLİGRAN: kendi yolu vardır (originalOverlay.ts); kare kare çizilmez, süre kısaltılmaz
    id: 'orijinal_filigran',
    label: 'Orijinal Video + Filigran',
    description: 'Haberin videosu kendi sesi ve kendi süresiyle; 9:16 değilse tam ekran kırpılır. Üstünde yalnız NaHaber filigranı ve girişte kısa açıklama yazısı.',
    audioMode: 'video_only',
    textStyle: 'intro',
    music: 'none',
    needsVideoAudio: true,
  },
]

const BY_ID = new Map(REEL_TEMPLATES.map((t) => [t.id, t]))

/** Kaldırılan şablon → yerine geçen (kayıtlı tarif, şablon, taslak ve bağlantılar bozulmasın). */
const LEGACY: Record<string, ReelTemplateId> = {}
const legacy = (to: ReelTemplateId, ids: string) => { for (const id of ids.split(' ')) LEGACY[id] = to }
legacy('standart', 'klasik akis vurgu gazete analiz kutulu ajans cerceve bant manset konum')
legacy('altyazili', 'daktilo akis_muzikli vurgu_muzikli gazete_muzikli')
legacy('d_son_dakika', 'sondakika')
legacy('d_spor', 'spor skor spor_flas')
legacy('d_futbol', 'mac_sonucu futbol_analiz')
legacy('d_magazin', 'magazin paparazzi sanatci')
legacy('d_sinema', 'dizi_tv sinema')
legacy('d_muzik', 'konser')
legacy('d_kultur', 'tiyatro')
legacy('d_teknoloji', 'teknoloji')
legacy('d_turizm', 'kesif kartpostal rota turistik_tabela polaroid gezi_rehberi retro_afis')
legacy('d_turizm_sektor', 'sektor_panosu doluluk yatirim')
legacy('d_turizm_ucus', 'kalkis_panosu binis_karti')
legacy('d_asayis', 'dosya olay_yeri olay_akisi olay_haritasi operasyon mahkeme uyari')
legacy('d_dunya', 'kure canli_baglanti zirve neler_biliyoruz turkiye_etkisi kriz_masasi')
/** Kategori kalıpları (k_{kategori}_NN) → o kategorinin tasarımı */
const LEGACY_KALIP: Record<string, ReelTemplateId> = {
  asayis: 'd_asayis', futbol: 'd_futbol', spor: 'd_spor', meteo: 'd_meteoroloji', deprem: 'd_deprem', yerel: 'd_yerel', ekonomi: 'd_ekonomi',
  siyaset: 'd_siyaset', magazin: 'd_magazin', dunya: 'd_dunya', saglik: 'd_saglik', egitim: 'd_egitim', trafik: 'd_otomobil', mevzuat: 'd_gundem',
  is: 'd_kariyer', gastronomi: 'd_gastronomi', astroloji: 'd_astroloji', hizmet: 'd_yerel', teknoloji: 'd_teknoloji', oyun: 'd_oyun', kultur: 'd_kultur',
  ozelgun: 'd_din', otomotiv: 'd_otomobil', emlak: 'd_emlak', tarim: 'd_tarim', hayvan: 'd_cevre', teyit: 'd_gundem', ortak: 'standart', cevre: 'd_cevre',
}

/** Geçerli şablon kimliği; kaldırılmış kimlik yenisine çevrilir. Tanınmıyorsa null. */
export function resolveTemplateId(v: unknown): ReelTemplateId | null {
  if (typeof v !== 'string') return null
  if (BY_ID.has(v as ReelTemplateId)) return v as ReelTemplateId
  if (Object.hasOwn(LEGACY, v)) return LEGACY[v]!
  const k = /^k_([a-z]+)_\d+$/.exec(v)?.[1]
  return k && Object.hasOwn(LEGACY_KALIP, k) ? LEGACY_KALIP[k]! : null
}

/** Yalnız güncel kimlikler. Dışarıdan / kayıttan gelen değer önce resolveTemplateId'den geçer. */
export function isReelTemplateId(v: unknown): v is ReelTemplateId {
  return typeof v === 'string' && BY_ID.has(v as ReelTemplateId)
}

/**
 * ŞABLON EFEKTİ (Aralık 2026): şablonun varsayılan video efekti (edit/videoEffects.ts).
 * Sakin / ciddi şablonlarda efekt yok; stüdyoda «Efekt» seçimi bunu değiştirir ya da kapatır.
 */
export const TEMPLATE_EFFECT: Partial<Record<ReelTemplateId, string>> = {
  d_son_dakika: 'flas-giris',
  d_spor: 'zoom-vurus',
  d_futbol: 'zoom-vurus',
  d_magazin: 'parlama',
  d_teknoloji: 'glitch',
  d_turizm: 'sicak-isik',
  d_asayis: 'film-greni',
  d_dunya: 'yavas-zoom',
}
export const templateEffect = (id: ReelTemplateId): string | null => TEMPLATE_EFFECT[id] ?? null

/** Çıkartmanın yeri: bütün tasarımlarda sağ üst köşe boştur. */
export const templateStickerSlot = (_id: ReelTemplateId | null | undefined): 'ust' | 'orta' => 'ust'

export function reelTemplate(id: ReelTemplateId): ReelTemplate {
  return BY_ID.get(id)!
}

/** True when the template is made without a voice-over (no TTS is spent). */
export function templateHasVoice(t: Pick<ReelTemplate, 'audioMode'>): boolean {
  return t.audioMode === 'voice_then_video' || t.audioMode === 'video_then_voice' || t.audioMode === 'video5_then_voice' || t.audioMode === 'video10_voice_video'
}

/** «Otomatik»: videolu haberde Sosyal Haber, diğerlerinde haberin kategori tasarımı. */
export function recommendTemplate(s: { breaking?: boolean; style?: ReelStyle | null; hasVideo?: boolean; categoryId?: string | null; sensitive?: boolean; headline?: string | null; summary?: string | null }): ReelTemplateId {
  if (s.hasVideo && !s.sensitive) return 'sosyal_haber'
  return `d_${designFor({ ...s, categoryId: s.categoryId ?? (s.style === 'spor' || s.style === 'magazin' ? s.style : null) })}`
}

/**
 * When the story has no video with audible sound, a template that needs it is made in
 * the nearest template that works — and the voice rule stays the same (a no-voice template
 * stays without voice-over).
 */
export function fallbackTemplate(id: ReelTemplateId): ReelTemplateId {
  if (id === 'orijinal' || id === 'altyazili_orijinal' || id === 'montaj_konusan') return 'altyazili'
  // Sosyal Haber: videoda duyulur ses yoksa seslendirmeli Standart Haber
  if (id === 'sosyal_haber' || id === 'sahadan') return 'standart'
  // temiz_orijinal stays clean and without voice-over (photos, no text) when there is no video
  return id
}

/** Reading time for a no-voice reel: ~15 characters per second, 8–40 s. */
export function readingSeconds(text: string): number {
  const chars = text.replace(/\s+/g, ' ').trim().length
  return Math.max(8, Math.min(40, chars / 15 + 2))
}

/** Seçim yapılmadığında video tarzı; null = kategori kartı. */
export function chooseVideoStyle(s: { videos: number; photos: number; sensitive?: boolean; breaking?: boolean; categoryId?: string | null }): ReelTemplateId | null {
  const d = defaultTemplateFor(s)
  return d.template === 'kart' ? null : d.template
}

export type DefaultTemplateChoice = {
  template: ReelTemplateId | 'kart'
  /** 'off' = müziksiz (editör onay ekranında açıkça «Müzikli» demedikçe) */
  music: 'on' | 'off'
  /** hassas haber: olay anı videosu kullanılmaz, yalnız fotoğraf / düz kart */
  neutralMedia: boolean
}

/**
 * KATEGORİ KURALI: kullanıcı şablon seçmediğinde. Öncelik: hassas → video → son dakika → malzeme yok → kategori tasarımı.
 *  - adı bilinen kişinin vefatı (kaza / olay değil), fotoğraf varsa: Sessiz Anma ya da Son Perde, müziksiz
 *  - diğer hassas haber (ölüm, ağır asayiş, afet, çocuk): Kategori Kartı, müziksiz, olay videosu yok
 *  - video varsa: Sosyal Haber (haberin kendi sesi + anlatım + kendi sesi)
 *  - son dakika, siyaset, trafik kazası ve yangın müziksiz (müzik habere yorum katmasın)
 *  - görsel / video yok: Kategori Kartı (teknoloji görselsiz de çalışır)
 *  - diğerleri: haberin kategori tasarımı (designFor)
 */
export function defaultTemplateFor(s: { videos: number; photos: number; sensitive?: boolean; breaking?: boolean; categoryId?: string | null; headline?: string | null; summary?: string | null }): DefaultTemplateChoice {
  const pick = (template: ReelTemplateId | 'kart', music: 'on' | 'off' = 'on', neutralMedia = false): DefaultTemplateChoice => ({ template, music, neutralMedia })
  // VEFAT (18 Ara 2026): adı bilinen kişinin olaysız vefatı kendi ağırbaşlı tasarımıyla, müziksiz, yalnız fotoğrafla
  const d = designFor(s)
  if ((d === 'vefat' || d === 'sanatci_vefat') && s.photos > 0) return pick(`d_${d}`, 'off', true)
  if (s.sensitive) return pick('kart', 'off', true)
  if (s.videos > 0) return pick('sosyal_haber', 'off')
  if (d === 'son_dakika') return pick('d_son_dakika', 'off')
  const quiet = d === 'siyaset' || d === 'kaza' || d === 'yangin'
  if (s.photos < 1 && d !== 'teknoloji') return pick('kart', quiet ? 'off' : 'on')
  return pick(`d_${d}`, quiet ? 'off' : 'on')
}

/** Stüdyo / paylaşımda seçilebilen video tarzları («auto» = AI medya editörü seçer). */
export const VIDEO_STYLE_CHOICES: Array<{ id: 'auto' | ReelTemplateId | 'kart'; label: string }> = [
  { id: 'auto', label: 'AI önerisi (varsayılan) — habere göre' },
  { id: 'orijinal_filigran', label: 'Orijinal Video + Filigran — kendi sesi ve süresi, girişte açıklama' },
  { id: 'sosyal_haber', label: 'Sosyal Haber — orijinal ses + anlatım (videolu haber)' },
  { id: 'sahadan', label: 'Sahadan — önce orijinal ses, sonra anlatım' },
  { id: 'standart', label: 'Standart Haber — kategori tasarımı, seslendirmeli, müzikli' },
  { id: 'altyazili', label: 'Altyazılı Haber — kategori tasarımı, müzikli, seslendirmesiz' },
  { id: 'altyazili_orijinal', label: 'Orijinal Ses + Altyazı — kategori tasarımı' },
  { id: 'kart', label: 'Kategori kartı — seslendirmeli' },
  { id: 'montaj_cizgili', label: 'Çizgili Manşet — seslendirmeli, gazete yazısı' },
  { id: 'orijinal', label: 'Orijinal Ses — yazısız video' },
  ...CATEGORY_DESIGNS.map((d) => ({ id: `d_${d.id}` as const, label: `${d.name} — seslendirmeli` })),
]
