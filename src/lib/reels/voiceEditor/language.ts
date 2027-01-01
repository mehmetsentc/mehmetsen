/**
 * NAHABER VOICE EDITOR — sosyal medya yayın dili (talimat bölüm 5) ve noktalama ölçüsü.
 * Yalnız AI'ın ya da kuralın yazdığı metne uygulanır; kullanıcının yazdığı metne dokunulmaz.
 * Kesin platform yasağı değil, NaHaber tercihi. Suç adları («kasten öldürme», «cinayet») değiştirilmez.
 */
const L = '(?<!\\p{L})'
const R = '(?!\\p{L})'
const cap = (from: string, to: string) => (/^\p{Lu}/u.test(from) ? to.charAt(0).toLocaleUpperCase('tr-TR') + to.slice(1) : to)

const CORPSE: Record<string, string> = {
  ceset: 'cenaze', cesedi: 'cenazesi', cesedini: 'cenazesini', cesedine: 'cenazesine', cesedinin: 'cenazesinin', cesedin: 'cenazenin',
  cesetler: 'cenazeler', cesetleri: 'cenazeleri', cesetlerin: 'cenazelerin', cesetlere: 'cenazelere',
}
const SAVAGERY: Record<string, string> = { vahşet: 'üzücü olay', vahşeti: 'üzücü olayı', vahşetin: 'üzücü olayın', vahşette: 'üzücü olayda', vahşetten: 'üzücü olaydan' }

const RULES: Array<[RegExp, string | ((m: string) => string)]> = [
  [new RegExp(`${L}ölü (?:olarak )?bulundu(?=\\s*[.!?…]|\\s*$)`, 'giu'), 'hareketsiz halde bulundu, hayatını kaybettiği belirlendi'],
  [new RegExp(`${L}ölü sayısı`, 'giu'), 'hayatını kaybedenlerin sayısı'],
  [new RegExp(`${L}(?:${Object.keys(CORPSE).join('|')})${R}`, 'giu'), (m) => CORPSE[m.toLocaleLowerCase('tr-TR')] ?? m],
  [new RegExp(`${L}(?:${Object.keys(SAVAGERY).join('|')})${R}`, 'giu'), (m) => SAVAGERY[m.toLocaleLowerCase('tr-TR')] ?? m],
  [new RegExp(`${L}katliam gibi (?=kaza)`, 'giu'), 'ağır sonuçları olan '],
  [new RegExp(`${L}kanlar içinde${R}`, 'giu'), 'yaralı halde'],
  // «sahilde dehşet saçtı»: yer zaten söylendiyse «çevrede» eklenmez
  [new RegExp(`(?<=\\p{L}[dt][ea] )dehşet saçtı(?:lar)?${R}`, 'giu'), 'paniğe neden oldu'],
  [new RegExp(`${L}dehşet saçtı(?:lar)?${R}`, 'giu'), 'çevrede paniğe neden oldu'],
  [new RegExp(`${L}dehşet saçan${R}`, 'giu'), 'çevrede paniğe neden olan'],
]

export function softenVoiceLanguage(text: string): string {
  let t = text
  for (const [re, to] of RULES) t = t.replace(re, (m) => cap(m, typeof to === 'string' ? to : to(m)))
  // ölümle biten kavgaya «yaralanmayla sonuçlanan» denmez: anlam değişir, yalnız «kanlı» çıkar
  const fatal = /hayatını kaybe[td]|öldü|öldür/iu.test(t)
  return t.replace(new RegExp(`${L}kanlı (kavga)`, 'giu'), (m, w: string) => cap(m, fatal ? w.toLocaleLowerCase('tr-TR') : `yaralanmayla sonuçlanan ${w.toLocaleLowerCase('tr-TR')}`))
}

/** Metinde kalan grafik / kışkırtıcı sözcükler (kalite raporu). */
const GRAPHIC = /(?<!\p{L})(?:ceset|cesed|vahşet|katliam gibi|kanlar içinde|kan gölü|dehşet saç|kanlı kavga|parçalanmış|kan donduran)\p{L}*/iu
export const graphicWord = (text: string): string | null => GRAPHIC.exec(text)?.[0] ?? null

/** Ağır haberde ünlem kalmaz; öbür haberlerde ilk üçü kalır, fazlası noktaya döner. */
export function measuredPunctuation(text: string, grave: boolean): string {
  let n = 0
  return text.replace(/!/g, () => (!grave && ++n <= 3 ? '!' : '.'))
}

/** Sese zarar veren biçimler: Markdown, HTML, emoji, bağlantı, etiket, parantez, noktalı virgül, tire (yalnız AI metni). */
export function cleanForVoice(text: string): string {
  return text
    .replace(/<\/?[a-z][^>]*>/giu, ' ')
    .replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/gu, '$1')
    .replace(/https?:\/\/\S+|www\.\S+/giu, ' ')
    .replace(/\[\d{1,3}\]/gu, ' ')
    .replace(/\*\*|__|`|(?<=^|\s)[*#>](?=\s)/gu, '')
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, ' ')
    .replace(/\s+[–—]\s+/gu, ', ')
    .replace(/\s*;\s*/gu, ', ')
    .replace(/\s+/gu, ' ')
    .replace(/\s+([,.!?…])/gu, '$1')
    .trim()
}
