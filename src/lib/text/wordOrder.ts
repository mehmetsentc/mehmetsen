/**
 * SÖZ DİZİMİ (29 Ara 2026, canlı Şemdinli): «yıldırım üç eve düştü» devrik duyulur; doğrusu «üç eve yıldırım düştü».
 * Türkçede ilk kez söylenen belirsiz özne (yıldırım, kar, yangın, kavga) yükleme bitişik durur, yer ondan önce gelir.
 * Saf modül; yapay zekâ çağrısı yok. Yalnız anlamı kesin kalıplar düzelir, emin olunmayan cümleye dokunulmaz.
 */
const capital = (s: string): string => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)
/** Yüklemin yönelme ekli yeri: «3 eve», «Hamza Demir'e ait eve», «yüksek kesimlere» */
const TO_PLACE = '((?:[^\\s,.;:!?]+\\s+){0,7}?[^\\s,.;:!?]*[ae])'
const IN_PLACE = '((?:[^\\s,.;:!?]+\\s+){0,7}?[^\\s,.;:!?]*[dt][ae])'
const END = '(?!\\p{L})'
const FALLS: ReadonlyArray<[string, string]> = [
  ['yıldırım', `düş(?:tü|müştü|mesi\\p{L}*|ünce|erek)${END}|isabet et(?:ti|mesi\\p{L}*|ince)${END}`],
  ['kar|yağmur', `yağ(?:dı|ıyor|acak|ması\\p{L}*)${END}`],
]
const BREAKS_OUT = `(?:çıktı|meydana geldi|yaşandı)${END}`

/** Özneden önceki sözcük yer / zaman bildirmiyorsa («büyük yangın», «çıkan yangın») özne tek başına taşınamaz. */
const standsAlone = (before: string): boolean => !before.trim() || /(?:[dt][ae]|sıralarında|saatlerinde|gece|akşam|sabah|dün|bugün|[,;:])\s*$/u.test(before)

/**
 * @param source  haberin kendisi: «Yıldırım» soyadı ya da ilçe adı olabilir; yalnız kaynak küçük harfle «yıldırım» diyorsa düzelir
 * @param opening ilk cümle ya da başlık: olay ilk kez söyleniyor («bir depoda yangın çıktı»)
 */
export function naturalOrder(sentence: string, source: string, opening = false): string {
  let out = sentence
  const move = (noun: string, place: string, verb: string) => {
    const re = new RegExp(`(?<!\\p{L})(${noun}|${noun.split('|').map(capital).join('|')})(,?)\\s+${place}\\s+(${verb})`, 'u')
    out = out.replace(re, (all, n: string, comma: string, where: string, v: string, at: number) => {
      const before = out.slice(0, at)
      const start = !before.trim()
      const word = n.toLocaleLowerCase('tr-TR')
      if ((n !== word && !start) || !standsAlone(before)) return all
      if (!new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, 'u').test(source)) return all
      // «Yangın, sanayi sitesindeki depoda çıktı»: bilinen olayın yeri söyleniyor, sıra doğrudur
      if (place === IN_PLACE && (comma || start)) return all
      // Arada başka bir yüklem varsa yer o yükleme aittir
      if (/(?<!\p{L})(?:ve|ile|ama|ise|sonucu|nedeniyle)(?!\p{L})|\p{Ll}[dt][ıiuü](?:lar|ler)?\s/u.test(`${where} `)) return all
      return `${start ? capital(where) : where} ${word} ${v}`
    })
  }
  for (const [noun, verb] of FALLS) move(noun, TO_PLACE, verb)
  if (opening) move('yangın|kavga|patlama', IN_PLACE, BREAKS_OUT)
  return out
}

const SAFE = /can kayb\p{L}*\s+(?:yaşanma|olma|bulunma|meydana gelme)\p{L}*/iu
const SAFE_TAIL = /(?:,|\s+ve)\s+(?:olayda\s+|yangında\s+|kazada\s+)?can kayb[ıi]\s+(?:yaşanmadı|olmadı|meydana gelmedi)(?=[.!]*$)/iu
/** «… yangın çıktı ve can kaybı yaşanmadı. … can kaybı yaşanmadı.»: aynı bilgi iki kez; ayrıntılı söylendiği yerde kalır */
export function safeOnce(ss: string[]): string[] {
  const first = ss[0] ?? ''
  if (!SAFE_TAIL.test(first) || !ss.slice(1).some((s) => SAFE.test(s))) return ss
  const kept = first.replace(SAFE_TAIL, '')
  return /\p{Ll}[dt][ıiuü](?:lar|ler)?[.!]*$/u.test(kept) && kept.length >= 40 ? [kept, ...ss.slice(1)] : ss
}

/** «Olay, akşam saatlerinde köyde meydana geldi.»: ne adı ne sayısı olan, girişi yineleyen boş cümle */
export const hollowEvent = (sentence: string): boolean =>
  /^(?:Olay|Kaza|Yangın|Saldırı|Kavga)(?!\p{L}).*(?:meydana geldi|yaşandı|gerçekleşti)[.!]*$/u.test(sentence) && sentence.split(/\s+/).length <= 9 && !/\d|\s\p{Lu}/u.test(sentence)

const FORCE: Record<string, string> = { Emniyet: 'polis', Jandarma: 'jandarma' }
/** «İstanbul Emniyet Müdürlüğü Sancaktepe İlçe Emniyet Müdürlüğü ekipleri» → «polis ekipleri»: seste uzun resmî ad dinlenmez */
export const shortForces = (sentence: string): string =>
  sentence.replace(/(?<!\p{L})(?:(?!\p{L}+['’]?[dt][ae][ ,])\p{Lu}\p{L}+(?:['’]\p{L}+)?\s+){1,9}?(Emniyet Müdürlüğü|Jandarma Komutanlığı)\s+(?=ekip)/gu, (all, office: string, at: number) => {
    const word = FORCE[office.split(' ')[0]!]!
    // Uzman birim (Narkotik, Siber …) bilgi taşır; adı kalır
    if (/(?:Şube|Narkotik|Siber|Kaçakçılık|Terör|Cinayet|Asayiş|Özel)/u.test(all)) return all
    return `${at === 0 ? capital(word) : word} `
  })

const JOINED = /(?<!\p{L})(?!(?:olarak|zaman|insan|orman|meydan|alan|plan)(?!\p{L}))\p{L}{2,}(?:[ıiuü]p|[ae]r[ae]k|[ıiuü]nc[ae]|ken|m[ae]s[ıi]yla|m[ae]s[ıi]\s+(?:üzerine|sonucu)|(?<![dt])[ae]n)(?=[\s,;])|(?<!\p{L})(?:üzerine|ardından|ancak|ise|olsa da|yaşasa da)(?!\p{L})/u
/** Yedi ve daha çok cümlenin çoğu tek yüklemli: haberin cümleleri bağlanmadan sıralanmış */
export const listedNotTold = (ss: string[]): boolean => ss.length >= 7 && ss.slice(1).filter((s) => JOINED.test(s)).length / (ss.length - 1) < 0.35

/** «Yaralılar arasında A, B ve C bulunuyor.»: olay anlatılmıyor, liste okunuyor */
export const readsList = (sentence: string): boolean =>
  /(?:yaralı|yaralanan|hayatını kaybeden|gözaltına alınan|tutuklanan|şüpheli)(?:lar|ler)?\s+arasında(?!\p{L}).*(?:bulunuyor|yer alıyor|var|bulunduğu (?:öğrenildi|belirtildi|belirlendi))[.!]*$/iu.test(sentence) && (sentence.match(/,|\sve\s/g) ?? []).length >= 2

const FOUND = /[dt][ıiuü]ğ[ıiuü]\s+(?:belirlendi|tespit edildi|öğrenildi|ortaya çıktı|anlaşıldı)[.!]*$/u
/** «… ele geçirildiği belirlendi», «olduğu belirlendi»: yapan aranmaz */
const PASSIVE = /(?:(?:[ıiuü]l|[aeıiuü]n)[dt]|ol[dt]u|bulunma[dt]ı)[ıiuü]?ğ[ıiuü]\s+\p{L}+(?:\s\p{L}+)?[.!]*$/u
const OWNED = /\p{L}{2,}(?:['’]?n?[ıiuü]n)(?!\p{L})/u
/** «… evine sakladığı belirlendi.»: kimin yaptığı cümlede yok */
export const actorMissing = (sentence: string): boolean => FOUND.test(sentence) && !PASSIVE.test(sentence) && !OWNED.test(sentence.replace(/(?<!\p{L})(?:için|yakın|dün|gün|son|bütün|uzun)(?!\p{L})/gu, ''))

/** «bu ayın son günlerinde», «geçtiğimiz günlerde»: gün bilgisi olmayan boş zaman sözü */
export const vagueTime = (sentence: string): string | null =>
  /(?<!\p{L})(?:(?:bu|geçen|geçtiğimiz) ayın (?:son|ilk) günlerinde|(?:geçtiğimiz|son|geçen) günlerde|yakın zamanda)(?!\p{L})/iu.exec(sentence)?.[0] ?? null

/** «taşımalı eğitim kapsamındaki öğrenciler» iki cümlede de geçiyor: dört sözcüklük aynı öbek (ad ve sayı sayılmaz) */
export function echoedPhrase(ss: string[]): string | null {
  const seen = new Map<string, number>()
  for (const [n, s] of ss.entries()) {
    const w = s.match(/[\p{L}\p{N}'’]+/gu) ?? []
    for (let k = 0; k + 4 <= w.length; k++) {
      const part = w.slice(k, k + 4)
      if (part.some((x, j) => /\d/.test(x) || (k + j > 0 && /^\p{Lu}/u.test(x)))) continue
      const key = part.map((x, j) => (j === 3 ? x.toLocaleLowerCase('tr-TR').slice(0, 6) : x.toLocaleLowerCase('tr-TR'))).join(' ')
      const at = seen.get(key)
      if (at !== undefined && at !== n) return part.join(' ')
      if (at === undefined) seen.set(key, n)
    }
  }
  return null
}
