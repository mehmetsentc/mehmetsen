/**
 * Yerel haber alt kategorisi — anahtar kelime ile (yapay zekâ çağrısı yok, ücretsiz).
 *
 * Neden: otomatik hatta yerel alt kategori yapay zekâsı maliyet kısıtıyla çoğu zaman
 * kapalı; haber «yerel-haber» kalıyor ve editör elle düzeltiyor (Aralık 2026 ölçümü:
 * 1000 düzeltmenin 121'i yerel-haber → yerel-asayis, 19'u → yerel-meteoroloji,
 * 18'i → yerel-yasam, 15'i → yerel-siyaset).
 *
 * Temkinli: güçlü işaret yoksa null döner (mevcut davranış sürer).
 */

function fold(t: string): string {
  return ` ${t
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `
}

type Rule = { id: string; words: string[] }

/** Sıra = eşitlikte öncelik. Kelimeler kelime başından eşleşir («gozaltina» ⊂ «gozalti»). */
const RULES: Rule[] = [
  {
    id: 'yerel-asayis',
    words: ['gozalti', 'tutuklan', 'tutuklama', 'bicak', 'silahli', 'silahla', 'cinayet', 'oldurul', 'olduren', 'trafik kazasi', 'kazada', 'kaza yapti', 'devrildi', 'carpisti', 'carpismasi', 'yaralandi', 'yaralanan', 'hayatini kaybetti', 'operasyon', 'uyusturucu', 'hirsiz', 'hirsizlik', 'gasp', 'darp', 'firari', 'jandarma', 'kavga', 'saldiri', 'saldirgan', 'supheli', 'ceset', 'cesedi', 'bogul', 'dolandirici', 'kacak', 'emniyet mudurlugu', 'polis ekipleri', 'olay yerine'],
  },
  {
    id: 'yerel-meteoroloji',
    words: ['meteoroloji', 'hava durumu', 'kar yagisi', 'kar yagis', 'sagnak', 'yagmur', 'firtina', 'kuvvetli ruzgar', 'sicaklik', 'sicakliklar', 'don olayi', 'buzlanma', 'sis', 'dolu yag', 'sari kod', 'turuncu kod', 'kirmizi kod', 'hava sicakligi', 'kar kalinligi', 'kar gun', 'kar etkisi', 'kar etkisini', 'kar bekleniyor'],
  },
  {
    id: 'yerel-duyuru',
    words: ['su kesintisi', 'elektrik kesintisi', 'dogalgaz kesintisi', 'kesinti yasanacak', 'planli kesinti', 'trafige kapatilacak', 'trafige kapali', 'duyurdu ki', 'ihale ilani', 'resmi ilan'],
  },
  {
    id: 'yerel-egitim',
    words: ['okul', 'ogrenci', 'ogretmen', 'universite', 'lise', 'ilkokul', 'ortaokul', 'anaokulu', 'milli egitim', 'lgs', 'yks', 'karne', 'mezuniyet'],
  },
  {
    id: 'yerel-saglik',
    words: ['hastane', 'doktor', 'hekim', 'saglik mudurlugu', 'ameliyat', 'hasta', 'asi', 'tedavi', 'ambulans', 'acil servis'],
  },
  {
    id: 'yerel-tarim',
    words: ['ciftci', 'hasat', 'tarim', 'sera', 'zeytin', 'findik', 'bugday', 'hayvancilik', 'uretici', 'tarla', 'bag bozumu', 'sut ureticisi', 'kooperatif'],
  },
  {
    id: 'yerel-siyaset',
    words: ['belediye meclisi', 'meclis toplantisi', 'ak parti', 'chp', 'mhp', 'iyi parti', 'dem parti', 'yeniden refah', 'milletvekili', 'il baskani', 'ilce baskani', 'secim', 'aday'],
  },
  {
    id: 'yerel-festival',
    words: ['festival', 'senlik'],
  },
  {
    id: 'yerel-kultur',
    words: ['sergi', 'muze', 'kultur sanat', 'kitap fuari', 'sempozyum'],
  },
  {
    id: 'yerel-spor',
    words: ['mac', 'turnuva', 'sampiyona', 'sporcu', 'antrenman', 'madalya', 'lig'],
  },
]

/** Kısa kelimeler (≤ 4 harf) tam kelime + yaygın ek ile eşleşir: «sis» «sistem»i, «mac» «macera»yı yakalamaz. */
const SUFFIX = '(?:[aeiu]|[dt][ae]|[dt]an|[dt]en|n?in|n?un|lar|ler|lari|leri|nda|nde|ndan|nden|yi|yu|ya|ye)?'
const matchers = new Map<string, (hay: string) => boolean>()
function matcher(w: string): (hay: string) => boolean {
  let m = matchers.get(w)
  if (!m) {
    if (w.length <= 4) {
      const re = new RegExp(` ${w}${SUFFIX} `)
      m = (hay) => re.test(hay)
    } else m = (hay) => hay.includes(` ${w}`)
    matchers.set(w, m)
  }
  return m
}
function countHits(hay: string, words: string[]): number {
  let n = 0
  for (const w of words) if (matcher(w)(hay)) n++
  return n
}

/**
 * Başlıkta 1 güçlü işaret (×2 ağırlık) ya da gövdede 2 işaret gerekir; en yüksek puan kazanır.
 */
export function inferYerelSubcategoryFromText(title: string, body = ''): string | null {
  const t = fold(title)
  const b = fold(body.slice(0, 2500))
  let best: { id: string; score: number } | null = null
  for (const r of RULES) {
    const score = countHits(t, r.words) * 2 + countHits(b, r.words)
    if (score >= 2 && (!best || score > best.score)) best = { id: r.id, score }
  }
  return best?.id ?? null
}
