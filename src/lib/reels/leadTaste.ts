/**
 * GİRİŞİN ÖLÇÜSÜ (26 Ara 2026, canlı Mardin): «Aracıyla çarptığı kadının boğazını kesen sürücü, Artuklu'da bu kez bıçak çekti.»
 * Ölüm haberi yaralama ayrıntısıyla açılıyor, «bu kez» tek olayı ikiye bölüyordu. Böyle girişin yerine haberin başlığı
 * okunur; başlık uygun değilse yalnız o söz ölçülü karşılığıyla değişir. Saf modül; yapay zekâ çağrısı yok.
 */
export const LEAD_TASTE_RULE =
  'GİRİŞİN ÖLÇÜSÜ: ölüm, saldırı ve kaza haberinde yaralama ayrıntısı (boğazını kesti, kaç yerinden bıçakladı, kanlar içinde) girişe konmaz; "bıçakla saldırdı", "ağır yaraladı" yeter. ' +
  'Haberde tek olay varsa "bu kez", "bu sefer" deme. Gerçekleşmiş gözaltı ve tutuklamanın önüne "iddiaya göre" koyma; iddia olan suçtur ("2 kaçakçılık şüphelisi tutuklandı"). '

const WOUND = /(?<!\p{L})(?:boğaz(?:ı|ını|ından|ları|larını)\s+(?:\p{L}+\s+)?kes|(?:baş|kafa)s?(?:ı|ını)\s+(?:kes|ez|parçala|kopar)|\p{L}+ yerinden (?:defalarca )?bıçakl|kanlar içinde|parçalanm?ış|cesed|ceset)\p{L}*/iu
export const woundDetail = (sentence: string): boolean => WOUND.test(sentence)

const AGAIN = /(?<!\p{L})bu (?:kez|sefer|defa)(?!\p{L})/iu
/** Kaynak ikinci bir olaydan söz etmiyorsa «bu kez» tek olayı ikiye böler. */
export const splitsEvent = (sentence: string, source: string): boolean =>
  AGAIN.test(sentence) && !/(?<!\p{L})(?:bu (?:kez|sefer|defa)|yine|yeniden|tekrar|ikinci (?:kez|kere)|daha önce(?:ki)?)(?!\p{L})/iu.test(source)

/** kadının → kadını, eşinin → eşini, annenin → anneyi */
function ownerToObject(w: string): string {
  if (/[ae]n[ıi]n$/u.test(w)) return `${w.slice(0, -3)}y${w.slice(-2, -1)}`
  return w.slice(0, -1)
}
/** «kadının boğazını kesen» → «kadını ağır yaralayan» */
const soften = (s: string): string =>
  s
    .replace(/(\p{L}+(?:['’]n?)?[ıiuü]n)\s+boğazını\s+kes(en|ti|erek|ip|tiği)(?!\p{L})/gu, (_, who: string, end: string) =>
      `${ownerToObject(who)} ağır ${{ en: 'yaralayan', ti: 'yaraladı', erek: 'yaralayarak', ip: 'yaralayıp', tiği: 'yaraladığı' }[end]}`)
    .replace(/(?<!\p{L})\p{L}+ yerinden (?:defalarca )?(bıçakl)/gu, '$1')

export function measuredLead(first: string, title: string, source: string): string {
  const wound = woundDetail(first)
  const split = splitsEvent(first, source)
  if (!wound && !split) return first
  const head = title.replace(/\s+/g, ' ').trim().replace(/[.!?…]*$/u, '')
  if (head.length >= 20 && head.length <= 110 && !/[:|?]/.test(head) && /\p{Ll}[dt][ıiuü]$/u.test(head) && !woundDetail(head) && !splitsEvent(head, source)) return `${head}.`
  const s = wound ? soften(first) : first
  return split ? s.replace(/\s+bu (?:kez|sefer|defa)(?!\p{L})/iu, '') : s
}

const CRIME: Record<string, string> = { kaçakçı: 'kaçakçılık şüphelisi', kaçakçısı: 'kaçakçılığı şüphelisi', hırsız: 'hırsızlık şüphelisi', dolandırıcı: 'dolandırıcılık şüphelisi', katil: 'cinayet şüphelisi', tefeci: 'tefecilik şüphelisi' }
const COUNT = '\\d{1,3}|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on'
const DONE = new RegExp(`(?<!\\p{L})[iİ]ddiaya göre,?\\s+((?:(?:${COUNT})\\s+)?(?:(?:göçmen|uyuşturucu|silah|sigara)\\s+)?)(${Object.keys(CRIME).join('|')}|şüpheli|zanlı|kişi)(?=\\s+(?:tutuklandı|gözaltına alındı|yakalandı)(?!\\p{L}))`, 'iu')
/** «iddiaya göre 2 kaçakçı tutuklandı»: tutuklama gerçekleşti, iddia olan suçtur → «2 kaçakçılık şüphelisi tutuklandı» */
export function arrestIsFact(sentence: string): string {
  return sentence.replace(DONE, (m, pre: string, who: string, at: number) => {
    const text = `${pre}${CRIME[who.toLocaleLowerCase('tr-TR')] ?? who}`
    return at === 0 && /^[Iİ]/u.test(m) ? text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1) : text
  })
}

const ACTOR = /(?<!\p{L})(sürücü|şüpheli|zanlı|saldırgan)(?!\p{L})/giu
const ACT = /^(?!(?:ardından|sonra|daha sonra|bu|o|ayrıca|olay)(?!\p{L}))([^,]*?)((?:çarp|saldır|bıçakla|darbet|vur|yarala|tehdit et|ateş aç)[dt][ıiuü])ğ[ıiuü]\s+(?:iddia edil(?:di|iyor)|öne sürül(?:dü|üyor))[.!]*$/iu
const PERSON_OWNER = /(?<!\p{L})(?:sürücü|şüpheli|zanlı|saldırgan|kişi|biri|adam|kadın|genç|eş|şahs)\p{L}*(?:n[ıiuü]n|[ıiuü]n)(?!\p{L})|\p{Lu}\p{L}+['’](?:n?[ıiuü]n)(?!\p{L})/iu
/** «… sürücü … . Mardin'de iki kadına aracıyla çarptığı iddia edildi.»: yapan önceki cümlede söylenmiş, burada yok */
export function carryActor(sentence: string, before: string): string {
  const m = ACT.exec(sentence)
  const actors = new Set([...before.matchAll(ACTOR)].map((a) => a[1]!.toLocaleLowerCase('tr-TR')))
  if (!m || actors.size !== 1 || PERSON_OWNER.test(m[1]!) || new RegExp(ACTOR.source, 'iu').test(m[1]!)) return sentence
  const [first = ''] = m[1]!.split(/\s/)
  const rest = /['’]/.test(first) ? m[1]! : m[1]!.charAt(0).toLocaleLowerCase('tr-TR') + m[1]!.slice(1)
  return `İddiaya göre ${[...actors][0]}, ${rest}${m[2]}.`
}

const VEHICLE = 'aracıyla|otomobiliyle|arabasıyla|minibüsüyle|kamyonetiyle|kamyonuyla|motosikletiyle'
const ON_FOOT = '(?:(?:yolda|kaldırımda|yol kenarında)\\s+)?(?:yürüyen|yürümekte olan|karşıya geçen|karşıya geçmeye çalışan)'
const WALKER_HIT = new RegExp(`(?<!\\p{L})(${VEHICLE})\\s+(${ON_FOOT}\\s+[^,.;!?]{2,80}?['’]?[ae])\\s+(?=çarp)`, 'iu')
const capital = (s: string): string => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)
/** «aracıyla yürüyen iki kadına çarptı»: araç yürüyenin sanılıyor → «yürüyen iki kadına aracıyla çarptı» */
export const vehicleToVerb = (sentence: string): string =>
  sentence.replace(WALKER_HIT, (_, car: string, hit: string, at: number) => `${at === 0 ? capital(hit) : hit} ${car.toLocaleLowerCase('tr-TR')} `)

const NAMED_CRIME = /(?<!\p{L})(kaçakçılı(?:k|ğı)|hırsızlık|dolandırıcılık|tefecilik|ticareti|cinayeti?)\s+(iddia edilen|öne sürülen)(?=\s+(?:(?:\d+|bir|iki|üç|dört|beş)\s+)?(?:zanlı|şüpheli|kişi|şah[ıs]|sanık|sanığ))/giu
/** «göçmen kaçakçılığı iddia edilen zanlılar»: eylemi düşmüş → «göçmen kaçakçılığı yaptığı iddia edilen zanlılar» */
export const crimeClaim = (sentence: string): string =>
  sentence.replace(NAMED_CRIME, (_, crime: string, claim: string) => `${crime} ${/^cinayet/iu.test(crime) ? 'işlediği' : 'yaptığı'} ${claim}`)
