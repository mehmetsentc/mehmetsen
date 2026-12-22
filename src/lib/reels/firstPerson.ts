/**
 * SÖZÜN SAHİBİ (22 Ara 2026, canlı deneme): tırnak seste duyulmaz; «“Benimle uğraşanlar sırayla hayatını kaybediyor” dedi»
 * tırnaksız «Benimle uğraşanların … kaybettiğini söyledi» olunca söz sunucunun kendi sözü gibi duyuluyordu.
 * Saf modül: dolaylı aktarımda zamir üçüncü kişiye çevrilir, çevrilemeyen birinci kişi cümlesi bildirilir.
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'

const L = '(?<![\\p{L}\'’])'
const R = '(?![\\p{L}\'’])'
const QUOTE = /[“”"«»]/u
/** Doğrudan söz: «…, bana vız geldi dedi» — sahibi cümlede bellidir. */
const DIRECT = new RegExp(`${L}(?:dedi|dediler|diyen|diyerek|diye|der|diyor|şeklinde|ifadelerini|ifadesini|sözlerini|sözleriyle)${R}`, 'iu')
const REPORT = new RegExp(`${L}(?:söyle|belirt|ifade et|öne sür|ileri sür|iddia et|savun|anlat|açıkla|dile getir|aktar|vurgula|kaydet|iste|bildir)\\p{L}*`, 'iu')
/** «-dığını, -acağını, -masını»: dolaylı aktarım eki */
const NOMINAL = /(?:[dt][ıiuü]ğ|[ae]c[ae]ğ|m[ae]s)(?:[ıiuü]n|l[ae]r[ıi]n)[ıiuü](?!\p{L})/iu
const SWAP: Record<string, string> = {
  benimle: 'kendisiyle', bana: 'kendisine', beni: 'kendisini', bende: 'kendisinde', benden: 'kendisinden',
  bizimle: 'kendileriyle', bize: 'kendilerine', bizi: 'kendilerini', bizde: 'kendilerinde', bizden: 'kendilerinden',
}
const SWAP_RE = new RegExp(`${L}(?:${Object.keys(SWAP).join('|')})${R}`, 'giu')
// cümle ortasında büyük harfli «Bizim Hikâye» addır; cümle başı ayrıca bakılır
const PERSON = new RegExp(`${L}(?:ben|benim|biz|bizim|kendim|kendimi|${Object.keys(SWAP).join('|')})${R}`, 'u')
const tr = (s: string) => s.toLocaleLowerCase('tr-TR')

const eachSentence = (text: string, f: (s: string) => string) => unmaskDots(maskInnerDots(text).replace(/[^.!?…]+(?:[.!?…]+(?=\p{L}|\d)[^.!?…]*)*[.!?…]*/gu, f))

/** Dolaylı aktarımdaki zamiri üçüncü kişiye çevirir; tırnaklı ve «dedi»li söze dokunmaz. */
export function reportedToThirdPerson(text: string): string {
  // tırnağı düşmüş söz virgülden sonra büyük harfle kalır: «Oktar, Bana vız geldi» → «Oktar, bana vız geldi»
  const t = text.replace(new RegExp(`(?<=, )(?:Ben|Benim|Benimle|Bana|Beni|Bende|Benden|Biz|Bize|Bizi)(?= \\p{Ll})`, 'gu'), (w) => tr(w))
  return eachSentence(t, (s) =>
    QUOTE.test(s) || DIRECT.test(s) || !NOMINAL.test(s) || !REPORT.test(s)
      ? s
      : s.replace(SWAP_RE, (w) => {
          const to = SWAP[tr(w)]!
          return /^\p{Lu}/u.test(w) ? to.charAt(0).toLocaleUpperCase('tr-TR') + to.slice(1) : to
        }))
}

/** Sahibi belli olmayan birinci kişi sözcüğü («benim», «bize» …); sorun yoksa null. */
export function firstPersonLeak(sentence: string): string | null {
  const s = sentence.trim()
  if (QUOTE.test(s) || DIRECT.test(s)) return null
  return PERSON.exec(s.charAt(0).toLocaleLowerCase('tr-TR') + s.slice(1))?.[0] ?? null
}
