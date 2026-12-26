/**
 * SÖZÜN SAHİBİ (27 Ara 2026): düzeltme turunda teknik direktörün sözü oyuncuya yazılmıştı. Kural yalnız yazım talimatındaydı;
 * burada kodla denetlenir. Yanlış alarm doğru metni bozduğu için yalnız kesin durumda konuşur: iki cümlede de TEK kişi yalın
 * hâlde anılmalı, sözün içeriği kaynakta başka kişiyle birebir örtüşmeli ve o içerik metindeki kişiyle hiçbir yerde geçmemeli.
 */
import { contentStems, sentencesOf } from './director'

const SPEAKS = /söyle(?:di|yen|yerek)|belirt(?:ti|en|erek)|açıkla(?:dı|yan|yarak)|vurgula(?:dı|yan|yarak)|kaydetti|dile getir|ifade e[td]|aktar(?:dı|an|arak)|savun(?:du|an|arak)|(?<!\p{L})dedi(?!\p{L})|diye konuştu|ifadelerini kullandı/u
const CAP = "\\p{Lu}[\\p{L}]+"
const RUN = new RegExp(`(?<![\\p{L}'’])${CAP}(?:\\s+${CAP})*(?!['’\\p{L}])`, 'gu')
/** Kişi adı olmayan son sözcük: kurum, unvan, yer, kulüp */
const NOT_PERSON = /(?:lığı|liği|luğu|lüğü|ları|leri|spor|kulübü|partisi|meclisi|heyeti|kurulu|kurumu|birliği|derneği|federasyonu|mahkemesi|hastanesi|üniversitesi|belediyesi|başkanı|bakanı|valisi|direktörü|müdürü|sözcüsü|sekreteri|vekili|kaptanı|ajansı|şirketi|holding|ligi|kupası|ilçesi|mahallesi|merkezi|savcısı|avukatı)$/u
const low = (s: string) => s.toLocaleLowerCase('tr-TR')

/** Cümlede yalın hâlde (ek almadan) anılan kişilerin soyadları */
function peopleIn(sentence: string, known?: Set<string>): Set<string> {
  const out = new Set<string>()
  for (const m of sentence.matchAll(RUN)) {
    const words = m[0].split(/\s+/)
    const last = low(words.at(-1)!)
    if (NOT_PERSON.test(last)) continue
    if (known ? known.has(last) : words.length >= 2) out.add(last)
  }
  return out
}

/** Söz kaynakta başkasınınsa o kişinin soyadı; emin değilse null. */
export function wrongSpeaker(sentence: string, source: string): string | null {
  if (!SPEAKS.test(low(sentence))) return null
  const pool = sentencesOf(source.replace(/\s+/g, ' ').trim())
  const known = new Set(pool.flatMap((s) => [...peopleIn(s)]))
  const mine = peopleIn(sentence, known)
  if (mine.size !== 1) return null
  const me = [...mine][0]!
  const names = new Set([...known].map((n) => n.slice(0, 5)))
  const said = [...contentStems(sentence)].filter((x) => !names.has(x) && !SPEAKS.test(x))
  const share = (s: string) => { const st = contentStems(s); return said.filter((x) => st.has(x)).length }
  const need = Math.max(4, Math.ceil(said.length * 0.6))
  const others = new Set<string>()
  for (const s of pool) {
    const n = share(s)
    if (n < Math.min(3, need)) continue
    // İçerik bu kişiyle birlikte de geçiyorsa (ekli hâli dahil) yargı verilmez
    if (low(s).includes(me)) return null
    if (n < need || !SPEAKS.test(low(s))) continue
    const who = peopleIn(s, known)
    if (who.size !== 1) return null
    others.add([...who][0]!)
  }
  return others.size === 1 ? [...others][0]! : null
}
