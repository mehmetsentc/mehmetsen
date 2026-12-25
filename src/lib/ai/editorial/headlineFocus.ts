/**
 * MANŞET ODAĞI (22 Ara 2026, kullanıcı incelemesi: Konya'da çöken bina).
 * Kaynağın manşeti yeni ortaya çıkan ayrıntıydı (dairenin 4 milyon 150 bin liraya satışa çıkarılması);
 * bizimki saatler önce verdiğimiz can kaybı bilançosunu yeniden manşet yaptı. Saf modül; I/O yok.
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'
import { developmentLine, developmentOf, fixReversedNaming, missesDevelopment, opensWithOldDate, settleOldEvent, tellsDevelopment } from './development'
import { halfVerdict } from './verdict'
import { rightVictim } from './victim'
import { headlineNewsWords, missesHeadlineNews, newsSentenceFirst, plainSourceTitle } from './headlineNews'
import { titleLooksIncomplete } from '@/lib/ai/textCompleteness'
import { headlineRepeatsPrevious, HEADLINE_REPEAT_REASON, topicTokens } from './followUp'

/** Bilanço: hayatını kaybeden, yaralanan, kurtarılan. */
const TOLL = /hayatını\s+kaybe|yaşamını\s+yitir|can\s+(?:kaybı|verdi|aldı)|(?<!\p{L})öl(?:ü|dü|düğü|en|enler|üm|ümü|üye|üsü)(?!\p{L})|cansız|yaralan|yaralı|kurtarıl/u
const DEATHS = /hayatını\s+kaybe|yaşamını\s+yitir|can\s+(?:kaybı|verdi)|(?<!\p{L})öl(?:ü|dü|en)(?!\p{L})/u
/** Manşet ölümü adıyla da duyurur: «Erva öğretmenin acı ölümü», «… cenazesi Adana'ya gönderildi» */
const DEATH_NEWS = /(?<!\p{L})ölüm(?:ü|üne|ünde|ünün)(?!\p{L})|(?<!\p{L})cenaze|cansız\s+beden/u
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
/** Adres adı konu değildir: «Kahraman Caddesi», manşetteki «kahramanlığı» ile eşleşmesin */
const ADDRESS = /\p{L}+\s+(?:cadde|sokağ|sokak|mahalle|bulvar)\p{L}*/gu
const words = (s: string) =>
  lower(s).replace(ADDRESS, ' ').replace(/(?<=\p{L})['’`]\p{L}+/gu, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !FILLER.has(w))
/** Türkçe ekler: ilk 5 harf (kısa sözcükte 4) aynıysa aynı sözcük sayılır */
const MARAS = /^kahramanmaraş/u
/** Ünsüz yumuşaması: çocuk / çocuğun, kitap / kitabı, ağaç / ağacı, kanat / kanadı aynı kök sayılır */
const soft = (w: string) => w.replace(/[ğg]/g, 'k').replace(/b/g, 'p').replace(/c/g, 'ç').replace(/d/g, 't')
const same = (x: string, y: string) => {
  if (x === y) return true
  if (MARAS.test(x) !== MARAS.test(y)) return false
  const [a, b] = [soft(x), soft(y)]
  const n = Math.min(a.length, b.length) === 4 ? 4 : 5
  return a.length >= 4 && b.length >= 4 && a.slice(0, n) === b.slice(0, n)
}
const uniq = (a: string[]) => a.filter((w, i) => a.findIndex((x) => same(x, w)) === i)
// «5. eleme turunda»: sıra sayısının noktası cümle sonu değildir
const sentences = (s: string) =>
  s.split(/\n+/).flatMap((line) => maskInnerDots(line.replace(/\s+/g, ' ')).split(/(?<=[.!?…]["'”’»)]*)(?<!\d\.)\s+|(?<=\d\.)\s+(?!\p{Ll})/u)).map((x) => unmaskDots(x).trim()).filter((x) => x.length > 15)
/** Kurum adının genel sözcükleri konuyu ayırt etmez: «112 Acil Çağrı Merkezi» ile «112 Acil Sağlık» aynı haber değildir */
const INSTITUTION = /^(?:acil|çağrı|sağlık|merkez|müdürlü|başkanlı|bakanlı|belediye|hastane|üniversite|fakülte|mahkeme|savcılı|emniyet|jandarma|site|stad)/u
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
  const all = uniq(words(sourceTitle))
  // «… ortaya çıktı»: manşet de cümle de aynı açıklamayı duyuruyorsa güçlü işarettir (sözcük olarak sayılmaz)
  const reveal = REVEAL.test(lower(sourceTitle))
  // CMS girdisi kaynağın manşetiyle başlayabilir; manşetin kendisi dayanak sayılmaz
  const headline = (b: string[]) => b.length > 0 && b.every((x) => all.some((w) => same(x, w))) && b.length >= all.length * 0.8
  // Manşet eski bir olayın yeni gelişmesini duyuruyorsa (mütalaa, karar) dayanak yalnız gelişmeyi söyleyen cümledir
  const step = developmentOf(sourceTitle)
  const told = ss.map((s, i) => !!step && !headline(bags[i]!) && tellsDevelopment(s, step))
  const staged = told.some(Boolean)
  const search = (head: string[]) => {
    let found = { at: -1, score: 0, hits: [] as string[] }
    bags.forEach((b, i) => {
      if (headline(b) || (staged && !told[i])) return
      const hits = head.filter((w) => b.some((x) => same(x, w)))
      const both = reveal && REVEAL.test(lower(ss[i]!))
      if (!hits.length || hits.length + (both || staged ? 1 : 0) < 2) return
      const score = hits.reduce((n, w) => n + (quoted.some((q) => same(q, w)) ? 2 : 1) / df(w), both ? 1 : 0)
      if (score > found.score) found = { at: i, score, hits }
    })
    return found
  }
  // Kısa metinde konunun kendi sözcükleri de sık geçer («enkaz», «çocuk»): ayırt edici eşleşme yoksa hepsiyle aranır
  const strict = search(all.filter((w) => !common(w)))
  const { at: best, hits: bestHits } = strict.at >= 0 ? strict : search(all)
  // Karşılığı bulunamayan manşette gevşek ölçülür: manşetin herhangi bir sözcüğü yeter
  if (best < 0) return { sentence: null, keys: all, at: -1 }
  // Cümledeki özel adlar: «Günün en büyük kaybedeni bence Deniz Gül'dü» → Deniz, Gül
  const names = words((ss[best]!.match(/(?<=\s)\p{Lu}[\p{L}'’]+/gu) ?? []).join(' ')).filter((w) => !common(w) && !INSTITUTION.test(w))
  return { sentence: ss[best]!, keys: uniq([...bestHits, ...names]), at: best }
}

/** Metin kaynağın manşetindeki haberi söylüyor mu? Ölçülemiyorsa (kaynak metni ya da ayırt edici sözcük yok) true. */
export function tellsSourceStory(text: string, sourceTitle: string | null | undefined, body: string | null | undefined): boolean {
  const src = (sourceTitle ?? '').trim()
  if (!src || !text.trim()) return true
  if (missesDevelopment(text, src, body)) return false
  if ((body ?? '').trim().length < 200) return true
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
export function tollInsteadOfStory(line: string, sourceTitle: string | null | undefined, body: string | null | undefined, after = 2): boolean {
  const src = (sourceTitle ?? '').trim()
  if (!src || !body || !TOLL.test(lower(line)) || TOLL.test(lower(src))) return false
  const { sentence, at } = headlineAnswer(src, body)
  return !!sentence && at >= after && !namesStory(line, src, body) && (after < 2 || !DEATHS.test(lower(sentence)))
}

/** Satır haberin konusunu en az iki sözcüğüyle söylüyor («Mehmet enkazdan 112'yi aradı, sağ kurtarıldı»): içindeki «kurtarıldı» bilanço değildir. */
function namesStory(line: string, sourceTitle: string, body: string | null | undefined): boolean {
  if (!body) return false
  const { sentence, keys } = headlineAnswer(sourceTitle, body)
  const own = words(line)
  return !!sentence && keys.filter((k) => own.some((x) => same(x, k))).length >= 2
}

/**
 * SESLENDİRME GİRİŞİ (24 Ara 2026, Karatay): «Çöken apartmanın enkazından 6 kişi sağ çıkarıldı» yalnız «enkaz» sözcüğüyle
 * doğru sanılıyordu. Dayanak cümle bulunduysa giriş onun en az iki sözcüğünü söylemeli; bulunamadıysa ölçülmez.
 */
export function openingMissesStory(text: string, sourceTitle: string | null | undefined, body: string | null | undefined): boolean {
  const src = (sourceTitle ?? '').trim()
  if (!src || !body || !text.trim()) return false
  if (missesDevelopment(text, src, body)) return true
  const { at, keys } = headlineAnswer(src, body)
  if (at < 0 || !keys.length) return false
  const own = words(text)
  const hits = (list: string[]) => list.filter((k) => own.some((x) => same(x, k))).length
  const head = uniq(words(src))
  // «büyük galibiyet» ile «en büyük kaybeden» aynı şey değildir: genel niteleme, başka sözcük varsa sayılmaz
  const telling = keys.filter((k) => !GENERIC.test(k))
  const need = telling.length >= 2 ? telling : keys
  if (hits(need) >= Math.min(2, need.length)) return false
  // Üstü kapalı manşetin («… diyerek açıkladı») sözcüklerini yinelemek bilgiyi vermek değildir
  if (VEILED.test(lower(src))) return true
  if (hits(head) >= Math.max(2, head.length / 2)) return false
  // Manşet de giriş de ölümü ya da aynı iki özel adı söylüyorsa haber söylenmiştir («Richarlison Trabzonspor'da»)
  const deathNews = (t: string) => DEATHS.test(lower(t)) || DEATH_NEWS.test(lower(t))
  if (deathNews(src) && deathNews(text) && hits(head) >= 1) return false
  const names = uniq(words([...src.matchAll(/(?<=[\p{L}\p{N},'’] )\p{Lu}[\p{L}'’]+/gu)].map((m) => m[0]).join(' ')))
  return hits(names) < 2
}
const GENERIC = /^(?:büyük|küçük|günün|genç|güzel|özel|son|iyi|kötü)/u

const SPEAKER = /(?<!\p{L})(\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+){1,2}):\s/gu
/**
 * Kaynağın asıl haberi anlatan bölümü: dayanak cümle, bir önceki ve iki sonraki cümle. Söz bir yazarın bölümündeyse adı da
 * gelir; ad yalnız bizim haberimizde de geçiyorsa verilir (yanlış kişiye mal edilmesin). Metnin tamamı verilmez: editörün
 * haberden çıkardığı ayrıntı seslendirmeye dönmemeli.
 */
export function storyExcerpt(sourceTitle: string, body: string, ours: string): string {
  const { at, sentence } = headlineAnswer(sourceTitle, body)
  if (at < 0 || !sentence) return ''
  const text = sentences(body).slice(Math.max(0, at - 1), at + 3).join(' ').slice(0, 900)
  const speaker = storySpeaker(sourceTitle, body, ours)
  return speaker && !text.includes(speaker) ? `${speaker} yazdı: ${text}` : text
}
/** Asıl haberi anlatan sözün sahibi; yalnız bizim haberimizde de adı geçiyorsa. */
export function storySpeaker(sourceTitle: string, body: string, ours: string): string | null {
  const { at, sentence } = headlineAnswer(sourceTitle, body)
  if (at < 0 || !sentence) return null
  const flat = body.replace(/\s+/g, ' ')
  const speaker = [...flat.slice(0, Math.max(0, flat.indexOf(sentence))).matchAll(SPEAKER)].pop()?.[1]
  return speaker && ours.includes(speaker) ? speaker : null
}

const QUOTE_SPAN = /"[^"]*"|“[^”]*”|«[^»]*»/gu
const OWN_VIEW = /(?<!\p{L})(?:bence|bana göre|bana kalırsa|kanımca)(?!\p{L}),?\s*/iu
/** Tırnak dışında birinci ağızdan görüş var mı («bence»)? */
export const speaksForItself = (text: string): boolean => OWN_VIEW.test(text.replace(QUOTE_SPAN, ''))
/**
 * «Günün en büyük kaybedeni bence Deniz Gül'dü» sunucunun kendi görüşü gibi okunur (24 Ara 2026, canlı). Sahibi biliniyorsa
 * «Serkan Korkmaz'a göre …» olur; bilinmiyorsa cümle çıkar, kimseye mal edilmez. Tırnaklı söze dokunulmaz.
 */
export function attributeOpinion(text: string, speaker: string | null): string {
  if (!speaksForItself(text)) return text
  const own = sentences(text)
  const out = own.flatMap((s) => {
    if (!speaksForItself(s)) return [s]
    if (!speaker) return []
    const bare = s.replace(OWN_VIEW, '').trim()
    if (bare.includes(speaker)) return [bare.charAt(0).toLocaleUpperCase('tr-TR') + bare.slice(1)]
    const vowel = [...lower(speaker).matchAll(/[aeıioöuü]/gu)].pop()?.[0] ?? 'e'
    const dative = `${/[aeıioöuü]$/u.test(lower(speaker)) ? 'y' : ''}${/[aıou]/u.test(vowel) ? 'a' : 'e'}`
    // Cümle özel adla başlıyorsa (ikinci sözcük de büyük ya da kesme işaretli) büyük harf kalır
    const proper = /^\p{Lu}[\p{L}]*(?:['’]| \p{Lu})/u.test(bare)
    return [`${speaker}'${dative} göre ${proper ? bare : bare.charAt(0).toLocaleLowerCase('tr-TR') + bare.slice(1)}`]
  })
  return out.length ? out.join(' ') : text
}

/** Yazara verilen son söz: haberin konusu ve kaynaktaki dayanağı. Bütün kategoriler ve bütün editörler. */
export function sourceFocusBlock(sourceTitle: string | null | undefined, body: string | null | undefined): string {
  const src = (sourceTitle ?? '').replace(/\s+/g, ' ').trim()
  if (!src) return ''
  const { sentence } = headlineAnswer(src, body ?? '')
  const development = developmentLine(src, body)
  const news = body ? headlineNewsWords(src, body) : []
  return [
    'HABERİN KONUSU (kategori, iskelet, imza ve "skoru / sayıyı öne al" talimatlarının HEPSİNİ ezer):',
    `- Kaynağın manşeti: ${src}`,
    sentence ? `- Kaynak metindeki karşılığı (büyük olasılıkla): "${sentence.slice(0, 400)}" Bu sözün sahibini ve neden söylendiğini metinden bul.` : '- Bu manşetin somut karşılığını (kim, ne, hangi söz ya da karar) kaynağın gövdesinden bul.',
    ...(news.length >= 2 ? [`- Haber manşetin yüklemindedir (${news.join(', ')}): title bu yeni bilgiyi söyler. Yalnız kişinin adını, mesleğini ya da önceki olayı (nasıl bulunduğu, nasıl öldüğü, ilk olay) söyleyen title YANLIŞTIR.`] : []),
    ...(development ? [`- ${development}`] : []),
    '- title, spotun ilk cümlesi ve gövdenin ilk paragrafı BU bilgiyi söyler; haber neden yazıldıysa onu anlatır ve kaynağın verdiği duyguyu (eleştiri, övgü, sevinç, endişe, merak) olguyla korur. Herkesin bildiği arka plan (maç skoru, can kaybı, önceki karar, törenin yapıldığı) sonra ve kısaca gelir. Ajans metni eski olayı özetleyen bir paragrafla başlayabilir ("15 Nisan\'da düzenlenen saldırıda yaralanan X, 3 Mayıs\'ta hayatını kaybetti"): o sırayı ALMA, bu bilgi manşetin haberinden sonra tek cümleyle geçer.',
    '- Kaynaktaki kısaltmayı ya da eksik anlatımı kendi yorumunla açma: "Muş kadrosu" Muş maçının kadrosudur, Muşspor\'un kadrosu değil. Kimin hangi takımda, kurumda ya da tarafta olduğundan emin değilsen o ayrıntıyı yazma.',
    '- Değerlendirme, eleştiri ya da açıklama haberinde sözün sahibi yazılır; tek kişinin görüşü için "seçildi" deme; görüş kesin olgu gibi verilmez. Kaynağın üstü kapalı ya da abartılı sözcüğünü değil bilgisini al.',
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

const SCORE = /(?<!\d)\d{1,2}\s*[-–]\s*\d{1,2}(?!\d)/
export const HEADLINE_BACKGROUND_FIRST_REASON =
  'manşet bilinen sonuçla (skor, can kaybı) başlıyor, asıl haber arkada kalıyor — skoru ve sayıyı manşetten çıkar, yalnız kaynağın haberini yaz'
/** «Galatasaray Muşspor'u 7-0 yendi; Deniz Gül …»: ilk bölüm arka plan, haber ikinci bölümde. */
function backgroundFirst(title: string, sourceTitle: string): boolean {
  const first = title.match(/^(.{8,}?)[;,:]\s+\S/u)?.[1]
  if (!first) return false
  const won = SCORE.test(first) && /(?:yendi|mağlup\s+etti|kazandı|devirdi|geçti|turladı|kaybetti|yenildi)$/u.test(lower(first))
  return (won && !SCORE.test(sourceTitle)) || (DEATHS.test(lower(first)) && !TOLL.test(lower(sourceTitle)))
}
export const HEADLINE_CHOSEN_REASON =
  'manşet «seçildi / seçti» diyor ama kaynakta oylama ya da seçim yok, tek kişinin görüşü — sözün sahibini yaz: "… olarak gösterdi", "… olarak değerlendirdi"'
const CHOSEN = /(?<!\p{L})seç(?:ildi|ti|ilen)(?!\p{L})/u
const inventsChoice = (title: string, source: string) => CHOSEN.test(lower(title)) && !/(?<!\p{L})seç(?:il|ti|en|me)/u.test(lower(source))

/** Kaynağın manşeti asıl bilgiyi saklıyor («… diyerek açıkladı», «bu sözlerle duyurdu») */
const VEILED = /diyerek|sözlerle/u
export const HEADLINE_VEILED_REASON =
  'manşet kaynağın üstü kapalı manşetini yineliyor, bilgiyi vermiyor — kimin kim hakkında ne dediğini ya da neyin ne olduğunu adıyla yaz'
const ANONYMOUS = /^(?:yazar|yorumcu|gazeteci|spor|ünlü|eski|isim|maç)/u
/** «Spor yazarı, Galatasaray'da günün en büyük kaybedenini açıkladı»: kaynağın sözcükleri ve adsız bir unvan dışında bilgi yok. */
function echoesVeiled(title: string, sourceTitle: string): boolean {
  if (!VEILED.test(lower(sourceTitle))) return false
  const src = words(sourceTitle.replace(/G\.\s?Saray/gu, 'Galatasaray').replace(/F\.\s?Bahçe/gu, 'Fenerbahçe'))
  return !/\d/.test(title) && words(title).every((w) => ANONYMOUS.test(w) || src.some((x) => same(x, w)))
}

export const HEADLINE_HALF_VERDICT_REASON =
  'manşet yalnız «beraat» diyor ama kaynakta beraat tek bir suç için, başka suçtan ceza isteniyor ya da verilmiş — iki sonucu birlikte ya da suçun adıyla yaz'
export const HEADLINE_NEWS_REASON =
  'manşet haberin kimi anlattığını söylüyor ama kaynağın manşetindeki YENİ BİLGİYİ (yüklemini) söylemiyor olabilir — bizim manşet aynı yeni bilgiyi başka sözcüklerle veriyorsa yalnız {"same":true} döndür; vermiyorsa title ve spotun ilk cümlesi o yeni bilgiyi söylesin, önceki olay sonra gelsin'
/** Manşet kaynağın yeni bilgisinden uzaklaştıysa nedeni; sorun yoksa null. */
export function headlineFocusProblem(i: HeadlineFocusInput): string | null {
  const known = knownDrift(i)
  if (known || !i.sourceBody || !missesHeadlineNews(i.title, i.sourceTitle, i.sourceBody)) return known
  // Üstü kapalı manşetin yüklemi bilgi taşımaz («… konuştu»): başlık gövdedeki karşılığını söylüyorsa sorun yoktur
  if (plainSourceTitle(i.sourceTitle, i.sourceBody)) return HEADLINE_NEWS_REASON
  const { sentence, keys } = headlineAnswer(i.sourceTitle ?? '', i.sourceBody)
  const own = words(i.title)
  const told = uniq([...keys, ...words(i.sourceTitle ?? '')]).filter((k) => own.some((x) => same(x, k))).length
  return sentence && told >= 2 ? null : HEADLINE_NEWS_REASON
}
function knownDrift(i: HeadlineFocusInput): string | null {
  const src = (i.sourceTitle ?? '').trim()
  if (!i.title || !src) return null
  if (i.sourceBody && halfVerdict(i.title, i.sourceBody)) return HEADLINE_HALF_VERDICT_REASON
  const found = !!i.sourceBody && headlineAnswer(src, i.sourceBody).at >= 0
  const drift = !tellsSourceStory(i.title, src, i.sourceBody) ? HEADLINE_DRIFT_REASON
    : found && backgroundFirst(i.title, src) ? HEADLINE_BACKGROUND_FIRST_REASON
    : found && inventsChoice(i.title, `${src} ${i.sourceBody}`) ? HEADLINE_CHOSEN_REASON : found && echoesVeiled(i.title, src) ? HEADLINE_VEILED_REASON : null
  if (!i.developing) return drift ?? (tollInsteadOfStory(i.title, src, i.sourceBody) ? HEADLINE_TOLL_REASON : null)
  if (TOLL.test(lower(i.title)) && !TOLL.test(lower(src)) && !namesStory(i.title, src, i.sourceBody)) return HEADLINE_TOLL_REASON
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
- Metinde olmayan sayı, isim, sıfat ekleme. Sözü kimin söylediği metinde açıkça yazmıyorsa kimseye mal etme; bir kişinin eleştirisini başka bir söze çevirme.
- Olayın önemini, etkisini ya da sonucunu kendin yorumlama ("önemli rol oynadı", "dikkat çekti"); metinde yazmıyorsa yazma.
- title 6-12 kelime, en çok 85 karakter, çekimli yüklemle biten tam cümle, sonunda nokta yok.
- spot: 2-3 tam cümle; ilk cümle bu bilgi, ikinci cümle olay (yer, sonuç). summary: en çok 120 karakter, tek cümle. seoTitle 50-60 karakter. pushTitle en çok 60 karakter.
- lead: haberin yeni ilk paragrafı, 2-4 cümle; manşetteki bilgiyi sahibi ve gerekçesiyle, kendi cümlelerinle anlatır, spotu kopyalamaz.
Örnek: kaynak "Skandal detay ortaya çıktı: Bu ilanla satmaya çalışmışlar" → title "Çöken binadaki daire 4 milyon liraya satışa çıkarılmış".
Örnek: kaynak "Galibiyetin ardından 'günün kaybedeni' diyerek açıkladı" → title "Spor yazarı, 7-0'lık maçta forvet oyuncusunu günün kaybedeni olarak gösterdi" (yazarın ve oyuncunun adı metinden). YANLIŞ: "A takımı B'yi 7-0 yendi; forvet günün kaybedeni seçildi" (skorla başlıyor, oylama yok).
NEDEN bölümü "aynı yeni bilgi" sorusunu soruyorsa önce iki manşeti karşılaştır: ikisi de aynı yeni olguyu söylüyorsa yalnız {"same":true} döndür.
JSON: {"title":"","spot":"","summary":"","seoTitle":"","socialHeadline":"","pushTitle":"","lead":"","titles":["ikinci seçenek","üçüncü seçenek"]}
titles: aynı bilgiyi başka sözcüklerle söyleyen iki tam manşet daha.`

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

const LEAD_REASON =
  "manşet doğru ama haber metni ya da spot kaynağın haberiyle değil arka planla (maç sonucu, aylar önceki olay) açılıyor — lead'i yaz; title'ı aynen koru"

/** Metin bizim manşetin söylediğini söylemiyor: manşetin ayırt edici sözcüklerinin (ad, eylem) üçte biri bile geçmiyor. */
function missesTitle(text: string, title: string, body: string): boolean {
  const bags = sentences(body).map(words)
  const often = Math.max(3, Math.ceil(bags.length * 0.2))
  const own = words(text)
  const keys = uniq(words(title)).filter((w) => bags.filter((b) => b.some((x) => same(x, w))).length < often)
  return keys.length >= 3 && keys.filter((w) => own.some((x) => same(x, w))).length < Math.max(2, Math.ceil(keys.length / 3))
}

/**
 * Gövdenin ilk paragrafı kaynağın haberini söylemiyor. Dayanak cümle bulunamıyorsa (CMS'te girdi bizim eski
 * haberimizdir, kaynağın sözü içinde geçmez) giriş bizim manşete göre ölçülür.
 */
export function opensOffStory(content: string, sourceTitle: string | null | undefined, body: string | null | undefined, title = ''): boolean {
  if (!sourceTitle?.trim() || !body) return false
  const found = headlineAnswer(sourceTitle, body).at >= 0
  if (!found && !title) return false
  const opening = content.split(/\n\s*\n/).map((x) => x.replace(/<[^>]+>/g, ' ').trim()).find((x) => x.length > 80 && !x.startsWith('#')) ?? ''
  if (!opening) return false
  if (opensWithOldDate(sentences(opening)[0] ?? '', sourceTitle)) return true
  if (!found) return missesTitle(opening, title, body)
  if (!tellsSourceStory(opening, sourceTitle, body)) return true
  // Uzun paragrafta tek ortak sözcük yetmez: ne dayanak cümle ne de bizim başlığımız anlatılıyorsa giriş arka plandır
  const own = words(opening)
  const keys = uniq(words(title))
  return keys.length >= 3 && !namesStory(opening, sourceTitle, body) && keys.filter((w) => own.some((x) => same(x, w))).length < Math.max(2, Math.ceil(keys.length / 3))
}

/** Spot skorla ya da can kaybıyla açılıyor, manşetin söylediği ilk cümlede yok. */
function offStorySpot(spot: string, title: string, sourceTitle: string | null | undefined, body: string): boolean {
  const first = sentences(spot)[0]
  const src = (sourceTitle ?? '').trim()
  if (!first || !src) return false
  if (opensWithOldDate(first, src)) return true
  const background = (SCORE.test(first) && !SCORE.test(src)) || (TOLL.test(lower(first)) && !TOLL.test(lower(src)))
  // Kısa metinde manşetin sözcükleri de sık geçer (missesTitle ölçemez): dayanak cümlenin sözcükleriyle ölçülür
  return background && headlineAnswer(src, body).at >= 0 && (missesTitle(first, title, body) || !namesStory(first, src, body))
}

/** Kendinden önceki cümleye bağlı cümle başa alınamaz */
const LINKED = /^(?:o|onu|onun|bu|bunu|bunun|bunlar|şu|ancak|ama|fakat|ayrıca|öte|aynı|böylece|ise|ardından|olay|olayda|söz|annesi|babası|eşi|ailesi|oğlu|kızı|kardeşi|yakınları)(?!\p{L})/u
/** Asıl haber spotun ilerisindeyse o cümle başa alınır; yapay zekâ çağrısı yok, sözcük değişmez. */
function storyFirstSpot(spot: string, title: string, sourceTitle: string | null | undefined, body: string): string {
  if (!offStorySpot(spot, title, sourceTitle, body)) return spot
  const ss = sentences(spot)
  if (ss.join(' ') !== spot.replace(/\s+/g, ' ').trim()) return spot
  const at = ss.findIndex((x, i) => i > 0 && !LINKED.test(lower(x)) && !missesTitle(x, title, body) && !offStorySpot(x, title, sourceTitle, body))
  return at < 1 ? spot : [ss[at]!, ...ss.filter((_, i) => i !== at)].join(' ')
}

/**
 * «… ihbarda bulunmuş»: kaynak aynı eylemi kesin söylüyorsa («ihbarda bulundu») başlık söylenti kipinde kalmaz.
 * Önceki sözcükle birlikte aranır; kaynak da «-miş» diyorsa dokunulmaz.
 */
export function settledTense(title: string, source: string): string {
  const m = title.match(/^(.*?)([\p{L}'’]+)\s+(\p{L}{2,})m([ıiuü])ş$/u)
  if (!m) return title
  const [, head, prev, stem, vowel] = m as unknown as [string, string, string, string, string]
  const verb = `${stem}${/[fstkçşhp]$/u.test(stem) ? 't' : 'd'}${vowel}`
  const src = lower(source).replace(/\s+/g, ' ')
  const says = (v: string) => new RegExp(`(?<!\\p{L})${lower(prev)} ${lower(v)}(?!\\p{L})`, 'u').test(src)
  return says(verb) && !says(`${stem}m${vowel}ş`) ? `${head}${prev} ${verb}` : title
}

export type HeadlineFields = { title: string; spot: string; summary: string; content: string } & Partial<Record<'seoTitle' | 'socialHeadline' | 'pushTitle', string>>

/**
 * SON GÜVENCE (25 Ara 2026, canlı): düzeltme çağrısından sonra da gövde aylar önceki olayla açılıyorsa özetimiz (o da uygun
 * değilse spot) ilk paragraf olur, eski olay arkasından «-mişti» ile gelir. Yapay zekâ çağrısı yok, bilgi eksilmez.
 */
export function newsBeforeOldEvent(content: string, leads: string[], sourceTitle: string | null | undefined): string {
  const parts = content.split(/(\n\s*\n)/)
  const at = parts.findIndex((x) => x.trim().length > 80 && !x.trim().startsWith('#'))
  const ss = at < 0 ? [] : sentences(parts[at]!)
  if (!ss.length || /<[a-z]/i.test(parts[at]!) || !opensWithOldDate(ss[0]!, sourceTitle)) return content
  const lead = leads.map((x) => x.replace(/\s+/g, ' ').trim()).find((x) => {
    const first = sentences(x)[0] ?? ''
    return x.length >= 60 && /[.!?…]["'”’»]?$/u.test(x) && !opensWithOldDate(first, sourceTitle) && !LINKED.test(lower(first)) && !missesDevelopment(first, sourceTitle, content)
  })
  if (!lead) return content
  const old = ss.join(' ') === parts[at]!.replace(/\s+/g, ' ').trim() ? ss.map((x) => settleOldEvent(x)).join(' ') : parts[at]!
  // İlk paragraftan önceki ara başlık yeni girişin üstünde kalmasın
  return [`${lead}\n\n`, ...parts.slice(0, at), old, ...parts.slice(at + 1)].join('')
}

/**
 * Yalnız başlık alanlarını ve gerekiyorsa giriş paragrafını bir kez düzelttirir (tek, kısa yapay zekâ çağrısı).
 * Yeni manşet denetimden geçmezse ya da kaynakta olmayan sayı taşırsa hiçbir alan değişmez.
 */
export async function fixHeadlineFocus<T extends HeadlineFields>(
  given: T,
  i: Omit<HeadlineFocusInput, 'title'> & { facts: string },
  ask: (system: string, user: string) => Promise<Record<string, unknown>>,
): Promise<{ fields: T; issue: string | null; changed: boolean; note?: string }> {
  const r = await focusFields(given, i, ask)
  if (!i.sourceBody) return r
  const fields: T = { ...r.fields }
  let changed = r.changed
  const opened = newsBeforeOldEvent(fields.content, [fields.summary, fields.spot], i.sourceTitle)
  if (opened !== fields.content) {
    fields.content = opened
    changed = true
  }
  for (const k of ['title', 'seoTitle', 'socialHeadline', 'pushTitle'] as const) {
    const v: string | undefined = fields[k]
    if (!v) continue
    const settled = settledTense(v, i.sourceBody)
    if (settled !== v) {
      Object.assign(fields, { [k]: settled })
      changed = true
    }
  }
  for (const k of ['title', 'spot', 'summary', 'content', 'seoTitle', 'socialHeadline', 'pushTitle'] as const) {
    const v: string | undefined = fields[k]
    const right = v && rightVictim(fixReversedNaming(v), `${i.sourceTitle ?? ''}\n${i.sourceBody}`, k === 'content' ? undefined : fields.title)
    if (!right || right === v) continue
    Object.assign(fields, { [k]: right })
    changed = true
  }
  return changed ? { ...r, fields, changed } : r
}

async function focusFields<T extends HeadlineFields>(
  given: T,
  i: Omit<HeadlineFocusInput, 'title'> & { facts: string },
  ask: (system: string, user: string) => Promise<Record<string, unknown>>,
): Promise<{ fields: T; issue: string | null; changed: boolean; note?: string }> {
  const issue = headlineFocusProblem({ ...i, title: given.title })
  const ordered = (spot: string, title: string) => storyFirstSpot(spot, title, i.sourceTitle, i.sourceBody ?? '')
  const a: T = issue ? given : { ...given, spot: ordered(given.spot, given.title) }
  const moved = a.spot !== given.spot
  // Başlık doğru ama gövde yine arka planla (maç sonucu, bilinen olay) açılıyorsa yalnız giriş paragrafı eklenir
  const late = opensOffStory(a.content, i.sourceTitle, i.sourceBody, a.title)
  // Yalnız dayanak kesin bulunduğunda: spot skorla ya da bilinen olayla başlıyorsa o da düzelir
  const lateSpot = !!i.sourceBody && offStorySpot(a.spot, a.title, i.sourceTitle, i.sourceBody)
  if (!issue && !late && !lateSpot) return { fields: a, issue: null, changed: moved }
  // SON GÜVENCE: yapay zekâ düzeltemezse kaynağın kendi manşeti kullanılır (açık ve eksiksizse); haber başka olaya dönmez
  const plain = issue && i.sourceBody ? plainSourceTitle(i.sourceTitle, i.sourceBody) : null
  const fallback = plain && !knownDrift({ ...i, title: plain }) ? plain : null
  const front = (content: string) => (i.sourceBody && i.sourceTitle ? newsSentenceFirst(content, i.sourceTitle, i.sourceBody) : content)
  const original = (note: string) => {
    if (!fallback) return { fields: a, issue, changed: moved, note }
    const next: T = { ...a, title: fallback, spot: front(a.spot), content: front(a.content) }
    for (const k of ['seoTitle', 'socialHeadline', 'pushTitle'] as const) if (k in a) next[k] = fallback as T[typeof k]
    console.warn(`[manşet odağı] kaynağın manşeti kullanıldı: "${a.title.slice(0, 70)}" → "${fallback.slice(0, 70)}" (${note.slice(0, 80)})`)
    return { fields: next, issue: null, changed: true, note: 'kaynağın manşeti kullanıldı' }
  }
  let j: Record<string, unknown>
  try {
    j = await ask(HEADLINE_FIX_SYSTEM, headlineFixMessage({ sourceTitle: i.sourceTitle ?? '', sourceBody: i.sourceBody, title: a.title, reason: issue ?? LEAD_REASON, spot: a.spot, content: a.content, previousTitles: i.previousTitles }))
  } catch (e) {
    console.warn('[manşet odağı] düzeltilemedi:', e instanceof Error ? e.message.slice(0, 120) : 'hata')
    const note = `çağrı: ${e instanceof Error ? e.message.slice(0, 120) : 'hata'}`
    // Şüphe yapay zekâyla doğrulanamadı: kaynağın manşeti her durumda haberi söyler
    return original(note)
  }
  if (issue === HEADLINE_NEWS_REASON && j.same === true) return { fields: a, issue: null, changed: moved }
  const usable = (v: unknown): v is string => typeof v === 'string' && v.trim().length >= 15 && numbersInSource(v, i.facts)
  const lead = typeof j.lead === 'string' ? j.lead.trim() : ''
  const leadFits = (title: string) =>
    opensOffStory(a.content, i.sourceTitle, i.sourceBody, title) && lead.length >= 60 && usable(lead) && /[.!?…]["'”’»]?$/u.test(lead) && !opensOffStory(lead.padEnd(81), i.sourceTitle, i.sourceBody, title)
  const withLead = (title: string) => (leadFits(title) ? `${lead}\n\n${a.content}` : a.content)
  if (!issue) {
    const next: T = { ...a, content: withLead(a.title) }
    const first = (s: string) => sentences(s)[0] ?? ''
    if (usable(j.spot) && (lateSpot || missesTitle(first(a.spot), a.title, i.sourceBody ?? '')) && !missesTitle(first(j.spot), a.title, i.sourceBody ?? '') && !offStorySpot(j.spot, a.title, i.sourceTitle, i.sourceBody ?? '')) next.spot = j.spot.trim()
    const note = late && next.content === a.content ? 'giriş paragrafı uygun gelmedi' : lateSpot && next.spot === a.spot ? 'spot uygun gelmedi' : undefined
    return { fields: next, issue: null, changed: moved || next.content !== a.content || next.spot !== a.spot, ...(note ? { note } : {}) }
  }
  const fits = (t: unknown): t is string =>
    usable(t) && t.trim().length >= 20 && !titleLooksIncomplete(t.trim()) && !headlineFocusProblem({ ...i, title: t.trim() })
  const options = [j.title, ...(Array.isArray(j.titles) ? j.titles : [])]
  const title = options.find(fits)
  if (!title) {
    const note = `uygun başlık gelmedi: ${options.map((t) => String(t ?? '').slice(0, 90)).join(' / ')}`
    console.warn(`[manşet odağı] ${note}`)
    return original(note)
  }
  const next: T = { ...a, title: title.trim() }
  if (usable(j.spot)) next.spot = j.spot.trim()
  // Yeni spot da skorla ya da can kaybıyla açılabilir (Karatay, 24 Ara)
  next.spot = ordered(next.spot, next.title)
  if (usable(j.summary)) next.summary = j.summary.trim()
  // eski başlık SEO, sosyal ve bildirimde kalmasın
  for (const k of ['seoTitle', 'socialHeadline', 'pushTitle'] as const) if (k in a) next[k] = (usable(j[k]) ? (j[k] as string).trim() : next.title) as T[typeof k]
  next.content = withLead(next.title)
  if (next.content === a.content) next.content = front(next.content)
  return { fields: next, issue: null, changed: true }
}
