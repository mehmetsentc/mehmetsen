/**
 * GİRİŞ TAMAMLAMA (26 Ara 2026, canlı Mardin haberi): «Aracıyla iki kadına çarpan sürücü, araçtan inip bıçakla saldırdı.»
 * — nerede ve kime olduğu söylenmiyordu. Yalnız metnin ve kaynağın zaten söylediği bilgi eklenir. Saf modül.
 */
import { TURKISH_PROVINCES } from '@/constants/cities'
import { dropEmbellishment } from '@/lib/text/embellish'
import { naturalOrder, safeOnce, shortForces } from '@/lib/text/wordOrder'
import { claimActor, plainClaim } from './claimForm'
import { arrestIsFact, carryActor, crimeClaim, measuredLead, vehicleToVerb } from './leadTaste'

const PROVINCES = new Set(TURKISH_PROVINCES.map((p) => p.name))
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase('tr-TR') + s.slice(1)

/** Mardin → Mardin'de, Sivas → Sivas'ta */
export function inPlace(name: string): string {
  const vowel = [...name.toLocaleLowerCase('tr-TR')].filter((c) => 'aeıioöuü'.includes(c)).pop() ?? 'e'
  return `${name}'${/[fstkçşhp]$/u.test(name) ? 't' : 'd'}${'aıou'.includes(vowel) ? 'a' : 'e'}`
}

/** Olayın yerini ikinci cümle söylüyorsa («Olay Mardin'in Artuklu ilçesinde …») il ilk cümlenin başına gelir. */
export function placeIntoLead(first: string, second: string | undefined, source: string): string {
  const m = /^(?:Olay|Kaza|Saldırı|Yangın|Kavga|Patlama|Cinayet|Soygun|Hırsızlık)(?:,)?\s+(\p{Lu}\p{Ll}+)['’](?:n?[ıiuü]n|[dt][ae])\s/u.exec(second ?? '')
  const city = m?.[1]
  if (!city || !PROVINCES.has(city) || new RegExp(`(?<!\\p{L})${esc(city)}(?!\\p{L})`, 'u').test(first)) return first
  // Yer adı ya da söz taşıyan giriş olduğu gibi kalır
  if (/^["“«]/u.test(first) || /\p{Lu}[\p{L}]+['’][dt][ae](?!\p{L})/u.test(first)) return first
  const word = first.split(/[\s,'’]/)[0]!
  // Kişi / kurum adıyla başlıyorsa büyük harf kalır (kaynakta cümle içinde de büyük yazılmış)
  // Başlık noktasız biter: satır sonundan sonraki sözcük cümle içi sayılmaz (canlı: «Denizli'de Ceviz toplamaya», «Muğla'da Polis»)
  const seen = (w: string, before: string) => new RegExp(`${before}${esc(w)}(?!\\p{L})`, 'u').test(source)
  const proper = /^\S+['’]/u.test(first) || /^\p{Lu}{2}/u.test(word) || (seen(word, '[\\p{Ll},][^\\S\\n]+') && !seen(lowerFirst(word), '(?<!\\p{L})'))
  return `${inPlace(city)} ${proper ? first : lowerFirst(first)}`
}

const TO_ONE = '(?:(?:bıçakla|silahla|sopayla|satırla|baltayla)\\s+)?saldırdı|ateş açtı'
const ONE = 'bıçakladı|vurdu|öldürdü|yaraladı|darbetti'
/** «…araçtan inip bıçakla saldırdı.»: birden çok kişiden söz edip eylemin kime yapıldığını söylemeyen yüklem */
const NO_OBJECT = new RegExp(`((?:inip|inerek|inen sürücü|inen şüpheli|çıkıp|çıkarıp|çekip|ardından|sonra),?\\s+)(${TO_ONE}|${ONE})(?=[.!]*$)`, 'u')
const GROUP = /(?:[İi]ki|üç|dört|beş|\d+)\s+(?:\p{Ll}+\s+)?(?:kadın|kişi|genç|çocuk|kardeş|kız|erkek|yaya)/iu
export const missingObject = (first: string): boolean => GROUP.test(first) && NO_OBJECT.test(first)

/** Kaynak «kadınlardan birine / birini» diyorsa eksik nesne tamamlanır. */
export function objectIntoLead(first: string, source: string): string {
  if (!missingObject(first) || !/birin[ie]\s+(?:\p{L}+\s+){0,2}(?:bıça|saldır|vur|öldür|yarala|darbe|ateş)/iu.test(source)) return first
  return first.replace(NO_OBJECT, (_, lead: string, verb: string) => `${lead}${new RegExp(`^(?:${TO_ONE})$`, 'u').test(verb) ? 'birine' : 'birini'} ${verb}`)
}

/** «Şüpheli, birlikte yürüdüğü eşine aracıyla çarptı»: araçtaki kişi onlarla birlikte yürüyor olamaz. */
export const driverNotWalking = (sentence: string): string =>
  /(?:aracıyla|otomobiliyle|arabasıyla|minibüsüyle|kamyonetiyle|motosikletiyle)\s+(?:\p{Ll}+\s+)?çarp/iu.test(sentence)
    ? sentence.replace(/(?:yolda\s+)?(?:birlikte|beraber)\s+yürüdüğü\s+/giu, '')
    : sentence

/** «İki kadına çarptığı iddia edildi, ardından birine saldırdı.»: edilgen yüklemden sonra kimin yaptığı söylenmeyen eylem */
const LOST_SUBJECT = /(?:iddia edildi|öne sürüldü|belirtildi|öğrenildi|bildirildi),?\s+(?:ve\s+)?(?:ardından|(?:daha\s+)?sonra)\s+(?:[^\s,]+\s+){0,4}(\p{Ll}+[dt][ıiuü])[.!]*$/u
export function lostSubject(first: string): boolean {
  const verb = LOST_SUBJECT.exec(first)?.[1]
  return !!verb && !/(?:[ıiuü]l|[aeıiuü]n)d[ıiuü]$/u.test(verb)
}

/** «Polis diye tanıttı, yaşlı vatandaşın altınlarını aldığı iddia edildi!»: kendini tanıtan kişi cümlede yok */
const INTRODUCED = /^(?:kendi(?:si)?ni\s+)?((?:\p{L}+\s+){1,3})(diye|olarak)\s+tanıttı,\s+(?:ardından\s+|sonra\s+)?(.+)$/iu
const TOOK = 'al|çal|dolandır|kandır|topla|iste|götür|kaçır|soy|kaç'
const TOOK_CLAIM = new RegExp(`(?<!\\p{L})(?:${TOOK})[dt][ıiuü]ğ[ıiuü]\\s+(?:iddia edildi|iddia ediliyor|öne sürüldü|öne sürülüyor|belirtildi|öğrenildi|bildirildi)[.!]*$`, 'u')
const TOOK_ACT = new RegExp(`(?<!\\p{L})(?:${TOOK})[dt][ıiuü][.!]*$`, 'u')
export const missingSelf = (first: string): boolean => INTRODUCED.test(first) && !/kendi(?:si)?ni/iu.test(first)

/** Yalnız kaynak da «kendisini polis olarak tanıtan» diyorsa kişi cümleye girer. */
export function introducedPerson(first: string, source: string): string {
  const m = INTRODUCED.exec(first)
  if (!m) return first
  const role = lowerFirst(m[1]!.trim())
  if (!new RegExp(`kendi(?:si|leri)?ni\\s+(?:[^\\s.]+\\s+){0,3}?${esc(role)}(?:\\s+[^\\s.]+){0,3}\\s+tanıt`, 'iu').test(source)) return first
  const many = /tanıtan\s+(?:\p{L}+\s+)?(?:kişiler|şüpheliler|şahıslar|dolandırıcılar)/iu.test(source)
  const self = `${many ? 'Kendilerini' : 'Kendisini'} ${role} ${m[2]}`
  const person = many ? 'kişiler' : 'kişi'
  if (TOOK_CLAIM.test(m[3]!)) return `${self} tanıtan ${person}${many ? 'in' : 'nin'} ${m[3]}`
  if (TOOK_ACT.test(m[3]!)) return `${self} tanıtan ${person}, ${m[3]}`
  return many ? first : `${self} tanıttı, ${m[3]}`
}

/** «…tanıtan biri vatandaşı dolandırdığı iddia edildi»: -dığı iddiasında özne ilgi ekiyle söylenir (birinin) */
const OWNER: Record<string, string> = { biri: 'birinin', kişi: 'kişinin', kişiler: 'kişilerin', şüpheli: 'şüphelinin', şüpheliler: 'şüphelilerin', zanlı: 'zanlının', sürücü: 'sürücünün', kadın: 'kadının', adam: 'adamın', erkek: 'erkeğin', genç: 'gencin', şahıs: 'şahsın', sanık: 'sanığın', baba: 'babanın', anne: 'annenin' }
const CLAIM = new RegExp(`^((?:[^\\s.!?,]+\\s+){0,8}?\\p{Ll}+[ae]n\\s+(?:bir\\s+)?)(${Object.keys(OWNER).join('|')})(,?\\s+)(.*?)(\\p{Ll}+)([dt][ıiuü]ğ[ıiuü]\\s+(?:iddia edildi|iddia ediliyor|öne sürüldü|öne sürülüyor|belirtildi|öğrenildi|bildirildi)[.!]*)$`, 'u')
export function claimOwner(sentence: string): string {
  const m = CLAIM.exec(sentence)
  if (!m) return sentence
  // Edilgen eylemin öznesi başkasıdır («vatandaşın dolandırıldığı»); arada bitmiş bir cümle varsa özne ona aittir
  if (/(?:[ıiuü]l|[aeıiuü]n)$/u.test(m[5]!) || /\p{Ll}[dt][ıiuü](?:lar|ler)?(?:,|\s+ve\s)/u.test(m[4]!)) return sentence
  return `${m[1]}${OWNER[m[2]!]}${m[3]}${m[4]}${m[5]}${m[6]}`
}

export function completeOpening(sentences: string[], source: string, title = ''): string[] {
  const out = sentences.map((x) => dropEmbellishment(x, source)).map((x) => claimOwner(plainClaim(arrestIsFact(crimeClaim(vehicleToVerb(driverNotWalking(x)))), source)))
  if (out[0]) out[0] = claimActor(introducedPerson(out[0], source), source)
  // Başlık olayı öznesiyle söylüyorsa bozuk girişin yerine o okunur
  const head = title.replace(/\s+/g, ' ').trim().replace(/[.!?…]*$/u, '')
  if (out[0] && lostSubject(out[0]) && head.length <= 110 && !head.includes(':') && /\p{Ll}[dt][ıiuü]$/u.test(head)) out[0] = `${head}.`
  if (out[0]) out[0] = measuredLead(out[0], title, source)
  if (out[0] && out[1]) out[1] = carryActor(out[1], out[0])
  if (out[0]) out[0] = placeIntoLead(objectIntoLead(out[0], source), out[1], source)
  return safeOnce(out).map((x, k) => shortForces(naturalOrder(x, source, k === 0)))
}
