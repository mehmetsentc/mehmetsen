/**
 * REELS-T1 — NaHaber Reels şablonları (pure; safe for client, services and tests).
 *
 * A template = how the sound runs (audioMode) + how the words appear (textStyle) +
 * the theme music. Every template uses the same NaHaber brand (logo, navy, red, fonts);
 * only the storytelling changes, so different kinds of news get different reels.
 */
import type { ReelMusic, ReelStyle } from './reelOptions'

/**
 * - voice_then_video: the presenter tells the story, then the story's own video sound (≤ 12 s)
 * - video_then_voice: the video's original sound opens the reel, then it is turned down and the presenter tells the story
 * - video_only: no voice-over — the video's original sound only, the story on screen as text
 * - music_only: no voice-over — theme music under on-screen text (photos or muted video)
 */
export type ReelAudioMode = 'voice_then_video' | 'video_then_voice' | 'video_only' | 'music_only' | 'video5_then_voice'
/**
 * captions = the spoken sentence · typewriter = letters typed one by one · ticker = scrolling news band ·
 * intro = REELS-16: the headline only for the first 3 s, then the clean original video (the story is in the post text) ·
 * clean = REELS-T2: no text at all — full-frame picture with only the faint drifting NaHaber watermark, no end card
 */
/** scenes = (Aralık 2026) haberin bütün video ve fotoğrafları sahne sahne; her sahnede bir haber cümlesi (sol alt, kırmızı imleç) */
export type ReelTextStyle = 'captions' | 'typewriter' | 'ticker' | 'intro' | 'clean' | 'akis' | 'vurgu' | 'gazete' | 'scenes'

export type ReelTemplateId = 'klasik' | 'sahadan' | 'orijinal' | 'daktilo' | 'sondakika' | 'spor' | 'analiz' | 'temiz' | 'temiz_orijinal' | 'akis' | 'vurgu' | 'gazete' | 'altyazili' | 'altyazili_orijinal' | 'standart' | 'konum'
  | 'akis_muzikli' | 'vurgu_muzikli' | 'gazete_muzikli'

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
}

export const REEL_TEMPLATES: ReelTemplate[] = [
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
    id: 'konum',
    label: 'Konum (81 İl)',
    description: 'Noktalı Türkiye haritasında haberin iline iğne düşer, başlık mercan kartta açılır; sahnelerde plaka ve konum merceği. Seslendirmeli, müzikli. Yerel haberler için.',
    audioMode: 'video5_then_voice',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    sceneLook: 'konum',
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
    id: 'akis',
    label: 'Akış',
    description: 'Tam ekran görüntü; büyük beyaz başlık, ardından ortada kelime kelime akan alt yazı. Yer · tarih damgası, hassas haberde uyarı. Gündem, asayiş, dünya.',
    audioMode: 'voice_then_video',
    textStyle: 'akis',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'vurgu',
    label: 'Vurgu',
    description: 'Bir-iki kelimelik dev, vurgulu alt yazı; rakam ve kilit kelime renkli. Hızlı geçişler. Spor, magazin, çarpıcı açıklamalar.',
    audioMode: 'voice_then_video',
    textStyle: 'vurgu',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'gazete',
    label: 'Gazete',
    description: 'Beyaz kutularda serif başlık (daktilo), siyah kutulu alt yazı, kategori etiketi. Sakin tempo. Siyaset, ekonomi, analiz, vefat.',
    audioMode: 'voice_then_video',
    textStyle: 'gazete',
    music: 'sakin',
    needsVideoAudio: false,
  },
  // YENİ ŞABLONLAR (Aralık 2026): mevcut haber tarzlarının seslendirmesiz, müzikli sürümleri. Seslendirme
  // olmadığında bu tarzlar zaten müzik kipine düşüyordu (renderDynamic); burada doğrudan seçilebilir.
  {
    id: 'akis_muzikli',
    label: 'Akış · Müzikli',
    description: 'Seslendirme yok. Akış düzeni: büyük başlık, ardından ortada kelime kelime akan haber cümleleri; altta haber müziği. Sessiz izlenen akış için.',
    audioMode: 'music_only',
    textStyle: 'akis',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'vurgu_muzikli',
    label: 'Vurgu · Müzikli',
    description: 'Seslendirme yok. Bir-iki kelimelik dev vurgulu yazılar, enerjik müzik ve hızlı geçişler. Spor, magazin, müzik haberleri.',
    audioMode: 'music_only',
    textStyle: 'vurgu',
    music: 'enerjik',
    needsVideoAudio: false,
  },
  {
    id: 'gazete_muzikli',
    label: 'Gazete · Sakin Müzik',
    description: 'Seslendirme yok. Gazete düzeninde serif başlık ve kutulu haber cümleleri, altta sakin müzik. Ekonomi, analiz, kültür.',
    audioMode: 'music_only',
    textStyle: 'gazete',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'klasik',
    label: 'Klasik Anlatım',
    description: 'Spiker haberi anlatır, ardından haberin kendi videosu sesiyle oynar.',
    audioMode: 'voice_then_video',
    textStyle: 'captions',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'sahadan',
    label: 'Sahadan',
    description: 'Önce videonun orijinal sesi duyulur; sonra ses kısılır ve haber anlatılır.',
    audioMode: 'video_then_voice',
    textStyle: 'captions',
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
    id: 'daktilo',
    label: 'Daktilo',
    description: 'Seslendirme yok. Müzik eşliğinde başlık ve özet daktilo gibi yazılır.',
    audioMode: 'music_only',
    textStyle: 'typewriter',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'sondakika',
    label: 'Son Dakika',
    description: 'Hızlı anlatım, son dakika müziği ve alt bantta kayan son dakika yazısı.',
    audioMode: 'voice_then_video',
    textStyle: 'ticker',
    music: 'sondakika',
    needsVideoAudio: false,
  },
  {
    id: 'spor',
    label: 'Spor',
    description: 'Önce tribün / saha sesi, sonra enerjik müzikle anlatım.',
    audioMode: 'video_then_voice',
    textStyle: 'captions',
    music: 'enerjik',
    needsVideoAudio: true,
  },
  {
    id: 'analiz',
    label: 'Analiz',
    description: 'Sakin anlatım; cümleler daktilo gibi ekrana yazılır.',
    audioMode: 'voice_then_video',
    textStyle: 'typewriter',
    music: 'sakin',
    needsVideoAudio: false,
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
]

const BY_ID = new Map(REEL_TEMPLATES.map((t) => [t.id, t]))

export function isReelTemplateId(v: unknown): v is ReelTemplateId {
  return typeof v === 'string' && BY_ID.has(v as ReelTemplateId)
}

export function reelTemplate(id: ReelTemplateId): ReelTemplate {
  return BY_ID.get(id)!
}

/** True when the template is made without a voice-over (no TTS is spent). */
export function templateHasVoice(t: Pick<ReelTemplate, 'audioMode'>): boolean {
  return t.audioMode === 'voice_then_video' || t.audioMode === 'video_then_voice' || t.audioMode === 'video5_then_voice'
}

/**
 * «Otomatik»: haberin türüne göre şablon (Aralık 2026 — haber tarzları).
 * Son dakika → Son Dakika · spor / magazin → Vurgu · siyaset / ekonomi / analiz / hassas → Gazete ·
 * diğer (gündem, asayiş, dünya, yerel) → Akış.
 */
export function recommendTemplate(s: { breaking?: boolean; style?: ReelStyle | null; hasVideo?: boolean; categoryId?: string | null; sensitive?: boolean }): ReelTemplateId {
  if (s.breaking) return 'sondakika'
  const c = (s.categoryId ?? '').toLocaleLowerCase('tr').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
  if (s.sensitive) return 'gazete'
  if (s.style === 'spor' || s.style === 'magazin' || /spor|futbol|basketbol|voleybol|magazin/.test(c)) return 'vurgu'
  if (s.style === 'analiz' || /siyaset|ekonomi|finans|borsa|analiz|saglik|egitim/.test(c)) return 'gazete'
  return 'akis'
}

/**
 * When the story has no video with audible sound, a template that needs it is made in
 * the nearest template that works — and the voice rule stays the same (a no-voice template
 * stays without voice-over).
 */
export function fallbackTemplate(id: ReelTemplateId): ReelTemplateId {
  if (id === 'sahadan') return 'klasik'
  // KATEGORİ KURALI (Aralık 2026): videosuz spor haberi sade Klasik yerine fotoğraflı Standart Haber
  if (id === 'spor') return 'standart'
  if (id === 'orijinal') return 'daktilo'
  if (id === 'altyazili_orijinal') return 'altyazili'
  // temiz_orijinal stays clean and without voice-over (photos, no text) when there is no video
  return id
}

/** Reading time for a no-voice reel: ~15 characters per second, 8–40 s. */
export function readingSeconds(text: string): number {
  const chars = text.replace(/\s+/g, ' ').trim().length
  return Math.max(8, Math.min(40, chars / 15 + 2))
}

/**
 * AI MEDYA EDİTÖRÜ (Aralık 2026) — «Otomatik» video tarzı haberin elindeki malzemeye göre seçilir:
 *  - hassas haber (vefat, ağır asayiş): Gazete (sakin, seslendirmeli)
 *  - haberde video varsa: Orijinal Ses + Altyazı (videolar kendi sesiyle; videoda duyulur ses yoksa
 *    render sırasında müzikli Altyazılı Haber'e düşer)
 *  - toplam 3+ görsel / video: Altyazılı Haber (bütün malzeme sahne sahne, müzikle)
 *  - daha az malzeme: null → mevcut kural (kategori kartı / türe göre şablon)
 */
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

function foldCat(c: string | null | undefined): string {
  return (c ?? '').toLocaleLowerCase('tr').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
}

/**
 * KATEGORİ KURALI (Aralık 2026, «Global haber reels şablonları» araştırması): kullanıcı şablon seçmediğinde.
 * Öncelik: hassas → son dakika → siyaset → malzeme yok → kategori → eldeki video / fotoğraf.
 *  - hassas (ölüm, ağır asayiş, afet, çocuk): Kategori Kartı, müziksiz, olay videosu yok
 *  - son dakika: Son Dakika (kayan bant), müziksiz
 *  - siyaset: Klasik, müziksiz (müzik habere yorum katmasın)
 *  - görsel / video yok: Kategori Kartı
 *  - yerel: Konum (81 İl) — harita açılışı + plaka; videoluysa ilk 5 sn olay yeri sesi; müziksiz
 *  - spor: videolu → Spor, değilse Standart
 *  - ekonomi: Analiz · magazin / müzik / kültür-sanat: Vurgu
 *  - diğerleri (genel, videolu, görselli): Standart Haber
 */
export function defaultTemplateFor(s: { videos: number; photos: number; sensitive?: boolean; breaking?: boolean; categoryId?: string | null }): DefaultTemplateChoice {
  const c = foldCat(s.categoryId)
  const pick = (template: ReelTemplateId | 'kart', music: 'on' | 'off' = 'on', neutralMedia = false): DefaultTemplateChoice => ({ template, music, neutralMedia })
  if (s.sensitive) return pick('kart', 'off', true)
  if (s.breaking || c === 'son-dakika') return pick('sondakika', 'off')
  if (/siyaset|secim|meclis/.test(c)) return pick('klasik', 'off')
  if (s.videos + s.photos < 1) return pick('kart')
  // KONUM (Aralık 2026): yerel haber «81 İl / Konum» şablonuyla (harita açılışı, plaka); videolu habere ilk 5 sn kendi sesi
  if (c.startsWith('yerel')) return pick('konum', 'off')
  if (/spor|futbol|basketbol|voleybol|tenis|formula/.test(c)) return pick(s.videos > 0 ? 'spor' : 'standart')
  if (/ekonomi|finans|borsa|piyasa/.test(c)) return pick('analiz')
  if (/magazin|muzik|kultur|sanat|eglence|sinema|dizi/.test(c)) return pick('vurgu')
  return pick('standart')
}

/** Stüdyo / paylaşımda seçilebilen video tarzları («auto» = AI medya editörü seçer). */
export const VIDEO_STYLE_CHOICES: Array<{ id: 'auto' | ReelTemplateId | 'kart'; label: string }> = [
  { id: 'auto', label: 'Otomatik (AI malzemeye göre seçer)' },
  { id: 'standart', label: 'Standart Haber — seslendirmeli, müzikli' },
  { id: 'konum', label: 'Konum (81 İl) — haritalı, seslendirmeli' },
  { id: 'altyazili', label: 'Altyazılı Haber — müzikli, seslendirmesiz' },
  { id: 'altyazili_orijinal', label: 'Orijinal Ses + Altyazı' },
  { id: 'kart', label: 'Kategori kartı — seslendirmeli' },
  { id: 'akis', label: 'Akış — seslendirmeli' },
  { id: 'gazete', label: 'Gazete — sakin, seslendirmeli' },
  { id: 'vurgu', label: 'Vurgu — seslendirmeli' },
  { id: 'daktilo', label: 'Daktilo — müzikli, seslendirmesiz' },
  { id: 'akis_muzikli', label: 'Akış · Müzikli — seslendirmesiz' },
  { id: 'vurgu_muzikli', label: 'Vurgu · Müzikli — seslendirmesiz' },
  { id: 'gazete_muzikli', label: 'Gazete · Sakin müzik — seslendirmesiz' },
  { id: 'orijinal', label: 'Orijinal Ses — yazısız video' },
]
