/**
 * MANŞET ODAĞI (22 Ara 2026, kullanıcı incelemesi: Konya'da çöken bina).
 * Kaynağın manşeti yeni ortaya çıkan ayrıntıydı (dairenin 4 milyon 150 bin liraya satışa çıkarılması);
 * bizimki saatler önce verdiğimiz can kaybı bilançosunu yeniden manşet yaptı. Saf modül; I/O yok.
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'
import { titleLooksIncomplete } from '@/lib/ai/textCompleteness'
import { headlineRepeatsPrevious, HEADLINE_REPEAT_REASON, topicTokens } from './followUp'

/** Bilanço: hayatını kaybeden, yaralanan, kurtarılan. */
const TOLL = /hayatını\s+kaybe|yaşamını\s+yitir|can\s+(?:kaybı|verdi|aldı)|(?<!\p{L})öl(?:ü|dü|düğü|en|enler|üm|ümü|üye|üsü)(?!\p{L})|cansız|yaralan|yaralı|kurtarıl/u
const lower = (s: string) => s.toLocaleLowerCase('tr-TR')

export const HEADLINE_TOLL_REASON =
  'manşet bilinen can kaybı / yaralı sayısını tekrarlıyor, kaynağın manşetindeki yeni bilgi manşette yok — manşete ve spotun ilk cümlesine o yeni bilgiyi yaz, sayıyı spotta ver'

/**
 * KAYNAĞIN MANŞETİNİN KARŞILIĞI (24 Ara 2026, bütün kategoriler). Kaynak: «Muşspor galibiyetinin ardından
 * "G.Saray'da günün en büyük kaybedini" diyerek açıkladı» (yazarların değerlendirmesi); bizimki maç sonucuydu.
 * Denetim yalnız can kaybına bakıyordu. Artık manşetin söylediği şey kaynağın gövdesinde bulunur: yazara verilir,
 * başlık ona göre ölçülür.
 */
export const HEADLINE_DRIFT_REASON =
  'manşet kaynağın manşetindeki haberi söylemiyor, arka plandaki başka bir bilgiyi (sonuç, skor, bilinen olay) öne alıyor — title ve spotun ilk cümlesi kaynağın manşetindeki bilginin somut karşılığını söylesin'

/** Manşette bilgi taşımayan sözcükler */
const FILLER = new Set(
  'için ile olan oldu olarak gibi daha sonra önce kadar göre bir iki ise veya ama ancak çok ardından diyerek dedi şöyle böyle işte bile hem sosyal medyada açıkladı açıklandı açıklama açıklaması duyurdu söyledi konuştu anlattı değerlendirdi belli ortaya çıktı geldi verdi son dakika flaş şok skandal bomba detay detayı detaylar ayrıntı dikkat çeken çekti çarpıcı önemli haber haberi gündem gündeme olay tepki yeni bugün dün neden nasıl kim nerede hangi var yok ilk kez resmen merak edilen gözler tüm her şey onun buna bunu'.split(' '),
)
const words = (s: string) =>
  lower(s).replace(/(?<=\p{L})['’`]\p{L}+/gu, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !FILLER.has(w))
/** Türkçe ekler: ilk 5 harf (kısa sözcükte 4) aynıysa aynı sözcük sayılır */
const MARAS = /^kahramanmaraş/u
const same = (a: string, b: string) => a === b || MARAS.test(a) !== MARAS.test(b) ? a === b : (a.length >= 4 && b.length >= 4 && a.slice(0, 5) === b.slice(0, 5)) || (Math.min(a.length, b.length) === 4 && a.slice(0, 4) === b.slice(0, 4))
const uniq = (a: string[]) => a.filter((w, i) => a.findIndex((x) => same(x, w)) === i)
const sentences = (s: string) =>
  maskInnerDots(s.replace(/\s+/g, ' ')).split(/(?<=[.!?…]["'”’»)]*)\s+/u).map((x) => unmaskDots(x).trim()).filter((x) => x.length > 15)
const REVEAL = /ortaya\s+çık/u
const QUOTED = /["“«]([^"“”«»]{6,})["”»]/gu

export interface HeadlineAnswer {
  /** Manşetteki bilginin geçtiği cümle; bulunamadıysa null */
  sentence: string | null
  /** Başlıkta en az biri geçmesi gereken sözcükler */
  keys: string[]
  /** Cümlenin gövdedeki sırası (0 = ilk cümle); bulunamadıysa -1 */
  at: number
}

/** Kaynağın manşetinin söylediği şeyi kaynağın gövdesinde bulur. Yapay zekâ çağrısı yok. */
export function headlineAnswer(sourceTitle: string, body: string): HeadlineAnswer {
  const ss = sentences(body)
  const bags = ss.map(words)
  const df = (w: string) => bags.filter((b) => b.some((x) => same(x, w))).length
  // Metnin her yerinde geçen ad (takım, şehir, kurum) konuyu ayırt etmez
  const common = (w: string) => df(w) >= Math.max(3, Math.ceil(ss.length * 0.2))
  const quoted = words([...sourceTitle.matchAll(QUOTED)].map((m) => m[1]!).join(' '))
  const head = uniq(words(sourceTitle)).filter((w) => !common(w))
  // «… ortaya çıktı»: manşet de cümle de aynı açıklamayı duyuruyorsa güçlü işarettir (sözcük olarak sayılmaz)
  const reveal = REVEAL.test(lower(sourceTitle))
  let best = -1
  let top = 0
  let bestHits: string[] = []
  bags.forEach((b, i) => {
    const hits = head.filter((w) => b.some((x) => same(x, w)))
    const both = reveal && REVEAL.test(lower(ss[i]!))
    if (!hits.length || hits.length + (both ? 1 : 0) < 2) return
    const score = hits.reduce((n, w) => n + (quoted.some((q) => same(q, w)) ? 2 : 1) / df(w), both ? 1 : 0)
    if (score > top) [best, top, bestHits] = [i, score, hits]
  })
  // Karşılığı bulunamayan manşette gevşek ölçülür: manşetin herhangi bir sözcüğü yeter
  if (best < 0) return { sentence: null, keys: uniq(words(sourceTitle)), at: -1 }
  // Cümledeki özel adlar: «Günün en büyük kaybedeni bence Deniz Gül'dü» → Deniz, Gül
  const names = words((ss[best]!.match(/(?<=\s)\p{Lu}[\p{L}'’]+/gu) ?? []).join(' ')).filter((w) => !common(w))
  return { sentence: ss[best]!, keys: uniq([...bestHits, ...names]), at: best }
}

/** Metin kaynağın manşetindeki haberi söylüyor mu? Ölçülemiyorsa (kaynak metni ya da ayırt edici sözcük yok) true. */
export function tellsSourceStory(text: string, sourceTitle: string | null | undefined, body: string | null | undefined): boolean {
  const src = (sourceTitle ?? '').trim()
  if (!src || !text.trim() || (body ?? '').trim().length < 200) return true
  const own = words(text)
  const hit = (w: string) => own.some((x) => same(x, w))
  // Kaynağın manşetindeki sözcüklerin yarısını taşıyan başlık zaten aynı haberi söyler
  const head = uniq(words(src))
  if (head.length && head.filter(hit).length >= Math.max(2, head.length / 2)) return true
  const { keys } = headlineAnswer(src, body!)
  return keys.length < 2 || keys.some(hit)
}

/**
 * Kaynağın manşeti can kaybından söz etmiyor, asıl haberi gövdenin ilerisinde (en az `after`. cümle) ve o da bilanço değil;
 * bizim satır ise bilançoyu veriyor. 24 Ara 2026, Konya: «Enkazdaki çocuğun kahramanlığı» → «3 kişi hayatını kaybetti».
 */
export function tollInsteadOfStory(line: string, sourceTitle: string | null | undefined, body: string | null | undefined, after = 3): boolean {
  const src = (sourceTitle ?? '').trim()
  if (!src || !body || !TOLL.test(lower(line)) || TOLL.test(lower(src))) return false
  const { sentence, at } = headlineAnswer(src, body)
  return !!sentence && at >= after && !TOLL.test(lower(sentence))
}

/** Yazara verilen son söz: haberin konusu ve kaynaktaki dayanağı. Bütün kategoriler ve bütün editörler. */
export function sourceFocusBlock(sourceTitle: string | null | undefined, body: string | null | undefined): string {
  const src = (sourceTitle ?? '').replace(/\s+/g, ' ').trim()
  if (!src) return ''
  const { sentence } = headlineAnswer(src, body ?? '')
  return [
    'HABERİN KONUSU (kategori, iskelet, imza ve "skoru / sayıyı öne al" talimatlarının HEPSİNİ ezer):',
    `- Kaynağın manşeti: ${src}`,
    sentence ? `- Kaynak metindeki karşılığı (büyük olasılıkla): "${sentence.slice(0, 400)}" Bu sözün sahibini ve neden söylendiğini metinden bul.` : '- Bu manşetin somut karşılığını (kim, ne, hangi söz ya da karar) kaynağın gövdesinden bul.',
    '- title, spotun ilk cümlesi ve gövdenin ilk paragrafı BU bilgiyi söyler; haber neden yazıldıysa onu anlatır ve kaynağın verdiği duyguyu (eleştiri, övgü, sevinç, endişe, merak) olguyla korur. Herkesin bildiği arka plan (maç skoru, can kaybı, önceki karar, törenin yapıldığı) sonra ve kısaca gelir.',
    '- Değerlendirme, eleştiri ya da açıklama haberinde sözün sahibi yazılır; görüş kesin olgu gibi verilmez. Kaynağın üstü kapalı ya da abartılı sözcüğünü değil bilgisini al.',
    'Örnek: kaynak "Derbinin ardından flaş sözler: Takımın en zayıf halkası" → DOĞRU "Eski futbolcu Ali Kaya, derbide savunmayı en zayıf halka olarak gösterdi", YANLIŞ "A takımı derbide B takımını 2-1 yendi".',
  ].join('\n')
}

export interface HeadlineFocusInput {
  title: string
  /** Kaynağın gövdesi: verilirse manşet her kategoride kaynağın konusuna göre ölçülür */
  sourceBody?: string | null
  sourceTitle?: string | null
  /** Aynı olayın daha önce yayımlanan manşetleri */
  previousTitles?: string[]
  /** Kaynakta gelişme işareti var (followUpMarkers) ya da önceki haberimiz var */
  developing: boolean
}

/** Manşet kaynağın yeni bilgisinden uzaklaştıysa nedeni; sorun yoksa null. */
export function headlineFocusProblem(i: HeadlineFocusInput): string | null {
  const src = (i.sourceTitle ?? '').trim()
  if (!i.title || !src) return null
  const drift = tellsSourceStory(i.title, src, i.sourceBody) ? null : HEADLINE_DRIFT_REASON
  if (!i.developing) return drift ?? (tollInsteadOfStory(i.title, src, i.sourceBody) ? HEADLINE_TOLL_REASON : null)
  if (TOLL.test(lower(i.title)) && !TOLL.test(lower(src))) return HEADLINE_TOLL_REASON
  const prev = i.previousTitles ?? []
  // Kaynağın manşeti de öncekine benziyorsa («can kaybı 2'ye yükseldi») benzerlik kusur değildir
  if (prev.length && headlineRepeatsPrevious(i.title, prev) && !headlineRepeatsPrevious(src, prev)) return HEADLINE_REPEAT_REASON
  return drift
}

/** CMS'teki özgün manşet hâlâ bu metne mi ait? (editör haberi baştan değiştirmiş olabilir) */
export function sourceTitleFits(sourceTitle: string | null | undefined, body: string): boolean {
  if (!sourceTitle?.trim()) return false
  const b = topicTokens(body)
  let n = 0
  for (const t of topicTokens(sourceTitle)) if (b.has(t)) n++
  return n >= 2
}

const digits = (s: string) => new Set(s.match(/\d+(?:[.,]\d+)*/g) ?? [])

/** Yeniden yazılan satırdaki her sayı kaynakta geçmeli. */
export function numbersInSource(line: string, source: string): boolean {
  const src = digits(source)
  return [...digits(line)].every((d) => src.has(d))
}

export const HEADLINE_FIX_SYSTEM = `Sen NaHaber'in manşet editörüsün. Verilen haberin manşeti kaynağın asıl haberinden uzaklaşmış. Yalnız başlık alanlarını ve giriş paragrafını yeniden yaz.
- Kaynağın manşetindeki BİLGİYİ bul, somut karşılığını kaynak metinden al (ne, kim, kaç lira, hangi karar, kimin hangi değerlendirmesi) ve title'ın yüklemi yap.
- Bilinen arka planı (can kaybı, yaralı ve kurtarılan sayısı, maç skoru, önceki karar) title, seoTitle, socialHeadline ve pushTitle'a koyma; spotun ikinci cümlesinde ver.
- "Skandal, şok, facia, göz göre göre, çarpıcı" gibi nitelemeleri alma; olguyu al. İddiayı iddia, görüşü sahibinin görüşü olarak yaz ("… olarak gösterdi", "… eleştirdi").
- Metinde olmayan sayı, isim, sıfat ekleme. title 6-12 kelime, en çok 85 karakter, çekimli yüklemle biten tam cümle, sonunda nokta yok.
- spot: 2-3 tam cümle; ilk cümle bu bilgi, ikinci cümle olay (yer, sonuç). summary: en çok 120 karakter, tek cümle. seoTitle 50-60 karakter. pushTitle en çok 60 karakter.
- lead: haberin yeni ilk paragrafı, 2-4 cümle; manşetteki bilgiyi sahibi ve gerekçesiyle, kendi cümlelerinle anlatır, spotu kopyalamaz.
Örnek: kaynak "Skandal detay ortaya çıktı: Bu ilanla satmaya çalışmışlar" → title "Çöken binadaki daire 4 milyon liraya satışa çıkarılmış".
Örnek: kaynak "Galibiyetin ardından 'günün kaybedeni' diyerek açıkladı" → title "Spor yazarı, 7-0'lık maçta forvet oyuncusunu günün kaybedeni olarak gösterdi" (yazarın ve oyuncunun adı metinden).
JSON: {"title":"","spot":"","summary":"","seoTitle":"","socialHeadline":"","pushTitle":"","lead":""}`

export function headlineFixMessage(i: { sourceTitle: string; sourceBody?: string | null; title: string; reason: string; spot: string; content: string; previousTitles?: string[] }): string {
  const answer = i.sourceBody ? headlineAnswer(i.sourceTitle, i.sourceBody).sentence : null
  return [
    `KAYNAĞIN MANŞETİ: ${i.sourceTitle}`,
    answer ? `KAYNAKTAKİ KARŞILIĞI (büyük olasılıkla): ${answer.slice(0, 400)}` : '',
    `BİZİM MANŞET (hatalı): ${i.title}`,
    `NEDEN: ${i.reason}`,
    i.previousTitles?.length ? `DAHA ÖNCE YAYIMLADIĞIMIZ MANŞETLER (tekrarlama):\n${i.previousTitles.map((t) => `- ${t}`).join('\n')}` : '',
    `SPOT: ${i.spot}`,
    i.sourceBody ? `KAYNAK METİN:\n${i.sourceBody.slice(0, 9000)}` : '',
    `HABER METNİ:\n${i.content.slice(0, i.sourceBody ? 2500 : 6000)}`,
  ].filter(Boolean).join('\n\n')
}

export type HeadlineFields = { title: string; spot: string; summary: string; content: string } & Partial<Record<'seoTitle' | 'socialHeadline' | 'pushTitle', string>>

/**
 * Yalnız başlık alanlarını ve gerekiyorsa giriş paragrafını bir kez düzelttirir (tek, kısa yapay zekâ çağrısı).
 * Yeni manşet denetimden geçmezse ya da kaynakta olmayan sayı taşırsa hiçbir alan değişmez.
 */
export async function fixHeadlineFocus<T extends HeadlineFields>(
  a: T,
  i: Omit<HeadlineFocusInput, 'title'> & { facts: string },
  ask: (system: string, user: string) => Promise<Record<string, unknown>>,
): Promise<{ fields: T; issue: string | null; changed: boolean }> {
  const issue = headlineFocusProblem({ ...i, title: a.title })
  if (!issue) return { fields: a, issue: null, changed: false }
  const keep = { fields: a, issue, changed: false }
  let j: Record<string, unknown>
  try {
    j = await ask(HEADLINE_FIX_SYSTEM, headlineFixMessage({ sourceTitle: i.sourceTitle ?? '', sourceBody: i.sourceBody, title: a.title, reason: issue, spot: a.spot, content: a.content, previousTitles: i.previousTitles }))
  } catch (e) {
    console.warn('[manşet odağı] düzeltilemedi:', e instanceof Error ? e.message.slice(0, 120) : 'hata')
    return keep
  }
  const usable = (v: unknown): v is string => typeof v === 'string' && v.trim().length >= 15 && numbersInSource(v, i.facts)
  const title = j.title
  if (!usable(title) || title.trim().length < 20 || titleLooksIncomplete(title.trim()) || headlineFocusProblem({ ...i, title: title.trim() })) return keep
  const next: T = { ...a, title: title.trim() }
  if (usable(j.spot)) next.spot = j.spot.trim()
  if (usable(j.summary)) next.summary = j.summary.trim()
  // eski başlık SEO, sosyal ve bildirimde kalmasın
  for (const k of ['seoTitle', 'socialHeadline', 'pushTitle'] as const) if (k in a) next[k] = (usable(j[k]) ? (j[k] as string).trim() : next.title) as T[typeof k]
  // Manşetin söylediği gövdenin girişinde yoksa okur aradığını bulamaz
  const opening = a.content.split(/\n\s*\n/).find((p) => p.trim() && !p.trim().startsWith('#')) ?? ''
  if (usable(j.lead) && j.lead.trim().length >= 60 && /[.!?…]["'”’»]?$/u.test(j.lead.trim()) && !tellsSourceStory(opening, i.sourceTitle, i.sourceBody)) next.content = `${j.lead.trim()}\n\n${a.content}`
  return { fields: next, issue: null, changed: true }
}
