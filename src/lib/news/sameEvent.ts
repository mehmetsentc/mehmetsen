/**
 * AYNI OLAY MI? — metin düzeyinde (26 Ara 2026, canlı Mardin haberi). Başlıklar aynı olayı çok farklı sözlerle verir
 * («İki kadına çarptı, birinin boğazını kesti» / «Bir kadın hayatını kaybetti»); başlık benzerliği yalnız aday bulur,
 * karar metindeki özel adlarla (mahalle, ilçe, kişi) ve ortak sözcüklerle verilir. Yanlış olaydan bilgi almaktansa
 * kaynağı almamak yeğdir. Saf modül.
 */
import { foldTr } from './storySimilarity'

/** Olayı ayırt etmeyen büyük harfli sözler: kurum, unvan, gün, ay ve sayfa düğmeleri (ilk 5 harf, ek fark etmez). */
const COMMON = new Set(
  ('turkiye turk istanbul ankara izmir haber polis saglik emniyet jandarma mudurlugu ekipleri ilcesi mahallesi caddesi sokak bulvari hastanesi sehir devlet egitim arastirma numune universitesi tip fakultesi belediyesi baskani bakanligi bakani valiligi kaymakamligi cumhuriyet bassavciligi savciligi mahkemesi asliye ceza agir adliyesi yargitay danistay istinaf cumhurbaskani milletvekili genel merkez acil cagri servis itfaiye afad umke asayis cinayet buro sube adli kurumu avrupa anadolu organize sanayi bolgesi ' +
    'ocak subat mart nisan mayis haziran temmuz agustos eylul ekim kasim aralik pazartesi sali carsamba persembe cuma cumartesi pazar olay kaza ihbar bugun super ligi kupasi uyusturucu madde ticareti suclarla mucadele narkotik istihbarat ' +
    'google video izleyin dakika takip edin abone tarihi olusturulma guncelleme gelismeler devami tiklayin kaynak foto whatsapp instagram facebook twitter youtube telegram sondakika iha aa dha').split(' ').map((w) => w.slice(0, 5)),
)

/** «Kaçakçılık ve Organize Suçlarla Mücadele Şube Müdürlüğü», «Geri Gönderme Merkezi»: kurum adı bütün olarak atılır, sözcükleri özel ad sayılmaz. */
const INSTITUTION = /(?:\p{Lu}[\p{L}'’]*[\s,]+(?:(?:ve|ile)\s+)?){1,8}(?:Müdürlü|Amirli|Başkanlı|Komutanlı|Bakanlı|Merkez|Hastane|Mahkeme|Başsavcılı|Savcılı|Üniversite|Fakülte|Kurum|Şube|Büro|Ekip|Birlik|Birim|Karakol|Cezaev|İnfaz|Daire|Teşkilat|Dernek|Derneğ|Federasyon|Ajans|Kanun|Genel)\p{L}*/gu

/** Cümle ortasında büyük harfle geçen özel adlar (eki atılmış, sadeleştirilmiş). */
export function eventNames(text: string, common: readonly string[] = []): Set<string> {
  const skip = new Set(common.map((x) => foldTr(x).trim().slice(0, 5)))
  const out = new Set<string>()
  for (const m of text.replace(INSTITUTION, ' ').matchAll(/(?<=[\p{Ll}\d,'’)]\s|\p{Lu}\p{Ll}+\s)(\p{Lu}\p{Ll}{2,})/gu)) {
    const w = foldTr(m[1]!).trim().slice(0, 5)
    if (w.length >= 3 && !COMMON.has(w) && !skip.has(w)) out.add(w)
  }
  return out
}

const stems = (text: string): Set<string> =>
  new Set(foldTr(text).split(/\s+/).filter((w) => w.length >= 4 || /^\d+$/.test(w)).map((w) => w.slice(0, 5)))

/** «Gültepe Mahallesi», «Odunpazarı ilçesi»: yer adları. Aynı yerde aynı gün iki ayrı kaza olabilir. */
const PLACE_NAME = /(\p{Lu}\p{Ll}{2,})['’]?\p{Ll}*\s+(?:[İi]lçe|[Mm]ahalle|[Cc]adde|[Ss]oka|[Bb]ulvar|[Kk]öy|[Mm]evki|[Bb]elde|[Mm]eydan|[Ss]ite|[Oo]toyol|[Kk]ara ?yol|[Yy]ol|[Kk]avşa|[Kk]öprü|[Gg]eçi)/gu
const placeNames = (text: string): Set<string> => new Set([...text.matchAll(PLACE_NAME)].map((m) => foldTr(m[1]!).trim().slice(0, 5)))

const mentions = (text: string, provinces: readonly string[]): string[] =>
  provinces.filter((p) => new RegExp(`(?<!\\p{L})${p}(?!\\p{L})`, 'u').test(text))

/** Başlıkta olayı ayırt etmeyen sözler */
const TITLE_COMMON = new Set('kaza kazas olay yaral oldu olen olu hayat kaybe haber sonda dakik polis ekip'.split(' '))
const titleStemsOf = (text: string, skip: Set<string>): string[] =>
  [...stems(text.split('\n')[0]!)].filter((w) => !/^\d+$/.test(w) && !TITLE_COMMON.has(w) && !skip.has(w))

/** Metinlerin ilk satırı başlıktır. `common`: iller. Tek başına ayırt etmezler, ama iki metin ayrı illerden söz ediyorsa olay aynı değildir. */
export function sameEvent(ours: string, theirs: string, common: readonly string[] = []): boolean {
  // sayfa artığı (menü, «videosunu izleyin») ortak ad ve ortak sözcük sayılmasın
  const mine = articleSentences(ours).join(' ')
  const other = articleSentences(theirs).join(' ')
  const where = mentions(mine, common)
  if (where.length && mentions(other, common).length && !mentions(other, where).length) return false
  const names = eventNames(other, common)
  const shared = [...eventNames(mine, common)].filter((n) => names.has(n))
  if (!shared.length) return false
  const a = stems(mine)
  const b = stems(other)
  const overlap = [...a].filter((w) => b.has(w)).length / Math.max(1, Math.min(a.size, b.size))
  // Kişi ya da başka özel ad ortaksa (en az iki ad) daha az ortak sözcük yeter; yalnız yer ortaksa metinler çok yakın olmalı
  const places = new Set([...placeNames(mine), ...placeNames(other)])
  const named = shared.length >= 2 && shared.some((n) => !places.has(n))
  if (overlap >= (named ? 0.42 : 0.6)) return true
  // En az iki yer adı ortaksa başlıklar da aynı eylemi söylemeli («kadına çarptı» / «kadınlara çarptı»)
  if (shared.length < 2 || overlap < 0.42) return false
  const skip = new Set([...common.map((x) => foldTr(x).trim().slice(0, 5)), ...shared])
  const theirTitle = titleStemsOf(theirs, skip)
  return titleStemsOf(ours, skip).filter((w) => theirTitle.includes(w)).length >= 2
}

const PAGE_JUNK = /beğendim|yorum yap|abone ol|tıklayın|çerez|tüm hakları|reklam|whatsapp ihbar|takip edin|kaynak göster/iu
/** Sayfa artıkları (düğme, menü, yorum) dışında kalan tam cümleler. */
export function articleSentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.replace(/\s+/g, ' ').trim().split(/(?<=\p{L}{3}[.!?…]["”’]?)\s+(?=["“]?\p{Lu})/u))
    // cümleye yapışmış büyük harfli ara başlık («KADINLARDAN BİRİ HAYATINI KAYBETTİ İhbar üzerine …»)
    .map((s) => s.replace(/^(?:[\p{Lu}\d'’,:]{2,}\s+){3,}(?=\p{Lu}\p{Ll})/u, '').trim())
    .filter((s) => s.length >= 25 && /[.!?…]["'”’]?$/u.test(s) && !PAGE_JUNK.test(s))
}

export type SiblingText = { source: string; text: string }
/** Diğer kaynaklardan yalnız yeni bilgi taşıyan cümleler, kaynak adıyla; toplam `max` karakter. */
export function mergeSiblings(ours: string, siblings: SiblingText[], max = 2600): { text: string; sources: string[] } {
  const seen = stems(ours)
  const blocks: string[] = []
  const sources: string[] = []
  let room = max
  for (const s of siblings) {
    const kept: string[] = []
    for (const sent of articleSentences(s.text)) {
      const w = [...stems(sent)]
      const fresh = w.filter((x) => !seen.has(x)).length
      if (fresh < 2 || fresh / Math.max(1, w.length) < 0.25 || sent.length > room) continue
      w.forEach((x) => seen.add(x))
      kept.push(sent)
      room -= sent.length
    }
    if (!kept.length) continue
    blocks.push(`[${s.source}] ${kept.join(' ')}`)
    sources.push(s.source)
  }
  return { text: blocks.join('\n'), sources }
}
