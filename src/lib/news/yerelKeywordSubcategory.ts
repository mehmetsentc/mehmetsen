/**
 * Yerel haber alt kategorisi — anahtar kelime ile (yapay zekâ çağrısı yok, ücretsiz).
 *
 * Neden: otomatik hatta yerel alt kategori yapay zekâsı maliyet kısıtıyla çoğu zaman
 * kapalı; haber «yerel-haber» kalıyor ve editör elle düzeltiyor (Aralık 2026 ölçümü:
 * 1000 düzeltmenin 121'i yerel-haber → yerel-asayis, 19'u → yerel-meteoroloji,
 * 18'i → yerel-yasam, 15'i → yerel-siyaset).
 *
 * Temkinli: güçlü işaret yoksa null döner (mevcut davranış sürer).
 *
 * KATEGORİ REHBERİ (src/lib/news/categoryGuide.ts): OLAY belirler, yer/kişi belirlemez.
 * Aralık 2026 düzeltmesi: «öğrenci yurdunda yangın» eğitim, «kazada yaralılar hastaneye kaldırıldı»
 * sağlık öneriliyordu. Artık (1) yangın/itfaiye/tahliye/patlama/tutuklama gibi olay kelimeleri asayiş,
 * (2) «hastaneye kaldırıldı / sağlık ekipleri / tedavi altına alındı» gibi SONUÇ ifadeleri sağlık sayılmaz,
 * (3) belirgin bir asayiş olayı varken eğitim / sağlık / yaşam gibi «yer-kişi» kategorileri kazanamaz.
 * Kelime sonundaki «*» = kökten sonra her ek («tutukla*» → tutuklandı, tutuklama…).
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
    words: [
      // suç / güvenlik
      'gozalti*', 'tutukla*', 'cezaevi*', 'hapis cezasi', 'mahkeme', 'iddianame', 'sanik*', 'bicak*', 'silahli', 'silahla', 'cinayet', 'oldurul*', 'olduren', 'operasyon*', 'uyusturucu', 'hirsiz*', 'gasp', 'darp', 'firari', 'jandarma', 'kavga', 'saldiri*', 'saldirgan', 'supheli*', 'dolandiri*', 'kacak*', 'emniyet mudurlugu', 'polis ekipleri', 'polisten', 'polise', 'dur ihtarina', 'kovalamaca', 'hakaret', 'tehdit',
      // kaza / acil durum / afet olayı
      'trafik kazasi', 'kazada', 'kaza yapti', 'kaza sonucu', 'devrildi', 'carpisti', 'carpisma*', 'yarala*', 'hayatini kaybetti', 'yasamini yitirdi', 'ceset*', 'bogul*', 'olay yerine',
      'yangin*', 'itfaiye*', 'alevler*', 'alev alev', 'alev aldi', 'tahliye*', 'patlama*', 'patladi', 'mahsur', 'kurtarildi', 'kurtarma calismasi', 'dumandan etkilen*', 'cokme*', 'heyelan', 'gocuk',
    ],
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
    words: ['kar tatili', 'okul tatili', 'uzaktan egitim', 'yuz yuze egitim', 'egitim hayati', 'okula gidemiyor', 'okul kapandi', 'okul', 'ogrenci', 'ogretmen', 'universite', 'lise', 'ilkokul', 'ortaokul', 'anaokulu', 'milli egitim', 'lgs', 'yks', 'karne', 'mezuniyet', 'burs', 'sinav'],
  },
  {
    id: 'yerel-saglik',
    // 'ambulans', 'acil servis' kaldırıldı: kaza/suç haberinin sonucu, sağlık konusu değil (bkz. RESULT_PHRASES)
    words: ['hastane', 'doktor', 'hekim', 'saglik mudurlugu', 'il saglik', 'ameliyat', 'hasta', 'hastalik*', 'asi', 'asilama', 'tedavi', 'salgin', 'grip', 'kanser', 'saglik taramasi', 'saglik hizmeti', 'aile hekimi', 'eczane'],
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
    if (w.endsWith('*')) {
      // kök + her ek: «tutukla*» → tutuklandı, tutuklama, tutuklanan
      const stem = ` ${w.slice(0, -1)}`
      m = (hay) => hay.includes(stem)
    } else if (w.includes(' ')) {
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

/** Bir kaza/suç haberinin SONUCUNU anlatan ifadeler: sağlık konusu değildir, sağlık puanından önce metinden çıkarılır. */
const RESULT_PHRASES = [
  'hastaneye kaldiril', 'hastaneye sevk', 'hastanede tedavi', 'hastanede yasam', 'tedavi altina', 'tedavisi suruyor', 'saglik ekipleri', 'saglik ekibi', 'saglik gorevlileri', 'ilk mudahale', 'ambulans', 'acil servis', 'kaldirildigi hastane', 'yaralilar', 'agir yarali', 'hafif yarali',
]
/** Belirgin asayiş olayı varken kazanamayan «yer / kişi» kategorileri (olay okulda, hastanede, festivalde geçebilir). */
const YIELDS_TO_INCIDENT = new Set(['yerel-egitim', 'yerel-saglik', 'yerel-yasam', 'yerel-kultur', 'yerel-festival', 'yerel-spor', 'yerel-tarim', 'yerel-meteoroloji', 'yerel-duyuru'])
const INCIDENT_ID = 'yerel-asayis'

function stripResults(hay: string): string {
  let h = hay
  for (const p of RESULT_PHRASES) h = h.split(` ${p}`).join(' ')
  return h
}

/** Her kural için puan: başlıktaki eşleşme ×2, gövdedeki ×1. Sağlık puanı sonuç ifadeleri çıkarılarak hesaplanır. */
export function scoreYerelSubcategories(title: string, body = ''): Record<string, number> {
  const t = fold(title)
  const b = fold(body.slice(0, 2500))
  const ts = stripResults(t)
  const bs = stripResults(b)
  const out: Record<string, number> = {}
  for (const r of RULES) {
    const health = r.id === 'yerel-saglik'
    out[r.id] = countHits(health ? ts : t, r.words) * 2 + countHits(health ? bs : b, r.words)
  }
  return out
}

/**
 * Başlıkta 1 güçlü işaret (×2 ağırlık) ya da gövdede 2 işaret gerekir; en yüksek puan kazanır.
 * Asayiş olayı belirginse (puan ≥ 2) «yer / kişi» kategorileri ancak asayişin iki katından fazla puanla kazanır.
 */
export function inferYerelSubcategoryFromText(title: string, body = ''): string | null {
  const sc = scoreYerelSubcategories(title, body)
  const incident = sc[INCIDENT_ID] ?? 0
  let best: { id: string; score: number } | null = null
  for (const r of RULES) {
    const score = sc[r.id] ?? 0
    if (score < 2) continue
    if (incident >= 2 && r.id !== INCIDENT_ID && YIELDS_TO_INCIDENT.has(r.id) && score <= incident * 2) continue
    if (!best || score > best.score) best = { id: r.id, score }
  }
  return best?.id ?? null
}

/**
 * Haber ZATEN belirli bir yerel alt kategorideyse öneri yalnız çok güçlü kanıtla yapılır:
 * mevcut kategoriye hiç işaret yoksa ve önerilen kategori ≥ 4 puan topluyorsa. Genel «yerel-haber» / boş → normal eşik.
 */
export function suggestYerelSubcategory(currentCategoryId: string, title: string, body = ''): string | null {
  const sub = inferYerelSubcategoryFromText(title, body)
  if (!sub || sub === currentCategoryId) return null
  const specific = currentCategoryId.startsWith('yerel-') && currentCategoryId !== 'yerel-haber'
  if (!specific) return sub
  const sc = scoreYerelSubcategories(title, body)
  if ((sc[currentCategoryId] ?? 0) > 0) return null
  return (sc[sub] ?? 0) >= 4 ? sub : null
}
