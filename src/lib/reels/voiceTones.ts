/**
 * Seslendirme tarzları — haber kategorisine / hassasiyetine göre okuma kartı (Aralık 2026).
 *
 * Her kart: varsayılan ses (WaveNet), tonlama, AI yazım talimatı, Gemini-TTS okuma talimatı, hız
 * çarpanı ve müzik tercihi. Kart haberden otomatik
 * seçilir (vefat > afet > asayiş > son dakika > kategori). Editör kartın talimatını, hızını ve
 * müziğini Reels ayarlarından değiştirebilir (voiceTones), kart seçimi kuralı değişmez.
 * Saf modül (I/O yok).
 */
import type { ReelMusic } from './reelOptions'
import type { ProsodyMood } from './newsProsody'

export const VOICE_TONE_IDS = ['vefat', 'afet', 'asayis', 'sondakika', 'spor', 'tarim', 'ekonomi', 'siyaset', 'saglik', 'egitim', 'hava', 'magazin', 'kultur', 'teknoloji', 'yerel', 'genel'] as const
export type VoiceToneId = (typeof VOICE_TONE_IDS)[number]

export type VoiceTone = {
  label: string
  /** Gemini-TTS «nasıl okunsun» talimatı (≤ 400 karakter). */
  prompt: string
  /** AI seslendirme metni yazarına kategori talimatı (≤ 400 karakter). */
  script: string
  /** Varsayılan Google sesi (WaveNet: Standard ile aynı fiyat, 4 $/1M karakter, ayda 4M ücretsiz). */
  voice: string
  /** Tonlama: lively = giriş yükselir; calm = yükselme yok, uzun nefes aralığı. */
  mood: ProsodyMood
  /** Sunucu hızına çarpan (0.95–1.15). Duygu yavaşlatmayla verilmez. */
  rateFactor: number
  /** 'auto' = haber kuralı; 'none' = müzik yok. */
  music: ReelMusic
}

const ANCHOR = 'Uluslararası haber kanallarındaki deneyimli bir spiker gibi oku: akıcı, net, kendinden emin. '
/** tr-TR WaveNet: A, C, D kadın · B, E erkek */
export const VOICE_TONES: Record<VoiceToneId, VoiceTone> = {
  vefat: { label: 'Vefat / ölüm', voice: 'tr-TR-Wavenet-B', mood: 'calm', rateFactor: 0.97, music: 'none',
    prompt: ANCHOR + 'Ton alçak ve saygılı; ses yavaşlamaz, cümle aralarında kısa sessizlik olur. Heyecan ve dramatik vurgu yok.',
    script: 'Saygılı, sade ve ölçülü yaz. Ölüm ayrıntısına girme; kim, nerede, ne oldu bilgisini yalın ver. Son cümle cenaze/taziye bilgisi varsa onu söylesin.' },
  afet: { label: 'Deprem / afet', voice: 'tr-TR-Wavenet-E', mood: 'calm', rateFactor: 0.99, music: 'none',
    prompt: ANCHOR + 'Sakin ve güven veren; büyüklük, saat ve yer bilgisi net. Panik yaratma.',
    script: 'İlk cümle: büyüklük, yer, saat. Sonra can kaybı/hasar bilgisi (yalnızca resmî açıklamada varsa) ve yetkililerin uyarısı. Panik dili yok.' },
  asayis: { label: 'Asayiş', voice: 'tr-TR-Wavenet-B', mood: 'calm', rateFactor: 1.0, music: 'sakin',
    prompt: ANCHOR + 'Soğukkanlı ve tarafsız; abartı ve yargı tonu yok.',
    script: 'Tarafsız adli haber dili: «iddia edilen», «gözaltına alınan», «şüpheli». Suçluluk ima etme, olay anlatımında ayrıntıya boğma.' },
  sondakika: { label: 'Son dakika', voice: 'tr-TR-Wavenet-D', mood: 'lively', rateFactor: 1.07, music: 'auto',
    prompt: ANCHOR + 'Son dakika enerjisiyle: ilk cümle vurgulu ve yükselen, devamı kısa ve kesin.',
    script: 'İlk cümle haberin kendisi (ne oldu) — kanca gibi. Kısa cümleler, şimdiki zaman hissi; sonda «gelişmeleri aktarmaya devam edeceğiz» gibi kalıp yok.' },
  spor: { label: 'Spor', voice: 'tr-TR-Wavenet-E', mood: 'lively', rateFactor: 1.08, music: 'auto',
    prompt: ANCHOR + 'Canlı bir spor spikeri gibi; skor ve yıldız oyuncu adında vurgu, tempo yüksek.',
    script: 'Önce sonuç ve skor, sonra maçın kırılma anı ve yıldızı, en son puan durumu/sonraki maç. Canlı ama abartısız.' },
  tarim: { label: 'Tarım', voice: 'tr-TR-Wavenet-C', mood: 'lively', rateFactor: 1.02, music: 'akustik',
    prompt: ANCHOR + 'Sıcak ve anlaşılır; ürün, fiyat ve verim bilgisi net.',
    script: 'Üreticiye dokunan bilgi önce: ürün, fiyat, verim, destek. Sade köy-kasaba dili değil, net haber dili.' },
  ekonomi: { label: 'Ekonomi', voice: 'tr-TR-Wavenet-B', mood: 'lively', rateFactor: 1.03, music: 'kurumsal',
    prompt: ANCHOR + 'Ağırbaşlı ve açıklayıcı; rakam ve yüzdelerde hafif vurgu.',
    script: 'Önce rakam ve değişim (ne kadar arttı/düştü), sonra cebimize etkisi, en son kimin açıkladığı. Jargonu bir cümlede aç.' },
  siyaset: { label: 'Siyaset', voice: 'tr-TR-Wavenet-A', mood: 'calm', rateFactor: 1.03, music: 'kurumsal',
    prompt: ANCHOR + 'Tamamen tarafsız ve düz; hiçbir tarafa yakınlık sezdiren vurgu yok.',
    script: 'Kim ne dedi, sahibine atfederek. Tarafların sözlerine eşit mesafe; sıfat ve yorum yok.' },
  saglik: { label: 'Sağlık', voice: 'tr-TR-Wavenet-C', mood: 'lively', rateFactor: 1.01, music: 'sakin',
    prompt: ANCHOR + 'Sakin, güven veren ve açıklayıcı; korku yaratmadan.',
    script: 'Önce ne değişti/ne öneriliyor, sonra kimi ilgilendiriyor, uzman veya kurum açıklaması. Korku dili ve kesin tedavi vaadi yok.' },
  egitim: { label: 'Eğitim', voice: 'tr-TR-Wavenet-A', mood: 'lively', rateFactor: 1.04, music: 'sakin',
    prompt: ANCHOR + 'Anlaşılır ve düzenli; tarih ve sınav adlarında net.',
    script: 'Veli ve öğrenci için ne değişiyor: tarih, sınav, başvuru. Pratik bilgi önce.' },
  hava: { label: 'Hava durumu', voice: 'tr-TR-Wavenet-D', mood: 'lively', rateFactor: 1.04, music: 'sakin',
    prompt: ANCHOR + 'Net ve akıcı; sıcaklık, uyarı rengi ve saatler tane tane.',
    script: 'Önce uyarı ve etkilenecek yerler, sonra sıcaklık/yağış ve saat aralığı, en son öneri.' },
  magazin: { label: 'Magazin', voice: 'tr-TR-Wavenet-C', mood: 'lively', rateFactor: 1.06, music: 'auto',
    prompt: ANCHOR + 'Samimi ve gülümseyen; hafif neşeli vurgu.',
    script: 'Merak uyandıran giriş, sonra haberdeki bilgi. Dedikodu, yorum ve iddia yok.' },
  kultur: { label: 'Kültür-sanat', voice: 'tr-TR-Wavenet-A', mood: 'lively', rateFactor: 1.03, music: 'lofi',
    prompt: ANCHOR + 'Zarif ve ilgi uyandıran; eser ve sanatçı adlarında özen.',
    script: 'Ne, kim, nerede, ne zaman; okuyucuyu davet eden ama reklam olmayan bir kapanış.' },
  teknoloji: { label: 'Teknoloji', voice: 'tr-TR-Wavenet-E', mood: 'lively', rateFactor: 1.06, music: 'modern',
    prompt: ANCHOR + 'Modern, net ve meraklı; ürün ve şirket adları doğal telaffuzla.',
    script: 'İlk cümle: ne yeni, kime ne kazandırıyor. Teknik terimi tek cümlede aç; fiyat/tarih varsa net ver.' },
  yerel: { label: 'Yerel haber', voice: 'tr-TR-Wavenet-D', mood: 'lively', rateFactor: 1.04, music: 'auto',
    prompt: ANCHOR + 'Yakın ve samimi bir yerel sunucu; mahalle ve ilçe adları doğru.',
    script: 'Yer adı ilk cümlede; mahalleliyi doğrudan ilgilendiren bilgi önce (yol, su, etkinlik, karar).' },
  genel: { label: 'Genel haber', voice: 'tr-TR-Wavenet-A', mood: 'lively', rateFactor: 1.04, music: 'auto',
    prompt: ANCHOR + 'Ciddi, net, güven veren; giriş cümlesi vurgulu, kapanış inen tonda.',
    script: 'Klasik ters piramit: ne oldu, nerede, kim; sonra ayrıntı ve açıklamalar; son durumla kapat.' },
}

function fold(t: string): string {
  return ` ${t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ')} `
}
const has = (hay: string, words: string[]) => words.some((w) => hay.includes(` ${w}`))

const AFET = ['deprem', 'sarsinti', 'afad', 'sel ', 'selde', 'heyelan', 'cig ', 'orman yangini', 'tsunami', 'kasirga']

/**
 * Haber için okuma kartı. Öncelik: vefat (hassas sınıflandırıcı «ölüm» ya da seviye 3) → afet → asayiş → son dakika → kategori.
 * sensitivity: lib/social/sensitiveNews classifySensitivity sonucu.
 */
export function toneForNews(input: { categoryId: string; title: string; summary?: string; breaking?: boolean; sensitivity?: { level: number; reasons: string[] } }): VoiceToneId {
  const cat = (input.categoryId || '').toLowerCase()
  const text = fold(`${input.title} ${input.summary ?? ''}`)
  const sens = input.sensitivity?.level ?? 0
  if (sens >= 3 || input.sensitivity?.reasons.includes('ölüm')) return 'vefat'
  if (/deprem|afet/.test(cat) || has(text, AFET)) return 'afet'
  if (/asayis/.test(cat) || sens >= 2) return 'asayis'
  if (input.breaking) return 'sondakika'
  if (/spor|futbol|basketbol|voleybol|hentbol|tenis|atletizm|gures|motor|yuzme|karate/.test(cat)) return 'spor'
  if (/tarim/.test(cat)) return 'tarim'
  if (/ekonomi|finans|borsa|emlak|enerji|kariyer/.test(cat)) return 'ekonomi'
  if (/siyaset/.test(cat)) return 'siyaset'
  if (/saglik/.test(cat)) return 'saglik'
  if (/egitim/.test(cat)) return 'egitim'
  if (/meteoroloji|hava/.test(cat)) return 'hava'
  if (/magazin/.test(cat)) return 'magazin'
  if (/kultur|sinema|tiyatro|konser|festival|sanat/.test(cat)) return 'kultur'
  if (/teknoloji|bilim|otomobil|oyun/.test(cat)) return 'teknoloji'
  if (cat.startsWith('yerel')) return 'yerel'
  return 'genel'
}

/** Kayıtlı düzenlemeler (Reels ayarları → voiceTones). Geçersiz alanlar atılır. */
export type VoiceToneOverrides = Partial<Record<VoiceToneId, Partial<Pick<VoiceTone, 'prompt' | 'script' | 'voice' | 'rateFactor' | 'music'>>>>

const MUSIC_OK = new Set<string>(['sakin', 'modern', 'akustik', 'kurumsal', 'enerjik', 'sondakika', 'lofi', 'none', 'auto'])
export function parseVoiceToneOverrides(raw: unknown): VoiceToneOverrides {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: VoiceToneOverrides = {}
  for (const id of VOICE_TONE_IDS) {
    const v = r[id]
    if (!v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>
    const item: NonNullable<VoiceToneOverrides[VoiceToneId]> = {}
    if (typeof o.prompt === 'string' && o.prompt.trim()) item.prompt = o.prompt.trim().slice(0, 400)
    if (typeof o.script === 'string' && o.script.trim()) item.script = o.script.trim().slice(0, 400)
    if (typeof o.voice === 'string' && /^tr-TR-[A-Za-z0-9-]{3,40}$/.test(o.voice)) item.voice = o.voice
    const rf = Number(o.rateFactor)
    // 3 Ara 2026: yavaş okuma yapay duruyordu — alt sınır 0,95 (eski kayıtlı 0,88 de 0,95'e çekilir)
    if (Number.isFinite(rf)) item.rateFactor = Math.min(1.15, Math.max(0.95, Math.round(rf * 100) / 100))
    if (typeof o.music === 'string' && MUSIC_OK.has(o.music)) item.music = o.music as ReelMusic
    if (Object.keys(item).length) out[id] = item
  }
  return out
}

export function resolveVoiceTone(id: VoiceToneId, overrides?: VoiceToneOverrides): VoiceTone {
  return { ...VOICE_TONES[id], ...(overrides?.[id] ?? {}) }
}

/**
 * Kategori sesi atanmamışsa o kategorideki sıradan bir haberi okuyacak ses (önerilen ses).
 * Vefat / afet / asayiş haberleri yine kendi sakin sesine geçer; bu yüzden önerilen yapılandırma
 * kategoriyi boş (otomatik) bırakmaktır, bu fonksiyon panelde «otomatik: …» etiketini verir.
 */
export function autoVoiceForCategory(categoryId: string, overrides?: VoiceToneOverrides): { voice: string; toneId: VoiceToneId; label: string } {
  const toneId: VoiceToneId = categoryId === 'son-dakika' ? 'sondakika' : toneForNews({ categoryId, title: '' })
  const t = resolveVoiceTone(toneId, overrides)
  return { voice: t.voice, toneId, label: t.label }
}
