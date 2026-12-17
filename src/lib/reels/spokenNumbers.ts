/**
 * SAYI OKUNUŞLARI (17 Ara 2026) — `toSpokenTurkish`in sayı, birim ve ek kuralları (saf, I/O yok).
 *
 * «1,5 yıl» → «bir virgül beş yıl» okunuyordu; Türkçede «bir buçuk yıl» denir. Aynı taramada çıkan
 * öteki biçimler de burada düzelir: noktalı ondalık («1.5»), kuruş, aralık, eksi derece, hız,
 * kesir, Roma rakamı, harfli kodlar («F-16») ve birime göre ek uyumu («TL'den» → «liradan»).
 * Yalnız ses değişir; ekran yazısı aynı kalır.
 */

const BACK = /[aıou]/
const LAST_VOWEL = /[aeıioöuü](?=[^aeıioöuü]*$)/

function highVowel(prev: string): string {
  if (/[aı]/.test(prev)) return 'ı'
  if (/[ou]/.test(prev)) return 'u'
  if (/[öü]/.test(prev)) return 'ü'
  return 'i'
}

/**
 * Yazıda rakama / simgeye göre verilmiş eki, okunan sözcüğe uydurur:
 * lira + «den» → «liradan», buçuk + «i» → «buçuğu», dört + «ü» → «dördü», kuruş + «ya» → «kuruşa».
 */
export function attachSuffix(word: string, suffix: string | undefined | null): string {
  if (!suffix) return word
  let w = word
  let s = suffix.toLocaleLowerCase('tr-TR')
  const endsVowel = /[aeıioöuü]$/.test(w)
  // kaynaştırma harfi
  if (endsVowel) {
    if (/^[aeıiuü]$/.test(s)) s = `y${s}`
    else if (/^[ıiuü]n$/.test(s)) s = `n${s}`
    else if (/^[ae]r$/.test(s)) s = `ş${s}`
  } else if (/^(?:y[aeıiuü](?:$|n|d)|n[ıiuü]n$|s[ıiuü](?:$|n)|ş[ae]r)/.test(s)) s = s.slice(1)
  // d / t benzeşmesi
  if (/^[dt]/.test(s)) s = (/[fstkçşhp]$/.test(w) ? 't' : 'd') + s.slice(1)
  // yumuşama: dört → dörd-, buçuk → buçuğ- («buçukar» yumuşamaz)
  if (/^[aeıiuü]/.test(s)) {
    if (w.endsWith('dört')) w = `${w.slice(0, -1)}d`
    else if (w.endsWith('buçuk') && !/^[ae]r/.test(s)) w = `${w.slice(0, -1)}ğ`
  }
  // ünlü uyumu (sırayla); «-ki» değişmez
  let prev = LAST_VOWEL.exec(w)?.[0] ?? 'i'
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (!/[aeıiuü]/.test(c)) {
      out += c
      continue
    }
    const ki = c === 'i' && s[i - 1] === 'k' && /^d?[ae]?ki/.test(s.slice(Math.max(0, i - 3)))
    const v = ki ? 'i' : /[ae]/.test(c) ? (BACK.test(prev) ? 'a' : 'e') : highVowel(prev)
    out += v
    prev = v
  }
  return w + out
}

/** Ondalık sayının okunuşu: 1,5 → «bir buçuk», 0,5 + ad → «yarım», 3,14 → «üç virgül on dört». */
export function decimalToTurkish(
  int: string,
  dec: string,
  say: (digits: string) => string,
  ctx: { exact: boolean; nounFollows: boolean },
): string {
  // «%42,50» ölçüm değeridir, yazıldığı gibi okunur; ölçü ve miktarda «,50» = «,5»
  if (!ctx.exact && /^50?$/.test(dec)) {
    if (!/^0+$/.test(int)) return `${say(int)} buçuk`
    if (ctx.nounFollows) return 'yarım'
  }
  return `${say(int)} virgül ${say(dec)}`
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 }
function romanValue(r: string): number {
  let n = 0
  for (let i = 0; i < r.length; i++) {
    const a = ROMAN[r[i]!]!
    n += a < (ROMAN[r[i + 1] ?? ''] ?? 0) ? -a : a
  }
  return n
}
const ROMAN_RE = 'X{0,3}(?:IX|IV|V?I{0,3})'
const RULERS =
  'Abdülhamid|Abdülhamit|Abdülmecid|Abdülaziz|Ahmed|Ahmet|Bayezid|Beyazıt|Kılıçarslan|Mahmud|Mahmut|Mehmed|Mehmet|Murad|Murat|Mustafa|Osman|Selim|Süleyman|Ramses|Elizabeth|Charles|George|Philip|Felipe|Louis|Henry|William|Nikolay|Petro|Katerina|Abdullah|Wilhelm|Papa|Francis|Leo'
/** Sayı + noktadan sonra büyük harfle başlasa da sıra sayısı olan adlar («12. Ağır Ceza»). */
const ORDINAL_NOUNS = `${RULERS}|Dünya Savaşı|Uluslararası|Ulusal|Geleneksel|Olağan|Asliye|Ağır Ceza|Sulh|İdare|İcra|Aile Mahkemesi|İş Mahkemesi|Vergi|Ticaret|Noter|Daire|Ceza|Hukuk|Kolordu|Tümen|Tugay|Ordu|Ana Jet|Jandarma|Cadde|Sokak|Sokağı|Organize|Yargı|Dönem|Cumhurbaşkanı|Hafta|Etap|Kademe|Sınıf|Grup|Bölge|Kat|Köprü|Kitap|Film|Altın|İstanbul|Ankara|İzmir|Antalya`

/** Tek harfli kod: spikerler F ve S'yi «ef», «es» okur («F-16», «S-400»). */
const CODE_LETTER: Record<string, string> = {
  A: 'a', B: 'be', C: 'ce', Ç: 'çe', D: 'de', E: 'e', F: 'ef', G: 'ge', H: 'he', I: 'ı', İ: 'i', J: 'je', K: 'ka',
  L: 'le', M: 'me', N: 'ne', O: 'o', P: 'pe', Q: 'kü', R: 're', S: 'es', T: 'te', U: 'u', V: 've', W: 'dabılyu', X: 'iks', Y: 'ye', Z: 'ze',
}

const CURRENCY: Record<string, string> = { '₺': 'lira', $: 'dolar', '€': 'avro', '£': 'sterlin' }
const SCALE = '(?:bin|milyon|milyar|trilyon)'
const NUM = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?`

/** Uzun birim önce denenir. Anahtarlar metindeki yazım, değer okunuştur. */
const UNIT_WORDS: Array<[string, string]> = [
  ['km²', 'kilometrekare'], ['km2', 'kilometrekare'], ['m²', 'metrekare'], ['m2', 'metrekare'],
  ['m³', 'metreküp'], ['m3', 'metreküp'], ['cm²', 'santimetrekare'], ['cm2', 'santimetrekare'],
  ['mm', 'milimetre'], ['cm', 'santimetre'], ['km', 'kilometre'], ['m', 'metre'],
  ['mg', 'miligram'], ['kg', 'kilogram'], ['gr', 'gram'], ['ml', 'mililitre'], ['lt', 'litre'], ['ha', 'hektar'],
  ['kWh', 'kilovatsaat'], ['MWh', 'megavatsaat'], ['kW', 'kilovat'], ['MW', 'megavat'], ['GW', 'gigavat'],
  ['GB', 'gigabayt'], ['MB', 'megabayt'], ['TB', 'terabayt'], ['Mbps', 'megabit'], ['MHz', 'megahertz'], ['GHz', 'gigahertz'],
  ['dk', 'dakika'], ['sn', 'saniye'], ['ton', 'ton'], ['USD', 'dolar'], ['EUR', 'avro'], ['°C', 'derece'], ['° C', 'derece'], ['°', 'derece'],
]
const UNIT_SAY = new Map(UNIT_WORDS)
const UNIT_RE = UNIT_WORDS.map(([u]) => u).sort((a, b) => b.length - a.length).join('|')

/** Noktalı iki haneli sayıyı («2.30 metre») saat değil ondalık yapan sözcükler. */
const MEASURE = String.raw`(?:${UNIT_RE}|TL|₺|\$|€)(?![\p{L}])|(?:metre|kilometre|santim|milim|milyon|milyar|trilyon|puan|lira|dolar|avro|euro|sterlin|kilo|gram|litre|hektar|büyüklü)\p{L}*|ton(?:luk|dan)?(?!\p{L})|derece(?!\p{L})|kat(?:ı|ına|ında|lık)?(?!\p{L})`

const say = (word: string, suf?: string) => attachSuffix(word, suf)

/** Sayı okunuşundan önceki yazım düzeltmeleri; sayılar rakam olarak kalır. Kesme işareti ' olmalı. */
export function prepareNumbers(input: string): string {
  let t = input

  // --- ondalık nokta → virgül («1.5 yıl», «yüzde 2.75», «7.05 kilometre»)
  t = t.replace(/((?:yüzde|%)\s?\d{1,3})\.(\d{1,2})(?!\d)(?!\.\d)/giu, '$1,$2')
  t = t.replace(new RegExp(String.raw`(?<![\d.,])(\d{1,3})\.(\d{1,2})(?=\s?(?:${MEASURE}))`, 'gu'), '$1,$2')
  t = t.replace(/(?<![\d.,\p{L}])(\d{1,3})\.(\d)(?!\d)(?!\.\d)/gu, '$1,$2')
  // boy: «1.75 boyunda» → «bir yetmiş beş boyunda»
  t = t.replace(/(?<![\d.,])([12])[.,](\d{2})(?=\s+boy(?:un|lar|u\b))/gu, '$1 $2')

  // --- para
  t = t.replace(/(?<!\p{L})TL(?:'(\p{L}+))?(?!\p{L})/gu, (_m, s?: string) => say('lira', s))
  t = t.replace(new RegExp(String.raw`([₺$€£])\s?(${NUM})(\s${SCALE}(?!\p{L}))?(?:'(\p{L}+))?`, 'gu'), (_m, c: string, n: string, sc?: string, s?: string) =>
    `${n}${sc ?? ''} ${say(CURRENCY[c]!, s)}`)
  t = t.replace(new RegExp(String.raw`(\d|${SCALE})\s?([₺$€£])(?:'(\p{L}+))?`, 'gu'), (_m, n: string, c: string, s?: string) => `${n} ${say(CURRENCY[c]!, s)}`)
  // «5 lira/kg» → «kilogram başına 5 lira»
  t = t.replace(new RegExp(String.raw`(${NUM}) (lira|dolar|avro)\s?/\s?(${UNIT_RE})(?![\p{L}])`, 'gu'), (_m, n: string, c: string, u: string) => `${UNIT_SAY.get(u)} başına ${n} ${c}`)
  // kuruş: «54,05 liradan» → «54 lira 5 kuruştan»
  t = t.replace(/(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})\s?lira(\p{L}*)/gu, (_m, l: string, k: string, s: string) => {
    const kr = Number(k)
    if (!kr) return `${l} lira${s}`
    return `${/^0+$/.test(l) ? '' : `${l} lira `}${kr} ${say('kuruş', s)}`
  })

  // --- hız: «120 km/sa hızla» → «saatte 120 kilometre hızla»
  t = t.replace(new RegExp(String.raw`(?:saatte\s+)?(${NUM})\s?km\/(?:saat|sa|s|h)(?:'(\p{L}+))?(?!\p{L})`, 'giu'), (_m, n: string, s?: string) => `saatte ${n} ${say('kilometre', s)}`)
  // --- birimler: «3 m», «5 bin m²», «500 ml'lik», tek başına «m² fiyatı»
  t = t.replace(new RegExp(String.raw`(\d|\d\s${SCALE}|\d\s\d+\s${SCALE})\s?(${UNIT_RE})(?:'(\p{L}+))?(?![\p{L}\d'])`, 'gu'), (_m, n: string, u: string, s?: string) => `${n} ${say(UNIT_SAY.get(u)!, s)}`)
  t = t.replace(/(?<![\p{L}\d])(k?m)[²2](?:'(\p{L}+))?(?![\p{L}\d])/gu, (_m, u: string, s?: string) => say(UNIT_SAY.get(`${u}²`)!, s))

  // --- saat ve yıl aralıkları, kesirler, ölçü aralıkları
  t = t.replace(/(?<!\d)24\s?\/\s?7(?!\d)/g, '7 24')
  const joinFor = (rest: string) => (/^(?:'\p{L}+)?(?:\s\p{L}+){0,2}\saras/u.test(rest) ? 'ile' : 'ila')
  t = t.replace(/(?<![\d.,])([0-2]?\d[.:][0-5]\d)\s?[-–]\s?([0-2]?\d[.:][0-5]\d)(?![\d.,]\d)/g, (_m, a: string, b: string, o: number, all: string) => `${a} ${joinFor(all.slice(o + _m.length))} ${b}`)
  t = t.replace(/(?<![\d.,])((?:19|20)\d{2})\s?[-–/]\s?((?:19|20)?\d{2})(?![\d.,]?\d)/g, (_m, a: string, b: string, o: number, all: string) =>
    joinFor(all.slice(o + _m.length)) === 'ile' ? `${a} ile ${b}` : `${a} ${b}`)
  t = t.replace(/(yüzde\s|%\s?)(\d+(?:,\d+)?)\s?[-–]\s?(\d+(?:,\d+)?)(?!\d)/giu, (_m, p: string, a: string, b: string, o: number, all: string) => `${p}${a} ${joinFor(all.slice(o + _m.length))} ${b}`)
  // ondalıklı ya da binlikli aralık («1,5-2 saat»); düz küçük sayılar («15-20 kişi», skor) ikisi art arda okunur
  t = t.replace(new RegExp(String.raw`(?<![\d.,])(${NUM})\s?[-–]\s?(${NUM})(?![\d]|[.,]\d)`, 'gu'), (m: string, a: string, b: string, o: number, all: string) =>
    /[.,]/.test(a + b) ? `${a} ${joinFor(all.slice(o + m.length))} ${b}` : m)
  t = t.replace(/(?<![\d.,/])([1-9])\/([2-9]|10)(?:'(\p{L}+))?(?![\d/]|[.,]\d)/gu, (m, a: string, b: string, s?: string) =>
    Number(a) < Number(b) ? `${b}'de ${a}${s ? `'${s}` : ''}` : m)

  // --- eksi: yalnız sayıya yapışık ve öncesinde sayı yoksa
  t = t.replace(/(^|[^\d\s]\s+|^\s+|\()[-−–](?=\d)/gu, '$1eksi ')
  // --- artı: «3+1 daire», «18+»
  t = t.replace(/(\d)\s?\+\s?(\d)/g, '$1 artı $2').replace(/(\d)\+(?!\d)/g, '$1 artı')

  // --- harfli kodlar: «F-16», «E-5», «A101», «5G», «4,5G»; «SU-35» tiresi boşluk olur
  t = t.replace(/(?<![\p{L}\d])([A-ZÇİ])-?(\d{1,4})(?![\d\p{L}]|[.,]\d)/gu, (m, l: string, n: string) => (CODE_LETTER[l] ? `${CODE_LETTER[l]} ${n}` : m))
  t = t.replace(/(?<![\p{L}\d.,])(\d(?:,5)?)G(?:'(\p{L}+))?(?![\p{L}\d])/gu, (_m, n: string, s?: string) => `${n} ${say('ge', s)}`)
  t = t.replace(/(\p{L}{2,})-(?=\d)/gu, '$1 ')

  // --- sıra sayıları: «3 üncü», «12. Ağır Ceza», «II. Abdülhamid», «XX. yüzyıl»
  t = t.replace(/(\d) ?(?=(?:[ıiuü]nc[ıiuü]|nc[ıiuü])(?!\p{L}))/gu, "$1'")
  t = t.replace(new RegExp(String.raw`(?<![\p{L}\d])(${ROMAN_RE})\.\s+(?=(?:${ORDINAL_NOUNS})(?!\p{L})|yüzyıl|yy)`, 'gu'), (m, r: string) => (r ? `${romanValue(r)}'inci ` : m))
  t = t.replace(/(?<![\p{L}\d])(XXI|XIX|XVIII|XVII|XVI|XX|XV|XIV|XIII|XII|XI|IX|VIII|VII|VI|IV|III|II)\.\s+(?=\p{L})/gu, (_m, r: string) => `${romanValue(r)}'inci `)
  t = t.replace(new RegExp(String.raw`(?<![\d.,])(\d{1,4})\.\s+(?=(?:${ORDINAL_NOUNS})(?!\p{L}))`, 'gu'), "$1'inci ")
  return t
}
