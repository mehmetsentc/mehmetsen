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
    // 'yagmur', 'sis', 'sicaklik' kaldırıldı: asayiş/yaşam haberlerinde de geçen tek kelimeler
    // 'kar gun', 'kar etkisi' kaldırıldı: kar tatili egitim haberlerinde yanliş öneriyordu
    words: ['meteoroloji', 'hava durumu', 'kar yagisi', 'kar yagis', 'sagnak yagis', 'kuvvetli yagmur', 'firtina uyarisi', 'kuvvetli ruzgar', 'don olayi', 'buzlanma uyarisi', 'dolu yag', 'sari kod', 'turuncu kod', 'kirmizi kod', 'hava sicakligi', 'kar kalinligi', 'kar bekleniyor', 'meteoroloji uyardı', 'meteoroloji acikladi'],
  },
  {
    id: 'yerel-duyuru',
    words: ['su kesintisi', 'elektrik kesintisi', 'dogalgaz kesintisi', 'kesinti yasanacak', 'planli kesinti', 'trafige kapatilacak', 'trafige kapali', 'duyurdu ki', 'ihale ilani', 'resmi ilan'],
  },
  {
    id: 'yerel-egitim',
    // 'kar tatili', 'uzaktan egitim' eklendi: meteoroloji ile çakışan eğitim haberleri için
    words: ['kar tatili', 'okul tatili', 'uzaktan egitim', 'yuz yuze egitim', 'egitim hayati', 'okula gidemiyor', 'okul kapandi', 'okul', 'ogrenci', 'ogretmen', 'universite', 'lise', 'ilkokul', 'ortaokul', 'anaokulu', 'milli egitim', 'lgs', 'yks', 'karne', 'mezuniyet'],
  },
  {
    id: 'yerel-saglik',
    words: ['hastane', 'doktor', 'hekim', 'saglik mudurlugu', 'ameliyat', 'hasta', 'asi', 'tedavi', 'ambulans', 'acil servis'],
  },
  {
    id: 'yerel-tarim',
    // 'zeytin' kaldırıldı: Zeytinburnu / Zeytindağ yer adlarında yanlış eşleşiyordu
    words: ['ciftci', 'hasat', 'tarim', 'zeytin ureticisi', 'zeytin hasati', 'zeytin bahcesi', 'findik', 'bugday', 'hayvancilik', 'uretici', 'tarla', 'bag bozumu', 'sut ureticisi', 'kooperatif'],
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

/** Kısa kelimeler (≤ 4 harf) tam kelime + yaygın ek ile eşleşir: «sis» «sistem»i, «mac» «macera»yı yakalamaz.
 *  Uzun kelimeler (> 4 harf) ek alabilir ama başka bir harf köküne devam edemez:
 *  «zeytin» «zeytinburnu»yu yakalamaz çünkü n'den sonra harf geliyor (tarim değil yer adı). */
const SUFFIX = '(?:[aeiu]|[dt][ae]|[dt]an|[dt]en|n?in|n?un|lar|ler|lari|leri|nda|nde|ndan|nden|yi|yu|ya|ye)?'
const matchers = new Map<string, (hay: string) => boolean>()
function matcher(w: string): (hay: string) => boolean {
  let m = matchers.get(w)
  if (!m) {
    // Çok kelimeli ifadeler tam eşleşme gerektirir (ör. 'kar tatili')
    if (w.includes(' ')) {
      m = (hay) => hay.includes(` ${w}`)
    } else if (w.length <= 4) {
      const re = new RegExp(` ${w}${SUFFIX} `)
      m = (hay) => re.test(hay)
    } else {
      // 5+ harfli tek kelime: ekler alabilir ama başka bir kök harfiyle devam edemez
      const re = new RegExp(` ${w}${SUFFIX}(?![a-z])`)
      m = (hay) => re.test(hay)
    }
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
