/**
 * ÖLEN KİŞİYE CEZA YA DA SÖZ YÜKLENMEZ (25 Ara 2026, Antalya: Sabri Sezan davası). Seslendirme «Kazada hayatını kaybeden
 * gence 2 yıl 6 ay hapis kararı çıktı» dedi; ceza sanığa verilmişti. Aynı metin babası Yusuf Sezan'ın sözünü yalnız soyadıyla
 * «Sezan … söyledi» diye, yani ölen Sabri Sezan konuşmuş gibi yazdı. Saf modül; yapay zekâ çağrısı yok.
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'

const lower = (s: string) => s.toLocaleLowerCase('tr-TR')
const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)
const DEAD = String.raw`(?:hayatını kaybeden|yaşamını yitiren|can veren|vefat eden|ölen|öldürülen|katledilen)`
const PENALTY = String.raw`(?:(?:\d+|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|toplam) (?:yıl|ay|gün|kez)(?!\p{L})[^.!?]*(?:hapis|ceza|müebbet)|(?:ağırlaştırılmış )?(?:hapis|müebbet|ceza(?!\p{L})|cezası)|tutuklama|gözaltı|tahliye karar)`
/** «… gence 2 yıl hapis»: ölen kişi yönelme hâlinde, hemen ardından ceza */
const TO_VICTIM = new RegExp(String.raw`(?<!\p{L})(${DEAD}\s+(?:[\p{L}\d'’]+\s+){0,4}?)([\p{L}'’]*(?:[ae]))\s+(?=${PENALTY})`, 'giu')
/** «hayatını kaybeden sürücü tutuklandı» */
const VICTIM_HELD = new RegExp(String.raw`(?<!\p{L})${DEAD}\s+((?:[\p{L}\d'’]+\s+){1,4}?)(?:tutuklandı|gözaltına alındı|hâkim karşısına çıktı|hakim karşısına çıktı|(?:hapis )?cezaya çarptırıldı|hapis cezasına çarptırıldı|cezaevine gönderildi)`, 'iu')
const ACCUSED = /^(?:sanı|şüpheli|zanlı|katil|tutuklu|hükümlü|fail|sürücüye|saldırgan|eş|koca|oğl|kız|baba|anne|kardeş|arkada|firari|kişiler)/u
/** Yer ve zaman öbeği («davasında», «kazada»), yönelme hâli değildir */
const LOCATIVE = /[dt][ae]$/u
const GENITIVE = /(?:[ıiuü]n|n[ıiuü]n)$/u

/** Satır, ölen kişiye ceza verildiğini ya da onun tutuklandığını mı söylüyor? */
export function blamesVictim(line: string): boolean {
  for (const m of line.matchAll(TO_VICTIM)) if (wrongly(m[1]!, m[2]!)) return true
  const held = line.match(VICTIM_HELD)
  return !!held && !held[1]!.trim().split(/\s+/).some((w) => GENITIVE.test(lower(w).replace(/['’]/, '')) || ACCUSED.test(lower(w)))
}
const wrongly = (before: string, who: string): boolean => {
  const w = lower(who)
  if (w.length < 3 || ACCUSED.test(w) || LOCATIVE.test(w)) return false
  // Arada başka bir kişi ya da «davasında» varsa ceza ona verilmiştir
  return !before.trim().split(/\s+/).slice(2).some((x) => GENITIVE.test(lower(x)) || /dava|ilişkin|nedeniyle|yüzünden/u.test(lower(x)))
}

/** Yönelme hâli → tamlayan: «gence» → «gencin», «kişiye» → «kişinin», «Sezan'a» → «Sezan'ın». */
function toGenitive(word: string): string {
  const [, stem, buffer] = word.match(/^(.*?)(['’]?[yn]?)[ae]$/u)!
  const vowel = [...lower(stem!)].reverse().find((c) => 'aeıioöuü'.includes(c)) ?? 'e'
  const i = 'aı'.includes(vowel) ? 'ı' : 'ei'.includes(vowel) ? 'i' : 'ou'.includes(vowel) ? 'u' : 'ü'
  const mark = /['’]/.test(buffer!) ? "'" : ''
  return `${stem}${mark}${/[aeıioöuü]$/u.test(lower(stem!)) ? 'n' : ''}${i}n`
}

const NAME = String.raw`\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+){1,2}`
const KIN: Record<string, string> = { baba: 'Baba', babası: 'Baba', anne: 'Anne', annesi: 'Anne', eşi: 'Eşi', kardeşi: 'Kardeşi', ağabeyi: 'Ağabeyi', ablası: 'Ablası', oğlu: 'Oğlu', kızı: 'Kızı', amcası: 'Amcası', dayısı: 'Dayısı' }

/** Kaynakta öldüğü yazılan kişilerin tam adları. */
export function deadNames(source: string): string[] {
  const t = source.replace(/\s+/g, ' ')
  return [...new Set([
    ...[...t.matchAll(new RegExp(String.raw`${DEAD} (?:\d{1,3} yaşındaki )?(?:\p{Ll}+ ){0,2}?(${NAME})`, 'gu'))].map((m) => m[1]!),
    ...[...t.matchAll(new RegExp(String.raw`(${NAME})(?: \(\d{1,3}\))?['’]?\p{Ll}{0,3} (?:ölümü|vefatı|hayatını kaybetme|hayatını kaybett|yaşamını yitir|cenazesi|öldürülmesi|cansız beden)`, 'gu'))].map((m) => m[1]!),
  ])]
}

const SPEECH = /(?:söyledi|belirtti|dedi|açıkladı|ifade etti|konuştu|anlattı|öne sürdü|kaydetti|vurguladı|dile getirdi|istedi|talep etti|tepki gösterdi|bırakmayacağını duyurdu)[.!?…"”»]*$/u

/** «Sezan … söyledi»: soyadı ölen kişinin, konuşan ise aynı soyadlı yakınıysa yakınlığı ve adı yazılır. */
function relativeSpeaks(sentence: string, source: string, dead: string[]): string {
  const m = sentence.match(/^(\s*)(\p{Lu}\p{Ll}+)(?=,? \p{Ll}|, )/u)
  if (!m || !SPEECH.test(sentence.trim())) return sentence
  const surname = m[2]!
  if (!dead.some((n) => n.split(' ').pop() === surname)) return sentence
  const kin = source.replace(/\s+/g, ' ').match(new RegExp(String.raw`(?<!\p{L})(${Object.keys(KIN).join('|')}|${Object.keys(KIN).map(upperFirst).join('|')}) (?:müşteki |acılı )?(\p{Lu}\p{Ll}+ )?${surname}(?!\p{Ll})`, 'u'))
  if (!kin) return sentence
  return `${m[1]}${KIN[lower(kin[1]!)]} ${kin[2] ?? ''}${surname}${sentence.slice(m[0].length)}`
}

/**
 * Ceza sanığa, söz konuşan yakına geri verilir. Kaynakta sanık geçmiyorsa ya da cümle düzeltilemiyorsa yanlış cümle
 * `instead` ile (başlık) değişir; verilmemişse çıkar. Doğru metne dokunulmaz.
 */
export function rightVictim(text: string, source: string, instead?: string): string {
  const dead = deadNames(source)
  if (!text || (!dead.length && !new RegExp(DEAD, 'iu').test(text))) return text
  const accused = /sanı[kğ]/iu.test(source) ? 'sanığa' : /şüpheli/iu.test(source) ? 'şüpheliye' : null
  let first = true
  return text.split(/(\n+)/).map((line) => {
    if (!line.trim() || /^\n+$/.test(line)) return line
    const parts = maskInnerDots(line).split(/(?<=[.!?…]["'”’»]?)(\s+)(?=["“'‘«]?\p{Lu})/u)
    const out = parts.map((raw) => {
      const s = unmaskDots(raw)
      if (!s.trim()) return s
      const lead = first
      first = false
      let x = relativeSpeaks(s, source, dead)
      if (!blamesVictim(x)) return x
      if (accused) x = x.replace(TO_VICTIM, (m, before: string, who: string) => (wrongly(before, who) ? `${before}${toGenitive(who)} davasında ${accused} ` : m))
      if (!blamesVictim(x)) return x
      return lead && instead && !blamesVictim(instead) ? `${instead.replace(/[.!?…\s]+$/u, '')}.` : ''
    }).join('')
    return out.replace(/ {2,}/g, ' ').trimEnd()
  }).join('')
}
