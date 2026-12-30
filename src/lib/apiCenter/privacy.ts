/**
 * Kişisel veri belirtisi. Model eğitiminde kullanıp kullanmadığı doğrulanmamış servise bu metin gönderilmez.
 * Bulamaması metnin güvenli olduğunu kanıtlamaz: gizli belge çağıran tarafından ayrıca `SENSITIVE` işaretlenir. Saf modül.
 */
export type Sensitivity = 'PUBLIC' | 'SENSITIVE'

const digits = (s: string) => s.replace(/\D/g, '')
/** T.C. kimlik numarasının denetim basamakları */
export function isTckn(s: string): boolean {
  if (!/^[1-9]\d{10}$/.test(s)) return false
  const d = [...s].map(Number)
  const odd = d[0]! + d[2]! + d[4]! + d[6]! + d[8]!
  const even = d[1]! + d[3]! + d[5]! + d[7]!
  return (((odd * 7 - even) % 10) + 10) % 10 === d[9] && d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10]
}
function isCard(s: string): boolean {
  if (s.length < 13 || s.length > 19) return false
  let sum = 0
  for (let i = 0; i < s.length; i++) {
    let n = Number(s[s.length - 1 - i])
    if (i % 2) { n *= 2; if (n > 9) n -= 9 }
    sum += n
  }
  return sum % 10 === 0
}

export function looksSensitive(text: string): boolean {
  if (/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/i.test(text)) return true
  if (/\bTR\s?\d{2}(\s?\d{4}){5}\s?\d{2}\b/i.test(text)) return true
  if (/(?<!\d)(?:\+?90|0)[\s(.-]*5\d{2}[\s).-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}(?!\d)/.test(text)) return true
  if ((text.match(/(?<!\d)\d{11}(?!\d)/g) ?? []).some(isTckn)) return true
  return (text.match(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g) ?? []).some((x) => isCard(digits(x)))
}
