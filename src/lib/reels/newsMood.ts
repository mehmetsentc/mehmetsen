/**
 * HABER HİSSİ → MÜZİK (Aralık 2026)
 *
 * Her habere, hissini veren kendi stok altyapımızdan biri seçilir (hepsi kodla üretilmiş,
 * özgün: scripts/reels-audio). Bütün haber videolarında varsayılan budur; stüdyoda elle
 * seçilen müzik, kayıtlı seslendirme kartı müziği ve «müziksiz» seçimi her zaman önce gelir.
 *
 * Öncelik: hüzün (vefat/anma) › son dakika › gerilim (asayiş/kaza/afet/kriz) › neşe (bayram,
 * festival, zafer) › umut (başarı, yardım, açılış) › merak (keşif, tarih, bilim) › kategori.
 * Saf modül (I/O yok).
 */

export const MOOD_BEDS = ['huzunlu', 'sondakika', 'gergin', 'neseli', 'umut', 'gizem', 'teknoloji', 'enerjik', 'kurumsal', 'sakin', 'akustik', 'lofi', 'modern'] as const
export type MoodBed = (typeof MOOD_BEDS)[number]

export const MOOD_LABEL: Record<MoodBed, string> = {
  huzunlu: 'Hüzünlü',
  sondakika: 'Son dakika',
  gergin: 'Gergin',
  neseli: 'Neşeli',
  umut: 'Umut verici',
  gizem: 'Merak / gizem',
  teknoloji: 'Teknoloji',
  enerjik: 'Enerjik',
  kurumsal: 'Kurumsal',
  sakin: 'Sakin',
  akustik: 'Akustik',
  lofi: 'Lo-fi',
  modern: 'Modern',
}

export type NewsMoodInput = {
  categoryId?: string | null
  title?: string | null
  summary?: string | null
  body?: string | null
  breaking?: boolean
  /** lib/social/sensitiveNews classifySensitivity sonucu */
  sensitivity?: { level: number; reasons: string[] } | null
}

export type NewsMood = {
  music: MoodBed
  /** Haberin kendisinden çıkan bir his mi (true) yoksa yalnız kategori varsayılanı mı (false)? */
  specific: boolean
  reason: string
}

function fold(t: string): string {
  return ` ${t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ')} `
}
/** Kelime başı eşleşme: «sel» → « sel», « selde» (ama «tesel» değil). */
const hits = (hay: string, words: string[]) => words.filter((w) => hay.includes(` ${w}`)).length

const HUZUN = ['hayatini kaybet', 'vefat', 'olumu ', 'olum ', 'cenaze', 'taziye', 'sehit', 'anma toren', 'aniliyor', 'anildi', 'yasa bogul', 'son yolculug', 'topraga veril', 'defnedil', 'kaybettik']
const GERILIM = ['kaza ', 'kazada', 'kazasi', 'kazaya', 'kazalar', 'carpis', 'devrildi', 'yangin', 'alevler', 'patlama', 'deprem', 'sarsinti', 'sel ', 'selde', 'heyelan', 'firtina', 'kasirga', 'tsunami', 'saldiri', 'silahli', 'bicak', 'cinayet', 'savasta', 'savas ucag', 'ates acti', 'gozalti', 'tutuklan', 'operasyon', 'yakalandi', 'supheli', 'kacakcilik', 'uyusturucu', 'dolandiric', 'gasp', 'hirsiz', 'kayip ', 'kayboldu', 'arama kurtarma', 'mahsur', 'yarali', 'agir yarali', 'catisma', 'fuze', 'bombardiman', 'rehine', 'tehdit', 'alarm', 'tahliye', 'kriz', 'gerilim', 'protesto', 'zehirlen', 'salgin']
const NESE = ['bayram', 'festival', 'senlik', 'kutlama', 'kutladi', 'konser', 'dugun', 'sampiyon', 'kupa', 'zafer', 'galibiyet', 'kazandi', 'madalya', 'rekor', 'yilbasi', 'karnaval', 'eglence', 'coskuy', 'coskulu', 'dans']
const UMUT = ['basari', 'basardi', 'odul', 'burs', 'bagis', 'yardim eli', 'yardim kampanya', 'gonullu', 'destek', 'kurtarildi', 'hayata dond', 'iyilesti', 'sifa', 'mezun', 'acilis', 'acildi', 'hizmete gir', 'temel atma', 'fidan', 'agaclandir', 'yesil', 'umut', 'ilk kez', 'tamamlandi', 'kardes', 'dayanisma', 'sevindir', 'mutlu son']
const MERAK = ['kesfedildi', 'kesif', 'gizem', 'gizemli', 'arkeolog', 'kazi ', 'kazilar', 'antik', 'tarihi eser', 'yuzyillik', 'yillik tarih', 'ortaya cikti', 'bilim insan', 'arastirmaci', 'fosil', 'mumya', 'define', 'ilginc', 'merak', 'sasirt', 'ilk kez goruntulen', 'nadir ']
const TEKNO = ['yapay zeka', 'robot', 'uzay', 'roket', 'uydu', 'yazilim', 'teknoloji', 'akilli telefon', 'elektrikli arac', 'siber', 'cip ', 'kuantum', 'nasa', 'tusas', 'insansiz hava']

function byCategory(cat: string): { music: MoodBed; reason: string } {
  if (/spor|futbol|basketbol|voleybol|hentbol|tenis|atletizm|gures|motor|yuzme|karate/.test(cat)) return { music: 'enerjik', reason: 'spor' }
  if (/teknoloji|bilim|uzay|otomobil|oyun/.test(cat)) return { music: 'teknoloji', reason: 'teknoloji' }
  if (/ekonomi|finans|borsa|emlak|enerji|kariyer|siyaset/.test(cat)) return { music: 'kurumsal', reason: 'ekonomi/siyaset' }
  if (/asayis/.test(cat)) return { music: 'gergin', reason: 'asayiş' }
  if (/deprem|afet/.test(cat)) return { music: 'gergin', reason: 'afet' }
  if (/magazin/.test(cat)) return { music: 'akustik', reason: 'magazin' }
  if (/kultur|sanat|sinema|tiyatro|konser|festival|etkinlik/.test(cat)) return { music: 'lofi', reason: 'kültür-sanat' }
  if (/tarim|hayvan/.test(cat)) return { music: 'akustik', reason: 'tarım' }
  if (/saglik|egitim|meteoroloji|hava/.test(cat)) return { music: 'sakin', reason: 'bilgi' }
  if (/tarih|arkeoloji/.test(cat)) return { music: 'gizem', reason: 'tarih' }
  if (/turizm|gezi|yasam/.test(cat)) return { music: 'akustik', reason: 'gezi/yaşam' }
  return { music: 'modern', reason: 'genel' }
}

/** Haberin hissine göre altyapı. */
export function moodForNews(input: NewsMoodInput): NewsMood {
  const cat = fold(input.categoryId ?? '').trim()
  // başlık ağırlıklı: başlık iki kez sayılır, metnin yalnız başı okunur
  const title = fold(input.title ?? '')
  const text = fold(`${input.title ?? ''} ${input.title ?? ''} ${input.summary ?? ''} ${(input.body ?? '').slice(0, 600)}`)
  const sens = input.sensitivity?.level ?? 0
  const death = !!input.sensitivity?.reasons?.some((r) => /ölüm|olum|vefat/i.test(r))

  if (death || sens >= 3 || hits(title, HUZUN) > 0) return { music: 'huzunlu', specific: true, reason: 'vefat / anma' }
  if (input.breaking) return { music: 'sondakika', specific: true, reason: 'son dakika' }
  const g = hits(text, GERILIM)
  if (sens >= 2 || /asayis|deprem|afet/.test(cat) || g >= 2 || hits(title, GERILIM) > 0) return { music: 'gergin', specific: true, reason: 'gerilim' }

  const n = hits(text, NESE)
  const u = hits(text, UMUT)
  const m = hits(text, MERAK)
  const t = hits(text, TEKNO)
  const cat0 = byCategory(cat)
  // spor: zafer/kupa → neşeli, aksi halde enerjik
  if (cat0.reason === 'spor') return n > 0 ? { music: 'neseli', specific: true, reason: 'spor zaferi' } : { ...cat0, specific: false }
  const best = Math.max(n, u, m, t)
  if (best > 0) {
    if (n === best) return { music: 'neseli', specific: true, reason: 'kutlama / neşe' }
    if (u === best) return { music: 'umut', specific: true, reason: 'umut / başarı' }
    if (t === best) return { music: 'teknoloji', specific: true, reason: 'teknoloji' }
    return { music: 'gizem', specific: true, reason: 'merak / keşif' }
  }
  return { ...cat0, specific: cat0.music !== 'modern' }
}

/** Birden çok haberden tek video (Tek videoda): en sık his; eşitlikte ilk haberin hissi. */
export function moodForMany(items: NewsMoodInput[]): NewsMood {
  if (!items.length) return { music: 'modern', specific: false, reason: 'genel' }
  const moods = items.map(moodForNews)
  // hüzünlü bir haber varsa bütün videoyu neşeli yapmayalım: hüzün tek başına yetmez ama
  // neşe/enerji seçimini sakine çeker
  const count = new Map<MoodBed, number>()
  for (const x of moods) count.set(x.music, (count.get(x.music) ?? 0) + (x.specific ? 2 : 1))
  let best = moods[0]!
  for (const x of moods) if ((count.get(x.music) ?? 0) > (count.get(best.music) ?? 0)) best = x
  if (moods.some((x) => x.music === 'huzunlu') && (best.music === 'neseli' || best.music === 'enerjik')) return { music: 'sakin', specific: true, reason: 'karışık (vefat haberi var)' }
  return best
}
