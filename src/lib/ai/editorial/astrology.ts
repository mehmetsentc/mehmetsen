/**
 * ASTROLOJİ YAZIMI (14 Ara 2026).
 *
 * Sorun: «Astrologim» için gelen burç kaynakları haber gibi yazılıyordu («… sayfası 12 burcu sıralıyor»,
 * «ziyaretçiye abonelik çağrısı yapılıyor», editör yorumu «Dizin var, yorum yok»). Kaynakta yorum metni
 * çekilemediğinde yazar sitenin sayfasını haber konusu yapıyordu.
 *
 * Çözüm: astroloji içeriği burç YORUMU olarak yazılır (haber dili, kaynak sitesi, editör değerlendirmesi yok);
 * kaynakta yorum yoksa (yalnız burç adı + tarih listesi) yazılmaz; çıktı sayfayı anlatıyorsa yayımlanmaz.
 * Saf fonksiyonlar; model çağrısı yok.
 */
import { looksLikeAstrologyContent } from '@/lib/categoryOverrides'

const SIGNS: Array<[string, RegExp]> = [
  ['Koç', /(?<!\p{L})(koç|aries)(?!\p{L})/giu],
  ['Boğa', /(?<!\p{L})(boğa|taurus)(?!\p{L})/giu],
  ['İkizler', /(?<!\p{L})(ikizler|gemini)(?!\p{L})/giu],
  ['Yengeç', /(?<!\p{L})(yengeç|cancer)(?!\p{L})/giu],
  ['Aslan', /(?<!\p{L})(aslan|leo)(?!\p{L})/giu],
  ['Başak', /(?<!\p{L})(başak|virgo)(?!\p{L})/giu],
  ['Terazi', /(?<!\p{L})(terazi|libra)(?!\p{L})/giu],
  ['Akrep', /(?<!\p{L})(akrep|scorpio)(?!\p{L})/giu],
  ['Yay', /(?<!\p{L})(yay|sagittarius)(?!\p{L})/giu],
  ['Oğlak', /(?<!\p{L})(oğlak|capricorn)(?!\p{L})/giu],
  ['Kova', /(?<!\p{L})(kova|aquarius)(?!\p{L})/giu],
  ['Balık', /(?<!\p{L})(balık|pisces)(?!\p{L})/giu],
]
const ANY_SIGN = /(?<!\p{L})(koç|aries|boğa|taurus|ikizler|gemini|yengeç|cancer|aslan|leo|başak|virgo|terazi|libra|akrep|scorpio|yay|sagittarius|oğlak|capricorn|kova|aquarius|balık|pisces)(?!\p{L})/iu
const MONTHS = /(?<!\p{L})(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)(?!\p{L})\.?/giu
const ASTRO_HOST = /astro|horoscop|zodiac|burc|burç|astrolog/i

export function isAstrologyInput(i: { title?: string | null; body?: string | null; categoryId?: string | null; sourceUrl?: string | null }): boolean {
  if (i.categoryId === 'astroloji') return true
  let host = ''
  try {
    host = i.sourceUrl ? new URL(i.sourceUrl).hostname : ''
  } catch {
    host = ''
  }
  if (host && ASTRO_HOST.test(host)) return true
  return looksLikeAstrologyContent(i.title ?? '', i.body ?? '')
}

/**
 * Kaynakta kaç burç için gerçek yorum metni var: burç adından sonra (bir sonraki burca kadar)
 * tarih / ay adları çıkarıldıktan sonra en az 12 sözcük.
 */
export function astrologyReadingStats(body: string): { signsMentioned: number; signsWithReading: number } {
  // «İkizler»: JS büyük-küçük harf eşlemesi İ'yi i saymaz → Türkçe küçük harfe çevrilip aranır
  const text = body.replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR')
  const hits: Array<{ sign: string; at: number; end: number }> = []
  for (const [sign, re] of SIGNS) {
    re.lastIndex = 0
    for (const m of text.matchAll(re)) hits.push({ sign, at: m.index ?? 0, end: (m.index ?? 0) + m[0].length })
  }
  hits.sort((a, b) => a.at - b.at)
  const mentioned = new Set(hits.map((h) => h.sign))
  const withReading = new Set<string>()
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i]!
    const next = hits.slice(i + 1).find((x) => x.sign !== h.sign)
    const seg = text.slice(h.end, next ? next.at : Math.min(text.length, h.end + 1500))
    const words = seg
      .replace(MONTHS, ' ')
      .replace(/[\d.,:;\-–—/()]+/g, ' ')
      .replace(/(?<!\p{L})(burcu?|burç|ile|arası|arasında|between|and|to)(?!\p{L})/giu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1)
    if (words.length >= 12) withReading.add(h.sign)
  }
  return { signsMentioned: mentioned.size, signsWithReading: withReading.size }
}

/** Burç listesi var ama yorum yok (ör. yalnız 12 burç + tarih aralığı çekilmiş sayfa) → yazılmaz. */
export function astrologySourceIsEmptyList(body: string): boolean {
  const s = astrologyReadingStats(body)
  return s.signsMentioned >= 6 && s.signsWithReading < 3
}

/** Metin kaynak web sayfasını mı anlatıyor (bağlantı, abonelik, ziyaretçi, görsel künyesi…)? */
const PAGE_META: RegExp[] = [
  /(?<!\p{L})sayfa(?:da|nın|sında|sındaki|daki|ya)?(?!\p{L})/iu,
  /(?<!\p{L})ziyaretçi/iu,
  /(?<!\p{L})abone(?:lik|liğe| ol)/iu,
  /(?<!\p{L})bağlantı(?:lar|ları|larla|sı)?(?!\p{L})/iu,
  /(?<!\p{L})illüstrasyon/iu,
  /(?<!\p{L})e-?posta/iu,
  /(?<!\p{L})tanıtım metni/iu,
  /(?<!\p{L})(?:web\s*)?site(?:si|sinin|sinde)(?!\p{L})/iu,
  /(?<!\p{L})dizin(?!\p{L})/iu,
]
export function pageMetaHits(text: string): number {
  const t = text.toLocaleLowerCase('tr-TR')
  return PAGE_META.filter((re) => re.test(t)).length
}
/** Astroloji yazısı burç yorumu yerine kaynak sayfayı anlatıyorsa (3+ farklı işaret) */
export function astrologyOutputDescribesPage(text: string): boolean {
  return pageMetaHits(text) >= 3
}

/** Burç adı geçmeyen genel astroloji yazısı (ör. «Merkür retrosu») da yorum dilinde yazılır. */
export function mentionsSigns(text: string): boolean {
  return ANY_SIGN.test(text.toLocaleLowerCase('tr-TR'))
}

export const ASTROLOGY_WRITER_RULES = `ASTROLOJİ YAZISI — BU İÇERİK HABER DEĞİL, BURÇ / ASTROLOJİ YORUMUDUR (Astrologim):
- Türü: astrolojik yorum. Haber dili kullanma: "açıkladı", "yaptığı açıklamada", "kaynağa göre", "sitesi yayımladı" YOK.
- KAYNAK SİTEYİ VE SAYFAYI ASLA KONU ETME: sitenin adı, sayfa düzeni, bağlantılar, abonelik / e-posta çağrısı, görsel künyesi, "sayfada yorum görünmüyor" gibi cümleler YASAK. Yalnız kaynaktaki burç yorumlarının içeriğini kendi cümlelerinle aktar.
- Başlık yorum başlığıdır: "14 Aralık 2026 günlük burç yorumları: Koç'tan Balık'a gün nasıl geçecek?", "Koç burcu haftalık yorumu: …". Tarih kaynaktaki yorum tarihidir.
- Gövde: her burç için ayrı "## Koç (21 Mart – 19 Nisan)" alt başlığı ve altında o burcun yorumu (2-4 cümle). Kaynakta yorumu olmayan burcu yazma; yorum uydurma, yorum metni yoksa boş JSON alanı bırakma kuralı yerine kısa yaz.
- Yorum dili: "gökyüzü … işaret ediyor", "bugün … öne çıkabilir", "… için uygun bir gün olabilir"; okura "siz" diye seslenebilirsin. Kehaneti kesin bilgi gibi sunma ("kesinlikle", "mutlaka olacak" YOK).
- Sağlık, para, yatırım konusunda kesin tavsiye verme ("hisse alın", "ilacı bırakın" YOK).
- Editör değerlendirmesi / yorum bölümü EKLEME (sondaki "## … değerlendirmesi" yok); imza, "Selin Aras:" gibi editör adıyla başlayan paragraf yok.
- Spot: günün genel astrolojik havası (ay evresi, gezegen geçişi kaynakta varsa) 1-2 cümle.
- Son satır tek cümle: "Burç yorumları astrolojik yorum niteliğindedir; kesin bilgi ya da tavsiye değildir."`
