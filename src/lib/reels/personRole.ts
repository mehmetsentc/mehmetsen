/**
 * KİŞİ KİM? (25 Ara 2026). Baş harf okunmadığı için «evde bulunan arkadaşı E.A. (35)» seslendirmede «35 yaşındaki kişi»
 * oluyordu: dinleyen kimden söz edildiğini anlamıyor. Kişinin haberdeki yeri (arkadaşı, eşi, sürücü, şüpheli …) kaynaktan
 * ve haberimizden okunur. Tahmin yok: aynı kişi için iki ayrı rol yazıyorsa ilk yazılan, hiç yazmıyorsa null. Saf modül.
 */
const lower = (s: string) => s.toLocaleLowerCase('tr-TR')
const INITIALS = String.raw`(?:[A-ZÇĞİÖŞÜ]\.\s?){2,4}`
const NAME = String.raw`(?:${INITIALS}|\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+){0,2}(?: [A-ZÇĞİÖŞÜ]\.)?)`

/** Yakınlık: iyelik ekli («arkadaşı», «eski eşi»); hâl eki «n» ile gelir. */
const RELATION = String.raw`(?:(?:eski|kız|erkek|iş|ev|oda|dini nikahlı|imam nikahlı|öz|üvey|küçük|büyük) )?(?:arkadaşı|eşi|sevgilisi|nişanlısı|oğlu|kızı|annesi|babası|kardeşi|ağabeyi|abisi|ablası|yeğeni|amcası|dayısı|halası|teyzesi|kuzeni|komşusu|akrabası|damadı|gelini|torunu|dedesi|babaannesi|anneannesi|kayınpederi|kayınvalidesi|kayınbiraderi|eniştesi|baldızı|yengesi|patronu|ortağı|çalışanı|müşterisi|kiracısı|sahibi|öğrencisi|öğretmeni|hastası)`
/** Haberdeki yeri ya da işi */
const PLAIN = String.raw`(?:(?:tutuklu|firari|kadın|erkek|genç|çocuk|kayıp|yaşlı|yaralı|emekli) )?(?:sürücü|sürücüsü|yolcu|yaya|şüpheli|sanık|zanlı|hükümlü|firari|mağdur|müşteki|tanık|kadın|adam|erkek|genç|çocuk|bebek|kız|öğrenci|öğretmen|doktor|hemşire|işçi|çiftçi|çoban|esnaf|polis|asker|muhtar|kurye|kaptan|makinist|bekçi|avukat|gazeteci|turist|hasta|emekli|motosikletli|bisikletli)`
const ROLE = `(?:${RELATION}|${PLAIN})`
const RELATION_ONLY = new RegExp(`^${RELATION}$`, 'u')

export interface PersonRole { initials: string | null; age: string | null; role: string }

const initialsOf = (name: string): string | null => (new RegExp(`^${INITIALS}$`, 'u').test(name.trim()) ? name.replace(/\s/g, '') : null)

/** Metinde adıyla ya da baş harfiyle geçen kişilerin rolü ve yaşı. */
export function personRoles(source: string): PersonRole[] {
  const t = source.replace(/\s+/g, ' ')
  const out: PersonRole[] = []
  const add = (name: string, age: string | undefined, role: string) => out.push({ initials: initialsOf(name), age: age ?? null, role: lower(role).replace(/sürücüsü$/u, 'sürücü') })
  // «arkadaşı E.A. (35)», «arkadaşı E.A.», «sürücü Ali Kaya (40)»
  for (const m of t.matchAll(new RegExp(String.raw`(?<!\p{L})(${ROLE}),? (${NAME})(?:\s*\((\d{1,3})\))?`, 'gu'))) add(m[2]!, m[3], m[1]!)
  // «Şüpheli E.A. (35)»: cümle başı
  for (const m of t.matchAll(new RegExp(String.raw`(?<=^|[.!?:] )(\p{Lu}\p{Ll}+(?: \p{Ll}+)?) (${INITIALS})(?:\s*\((\d{1,3})\))?`, 'gu'))) if (new RegExp(`^${ROLE}$`, 'u').test(lower(m[1]!))) add(m[2]!, m[3], m[1]!)
  // «35 yaşındaki arkadaşı (E.A.)»
  for (const m of t.matchAll(new RegExp(String.raw`(\d{1,3}) yaşındaki (${ROLE})(?!\p{L})(?: (${INITIALS}))?`, 'gu'))) add(m[3] ?? '', m[1], m[2]!)
  // «E.A. isimli arkadaşı», «E.A. (35) adlı şüpheli»
  for (const m of t.matchAll(new RegExp(String.raw`(${INITIALS})\s*(?:\((\d{1,3})\) )?(?:isimli|adlı|adındaki) (${ROLE})(?!\p{L})`, 'gu'))) add(m[1]!, m[2], m[3]!)
  // Yaş bir yerde, rol başka yerde yazılmış olabilir: aynı baş harfte birleştir
  for (const m of t.matchAll(new RegExp(String.raw`(${INITIALS})\s*\((\d{1,3})\)|(\d{1,3}) yaşındaki (${INITIALS})`, 'gu'))) {
    const key = initialsOf(m[1] ?? m[4] ?? '')
    const age = m[2] ?? m[3] ?? null
    for (const p of out) if (key && p.initials === key && !p.age) p.age = age
  }
  return out
}

/** Baş harf ya da yaş için tek ve kesin rol; aynı yaşta farklı kişiler varsa null. */
export function roleFor(people: PersonRole[], by: { initials?: string; age?: string }): string | null {
  const key = by.initials?.replace(/\s/g, '')
  if (key) return people.find((p) => p.initials === key)?.role ?? null
  const same = people.filter((p) => p.age && p.age === by.age)
  const ids = new Set(same.map((p) => p.initials ?? ''))
  ids.delete('')
  return ids.size > 1 ? null : (same.find((p) => isRelation(p.role)) ?? same[0])?.role ?? null
}
/** İyelik ekiyle biten yakınlık («arkadaşı») hâl ekini «n» ile alır. */
export const isRelation = (role: string): boolean => RELATION_ONLY.test(role)
