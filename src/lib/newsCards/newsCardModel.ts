/**
 * Haber kart şablonları — içerik modeli (saf; I/O yok).
 * Haberden kart içeriği çıkarılır (madde, rakam, skor, sıcaklık); editör panelde düzenleyebilir.
 */
import { maskDigitDots, maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'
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
  /** manset şablonu için tema kimliği (CARD_THEMES anahtarı) */
  theme?: string
  /** Görselin kadrajdaki yeri (0–1) ve yakınlaştırması (1–3); verilmezse ortadan kırpılır */
  focus?: CardFocus
}
export type CardFocus = { x: number; y: number; zoom: number }

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
function decode(s: string): string {
  return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
}
export function plainText(htmlOrText: string): string {
  return clean(decode(htmlOrText.replace(/<\/(p|li|h\d|div)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')))
}
/** Cümle sonu olmayan noktalar: sıra sayıları / kısaltmalar ve rakam arası noktalar («1.200», «15.03.2026»). */
const maskAll = (t: string) => maskDigitDots(maskInnerDots(t))
const SENTENCE = /[^.!?…]+[.!?…]+["”’»)]*(?=\s|$)|[^.!?…]+$/g
const splitSentences = (text: string): string[] => (maskAll(text).match(SENTENCE) ?? []).map((s) => clean(unmaskDots(s))).filter(Boolean)
export function sentencesOf(text: string): string[] {
  return splitSentences(text).filter((s) => s.length > 20)
}
/**
 * Tek cümle alana sığmıyorsa: son yan cümle sınırında (virgül, noktalı virgül, tire) keser ve «…» koyar.
 * Sayının («1.200») ya da sözcüğün ortasından kesmez. Bu, kartta kalan tek «yarım» durumdur ve editöre
 * `cardTextWarnings` ile bildirilir.
 */
function cutClause(s: string, n: number): string {
  const head = maskAll(s).slice(0, Math.max(1, n - 1))
  const bounds = [...head.matchAll(/[,;:]\s|\s[–—-]\s/g)]
  const last = bounds.length ? bounds[bounds.length - 1]!.index! : -1
  const space = head.lastIndexOf(' ')
  const end = last >= n * 0.5 ? last : space >= n * 0.4 ? space : head.length
  return unmaskDots(head.slice(0, end)).replace(/[\s,;:–—-]+$/, '').replace(/\s\d{1,3}$/, '') + '…'
}
/**
 * Metni n karaktere CÜMLE BÜTÜNLÜĞÜNÜ koruyarak sığdırır (kök neden düzeltmesi, 23 Ara 2026):
 * eski kural n. karakterde körlemesine kesip «…» ekliyordu; tam cümleler sığsa bile yarım cümle çıkıyordu.
 *  1) sığıyorsa aynen; 2) sığan TAM cümleler; 3) ilk cümle tek başına sığmıyorsa yan cümle sınırında «…».
 */
export function fitText(s: string, n: number): string {
  const t = clean(s)
  if (t.length <= n) return t
  const parts = splitSentences(t)
  let out = ''
  for (const p of parts) {
    const next = out ? `${out} ${p}` : p
    if (next.length > n) break
    out = next
  }
  if (out.length >= Math.min(40, n * 0.3)) return out
  return cutClause(parts[0] ?? t, n)
}
/** Rakamın geçtiği yan cümle: uzun cümlede etiket, rakamı taşıyan bölümdür. */
function clauseWith(sentence: string, value: string, n: number): string {
  if (sentence.length <= n) return sentence
  const clause = maskAll(sentence).split(/[,;]\s+|\s[–—]\s/).map((c) => clean(unmaskDots(c))).find((c) => c.includes(value))
  if (clause && clause.length >= 15 && clause.length <= n) return clause.charAt(0).toLocaleUpperCase('tr-TR') + clause.slice(1)
  return cutClause(sentence, n)
}

/** Maddeler: <li>, ara başlık + paragraf, «1.»/«1)» numaralı satırlar; yoksa cümleler. */
export function extractItems(body: string, max = 5): Array<{ title: string; text: string }> {
  const out: Array<{ title: string; text: string }> = []
  const lis = [...body.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => plainText(m[1]!)).filter((x) => x.length > 8)
  for (const li of lis) {
    // «Başlık: açıklama» — yalnız İLK ayırıcıdan bölünür; açıklamadaki tire / iki nokta korunur.
    const m = /^(.{2,40}?)\s?[:–—-]\s+(\S.*)$/.exec(li)
    out.push(m ? { title: clean(m[1]!), text: fitText(m[2]!, 150) } : li.length <= 40 ? { title: li, text: '' } : { title: '', text: fitText(li, 150) })
    if (out.length >= max) return out
  }
  if (out.length >= 2) return out
  out.length = 0
  const heads = [...body.matchAll(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>\s*(?:<p[^>]*>([\s\S]*?)<\/p>)?/gi)]
  for (const h of heads) {
    const t = plainText(h[1]!)
    if (t.length < 2 || t.length > 70) continue
    out.push({ title: t, text: fitText(plainText(h[2] ?? ''), 150) })
    if (out.length >= max) return out
  }
  if (out.length >= 2) return out
  out.length = 0
  const text = plainText(body)
  // Numaralı liste yalnız 1, 2, 3… diye sırayla gidiyorsa listedir («Yargıtay 1. Ceza Dairesi» liste değildir).
  // Rakam arası noktalar maskelenir: «1) Kentte 1.200 konut…» maddesi «Kentte 1» diye bitmez.
  const numbered = [...maskDigitDots(text).matchAll(/(?:^|\s)(\d{1,2})[.)]\s+([^.!?]{8,260}[.!?]?)/g)].map((m) => ({ no: Number(m[1]), text: clean(unmaskDots(m[2]!)) }))
  let run = 0
  while (run < numbered.length && numbered[run]!.no === run + 1) run++
  if (run >= 3) return numbered.slice(0, Math.min(run, max)).map((x) => (x.text.length <= 40 ? { title: x.text, text: '' } : { title: '', text: fitText(x.text, 150) }))
  // Cümle maddeleri: önce alana TAM sığan cümleler seçilir; uzun cümle kesilerek madde yapılmaz.
  const all = sentencesOf(text)
  const whole = all.filter((x) => x.length <= 160)
  return (whole.length >= 2 ? whole : all).slice(0, max).map((x) => ({ title: '', text: fitText(x, 160) }))
}

/** Öne çıkan rakamlar: yüzde, para, büyük sayılar (cümlesiyle). */
export function extractFacts(text: string, max = 3): Array<{ value: string; label: string }> {
  const out: Array<{ value: string; label: string }> = []
  // Tarih («15.03.2026»), saat («14.30», «14:30») ve bir sayının parçası rakam sayılmaz: iki yanında rakam / ayırıcı olamaz.
  const re = /(?<![\d.,:/])(%\s?\d+(?:[.,]\d+)?|yüzde\s+\d+(?:[.,]\d+)?|\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\s*(?:milyar|milyon|bin)?\s*(?:TL|lira|dolar|euro|avro|ton|kişi|adet|metre|km|derece)?)(?![.,:/]?\d)/gi
  for (const s of sentencesOf(text)) {
    for (const m of s.matchAll(re)) {
      const v = clean(m[1]!)
      if (!/\d/.test(v) || /^\d{1,2}$/.test(v) || /^(19|20)\d{2}$/.test(v)) continue
      const at = m.index ?? 0
      if (/^\d{1,2}[.,]\d{2}$/.test(v) && (/saat\s*$/i.test(s.slice(0, at)) || /^['’]?(?:d[ae]|t[ae])(?!\p{L})|^\s+sularında/u.test(s.slice(at + m[0].length)))) continue
      if (out.some((o) => o.value === v)) continue
      const label = clauseWith(s, v, 110)
      out.push({ value: v.replace(/^yüzde\s+/i, '%'), label })
      break
    }
    if (out.length >= max) break
  }
  return out
}

/** «Trabzonspor Göztepe'yi 1-0 yendi», «Galatasaray 2-1 Fenerbahçe» */
export function extractScore(text: string): NewsCardContent['score'] {
  const m = text.match(/([A-ZÇĞİÖŞÜ][\p{L}.]+(?:\s[A-ZÇĞİÖŞÜ][\p{L}.]+)?)[,]?\s+([A-ZÇĞİÖŞÜ][\p{L}.]+(?:\s[A-ZÇĞİÖŞÜ][\p{L}.]+)?)['’]?(?:y[ıiuü]|[ıiuü]|n[ıiuü]|a|e|ya|ye)?\s+(\d{1,2})\s*[-–]\s*(\d{1,2})\s+(yendi|yenip|yenerek|mağlup etti|mağlup ederek|devirdi|devirerek|geçti|geçerek)/u)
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
    sub: fitText(n.summary || sentencesOf(text)[0] || '', 170),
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

const foldTr = (s: string) =>
  s.toLocaleLowerCase('tr-TR').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')

/**
 * Habere göre önerilen kart şablonu (panelde «önerilen» rozeti, otomatikte doğrudan kullanılır).
 * İçerik şablona uymuyorsa (madde / skor / rakam yoksa) Manşet'e düşer.
 */
export function suggestCardTemplate(n: NewsCardInput & { categoryId?: string | null; sensitive?: boolean }): NewsCardTemplate {
  const cat = foldTr(`${n.categoryId ?? ''} ${n.categoryLabel ?? ''}`)
  const title = foldTr(n.title)
  const text = plainText(`${n.summary ?? ''} ${n.body ?? ''}`)
  const all = foldTr(`${n.title} ${text}`)
  const ok = (t: NewsCardTemplate) => !contentProblem(t, buildCardContent(t, n)) || t === 'dogru-yanlis'
  if (/hayatini kaybet|vefat|son yolculug|toprakla verildi|anma toreni|hayata gozlerini/.test(title)) return 'vefat'
  if (n.sensitive) return 'manset'
  if (/spor|futbol|basketbol|voleybol/.test(cat) && ok('skor')) return 'skor'
  if (/meteoroloji|hava durumu|sicaklik|saganak|kar yagisi|firtina|uyari/.test(`${cat} ${title}`) && ok('hava')) return 'hava'
  if (/dogru mu|yanlis mi|bilinen yanlis|efsane mi|gercek mi/.test(title)) return 'dogru-yanlis'
  if (/saglik/.test(cat) || /uzman uyardi|dikkat edilmesi gereken|onerileri|faydalari/.test(all)) {
    if (ok('saglik-seti')) return 'saglik-seti'
  }
  if (/tarim|ciftci|hasat|ekim|budama|sulama/.test(`${cat} ${title}`) && ok('tarim-takvimi')) return 'tarim-takvimi'
  if (/mevsim|kis aylari|yaz aylari|bahar|sonbahar/.test(title) && ok('mevsim-liste')) return 'mevsim-liste'
  if (/ekonomi|finans|borsa/.test(cat) && ok('rakam')) return 'rakam'
  return 'manset'
}

/** Kadraj: sınır dışı değer kırpılır; varsayılan kadraj hiç yazılmaz ki eski kartların anahtarı değişmesin. */
export function parseFocus(v: unknown): CardFocus | null {
  if (!v || typeof v !== 'object') return null
  const f = v as Record<string, unknown>
  const n = (k: string, min: number, max: number, d: number) => (typeof f[k] === 'number' && Number.isFinite(f[k]) ? Math.round(Math.min(max, Math.max(min, f[k] as number)) * 100) / 100 : d)
  const out = { x: n('x', 0, 1, 0.5), y: n('y', 0, 1, 0.5), zoom: n('zoom', 1, 3, 1) }
  return out.x === 0.5 && out.y === 0.5 && out.zoom === 1 ? null : out
}

/** Kaynak görselden alınacak dikdörtgen: alanı tam doldurur, görselin dışına taşmaz. */
export function coverRect(iw: number, ih: number, w: number, h: number, f?: CardFocus | null): { sx: number; sy: number; sw: number; sh: number } {
  const s = Math.max(w / iw, h / ih) * (f?.zoom ?? 1)
  const sw = w / s
  const sh = h / s
  return { sx: (iw - sw) * (f?.x ?? 0.5), sy: (ih - sh) * (f?.y ?? 0.5), sw, sh }
}

/** Panelden gelen elle düzeltmeler (yalnız bilinen alanlar, uzunluk sınırlı). */
/**
 * `opts.allowedImages`: görsel yalnız haberin KENDİ görsellerinden biriyle değiştirilebilir (çok görselli haberde
 * kare başına görsel). Liste verilmezse ya da adres listede yoksa `imageUrl` düzenlemesi yok sayılır:
 * istemci, sunucuya dilediği adresi indirtip karta koyduramaz.
 */
export function applyCardEdits(c: NewsCardContent, e: unknown, opts: { allowedImages?: readonly string[] } = {}): NewsCardContent {
  if (!e || typeof e !== 'object') return c
  const o = e as Record<string, unknown>
  const s = (v: unknown, max: number) => (typeof v === 'string' ? clean(v).slice(0, max) : null)
  const out: NewsCardContent = { ...c }
  const kicker = s(o.kicker, 60)
  if (kicker) out.kicker = kicker
  const headline = s(o.headline, 160)
  if (headline) out.headline = headline
  const sub = s(o.sub, 240)
  if (sub !== null) out.sub = sub
  const note = s(o.note, 200)
  if (note !== null) out.note = note
  if (o.verdict === 'dogru' || o.verdict === 'yanlis') out.verdict = o.verdict
  if (Array.isArray(o.items)) {
    out.items = o.items
      .map((x) => (x && typeof x === 'object' ? { title: s((x as Record<string, unknown>).title, 80) ?? '', text: s((x as Record<string, unknown>).text, 260) ?? '' } : null))
      .filter((x): x is { title: string; text: string } => !!x && !!(x.title || x.text))
      .slice(0, 8)
  }
  if (o.score && typeof o.score === 'object') {
    const sc = o.score as Record<string, unknown>
    const hs = Number(sc.hs)
    const as = Number(sc.as)
    const home = s(sc.home, 40)
    const away = s(sc.away, 40)
    if (home && away && Number.isFinite(hs) && Number.isFinite(as)) out.score = { home, away, hs: Math.max(0, Math.min(99, Math.round(hs))), as: Math.max(0, Math.min(99, Math.round(as))), note: s(sc.note, 60) ?? '' }
  }
  if (o.weather && typeof o.weather === 'object') {
    const w = o.weather as Record<string, unknown>
    out.weather = { place: s(w.place, 40) ?? out.weather?.place ?? '', temp: (s(w.temp, 12) ?? '').replace(/^(-?\d{1,2})$/, '$1°'), cond: s(w.cond, 40) ?? '', alert: s(w.alert, 120) ?? '' }
  }
  const imageUrl = typeof o.imageUrl === 'string' ? o.imageUrl.trim() : ''
  if (imageUrl && opts.allowedImages?.includes(imageUrl)) out.imageUrl = imageUrl
  const theme = s(o.theme, 40)
  if (theme) out.theme = theme
  const focus = parseFocus(o.focus)
  if (focus) out.focus = focus
  if (Array.isArray(o.facts)) {
    out.facts = o.facts
      .map((x) => (x && typeof x === 'object' ? { value: s((x as Record<string, unknown>).value, 16) ?? '', label: s((x as Record<string, unknown>).label, 120) ?? '' } : null))
      .filter((x): x is { value: string; label: string } => !!x && !!x.value)
      .slice(0, 3)
  }
  return out
}

/** Çizim sürümü: anahtara ve dosya kaydına yazılır. Görünüm değişirse artırılır. */
export const CARD_VERSION = 1

export const CARD_ASPECTS = ['4:5', '9:16', '1:1'] as const
export type CardAspectId = (typeof CARD_ASPECTS)[number]
/** Threads ve YouTube görsel kartı almaz; hedef sessizce atlanmaz, bu neden gösterilir. */
export const CARD_PLATFORM_REASON = 'Görsel kart yalnız Instagram ve Facebook hesaplarına gönderilir; bu hesaba gönderilmedi'
export type CardFormat = 'post' | 'story'
export const isCardAspect = (v: unknown): v is CardAspectId => typeof v === 'string' && (CARD_ASPECTS as readonly string[]).includes(v)

/** Biçim ile oran uyumu; uyumsuzsa nedeni. Hikâye tam ekrandır, Instagram gönderisi 9:16 kabul etmez. */
export function cardAspectProblem(format: CardFormat, aspect: CardAspectId, platform?: string): string | null {
  if (format === 'story') return aspect === '9:16' ? null : 'Hikâye 9:16 kart ister; kartı hikâye olarak yeniden hazırlayın'
  return aspect === '9:16' && platform !== 'facebook' ? 'Instagram gönderisi 9:16 kart kabul etmez; 4:5 ya da 1:1 seçin' : null
}

export const isNewsCardTemplate = (v: unknown): v is NewsCardTemplate => typeof v === 'string' && (NEWS_CARD_TEMPLATES as readonly string[]).includes(v)

/** İmza: NaHaber (varsayılan) · imzasız · özel ad / kullanıcı adı. */
export function parseSignature(v: unknown): CardSignature {
  if (!v || typeof v !== 'object') return { mode: 'nahaber' }
  const o = v as Record<string, unknown>
  if (o.mode === 'none') return { mode: 'none' }
  if (o.mode === 'custom') {
    const name = typeof o.name === 'string' ? clean(o.name).slice(0, 40) : ''
    const handle = typeof o.handle === 'string' ? clean(o.handle).replace(/^@/, '').slice(0, 30) : ''
    return name || handle ? { mode: 'custom', ...(name ? { name } : {}), ...(handle ? { handle } : {}) } : { mode: 'none' }
  }
  return { mode: 'nahaber' }
}
