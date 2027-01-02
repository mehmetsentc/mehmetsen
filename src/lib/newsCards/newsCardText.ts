/**
 * Kart metni bütünlüğü — SAF kural (ağ yok, kayıt yok). Sunucu ve tarayıcı aynı fonksiyonu çağırır.
 *
 * Kart metni haberden kendiliğinden çıkarılır; uzun cümle «…» ile kesilebilir ya da madde cümlenin
 * ortasından başlayıp ortasında bitebilir (denetim raporu, Kanıt B · 02:40). Bu fonksiyon metni
 * DEĞİŞTİRMEZ ve üretimi ENGELLEMEZ: editöre hangi alanın yarım kaldığını söyler; düzeltmeyi insan yapar.
 */
export type CardTextInput = {
  headline?: string | null
  sub?: string | null
  note?: string | null
  items?: Array<{ title?: string | null; text?: string | null }> | null
}

const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
const isCut = (s: string) => /(…|\.\.\.)$/.test(s)
/** Cümle sonu: nokta, ünlem, soru işareti (ardından tırnak / parantez olabilir). */
const endsSentence = (s: string) => /[.!?]["”’»)\]]*$/.test(s)
/** Küçük harfle başlayan uzun metin: cümlenin ortasından alınmış parça. */
const startsMidSentence = (s: string) => {
  const first = s.replace(/^["“‘«(\[]+/, '').charAt(0)
  return /\p{L}/u.test(first) && first === first.toLocaleLowerCase('tr-TR') && first !== first.toLocaleUpperCase('tr-TR')
}

/** Yarım ya da kesik görünen alanlar için kısa Türkçe uyarılar (en çok `max`). Sorun yoksa boş dizi. */
export function cardTextWarnings(c: CardTextInput | null | undefined, max = 4): string[] {
  if (!c) return []
  const out: string[] = []
  const headline = tidy(c.headline)
  const sub = tidy(c.sub)
  const note = tidy(c.note)
  if (headline && isCut(headline)) out.push('Başlık kesilmiş («…» ile bitiyor). Tam başlığı yazın.')
  if (sub && isCut(sub)) out.push('Alt metin kesilmiş («…» ile bitiyor). Cümleyi tamamlayın ya da kısaltın.')
  if (note && isCut(note)) out.push('Not satırı kesilmiş («…» ile bitiyor).')
  ;(c.items ?? []).forEach((it, i) => {
    const text = tidy(it?.text)
    if (!text) return
    const n = i + 1
    if (isCut(text)) out.push(`${n}. madde kesilmiş («…» ile bitiyor). Cümleyi tamamlayın ya da kısaltın.`)
    else if (text.length > 40 && startsMidSentence(text)) out.push(`${n}. madde cümlenin ortasından başlıyor. Metni baştan yazın.`)
    else if (text.length > 40 && !endsSentence(text)) out.push(`${n}. madde yarım kalmış (cümle bitmiyor). Metni tamamlayın.`)
  })
  return out.slice(0, max)
}

/** Manşet kartının renkleri (newsCardRender CARD_THEMES ile aynı anahtarlar). */
export const CARD_THEME_CHOICES: ReadonlyArray<{ id: string; label: string; color: string }> = [
  { id: 'haber', label: 'Kırmızı', color: '#D91B1B' },
  { id: 'asayis', label: 'Lacivert', color: '#1E3A8A' },
  { id: 'dunya', label: 'Mavi', color: '#1D4ED8' },
  { id: 'saglik', label: 'Turkuaz', color: '#0F766E' },
  { id: 'spor', label: 'Yeşil', color: '#15803D' },
  { id: 'ekonomi', label: 'Turuncu', color: '#B45309' },
  { id: 'magazin', label: 'Pembe', color: '#BE185D' },
  { id: 'kultur', label: 'Mor', color: '#7E22CE' },
  { id: 'kaza-olum', label: 'Gri, siyah beyaz', color: '#374151' },
  { id: 'cerceve', label: 'Çerçeve', color: '#B91C1C' },
  { id: 'minimal', label: 'Minimal', color: '#B91C1C' },
  { id: 'dramatik', label: 'Dramatik', color: '#B91C1C' },
]

export const CAPTION_MAX = 2200
/** Editörün yazdığı açıklama; boşsa null (haberden hazırlanan kullanılır). Haber bağlantısı hesabın ölçüm bağlantısıyla değişir. */
export function editedCaption(raw: unknown, plainUrl: string | null, trackedUrl: string | null): string | null {
  const text = typeof raw === 'string' ? raw.replace(/\r\n?/g, '\n').trim().slice(0, CAPTION_MAX) : ''
  if (!text) return null
  if (!plainUrl || !trackedUrl || !text.includes(plainUrl)) return text
  const out = text.replace(plainUrl, () => trackedUrl)
  return out.length > CAPTION_MAX ? text : out
}
