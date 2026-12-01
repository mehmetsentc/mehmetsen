/**
 * Haber kart şablonları — içerik modeli (saf; I/O yok).
 * Haberden kart içeriği çıkarılır (madde, rakam, skor, sıcaklık); editör panelde düzenleyebilir.
 */
export const NEWS_CARD_TEMPLATES = ['saglik-seti', 'dogru-yanlis', 'mevsim-liste', 'tarim-takvimi', 'hava', 'vefat', 'skor', 'rakam', 'manset'] as const
export type NewsCardTemplate = (typeof NEWS_CARD_TEMPLATES)[number]

export const NEWS_CARD_INFO: Record<NewsCardTemplate, { label: string; desc: string; set: boolean; accent: string; bg: string; text: string }> = {
  'saglik-seti': { label: 'Sağlık bilgisi seti', desc: 'Kapak + maddeler + kaynak · kaydırmalı', set: true, accent: '#0e9f8f', bg: '#eaf6f3', text: '#0b2530' },
  'dogru-yanlis': { label: 'Doğru mu, yanlış mı?', desc: 'Yanlış inanış ve cevabı · tek kart', set: false, accent: '#ffd23f', bg: '#13213c', text: '#ffffff' },
  'mevsim-liste': { label: 'Mevsimsel rehber', desc: 'Yapılması gerekenler listesi · tek kart', set: false, accent: '#2563eb', bg: '#dbe9ff', text: '#10203a' },
  'tarim-takvimi': { label: 'Tarım takvimi', desc: 'Bu ay tarlada · il bazlı', set: false, accent: '#4d7c0f', bg: '#f3f1e4', text: '#1d2a12' },
  hava: { label: 'Hava durumu', desc: 'Sıcaklık, durum, uyarı · tek kart', set: false, accent: '#0ea5e9', bg: '#0b1d33', text: '#ffffff' },
  vefat: { label: 'Vefat / anma', desc: 'Sade, saygılı · tek kart', set: false, accent: '#9ca3af', bg: '#111111', text: '#f5f5f5' },
  skor: { label: 'Skor kartı', desc: 'Maç sonucu · tek kart', set: false, accent: '#22c55e', bg: '#071a10', text: '#ffffff' },
  rakam: { label: 'Rakamlarla', desc: 'Öne çıkan 3 rakam · tek kart', set: false, accent: '#f59e0b', bg: '#141414', text: '#ffffff' },
  manset: { label: 'Manşet kartı', desc: 'Görsel + başlık · tek kart', set: false, accent: '#dc2626', bg: '#0f0f0f', text: '#ffffff' },
}

export type CardSignature = { mode: 'nahaber' | 'none' | 'custom'; name?: string; handle?: string }

export type NewsCardInput = {
  title: string
  summary?: string
  /** düz metin ya da HTML */
  body?: string
  categoryLabel?: string
  cityName?: string | null
  source?: string | null
  imageUrl?: string | null
  publishedAt?: number | null
}

export type NewsCardContent = {
  kicker: string
  headline: string
  sub: string
  items: Array<{ title: string; text: string }>
  facts: Array<{ value: string; label: string }>
  score: { home: string; away: string; hs: number; as: number; note: string } | null
  weather: { place: string; temp: string; cond: string; alert: string } | null
  verdict: 'dogru' | 'yanlis' | null
  source: string
  imageUrl: string | null
  note: string
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
function decode(s: string): string {
  return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
}
export function plainText(htmlOrText: string): string {
  return clean(decode(htmlOrText.replace(/<\/(p|li|h\d|div)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')))
}
export function sentencesOf(text: string): string[] {
  return (text.match(/[^.!?…]+[.!?…]+(?=\s|$)|[^.!?…]+$/g) ?? []).map(clean).filter((s) => s.length > 20)
}
function cut(s: string, n: number): string {
  if (s.length <= n) return s
  const c = s.slice(0, n)
  return c.slice(0, Math.max(c.lastIndexOf(' '), n * 0.6)).replace(/[,;:]$/, '') + '…'
}

/** Maddeler: <li>, ara başlık + paragraf, «1.»/«1)» numaralı satırlar; yoksa cümleler. */
export function extractItems(body: string, max = 5): Array<{ title: string; text: string }> {
  const out: Array<{ title: string; text: string }> = []
  const lis = [...body.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => plainText(m[1]!)).filter((x) => x.length > 8)
  for (const li of lis) {
    const [t, ...rest] = li.split(/[:–—-]\s/)
    out.push(rest.length && t!.length <= 40 ? { title: clean(t!), text: cut(clean(rest.join(' ')), 150) } : { title: cut(li, 40), text: li.length > 40 ? cut(li, 150) : '' })
    if (out.length >= max) return out
  }
  if (out.length >= 2) return out
  out.length = 0
  const heads = [...body.matchAll(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>\s*(?:<p[^>]*>([\s\S]*?)<\/p>)?/gi)]
  for (const h of heads) {
    const t = plainText(h[1]!)
    if (t.length < 2 || t.length > 70) continue
    out.push({ title: t, text: cut(plainText(h[2] ?? ''), 150) })
    if (out.length >= max) return out
  }
  if (out.length >= 2) return out
  out.length = 0
  const text = plainText(body)
  const numbered = [...text.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+([^.!?]{8,160}[.!?]?)/g)]
  if (numbered.length >= 3) return numbered.slice(0, max).map((m) => ({ title: cut(clean(m[2]!), 40), text: clean(m[2]!).length > 40 ? cut(clean(m[2]!), 150) : '' }))
  return sentencesOf(text).slice(0, max).map((s) => ({ title: '', text: cut(s, 160) }))
}

/** Öne çıkan rakamlar: yüzde, para, büyük sayılar (cümlesiyle). */
export function extractFacts(text: string, max = 3): Array<{ value: string; label: string }> {
  const out: Array<{ value: string; label: string }> = []
  const re = /(%\s?\d+(?:[.,]\d+)?|yüzde\s+\d+(?:[.,]\d+)?|\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\s*(?:milyar|milyon|bin)?\s*(?:TL|lira|dolar|euro|avro|ton|kişi|adet|metre|km|derece)?)/gi
  for (const s of sentencesOf(text)) {
    for (const m of s.matchAll(re)) {
      const v = clean(m[1]!)
      if (!/\d/.test(v) || /^\d{1,2}$/.test(v) || /^(19|20)\d{2}$/.test(v)) continue
      if (out.some((o) => o.value === v)) continue
      const label = cut(s, 110)
      out.push({ value: v.replace(/^yüzde\s+/i, '%'), label })
      break
    }
    if (out.length >= max) break
  }
  return out
}

/** «Trabzonspor Göztepe'yi 1-0 yendi», «Galatasaray 2-1 Fenerbahçe» */
export function extractScore(text: string): NewsCardContent['score'] {
  const m = text.match(/([A-ZÇĞİÖŞÜ][\p{L}.]+(?:\s[A-ZÇĞİÖŞÜ][\p{L}.]+)?)[,]?\s+([A-ZÇĞİÖŞÜ][\p{L}.]+(?:\s[A-ZÇĞİÖŞÜ][\p{L}.]+)?)['’]?(?:y[ıiuü]|[ıiuü]|n[ıiuü]|a|e|ya|ye)?\s+(\d{1,2})\s*[-–]\s*(\d{1,2})\s+(yendi|mağlup etti|devirdi|geçti)/u)
  if (m) return { home: m[1]!, away: m[2]!.replace(/['’].*$/, ''), hs: Number(m[3]), as: Number(m[4]), note: '' }
  const m2 = text.match(/([A-ZÇĞİÖŞÜ][\p{L}.]+(?:\s[A-ZÇĞİÖŞÜ][\p{L}.]+)?)\s+(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([A-ZÇĞİÖŞÜ][\p{L}.]+(?:\s[A-ZÇĞİÖŞÜ][\p{L}.]+)?)/u)
  if (m2) return { home: m2[1]!, away: m2[4]!, hs: Number(m2[2]), as: Number(m2[3]), note: '' }
  return null
}

const COND: Array<[RegExp, string]> = [
  [/kar\s+yağ|kar\s+başla|kar\s+etki|\bkar\b/i, 'Kar yağışlı'],
  [/sağanak|yağmur|yağış/i, 'Yağmurlu'],
  [/fırtına|kuvvetli\s+rüzgar|rüzgâr/i, 'Fırtına / rüzgâr'],
  [/sis/i, 'Sisli'],
  [/dolu/i, 'Dolu'],
  [/güneşli|açık\s+hava|bulutsuz/i, 'Güneşli'],
  [/bulutlu/i, 'Bulutlu'],
]
export function extractWeather(text: string, place: string): NewsCardContent['weather'] {
  const t = text.match(/(eksi|−|-)?\s?(\d{1,2})\s*(?:derece|°)/i) ?? text.match(/sıcaklık[^.]{0,40}?(eksi|−|-)?\s?(\d{1,2})(?=['’]|\s|$)/i) ?? text.match(/(eksi)\s+(\d{1,2})/i)
  const temp = t ? `${t[1] ? '-' : ''}${t[2]}°` : ''
  const cond = COND.find(([re]) => re.test(text))?.[1] ?? ''
  const a = text.match(/(sarı|turuncu|kırmızı)\s+kod/i)
  const alert = a ? `${a[1]!.toLocaleUpperCase('tr-TR')} KOD UYARI` : /uyar|alarm/i.test(text) ? 'UYARI' : ''
  if (!temp && !cond) return null
  return { place, temp, cond, alert }
}

export function buildCardContent(t: NewsCardTemplate, n: NewsCardInput, now = Date.now()): NewsCardContent {
  const body = n.body ?? ''
  const text = plainText(`${n.summary ?? ''} ${body}`)
  const place = n.cityName || ''
  const month = MONTHS[new Date(n.publishedAt ?? now).getMonth()]!
  const base: NewsCardContent = {
    kicker: n.categoryLabel?.toLocaleUpperCase('tr-TR') || 'HABER',
    headline: clean(n.title),
    sub: cut(clean(n.summary || sentencesOf(text)[0] || ''), 170),
    items: [],
    facts: [],
    score: null,
    weather: null,
    verdict: null,
    source: n.source || '',
    imageUrl: n.imageUrl ?? null,
    note: '',
  }
  switch (t) {
    case 'saglik-seti':
      return { ...base, kicker: 'SAĞLIK BİLGİSİ', items: extractItems(body || text, 5), note: 'Bu içerik bilgilendirme amaçlıdır; tanı ve tedavi yerine geçmez.' }
    case 'dogru-yanlis':
      return { ...base, kicker: 'DOĞRU MU, YANLIŞ MI?', items: extractItems(body || text, 2), note: 'Bu içerik bilgilendirme amaçlıdır; tanı ve tedavi yerine geçmez.' }
    case 'mevsim-liste':
      return { ...base, kicker: `MEVSİMSEL REHBER · ${month.toLocaleUpperCase('tr-TR')}`, headline: base.headline, items: extractItems(body || text, 4) }
    case 'tarim-takvimi':
      return { ...base, kicker: `TARIM TAKVİMİ${place ? ` · ${place.toLocaleUpperCase('tr-TR')}` : ''}`, items: extractItems(body || text, 4), note: 'Yerel koşullara göre değişebilir.' }
    case 'hava':
      return { ...base, kicker: 'HAVA DURUMU', weather: extractWeather(`${n.title} ${text}`, place) ?? { place, temp: '', cond: '', alert: '' } }
    case 'vefat':
      return { ...base, kicker: 'ANMA', imageUrl: n.imageUrl ?? null }
    case 'skor':
      return { ...base, kicker: n.categoryLabel?.toLocaleUpperCase('tr-TR') || 'SPOR', score: extractScore(`${n.title}. ${text}`) }
    case 'rakam':
      return { ...base, kicker: 'RAKAMLARLA', facts: extractFacts(`${n.title}. ${text}`, 3) }
    default:
      return base
  }
}

/** Şablona göre kare sayısı. */
export function cardFrames(t: NewsCardTemplate, c: NewsCardContent): number {
  return t === 'saglik-seti' ? Math.min(10, 2 + Math.max(1, c.items.length)) : 1
}

/** Eksik içerik uyarısı (panelde gösterilir; kart yine çizilir). */
export function contentProblem(t: NewsCardTemplate, c: NewsCardContent): string | null {
  if (t === 'saglik-seti' && c.items.length < 2) return 'Haberde madde bulunamadı; maddeleri elle yazın'
  if (t === 'dogru-yanlis' && !c.verdict) return 'Cevabı seçin: doğru ya da yanlış'
  if (t === 'skor' && !c.score) return 'Skor bulunamadı; takımları ve skoru girin'
  if (t === 'rakam' && c.facts.length < 2) return 'Haberde yeterli rakam yok'
  if (t === 'hava' && !c.weather?.temp && !c.weather?.cond) return 'Sıcaklık / hava durumu bulunamadı'
  return null
}
