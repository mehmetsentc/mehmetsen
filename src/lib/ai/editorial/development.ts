/**
 * ESKİ OLAY / YENİ GELİŞME (24 Ara 2026, Ankara): «Zihinsel engelli işçiyi vince asan 3 sanığın davasında mütalaa açıklandı».
 * Olay aylar önceydi; haber savcının mütalaası. Odak denetimi ortak sözcük saydığı için «işçi vince asıldı» cümlesini odak
 * sanıyor, seslendirme de olayı bugün olmuş gibi açıyordu. Manşet yargı, rapor, cenaze ya da taburcu adımını duyuruyorsa
 * haber o adımdır; giriş onu söylemek zorundadır. Saf modül; I/O ve yapay zekâ çağrısı yok.
 */
const lower = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[’`´]/g, "'")
/** Mahkeme adındaki «ceza» gelişme değildir: «87. Asliye Ceza Mahkemesi» */
const clean = (s: string) => lower(s).replace(/(?:ağır|asliye) ceza(?= mahkeme|'|\s*$)/gu, ' ')

export interface Development { id: string; label: string; text: RegExp }
type Step = Development & { title: RegExp; needs?: RegExp }

const ASKS = String.raw`(?:iste(?:di|n|m|r|y)|talep|öngör)`
const COURT = /dava|mahkeme|duruşma|sanı[kğ]|yargı|cinaye|kaza|can kay|öldür|hâkim|hakim|savcı/u
const STEPS: Step[] = [
  { id: 'mutalaa', label: 'savcının mütalaası', title: /mütalaa/gu, text: new RegExp(String.raw`mütalaa|savcı[^.!?]*${ASKS}|(?:beraat|hapis|ceza)[^.!?]*${ASKS}`, 'u') },
  { id: 'iddianame', label: 'iddianame / açılan dava', title: /iddianame|dava aç(?:ıl)?[dt]ı/gu, text: /iddianame|dava aç|hapis|hakim karşı|hâkim karşı/u },
  { id: 'karar', label: 'mahkemenin kararı / ceza', title: /(?<!\p{L})karar(?:ı|ını)?(?!\p{L}|lı)/gu, needs: COURT, text: /(?<!\p{L})karar(?!l)|hapis|müebbet|(?<!\p{L})ceza|beraat|hüküm|mahk[uû]m|bilirkişi/u },
  { id: 'karar', label: 'mahkemenin kararı / ceza', title: /hapis|müebbet|ceza(?:sı)? (?:ver|al|çarptır|iste)|beraat/gu, text: /(?<!\p{L})karar(?!l)|hapis|müebbet|(?<!\p{L})ceza|beraat|hüküm|mahk[uû]m/u },
  { id: 'rapor', label: 'otopsi / bilirkişi raporu', title: /otopsi|bilirkişi|adli tıp/gu, text: /otopsi|bilirkişi|adli tıp|rapor/u },
  { id: 'durusma', label: 'görülen dava', title: /duruşma|(?:hakim|hâkim) karşısına|yargılan(?:ıyor|dı|acak|ma)|dava(?:sı)? (?:başla|görül|ertelen)/gu, text: /dava|duruşma|mahkeme|h[aâ]kim|yargılan|sanı[kğ]|savcı|hapis|ceza|beraat/u },
  { id: 'tutuklama', label: 'tutuklama', title: /tutuklan?(?:dı|dılar|ma)|tutukluluk/gu, text: /tutuk|cezaevi/u },
  { id: 'tahliye', label: 'tahliye', title: /tahliye (?:edil|ol|karar|talep)|serbest (?:bırak|kal)/gu, text: /tahliye|serbest/u },
  { id: 'gozalti', label: 'gözaltı', title: /gözaltı(?:na alındı|nda|(?! ?\p{L}))/gu, text: /gözaltı|yakala|tutuk/u },
  { id: 'cenaze', label: 'cenaze töreni', title: /toprağa veril|son yolculu|cenaze tören|uğurlandı/gu, text: /toprağa|cenaze|son yolculu|uğurla/u },
  { id: 'taburcu', label: 'taburcu olması', title: /taburcu/gu, text: /taburcu|hastaneden (?:ayrıl|çık)/u },
]
/**
 * ÇAĞRI / TALEP (25 Ara 2026, Kahramanmaraş): «Almina'nın annesinden çağrı: Çocuklarımıza şehitlik verilsin». Haber annenin
 * sözüdür; aylar önceki saldırı ve ölüm arka plandır. Başka bir gelişme (karar, mütalaa) varsa o önceliklidir.
 */
const APPEAL: Step = {
  id: 'cagri', label: 'konuşan kişinin çağrısı ve talebi',
  title: /(?<!acil )çağrı(?!\p{L}*\s*merkez)(?:sı|da|lar\p{L}*)?(?!\p{L})|(?:istedi|istiyor|talep etti|talep ediyor|seslendi)(?=[.!"'”’»]*$)/gu,
  text: /iste(?:di|n|r|y|m|k|ğ)|talep|çağrı|beklenti|bekliyor|seslen|başvur|verilsin/u,
}
/** «hapis cezası bulunan zanlı yakalandı»: adım bir kişiyi niteliyor, haber o değil */
const QUALIFIES = /^\p{L}*(?: \p{L}+)? (?:bulunan|aranan|olan|kesinleş\p{L}*|firari|hükümlü\p{L}*)(?!\p{L})/u

/** Manşetin duyurduğu gelişme: birden çoksa en sonda söylenen (Türkçede haber yüklemdedir). Yoksa null. */
export function developmentOf(title: string | null | undefined): Development | null {
  const t = clean(title ?? '')
  let last: { at: number; step: Step } | null = null
  for (const step of STEPS) {
    if (step.needs && !step.needs.test(t)) continue
    for (const m of t.matchAll(step.title)) {
      if (QUALIFIES.test(t.slice(m.index + m[0].length))) continue
      if (!last || m.index > last.at) last = { at: m.index, step }
    }
  }
  if (!last && [...t.matchAll(APPEAL.title)].length) return { id: APPEAL.id, label: APPEAL.label, text: APPEAL.text }
  return last && { id: last.step.id, label: last.step.label, text: last.step.text }
}

export const tellsDevelopment = (text: string, d: Development): boolean => d.text.test(clean(text))

/** Manşet bir gelişmeyi duyuruyor, haberde de var, ama bu metin onu söylemiyor. */
export function missesDevelopment(text: string, title: string | null | undefined, body: string | null | undefined): boolean {
  const d = developmentOf(title)
  return !!d && !!text.trim() && !!body && tellsDevelopment(body, d) && !tellsDevelopment(text, d)
}

/** Olayın eski olduğunu kendisi söyleyen cümle: «İşçiyi vince asmışlardı!» */
const PAST_PERFECT = /m[ıiuü]ş(?:lar|ler)?[tdlaeriı]*(?:t[ıiuü]|d[ıiuü])["'”’»]?[.!…]*$/u
/** Giriş eski olayı yeni olmuş gibi veriyor: gelişme ilk cümlede olmalı; ilk cümle «-mıştı» diye geçmişi anlatıyorsa ikincide. */
export function opensWithOldEvent(sentences: string[], title: string | null | undefined, body: string | null | undefined): boolean {
  const [a = '', b = ''] = sentences
  return missesDevelopment(a, title, body) && !(PAST_PERFECT.test(lower(a)) && !!b && !missesDevelopment(b, title, body))
}

export const SAME_DAY: ReadonlySet<string> = new Set(['tutuklama', 'gozalti', 'tahliye', 'taburcu'])
/** Yazara verilen satır; manşet bir gelişme duyurmuyorsa boş. */
export function developmentLine(title: string | null | undefined, body: string | null | undefined): string {
  const d = developmentOf(title)
  if (!d || !body || !tellsDevelopment(body, d)) return ''
  if (d.id === 'cagri')
    return 'YENİ OLAN: konuşan kişinin çağrısı ve talebi. İlk cümle kimin ne istediğini, kaynağın manşetindeki talebi öne alarak TAM söyler; iki talebi anlamı bozacak kadar sıkıştırma ("kızının adının okula verilmesini istiyor" yerine "kızı için okul istiyor" YANLIŞ). Haberin kalbi bu kişinin anlattıklarıdır: en az bir sözünü sahibiyle aktar, duygusunu koru. Onu konuşturan olay ESKİDİR: en çok bir cümle, "-mişti" diye, talepten SONRA gelir.'
  // Tutuklama ve gözaltı olayla aynı gün olabilir: olayın eski olduğu söylenmez
  if (SAME_DAY.has(d.id)) return `YENİ OLAN: ${d.label}. İlk cümle bunu söyler; ona götüren olay ve önceki adımlar sonra gelir.`
  return `BU BİR GELİŞME HABERİDİR. YENİ OLAN: ${d.label}. İlk cümle bunu ve somut sonucunu söyler (kim, ne istedi ya da neye karar verdi; lehte ve aleyhte olan birlikte: beraat yalnız bir suç içinse suçun adı ve öbür suçtan istenen ceza aynı cümlede; mütalaaya ya da karara kendi yorumunu, "çelişkili" gibi bir sıfat ekleme). Olayın kendisi ESKİDİR: bugün olmuş gibi ("asıldı", "kaydedildi", "çöktü") tek başına giriş yapılmaz; ya aynı cümlede sıfat olarak ("işçiyi vince asan üç sanık") ya da sonra "-mişti" diye, haberde varsa tarihiyle anlatılır.`
}

const MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık']
const DATED = new RegExp(String.raw`(?<!\d)(\d{1,2}) (${MONTHS.join('|')})(?!\p{L})(?! \d{4})`, 'gu')
/** Olup bitmiş bir olayı duyuran ana yüklem (cümle sonunda) */
const EVENT_END = /(?:kaybet|yitir|öl|öldür(?:ül)?|yaralan|düzenlen|gerçekleş|meydana gel|yaşan|çık|çök|devril|çarp(?:ış)?|saldır|vurul|kaybol|uğra|ol)([dt])([ıiuü])(["'”’»]?[.!…]*)$/u
const DAY = 86_400_000
/** «… 3 Mayıs'ta hayatını kaybetti.»: on günden eski, gün ve ayı yazılı bir olay cümlenin ana yüklemi. Bütün kategoriler. */
export const isOldEvent = (sentence: string, now = Date.now()): boolean => EVENT_END.test(lower(sentence.trim())) && oldDateEnd(lower(sentence.trim()), now) >= 0
/** Küçük harfli cümlede geçen gün ve ayların hepsi on günden eskiyse sonuncunun bittiği yer; değilse -1. */
export function oldDateEnd(s: string, now = Date.now()): number {
  const dates = [...s.matchAll(DATED)]
  const year = new Date(now).getFullYear()
  const old = dates.length > 0 && dates.every((m) => {
    const at = new Date(year, MONTHS.indexOf(m[2]!), Number(m[1])).getTime()
    // İleri bir tarih geçen yıla aittir (ocakta yazılan «20 Aralık»)
    return now - (at > now + 2 * DAY ? new Date(year - 1, MONTHS.indexOf(m[2]!), Number(m[1])).getTime() : at) > 10 * DAY
  })
  return old ? dates.at(-1)!.index + dates.at(-1)![0].length : -1
}
/** Kaynağın manşeti o tarihi vermiyorsa eski olayla açılış arka planla açılıştır. */
export const opensWithOldDate = (first: string, sourceTitle: string | null | undefined, now = Date.now()): boolean =>
  !!sourceTitle?.trim() && isOldEvent(first, now) && ![...lower(sourceTitle).matchAll(DATED)].length

/** Eski tarihli olay kulağa da eski gelir: «3 Mayıs'ta hayatını kaybetti» → «kaybetmişti». Başka sözcük değişmez. */
export function settleOldEvent(sentence: string, now = Date.now()): string {
  if (!isOldEvent(sentence, now)) return sentence
  return sentence.trim().replace(/([dt])([ıiuü])(["'”’»]?[.!…]*)$/u, (_, __, v: string, end: string) => `m${v}şt${v}${end}`)
}

/** «kızı için okul talep ediyor»: kaynakta istenen okula adının verilmesi; adı düşen cümle başka bir şey söyler. */
export function dropsNaming(line: string, source: string): boolean {
  const l = lower(line)
  const place = l.match(/(?<!\p{L})(okul|park|cadde|sokak|hastane|kütüphane|yurt|stad)\p{L}*/u)?.[1]
  if (!place || !/iste(?:di|yor)|talep/u.test(l) || /(?<!\p{L})(?:ad[ıi]|ism|isim)/u.test(l)) return false
  return new RegExp(String.raw`(?<!\p{L})(?:adı|ismi|isim)\p{L}*[^.!?]{0,40}(?:veril|yaşat)`, 'u').test(lower(source)) && lower(source).includes(place)
}

const RELATIVE = /^(?:annesi|babası|eşi|ailesi|oğlu|kızı|kardeşi|ağabeyi|ablası|yakınları)(?!\p{L})/u
/** «Annesi, kızının adının okula verilmesini istiyor»: ilk cümlede kimin annesi olduğu belli değil. */
export const ownerlessLead = (first: string): boolean => RELATIVE.test(lower(first.trim()))

const PLAIN_DEMAND = /^(?:çocuk|yavru|veril|yapıl|edil|olsun|olmas|gerek|bizim|bize|artık|lütfe|hemen|kızım|oğlum|adale)/u
/** Çağrı manşetinin iki noktadan sonraki talebi («Çocuklarımıza şehitlik verilsin» → şehitlik) girişte yok, haberimizde var. */
export function missesDemand(opening: string, sourceTitle: string | null | undefined, body: string): boolean {
  if (developmentOf(sourceTitle)?.id !== 'cagri') return false
  const demand = lower(sourceTitle ?? '').split(':').slice(1).join(' ')
  const has = (text: string, k: string) => lower(text).includes(k)
  const keys = demand.split(/[^\p{L}]+/u).filter((w) => w.length >= 5 && !PLAIN_DEMAND.test(w)).map((w) => w.slice(0, 6)).filter((k) => has(body, k))
  return keys.length > 0 && !keys.some((k) => has(opening, k))
}

const TO: Record<string, string> = { okulun: 'okula', lisenin: 'liseye', parkın: 'parka', sokağın: 'sokağa', caddenin: 'caddeye', kütüphanenin: 'kütüphaneye' }
/** «ilkokulun adının kızına verilmesi» terstir: ad okula verilir → «ilkokula kızının adının verilmesi». */
export function fixReversedNaming(text: string): string {
  return text.replace(/(okulun|lisenin|parkın|sokağın|caddenin|kütüphanenin) (?:adının|isminin) (kızı|oğlu|çocuğu|eşi)n[ae] (veril\p{L}*)/gu, (_, place: string, who: string, verb: string) => `${TO[place]} ${who}n${/[ou]$/u.test(who) ? 'u' : who.endsWith('i') ? 'i' : who.endsWith('ğu') ? 'u' : 'ı'}n adının ${verb}`)
}

const LEANS = /^(?:o|onu|onun|bu|bunu|bunun|bunlar|şu|ancak|ama|fakat|ayrıca|üstelik|böylece|ardından|olay|olayda|öte yandan)(?!\p{L})/u
const firstOf = (p: string) => p.replace(/\s+/g, ' ').trim().split(/(?<=[^\d][.!?…]["'”’»]?)\s+(?=["“«]?\p{Lu})/u)
/** «hayatını kaybetmişti» de eski olaydır: ölçerken yalın geçmişe çevrilir. */
const oldParagraph = (p: string, title: string, now: number) =>
  opensWithOldDate((firstOf(p)[0] ?? '').replace(/m([ıiuü])şt[ıiuü](["'”’»]?[.!…]*)$/u, 'd$1$2'), title, now)
/**
 * SON ADIM (25 Ara 2026, canlı): spotla aynı bilgiyi veren ilk paragraf tekrar sayılıp silinince gövde aylar önceki ölümle
 * açılıyordu. İlk sırada eski olay kaldıysa ardından gelen haber paragrafı öne geçer, eski olay «-mişti» ile arkasından gelir.
 */
export function newsParagraphFirst(content: string, title: string, now = Date.now()): string {
  const parts = content.split(/\n{2,}/)
  const text = (p: string | undefined): p is string => !!p && p.trim().length > 80 && !/^#{1,4}\s/.test(p.trim())
  // Gövde ara başlıkla açılabilir: ilk gerçek paragrafa bakılır
  const at = parts.findIndex(text)
  const old = parts[at]
  const next = parts[at + 1]
  if (!text(old) || !oldParagraph(old, title, now)) return content
  const ss = firstOf(old)
  const news = ss[1]
  // Haber aynı paragrafın ikinci cümlesindeyse (başlıktaki gelişmeyi o anlatıyorsa) paragraf içinde öne geçer
  const d = developmentOf(title)
  if (news && d && tellsDevelopment(news, d) && !tellsDevelopment(ss[0]!, d) && news.length >= 60 && !oldParagraph(news, title, now) && !LEANS.test(lower(news))) {
    const rest = [ss[0]!, ...ss.slice(2)].map((x) => settleOldEvent(x, now))
    return [...parts.slice(0, at), [news, ...rest].join(' '), ...parts.slice(at + 1)].join('\n\n')
  }
  if (!text(next) || oldParagraph(next, title, now) || LEANS.test(lower(next.trim()))) return content
  return [...parts.slice(0, at), next, ss.map((x) => settleOldEvent(x, now)).join(' '), ...parts.slice(at + 2)].join('\n\n')
}
