/**
 * REELS-4 — AI Reels editor: picks the story style and writes the spoken script.
 * Rules first (category → style); the LLM (Gemini fast) only writes the script in
 * the persona's style and may refine the style. Every LLM script is checked: every
 * number must exist in the source, length is bounded — otherwise the rule script is used.
 */
import { freshChars } from './voiceEditor/newsDepth'
import { CLAIM_RULE } from './claimForm'
import { LEAD_TASTE_RULE, splitsEvent, woundDetail } from './leadTaste'
import { completeOpening } from './openingFix'
import { finalRead } from '@/lib/ai/editorial/finalRead'
import { rightVictim } from '@/lib/ai/editorial/victim'
import { missesHeadlineNews } from '@/lib/ai/editorial/headlineNews'
import { firstPersonLeak, reportedToThirdPerson } from './firstPerson'
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'
import { DEATH_LANGUAGE_RULE, classifySensitivity } from '@/lib/social/sensitiveNews'
import { freshTense } from '@/lib/text/freshTense'
import { agePast } from '@/lib/text/pastPerfect'
import { SPOKEN_SCRIPT_RULES, pruneSpokenScript, tidyScriptPunctuation } from './spokenScriptRules'
import { guardRoles } from '@/lib/ai/editorial/roleGuard'
import { formatTrDate } from '@/lib/ai/editorial/followUp'
import type { ReelStyle } from './reelOptions'
import type { ReelPersona } from './personas'
import { developmentLine, developmentOf, dropsNaming, fixReversedNaming, isOldEvent, missesDemand, missesDevelopment, opensWithOldDate, opensWithOldEvent, ownerlessLead, settleOldEvent } from '@/lib/ai/editorial/development'
import { titleLooksIncomplete } from '@/lib/ai/textCompleteness'
import { dropLoadedWords, halfVerdict } from '@/lib/ai/editorial/verdict'
import { keepScope } from '@/lib/ai/editorial/scope'
import { guardGoals } from '@/lib/ai/editorial/goalTally'
import { attributeOpinion, headlineAnswer, numbersInSource, openingMissesStory, sourceTitleFits, speaksForItself, storyExcerpt, storySpeaker, tellsSourceStory, tollInsteadOfStory } from '@/lib/ai/editorial/headlineFocus'
import { NEWS_FOCUS_RULE, TONE_STRUCTURE } from './voiceTones'
import { buildVoiceText, VOICE_MAX_CHARS } from './timeline'
import { cleanForVoice, measuredPunctuation, softenVoiceLanguage } from './voiceEditor/language'
import { VOICE_ACTIONS, VOICE_LIMIT_DEFAULT, VOICE_OPTIONS_DEFAULT, VOICE_STYLES, detectVoiceCategory, type VoiceActionId, type VoiceCategoryId, type VoiceEditorOptions } from './voiceEditor/options'
import { HOOK_SYSTEM, HOOK_TARGET, SOCIAL, voiceEditorBase, voiceEditorBrief, voiceStandard } from './voiceEditor/prompt'
import { CALL, closeWithCall, overLimit, retryForLimit, sanitizeVoiceScript, spokenLength, toneSafe, withoutCall } from './voiceEditor/guard'
import { factProblem } from './voiceEditor/claims'
import { wrongSpeaker } from './speakerMix'
import { dropRetoldOpening, flowFix, flowFlaws, flowHistory, flowKind, flowLead, flowSystem, dropEchoClosing, guardedFlaws, hasLoss, isFire, isStoryFlow, oldHistory } from './storyFlow'
import { routeVoiceProfile } from './voiceEditor/profileRouter'

export type DirectorInput = {
  title: string
  /** Kaynağın özgün manşeti (haberin asıl konusu); bizim başlık ondan uzaklaşmış olabilir */
  sourceTitle?: string | null
  /** Kaynağın özgün metni: yalnız girişi ölçmek ve asıl haberin geçtiği bölümü yazara vermek için */
  sourceBody?: string | null
  summary: string
  categoryId: string
  categoryLabel: string
  breaking?: boolean
  postType?: string | null
  /** REELS-13: the article text (plain), so the anchor script covers the story, not only the headline. */
  body?: string
  /** EK BİLGİ (26 Ara 2026): editörün araştırıp yazdığı bilgi ve aynı olayın diğer kaynakları; haberin bir parçası sayılır */
  facts?: string | null
  /** Kategori kartının yazım talimatı (voiceTones.script) */
  toneHint?: string
  /** Kategoriye göre yazım yapısı ve sunum (voiceTones TONE_STRUCTURE); yoksa genel haber yapısı. */
  structure?: string
  /** OLAYIN GEÇMİŞİ: gelişme haberinde önceki haberlerimiz (`followUpHistoryBlock`) */
  history?: string
  /** Haberin ili (ve varsa ilçesi): metinde yer geçmese de giriş «Aksaray'da …» diye kurulabilsin. */
  place?: string | null
  /** NAHABER VOICE EDITOR: kategori üslubu, sunum tarzı, karakter sınırı ve seçenekler (yoksa varsayılan). */
  voice?: VoiceEditorOptions
  /** «Otomatik algıla» dışındaki ya da önceden bulunan üslup kategorisi */
  voiceCategory?: VoiceCategoryId
  /** «Yorumlarda buluşalım!» kapanışı: toplu videoda haber arasında çağrı okunmasın diye false verilir */
  call?: boolean
  /** Metin işlemi (daha kısa, daha doğal…): editörün ekrandaki metni üzerinde çalışır. */
  action?: { id: Exclude<VoiceActionId, 'yeniden'>; text: string } | null
}

/**
 * REELS-13 — full news script: a newsreader's 40–60 s piece (≈ 14 characters per
 * second in Turkish). Facebook Reels must stay ≤ 90 s, so the hard ceiling leaves
 * room for the story video's own sound and the end card.
 */
export const NEWS_SCRIPT_MIN = 300
/** İdeal aralık: kullanıcının 1 Oca 2027 talimatı (550-780). Rakamlar seste uzadığı için üst sınırın altında pay kalır. */
export const NEWS_SCRIPT_TARGET_MIN = 550
export const NEWS_SCRIPT_TARGET_MAX = 780
export const NEWS_SCRIPT_MAX = VOICE_LIMIT_DEFAULT
/** Body text sent to the editor (characters). */
export const NEWS_BODY_MAX = 3500
/** Ek bilginin (editörün eki + diğer kaynaklar) üst sınırı */
export const FACTS_MAX = 4500

export type DirectorResult = { style: ReelStyle; voiceText: string; source: 'ai' | 'rules'; note?: string }

const SPOR = /(spor|futbol|basketbol|voleybol|super-?lig|transfer|tenis|formula|motor)/
const MAGAZIN = /(magazin|eglence|eğlence|unlu|ünlü|dizi|sinema|kultur|kültür|sanat|muzik|müzik|yasam|yaşam)/
const ANALIZ = /(ekonomi|finans|borsa|piyasa|doviz|döviz|altin|altın|kripto|analiz|yorum|kose|köşe|yazar)/

export function styleByRules(i: Pick<DirectorInput, 'categoryId' | 'categoryLabel' | 'postType'>): ReelStyle {
  const k = `${i.categoryId} ${i.categoryLabel} ${i.postType ?? ''}`.toLocaleLowerCase('tr-TR')
  if (/(analysis|column|analiz|yorum)/.test(i.postType ?? '')) return 'analiz'
  if (SPOR.test(k)) return 'spor'
  if (MAGAZIN.test(k)) return 'magazin'
  if (ANALIZ.test(k)) return 'analiz'
  return 'haber'
}

export const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,]/g, ''))

const NUM_WORD: Record<string, number> = {
  bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9,
  on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90, yüz: 100, bin: 1000,
  ilk: 1, birinci: 1, ikinci: 2, üçüncü: 3, dördüncü: 4, beşinci: 5, altıncı: 6, yedinci: 7, sekizinci: 8, dokuzuncu: 9, onuncu: 10,
}

/**
 * Kaynağın taşıdığı sayılar, aynı sayının başka doğru yazılışlarıyla: «2.000» = «2 bin»,
 * «14.00» = «14», «iki araç» = «2 araç», «06.12.2026» = «6 Aralık 2026», «on iki» = «12».
 * Önceden yalnız birebir yazım kabul ediliyor, doğru metin «kaynakta yok» diye eleniyordu.
 */
export function sourceNumbers(source: string): Set<string> {
  const out = new Set(nums(source))
  const add = (n: string | number) => out.add(String(n).replace(/^0+(?=\d)/, ''))
  for (const n of [...out]) add(n)
  for (const m of source.matchAll(/(?<![\d.,])(\d{1,2})[.:](\d{2})(?![\d.,]*\d)/g)) {
    add(m[1]!)
    add(`${m[1]}${m[2]}`)
    out.add(`${m[1]!.padStart(2, '0')}${m[2]}`)
  }
  for (const m of source.matchAll(/(?<!\d)(\d{1,2})[./](\d{1,2})[./](\d{4})(?!\d)/g)) [m[1]!, m[3]!].forEach(add)
  for (const m of source.matchAll(/(?<![\d.,])(\d{1,3})[.]000(?![\d.,]*\d)/g)) add(m[1]!)
  for (const m of source.matchAll(/(?<![\d.,])(\d{1,3})\s+bin(?:\s+(\d{1,3}))?(?!\p{L})/gu)) add(Number(m[1]) * 1000 + Number(m[2] ?? 0))
  // yazıyla sayı: ardışık sözcükler tek sayı olur («yirmi beş» → 25, «iki yüz» → 200)
  let acc = 0
  for (const w of [...source.toLocaleLowerCase('tr-TR').split(/[^\p{L}]+/u), '']) {
    const v = NUM_WORD[w]
    if (v === undefined) {
      if (acc) add(acc)
      acc = 0
      continue
    }
    add(v)
    acc = v >= 100 ? (acc || 1) * v : acc + v
  }
  return out
}

/** Geçmişteki bir olayı andığı belli olan cümle (takip haberinde eski olayın tarihi / sayısı). */
const PAST_MARK = /(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)(?!\p{L})|(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)['’]|daha önce|önceki|geçen (?:yıl|ay|hafta)|geçtiğimiz|[mt][ıiuü]ştı|[mt][ıiuü]şti|[mt][ıiuü]ştu|[mt][ıiuü]ştü/u

/**
 * Script safety: numbers ⊆ source numbers, sane length, no emoji/hashtags/URLs.
 * `history`: AI'a verdiğimiz önceki haberler. Oradaki tarih ve sayı uydurma değildir; ama yalnız
 * geçmişi anan TEK cümlede geçebilir, yeni haberin bilgisi gibi sunulamaz.
 */
export function scriptProblem(script: string, source: string, maxChars = VOICE_MAX_CHARS + 20, history = ''): string | null {
  const s = script.trim()
  if (s.length < 25) return 'too_short'
  if (s.length > maxChars) return 'too_long'
  if (/[#@]|https?:|\p{Extended_Pictographic}/u.test(s)) return 'bad_chars'
  const src = sourceNumbers(source)
  const old = history ? sourceNumbers(history) : null
  let recalls = 0
  for (const sent of sentencesOf(s)) {
    const extra = nums(sent).filter((n) => !src.has(n) && !src.has(n.replace(/^0+(?=\d)/, '')))
    if (!extra.length) continue
    const unknown = extra.find((n) => !old?.has(n))
    if (unknown) return `number_not_in_source:${unknown}`
    if (!PAST_MARK.test(sent.toLocaleLowerCase('tr-TR'))) return `old_number_as_new:${extra[0]}`
    if (++recalls > 1) return 'too_much_history'
  }
  return null
}

/** Dinleyeni yoran sorunlar: aynı bilgiyi yineleyen cümle, çok uzun cümle, noktasız yapışmış cümle. */
export function scriptFlaws(script: string, places?: string[] | null): string[] {
  const out: string[] = []
  const ss = sentencesOf(script)
  ss.forEach((sent, i) => {
    if (i > 0 && ss.slice(0, i).some((p) => sameInfo(sent, p))) out.push(`repeat:${sent}`)
    if (sent.split(/\s+/).length > 28) out.push(`long:${sent}`)
    if (GLUED.test(sent)) out.push(`glued:${sent}`)
    if (firstPersonLeak(sent)) out.push(`person:${sent}`)
    if (frontLoaded(sent)) out.push(`front:${sent}`)
    else if (i === 0 && placeHeavyLead(sent)) out.push(`placelead:${sent}`)
    if (i === 0 && BARE_LEAD.test(sent)) out.push(`barelead:${sent}`)
    else if (i === 0 && places && !leadPresentsNews(sent, places) && !opensWithHook(ss, places)) out.push(`noplace:${sent}`)
    if (commaSplice(sent)) out.push(`splice:${sent}`)
    const alias = ALIAS_UNLINKED.exec(sent)
    if (alias) out.push(`alias:${alias[0]}`)
  })
  // KULAK DENETİMİ (18 Ara 2026, Ati242): aynı olay iki cümlede, aynı rol sözcüğü üç kez
  const seen = new Map<string, number>()
  ss.forEach((sent, i) => {
    for (const [name, re] of EVENTS) if (re.test(sent.toLocaleLowerCase('tr-TR'))) {
      if (seen.has(name) && seen.get(name) !== i) out.push(`event:${name}`)
      else seen.set(name, i)
    }
  })
  const role = overusedRole(script)
  if (role) out.push(`role:${role}`)
  return [...new Set(out)]
}

/**
 * AKAN ANLATIMDA CÜMLE KUSURLARI (26 Ara 2026): «özne geç geliyor, böl» ve 28 sözcük sınırı, kullanıcının doğru
 * dediği bağlı cümleleri («Beşiktaş … derken, Galatasaray …») böldürüyordu. Yalnız gerçekten bozuk cümle sayılır.
 */
export const fluentFlaws = (script: string, places: string[] | null, i: DirectorInput): string[] =>
  scriptFlaws(script, ['sport', 'show'].includes(flowKind(i) ?? '') ? null : places).filter((f) => !/^(?:front|placelead):/.test(f) && !(f.startsWith('long:') && f.slice(5).split(/\s+/).length <= 34))

/**
 * OLAYI BİLİNEN SAYAN GİRİŞ (18 Ara 2026 canlı otopark yangını): «Yangın, Fatih Mahallesi'ndeki … otoparkta çıktı.»
 * Dinleyen hangi yangından söz edildiğini bilmez; giriş nerede, ne oldu ve sonucu söyleyerek haberi sunmalı.
 */
const BARE_LEAD = /^(?:Yangın|Kaza|Olay|Patlama|Kavga|Saldırı|Deprem|Sel|Göçük|Soygun|Cinayet|Çökme|Arbede|Hırsızlık|Operasyon|Baskın)(?:,|\s+(?:dün|bugün|gece|sabah|akşam|öğle|saat)(?=[\s,]))/u

/**
 * GİRİŞ CÜMLESİ — SERT KURAL (18 Ara 2026 kullanıcı kararı, canlı Gazipaşa videosu): «habere giriş olmadan
 * sunum yapıyor; tüm haberler önce giriş cümlesiyle başlamalı, sonra detay». Giriş haberi ilk kez duyan birine
 * sunar: nerede (il ya da ilçe), kim ve ne oldu. Yer adı geçmeyen ya da olayı bilinen sayan ilk cümle giriş değildir.
 */
/** «21 Haziran'da», «Pazartesi'de»: tarih, yer değildir. */
const NOT_PLACE = /^(?:Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık|Pazartesi|Salı|Çarşamba|Perşembe|Cuma|Cumartesi|Pazar|Türkiye)$/u
const GENERIC_PLACE = /^(?:Havalimanı|Havaalanı|Mahallesi|Caddesi|Sokağı|Bulvarı|Meydanı|Hastanesi|Mahkemesi|Adliyesi|Meclisi|Üniversitesi|Köyü|Parkı|Limanı|Stadı|Stadyumu|Okulu|Lisesi|Belediyesi|Valiliği|Kaymakamlığı|Sitesi|Otogarı|Terminali|Gölü|Dağı|Çayı|Deresi|Yolu|Otoyolu|Kavşağı|Mevkisi|Bölgesi|Kampüsü|Fabrikası|Cezaevi)$/u
const fold = (x: string) =>
  x.toLocaleLowerCase('tr-TR').replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[c] ?? c)
/** Haberin yer adları: il (`place`, ad ya da slug) ve başlıkta / özette «X'da» diye geçen yer (çoğu zaman ilçe). */
export function placeNames(place: string | null | undefined, ...texts: string[]): string[] {
  const out = new Set<string>()
  for (const w of (place ?? '').split(/[\s,/-]+/)) if (w.length >= 3) out.add(fold(w))
  // «Antalya Havalimanı'nda», «Fatih Mahallesi'nde»: genel yer sözcüğü değil, önündeki özel ad alınır
  for (const t of texts) {
    for (const m of (t ?? '').matchAll(/(?<!\p{L})(?:(\p{Lu}\p{Ll}{2,})\s+)?(\p{Lu}\p{Ll}{2,})['’](?:n?[dt][ae])(?!\p{L})/gu)) {
      if (EVENT_NAME.test(m[2]!)) continue
      for (const w of [m[1], m[2]]) if (w && !NOT_PLACE.test(w) && !GENERIC_PLACE.test(w)) out.add(fold(w))
    }
    // «Aksaray'ın Hacılar Harmanı Mahallesi'nde»: iyelikli il / ilçe. Canlı deneme (22 Ara 2026): «Aksaray'da …» diye
    // kurulan doğru giriş yeri söylemiyor sayılıp özetin ağır cümlesiyle değişiyordu
    for (const m of (t ?? '').matchAll(/(?<!\p{L})(\p{Lu}\p{Ll}{2,})['’]n?[ıiuü]n\s+(?:\p{Lu}\p{Ll}+\s+){1,3}(?:[İi]lçe|[Bb]elde|[Mm]ahalle|[Kk]öy|[Ss]emt|[Mm]evki|[Cc]adde|[Bb]ulvar|[Ss]oka)/gu)) {
      if (!NOT_PLACE.test(m[1]!) && !GENERIC_PLACE.test(m[1]!)) out.add(fold(m[1]!))
    }
  }
  return [...out]
}
/** «Türkiye Kupası'nda», «Şampiyonlar Ligi'nde»: turnuva ve yarışma adı yer değildir (24 Ara 2026: doğru girişin önüne skorlu başlık konuyordu). */
const EVENT_NAME = /^(?:kupa|lig|şampiyona|turnuva|olimpiyat|playoff|gala|festival|ödül|derbi|maç|final|yarışma|dizi|film|program|meclis|kanun|yasa|bakanlı|parti)/iu
/** İlk cümle haberi sunuyor mu: olayı bilinen saymıyor ve (yer biliniyorsa) yeri söylüyor. */
export function leadPresentsNews(first: string, names: string[]): boolean {
  if (!first || BARE_LEAD.test(first)) return false
  if (!names.length) return true
  const f = fold(first)
  return names.some((n) => f.includes(n.length > 6 ? n.slice(0, n.length - 1) : n))
}
/**
 * İLK 3 SANİYE (24 Ara 2026): kısa ve somut kanca (sayı, söz, kişi ya da ünlem), yeri ikinci cümle söylüyor.
 * «Enkazın altından 112'yi kendisi aradı! Konya'da çöken apartmandan kurtulan Mehmet henüz 7 yaşında.»
 */
export function opensWithHook(ss: string[], names: string[]): boolean {
  const [first, second] = ss
  if (!first || !second || first.length > 80 || first.split(/\s+/).length < 4 || BARE_LEAD.test(first)) return false
  return /\d|!|["“«]|\s\p{Lu}\p{Ll}/u.test(first) && leadPresentsNews(second, names)
}
/** Yalnız kanca yazdırarak düzelen giriş kusurları */
const HOOK_FLAW = /^(?:slowlead|lead_off_source)/
const OFFICIAL_LEAD = /meydana gelen|edinilen bilgi|alınan bilgi|(?:bildirildi|öğrenildi|belirtildi)[.!?…]*$/iu
/** İlk cümle üç saniyede yakalamıyor: çok uzun ya da resmî kalıpla açılıyor. */
export const slowLead = (first: string): boolean => first.length > 95 || OFFICIAL_LEAD.test(first)

/**
 * Yazar (AI) girişi kurmadıysa giriş kuralla konur: özetin ilk cümlesi (editörün yazdığı giriş) ya da başlık.
 * Girişle aynı bilgiyi tekrarlayan cümle çıkar; ayrıntı cümleleri girişten sonra sırayla kalır.
 */
export function ensureNewsLead(script: string, i: { title: string; summary: string; place?: string | null }, max = NEWS_SCRIPT_MAX): { script: string; fixed: boolean } {
  const ss = sentencesOf(script)
  const names = placeNames(i.place, i.title, i.summary)
  if (!ss.length || leadPresentsNews(ss[0]!, names) || opensWithHook(ss, names)) return { script, fixed: false }
  const closed = (x: string) => /[.!?…]["'”’»)\]]*$/u.test(x)
  // «Alanya 2. Ağır Ceza»: sıra sayısında bölünen özet cümlesi yeniden birleşir
  const sumS = sentencesOf(i.summary ?? '')
  let sum0 = sumS[0]
  for (let k = 1; sum0 && /(?<!\d)\d{1,2}\.$/u.test(sum0) && k < sumS.length; k++) sum0 = `${sum0} ${sumS[k]}`
  const title = i.title.replace(/\s+/g, ' ').trim().replace(/[.!?…]*$/u, '.')
  // özetten gelen giriş de seslendirme kurallarından geçer (plaka, baş harfli ad okunmaz)
  sum0 = sum0 && pruneSpokenScript(sum0)
  const lead = [sum0 && closed(sum0) && sum0.length <= 220 ? sum0 : null, title].find((x): x is string => !!x && leadPresentsNews(x, names))
  if (!lead) return { script, fixed: false }
  const said = contentStems(lead)
  const rest = ss.filter((x) => repeatedShare(x, said) < 0.7)
  return { script: trimToSentences([lead, ...rest].join(' '), max), fixed: true }
}

/** Sıfat-fiil (…bulunan, …edilen, …tanınan): küçük harfli, «-an/-en» ile biten eylemden türemiş sözcük. */
const NOT_PARTICIPLE = /^(?:zaman|başkan|uzman|insan|orman|liman|meydan|kaptan|hayvan|divan|erken|neden|beden|için|yalan|plan|tavan|ozan|kadın|ortaklık|sonradan|yeniden|birden|hemen|önceden|baştan|aslan)$/u
const isParticipleWord = (w: string) => w.length >= 4 && /^\p{Ll}+$/u.test(w) && !NOT_PARTICIPLE.test(w) && /(?:[^dt][ae]n|eden|giden)$/u.test(w)
/**
 * Öznesi geç gelen cümle: «Hakkında kesinleşmiş 30 ay hapis cezası bulunan rapçi Ati242…».
 * İlk virgülden önceki ilk sıfat-fiil cümlenin 6. sözcüğünden sonra geliyorsa dinleyen kimden
 * söz edildiğini öğrenmeden ayrıntıyı aklında tutmak zorunda kalır.
 */
export function frontLoaded(sentence: string): boolean {
  const clause = sentence.split(',')[0] ?? ''
  const words = clause.split(/\s+/).map((w) => w.replace(/[^\p{L}\d'’]/gu, ''))
  const at = words.findIndex(isParticipleWord)
  return at >= 5
}
/**
 * Yer öbeğiyle açılıp uzayan giriş (18 Ara 2026 canlı deneme): «İzmir'in Karşıyaka ilçesinde iklimlendirmeli kenevir
 * serasına ilişkin soruşturmada 32 yaşındaki şüpheli tutuklandı.» Dinleyen kimden söz edildiğini 11 sözcük sonra öğrenir.
 * Ölçüt: ilk sözcük ekli bir yer adı («İzmir'in», «Bursa'da»), cümle 11 sözcükten uzun ve özneden önce soyut bir çerçeve
 * öbeği var. «Edirne'deki Kapıkule Sınır Kapısı'nda 2 araçta 2 ton midye ele geçirildi» gibi düz yer + olay girişi sayılmaz.
 * «İzmir'de 1 kişi tutuklandı» gibi kısa girişler sayılmaz.
 */
const FRAME = /^(?:ilişkin|yönelik|ilgili|kapsamında|bağlantılı|soruşturma(?:sı)?nda|operasyon(?:u)?nda|çalışma(?:sı|lar)?nda|davası?nda)$/u
export function placeHeavyLead(sentence: string): boolean {
  const words = sentence.replace(/[.!?…]+$/u, '').split(/\s+/)
  if (words.length <= 11) return false
  if (!/^\p{Lu}[\p{L}\d.]*['’](?:n?[ıiuü]n|[dt][ae]|[dt][ae]ki)$/u.test(words[0] ?? '')) return false
  // özneden önce soyut çerçeve öbeği: «…'na ilişkin soruşturmada», «… kapsamında», «…'ya yönelik operasyonda»
  return words.slice(1, -3).some((w) => FRAME.test(w.toLocaleLowerCase('tr-TR')))
}
/**
 * «Polis onu gözaltına aldı, adliyeye sevk edilen rapçi nöbetçi hakimlik tarafından tutuklandı.»: virgülle yapışmış
 * iki uzun tam cümle; ikincisi sıfat-fiil öbeğiyle yeni bir özne kurar. Koşut yan cümle («185 vekil karşı oy kullandı,
 * 20'si çekimser kaldı», «midyelere el konuldu, şüphelilere ceza kesildi») sayılmaz.
 */
export function commaSplice(sentence: string): boolean {
  const parts = sentence.replace(/[.!?…]+$/u, '').split(/,\s+/)
  if (parts.length < 2) return false
  // ikinci parça kendi sıfat-fiil öbeğiyle yeni bir özne kuruyorsa («adliyeye sevk edilen rapçi…») yeni cümledir
  const longClause = (x: string) => { const w = x.trim().split(/\s+/); return w.length >= 7 && w.slice(0, -1).some((y) => isParticipleWord(y.replace(/[^\p{L}]/gu, ''))) }
  const finite = (x: string) => /(?:^|\s)\p{Ll}{2,}(?:[dt][ıiuü]|[dt][ıiuü]lar|[dt][ıiuü]ler|m[ıiuü]ş)$/u.test(x.trim())
  return parts.slice(0, -1).some((p, i) => finite(p) && longClause(parts[i + 1]!)) && finite(parts[parts.length - 1]!)
}
/** «Sahne adıyla tanınan Atilla Serin»: hangi adla tanındığı söylenmeden kişiye geçen kalıp. */
const ALIAS_UNLINKED = /(?:[Ss]ahne|[Tt]akma|[Kk]od)\s+ad(?:ıyla|ı ile)\s+(?:tanınan|bilinen)\s+(?:[\d\p{Ll}]+\s+){0,2}\p{Lu}\p{L}+/u
/** Bir haberde bir kez anlatılması gereken olaylar. */
const EVENTS: Array<[string, RegExp]> = [
  ['gözaltı', /gözaltına (?:al|alın)/u],
  ['tutuklama', /tutukla(?:n|d|m)/u],
  ['adliyeye sevk', /adliyeye (?:sevk|götürül)/u],
  ['serbest bırakılma', /serbest bırak/u],
  ['ölüm', /hayatını kaybet/u],
]
/** Aynı rol sözcüğü (rapçi, sürücü, şüpheli…) üç ayrı cümlede: kişi bir kez tanıtılır, sonra adıyla anılır. */
function overusedRole(script: string): string | null {
  const count = new Map<string, number>()
  for (const sent of sentencesOf(script)) {
    const words = new Set(sent.toLocaleLowerCase('tr-TR').split(/[^\p{L}]+/u).filter((w) => ROLE.test(w)).map((w) => w.replace(/(?:nin|nın|nun|nün|ye|ya|yi|yı|yu|yü|de|da|den|dan|ler|lar|leri|ları)$/u, '')))
    for (const w of words) count.set(w, (count.get(w) ?? 0) + 1)
  }
  for (const [w, n] of count) if (n >= 3) return w
  return null
}
const ROLE = /^(?:rapçi|şarkıcı|oyuncu|sanatçı|sürücü|şüpheli|zanlı|futbolcu|yolcu|öğrenci|hükümlü|tutuklu|kadın|adam|genç|çocuk)\p{L}*$/u
/** «Araçlara el konuldu Yasa dışı yollarla…»: bitmiş yüklemden sonra noktasız yeni cümle. */
const GLUED = /\p{Ll}(?:[ıiuü]ld[ıiuü]|[ıiuü]nd[ıiuü]|[ae]c[ae][kğ]|[ıiuü]yor) \p{Lu}\p{Ll}+ \p{Ll}/u

/** `a` cümlesi `b`den sonra yeni bir şey söylüyor mu? İçeriğinin %75'i `b`de geçiyorsa hayır. */
function sameInfo(a: string, b: string): boolean {
  const A = contentStems(a)
  const B = contentStems(b)
  if (Math.min(A.size, B.size) < 3) return false
  // yeni bir sayı getiren cümle tekrar değildir
  const B2 = new Set(nums(b))
  if (nums(a).some((n) => !B2.has(n))) return false
  let hit = 0
  for (const x of A) if (B.has(x)) hit++
  return hit / A.size >= 0.75
}

/** Aynı bilgiyi ikinci kez veren cümleleri çıkarır (ilk söylenen kalır). */
export function dropRepeatedSentences(script: string): string {
  const kept: string[] = []
  for (const sent of sentencesOf(script)) if (!kept.some((p) => sameInfo(sent, p))) kept.push(sent)
  return kept.join(' ')
}

/** Haberin taşıdığı bilgiye göre hedef uzunluk: kısa haberde süre doldurmak için tekrar yazılmasın. */
export function scriptTarget(i: Pick<DirectorInput, 'summary' | 'body' | 'facts'>, limit = NEWS_SCRIPT_MAX): { lo: number; hi: number; min: number; sentences: string } {
  const body = (i.body ?? '').trim().length
  const own = body + (body < 300 ? i.summary.trim().length : 0)
  // Ek bilgi varsa hedef, haberle birlikte taşınan yinelenmeyen bilgiye göre büyür
  const len = i.facts?.trim() ? Math.max(own, freshChars(`${i.summary}\n${i.body ?? ''}\n${i.facts}`)) : own
  // 22 Ara 2026: kullanıcının kendi yazdığı seslendirmeler 650-815 karakter (41-53 sn). Kısa kaynakta
  // uydurmadan yazılabilecek kadar; kaynak yeterliyse her zaman bu aralık. Seçilen sınır 860 değilse
  // aralık aynı oranla (sınırın %74-95'i) taşınır.
  const top = limit === NEWS_SCRIPT_MAX ? NEWS_SCRIPT_TARGET_MAX : Math.round(limit * 0.95)
  const bottom = limit === NEWS_SCRIPT_MAX ? NEWS_SCRIPT_TARGET_MIN : Math.round(limit * 0.74)
  const hi = Math.min(top, Math.max(320, Math.round(len * 1.1)))
  const lo = Math.min(bottom, hi - 20, Math.max(200, Math.round(len * 0.75)))
  const min = Math.min(NEWS_SCRIPT_MIN, Math.round(limit * 0.35), Math.round(len * 0.5))
  return { lo: Math.max(120, lo), hi, min, sentences: hi > 860 ? `${Math.round(hi / 110)}-${Math.round(hi / 80)}` : hi >= 700 ? '7-10' : hi >= 450 ? '5-7' : '3-5' }
}

/**
 * GİRİŞ ODAĞI (14 Ara 2026): takip / yorum haberinde AI bazen ana olayla açıyor
 * («Fenerbahçe 3-1 yendi. Maçın ardından eski hakemler…»). Giriş cümlesi başlığın konusundan
 * uzak, sonraki cümle başlığa çok daha yakınsa ya da başlıkta olmayan bir skorla açılıyorsa
 * sorun döner; editör bir kez düzeltme ister.
 */
export function leadProblem(script: string, title: string): string | null {
  const [first, second] = sentencesOf(script)
  if (!first || !second) return null
  const score = /\b\d{1,2}\s*-\s*\d{1,2}\b/
  if (score.test(first) && !score.test(title)) return 'lead_recaps_score'
  const t = contentStems(title)
  const hit = (x: string) => [...contentStems(x)].filter((w) => t.has(w)).length
  const a = hit(first)
  const b = hit(second)
  if (a <= 1 && b >= a + 2) return 'lead_off_topic'
  // «Gürlek: 13. Yargı Paketi Meclis'e sunulacak»: konuşanın başka bir sözüyle açılıp haberi ileride söyleyen metin
  const said = /^[^:]{2,40}:\s+(.+)$/u.exec(title.trim())?.[1]
  if (said && a <= 1 && sentencesOf(script).slice(2).some((x) => hit(x) >= a + 3)) return `lead_off_topic:${said}`
  // GİRİŞ = BAŞLIĞIN SONUCU (18 Ara 2026, Ati242): başlık «tutuklandı» derken giriş «gözaltına alındı» diyordu.
  // Başlığın yüklemi girişte yoksa ama sonraki bir cümlede geçiyorsa giriş eski adımı anlatıyor demektir.
  const verb = headlineVerbStem(title)
  if (verb) {
    const has = (x: string) => x.toLocaleLowerCase('tr-TR').includes(verb)
    const rest = sentencesOf(script).slice(1)
    if (!has(first) && rest.some(has)) return `lead_not_latest:${verb}`
  }
  return null
}
/**
 * «Gürlek: …» başlığında düzeltmeden sonra da giriş konuşanın başka sözüyse, haberi söyleyen özet cümlesi başa geçer;
 * aynı bilgiyi veren sonraki cümle çıkar. Yapay zekâ çağrısı yok.
 */
export function speakerNewsFirst(script: string, i: { title: string; summary: string }): string {
  if (!leadProblem(script, i.title)?.startsWith('lead_off_topic:')) return script
  const lead = sentencesOf(pruneSpokenScript(i.summary ?? ''))[0] ?? ''
  const topic = contentStems(i.title)
  if (lead.length > 160 || !/[.!]$/u.test(lead) || [...contentStems(lead)].filter((w) => topic.has(w)).length < 3) return script
  const said = contentStems(lead)
  return [lead, ...sentencesOf(script).filter((x) => repeatedShare(x, said) < 0.7)].join(' ')
}
/** Başlığın son sözcüğü yüklemse kökü («tutuklandı» → «tutuklan», «kaybetti» → «kaybet»); edilgen «-n» kalır («kazandı» «kaza» olmasın). */
/** Tek başına anlam taşımayan, önceki sözcükle yüklem kuran fiiller («hale gel», «iflas et», «gözaltına al»). */
const LIGHT_VERB = /^(?:gel|ol|et|ver|al|kal|yap|düş|çık)$/u
export function headlineVerbStem(title: string): string | null {
  const words = title.trim().replace(/[.!?…"”»]+$/u, '').split(/\s+/)
  const last = (words.pop() ?? '').toLocaleLowerCase('tr-TR')
  const m = /^(\p{L}{2,}?)(?:ıl|il|ul|ül)?(?:[dt][ıiuü])$/u.exec(last)
  if (!m || /['’]/.test(last)) return null
  if (m[1]!.length >= 4) return m[1]!
  if (!LIGHT_VERB.test(m[1]!)) return null
  // HAFİF YÜKLEM (18 Ara 2026 canlı otopark yangını): «kullanılamaz hale geldi», «iflas etti», «gözaltına aldı».
  // Son sözcük tek başına bir şey söylemez; önceki sözcükle birlikte aranır («hale gel»).
  const prev = (words.pop() ?? '').toLocaleLowerCase('tr-TR')
  if (prev.length < 3 || !/^\p{L}+$/u.test(prev)) return null
  return `${prev} ${m[1]}`
}

const OLD_EVENT_FIX = 'giriş eski olayı bugün olmuş gibi veriyor. İlk cümle YENİ OLAN satırındaki adımı (mütalaa, karar, rapor, çağrı …) ve sonucunu söylesin; olay aynı cümlede sıfat olarak ya da sonra "-mişti" diye geçsin.'
const SOURCE_LEAD_FIX = 'giriş haberin odağını değil arka planını anlatıyor. İlk cümle HABERİN ODAĞI satırındaki bilgiyi sahibiyle söylesin; skor, sayı ya da eski olay ikinci cümlede kısaca geçsin.'
const LEAD_FIX =
  'yazdığın metnin ilk cümlesi başlıktaki asıl konuyu değil, ana olayı / arka planı anlatıyor. ' +
  'İlk cümle başlığın konusu olan BUGÜNKÜ gelişme olsun; ana olay (skor, ilk olay) en fazla bir yan cümleyle ya da "-mişti" ile geçsin.'

/** Denetimden dönen kodların editöre (AI) anlatımı: neyi nasıl düzeltecek. */
function fixFor(code: string, target: { lo: number; hi: number }): string {
  const flowAsk = flowFix(code)
  if (flowAsk) return flowAsk
  const [kind, ...rest] = code.split(':')
  const v = rest.join(':')
  switch (kind) {
    case 'number_not_in_source': return `"${v}" sayısı haberde yok. Bu sayıyı ve ona dayanan bilgiyi çıkar; yalnız haberde yazan sayıları kullan.`
    case 'old_number_as_new': return `"${v}" eski habere ait. Bugünkü bilgi gibi sunma; ya çıkar ya da tarihiyle ve "-mişti" ile tek cümlede an.`
    case 'too_much_history': return 'Eski olaya birden fazla cümle ayırmışsın. En fazla tek cümle bırak, gerisini bugünkü haberle doldur.'
    case 'too_short': case 'too_short_for_story': return `metin haberi anlatmaya yetmiyor. ${target.lo}-${target.hi} karakter yaz; kim, nerede, ne oldu, nasıl oldu ve sonucu söyle.`
    case 'too_long': return `metin çok uzun. En fazla ${target.hi} karakter yaz.`
    case 'bad_chars': return 'metinde emoji, etiket ya da bağlantı var; çıkar.'
    case 'repeat': return `şu cümle daha önce söylediğin bilgiyi yineliyor: "${v}" Çıkar ya da haberdeki yeni bir bilgiyle değiştir.`
    case 'long': return `şu cümle kulakla izlenemeyecek kadar uzun: "${v}" İki cümleye böl.`
    case 'glued': return `şu cümlede iki cümle noktasız birleşmiş: "${v}" Ayır; ara başlığı okuma.`
    case 'person': return `şu cümle sunucunun kendi sözü gibi duyuluyor: "${v}" Sözü sahibine bağla ve üçüncü kişiyle aktar ("benimle" yerine "kendisiyle", "evim" yerine "evinin").`
    case 'front': return `şu cümlede özne çok geç geliyor: "${v}" Cümleye kişi ya da kurumla başla; ayrıntıyı (ceza, yaş, yer) ayrı cümleye al.`
    case 'placelead': return `ilk cümle uzun bir yer öbeğiyle açılıyor, kimden söz edildiği çok geç geliyor: "${v}" İlk cümleyi kısalt: önce kim ve ne oldu, yer kısaca ("İzmir'de 32 yaşındaki şüpheli tutuklandı."); ayrıntıyı (soruşturma, mahalle, düzenek) sonraki cümlelere al.`
    case 'noplace': return `ilk cümle haberi sunmuyor, nerede olduğunu söylemiyor: "${v}" Haberi ilk kez duyan birine sun: ilk cümle nerede (il ya da ilçe), kim ve ne oldu söylesin ("Antalya'nın Gazipaşa ilçesinde bıçaklanan Özge Çelik, duruşmada yaşadıklarını anlattı."); ayrıntı (sayılar, ifadeler) sonraki cümlelerde. İlk cümle kısa bir kancaysa yeri ikinci cümlede söyle.`
    case 'slowlead': return `ilk cümle izleyiciyi ilk 3 saniyede yakalamıyor, uzun ya da resmî: "${v}" En çok ${HOOK_TARGET} karakterlik bir kancayla aç: haberin odağındaki en çarpıcı somut ayrıntı başta olsun; kim, nerede ve nasıl sorusunu ikinci cümle yanıtlasın.`
    case 'barelead': return `ilk cümle olayı dinleyici biliyormuş gibi açıyor: "${v}" Haberi ilk kez duyan birine sun: ilk cümle nerede (il), ne oldu ve sonucu söylesin ("Aksaray'da bir sitenin otoparkında çıkan yangında 20 araç kullanılamaz hale geldi."); sokak, saat ve nasıl başladığı sonraki cümlelere kalsın.`
    case 'splice': return `şu cümlede iki ayrı olay virgülle birleşmiş: "${v}" Her olayı ayrı cümlede, noktayla ver.`
    case 'alias': return `"${v}" yarım kalıyor: kişinin hangi adla tanındığı söylenmiyor. "Sahne adı X olan Y" ya da "X'in asıl adı Y" diye bağla, sonra kişiyi hep aynı adla an.`
    case 'event': return `"${v}" olayını iki ayrı cümlede anlatmışsın. Bir kez söyle; ikinci cümleyi çıkar ya da yeni bir bilgiyle değiştir.`
    case 'role': return `"${v}" sözcüğünü üç kez kullanmışsın. Kişiyi bir kez tanıt, sonra hep aynı adıyla an.`
    case 'lead_not_latest': return `başlık "${v}…" diyor ama ilk cümle bu sonucu değil, daha önceki bir adımı anlatıyor. İlk cümle başlıktaki son gelişmeyi söylesin; önceki adımlar sonra, zaman sırasıyla gelsin.`
    case 'lead_half_verdict': return 'giriş yalnız beraatten söz ediyor; kaynakta beraat tek bir suç için, başka suçtan ceza isteniyor. İlk cümle ikisini birlikte ve suçun adıyla söylesin.'
    case 'lead_ownerless': return 'ilk cümle "Annesi / Babası / Ailesi" diye başlıyor, kimin yakını olduğu belli değil. Kişiyi adıyla söyle ("Almina\'nın annesi Gülden Ağaoğlu …").'
    case 'lead_misses_demand': return 'girişte kaynağın manşetindeki asıl talep yok. İlk cümle o talebi sahibinin adıyla söylesin; öbür talepler sonra gelsin.'
    case 'lead_drops_naming': return 'ilk cümlede talep yanlış anlaşılıyor: istenen bir okul ya da yer değil, ADININ oraya verilmesi. Talebi tam yaz.'
    case 'lead_old_event': return OLD_EVENT_FIX
    case 'lead_off_topic': return v ? `ilk cümle konuşanın başka bir sözüyle açılıyor; başlıktaki haber şu: "${v}". İlk cümle bunu ve kimin açıkladığını söylesin; öbür sözleri sonra gelsin.` : LEAD_FIX
    case 'lead_off_source': return SOURCE_LEAD_FIX
    case 'bad_json': return 'yanıtın istenen JSON biçiminde değildi.'
    default: return LEAD_FIX
  }
}

/** Kullanıcıya gösterilen not: AI metni neden kullanılmadı ya da neden değiştirildi. */
export function directorNoteText(code: string): string {
  const [kind, v = ''] = code.split(':')
  const tail = ' Seslendirme haberin kendi cümlelerinden derlendi; paylaşmadan önce metni okuyun.'
  switch (kind) {
    case 'number_dropped': return `AI metninde haberde olmayan «${v}» sayısı vardı; o cümle çıkarıldı.`
    case 'number_not_in_source': return `AI metninde haberde olmayan «${v}» sayısı vardı, düzeltilemedi.${tail}`
    case 'old_number_as_new': case 'too_much_history': return `AI metni eski olayı bugünkü haber gibi anlattı, düzeltilemedi.${tail}`
    case 'too_short': case 'too_short_for_story': return `AI metni haberi anlatmaya yetmedi.${tail}`
    case 'too_long': case 'bad_chars': case 'bad_json': return `AI metni kurallara uymadı.${tail}`
    default: return `AI editör yanıt vermedi.${tail}`
  }
}

/**
 * NAHABER SUNUMU (22 Ara 2026, kullanıcı kararı): «benim istediğim sunumlar benim yaptığım gibi».
 * Kullanıcının kendi yazdığı 4 seslendirme (Karatay bina çökmesi, Nazilli şeker ilacı, Eşref Amca,
 * Elmadağ kavgası) ölçü alındı: 650-815 karakter, kancalı giriş, gerilimi taşıyan geçişler, bütün
 * önemli ayrıntı, son durumu çerçeveleyen kapanış ya da izleyiciye soru. Önceki «sakin, ünlemsiz,
 * sorusuz, tek bilgi» kuralı metni tutanağa çeviriyordu (son 158 AI metninin ortası 74 kelime).
 */
export const NAHABER_VOICE_STYLE =
  'NAHABER SUNUMU (bu anlatım zorunludur; aşağıdaki örneklerin TARZINI al, cümlelerini kopyalama): ' +
  'izleyiciyi ilk saniyede yakalayan, haberi sürükleyici bir hikâye gibi anlatan, ama yalnız haberdeki olgulara dayanan bir haber sunucususun. ' +
  '1) GİRİŞ KANCASI: ilk cümle haberin en çarpıcı olgusunu yer ve özle verir; gerekirse ünlemle ("Konya\'da gece yarısı facianın eşiğinden dönüldü!", "58 yaşındaki Eşref Amca, aşk uğruna tam 2 milyon lira gönderdi!"). ' +
  '2) OLAY AKIŞI: sonra olay oluş sırasıyla anlatılır: ne oldu, saat ve yer ayrıntısı, kim müdahale etti, yetkililer ne açıkladı (unvan ve adıyla), sayılar. Kaynağın ana temasından ayrılma; hiçbir önemli bilgiyi (kurum, yetkili, sayı, hastane, son durum) atlama. ' +
  '3) GERİLİM VE GEÇİŞ: dönüm noktasını "Ancak", "Üstelik", "Bu sırada" gibi doğal geçişlerle ve kısa vurgu cümleleriyle taşı ("Enkaz altında zamana karşı yarış başladı!", "Ancak canlı yayında işler karıştı!"). Varsa insanı ilgilendiren somut sahneyi ver ("Ekipler en küçük sesi duyabilmek için bölgede sessizlik sağladı."). ' +
  '4) KAPANIŞ: son durumu çerçeveleyen bir cümle ("Konya\'da şimdi bütün gözler enkaz başında. Ekipler çalışmalarını sürdürüyor.") ya da hafif ve tartışmalı haberde izleyiciye tek soru ("Peki sizce bu büyük bir aşk mı, yoksa milyonluk bir dolandırıcılık mı?"). ' +
  '5) TON HABERİN AĞIRLIĞINA GÖRE: afet, son dakika, ilginç olay, magazin, dizi ve TV, spor haberinde canlı ve meraklandırıcı. Çocuk, hastalık, ölüm haberinde ünlemsiz ve sorusuz, sade, eksiksiz ve saygılı ("…1,5 yaşındaki çocuğun hayati tehlikesinin sürdüğü ve doktorlar tarafından yakın gözlem altında tutulduğu belirtildi."). Bilinmeyen ayrıntı varsa tek cümlede söyle. ' +
  '6) DOĞRULUK DEĞİŞMEZ: kaynakta olmayan olay, sayı, söz, duygu ya da tahmin ekleme; iddiayı iddia olarak söyle ("İddiaya göre …"); kimseyi suçlu ilan etme. Kanca ve vurgu olguyla kurulur, abartı sıfatıyla (ŞOK, DEHŞET, korkunç) değil.'

/**
 * KULAK İÇİN TEMEL KURALLAR (18 Ara 2026, Ati242 raporu): 30'a yakın kuralın önüne konan, öncelik
 * sırasıyla 6 kural. Model ayrıntı kurallarını uygularken yapıyı kuran bu kuralları atlıyordu.
 * Kaynak: BBC News Styleguide, Mervin Block (RTNDA), AP Broadcast News Handbook, TV haberi ders notları.
 */
export const EAR_CORE_RULES =
  'TEMEL KURALLAR (öncelik sırasıyla; diğer bütün kurallardan önce gelir): ' +
  '1) GİRİŞ = SON GELİŞME: ilk cümle başlıktaki sonucu söyler; dinleyeni yakalayan bir kanca olabilir ama yine yeri ve olayı söyler ("Konya\'da gece yarısı facianın eşiğinden dönüldü!") (başlık "tutuklandı" diyorsa giriş de tutuklamayı söyler; gözaltı, sevk gibi önceki adımlarla açma). Giriş haberi ilk kez duyan birine sunar: ilk iki cümle nerede (il), ne oldu ve sonucu söyler; ilk cümle kısa kancadır, yer sığmazsa ikinci cümleye geçer ("Aksaray\'da bir sitenin otoparkında çıkan yangında 20 araç kullanılamaz hale geldi."); "Yangın, …", "Olay, …" diye olayı bilinen sayarak açma. ' +
  '2) ÖZNE BAŞTA: cümleye kişi, kurum ya da olayla başla; özneden önce en çok 3 sözcük. "Hakkında kesinleşmiş 30 ay hapis cezası bulunan rapçi X" gibi uzun sıfat-fiil öbeğiyle açma; ayrıntıyı ayrı cümleye al. ' +
  '3) CÜMLEDE TEK BİLGİ: iki olayı virgülle bağlama ("gözaltına aldı, ... tutuklandı" yerine iki cümle). ' +
  '4) ZAMAN SIRASI: girişten sonra olayları oluş sırasıyla anlat; geriye dönüş en çok bir cümle. ' +
  '5) KİŞİ BİR KEZ TANITILIR: kişinin iki adı varsa (sahne adı, lakap, asıl ad) ikisini tek cümlede açıkça bağla ("Sahne adı Ati242 olan Atilla Serin" ya da "Rapçinin asıl adı Atilla Serin."); "sahne adıyla tanınan X" deme. Sonra kişiyi hep aynı kısa adla an; rol sözcüğünü (rapçi, sürücü, şüpheli) üst üste yineleme. ' +
  '6) HER BİLGİ BİR KEZ: aynı olayı (gözaltı, tutuklama, ölüm) ve aynı sayıyı ikinci kez söyleme; son cümle yeni bir bilgi ya da son durum olsun. ' +
  'YAZIM SIRASI: haber metninin cümlelerini sırayla kısaltma. Önce "facts" alanına olguları çıkar, sonra seslendirmeyi YALNIZ bu olgulardan, haber metnine bakmadan, kulak için baştan kur. '

/**
 * SESLENDİRMENİN ODAĞI (24 Ara 2026, bütün kategoriler): kaynağın manşetindeki bilgi haber metnimizde
 * geçiyorsa sunucu onunla açar. Geçmiyorsa susulur: seslendirme yalnız haberde yazanı söyler.
 */
export function voiceFocus(i: Pick<DirectorInput, 'title' | 'summary' | 'body' | 'sourceTitle' | 'sourceBody'>): string | null {
  const ours = `${i.summary}\n${i.body ?? ''}`
  return i.sourceTitle?.trim() && sourceTitleFits(i.sourceTitle, `${i.title}\n${ours}`) ? headlineAnswer(i.sourceTitle, storyBody(i)).sentence : null
}
/** Giriş neye göre ölçülür: kaynağın metninde asıl haber bulunuyorsa ona, yoksa bizim haberimize. */
const storyBody = (i: Pick<DirectorInput, 'summary' | 'body' | 'sourceTitle' | 'sourceBody'>): string =>
  i.sourceBody && i.sourceTitle && headlineAnswer(i.sourceTitle, i.sourceBody).at >= 0 ? i.sourceBody : `${i.summary}\n${i.body ?? ''}`
/** Kaynağın asıl haberi anlatan bölümü (kaynak metni yoksa boş). */
const voiceExcerpt = (i: DirectorInput): string =>
  i.sourceBody && voiceFocus(i) ? storyExcerpt(i.sourceTitle ?? '', i.sourceBody, `${i.title}\n${i.summary}\n${i.body ?? ''}`) : ''

const LEANING = /^(?:o|onu|onun|bu|bunu|bunun|bunlar|ancak|ama|fakat|ayrıca|üstelik|böylece|ardından|çocuk|olay|olayda|annesi|babası|eşi|ailesi|oğlu|kızı|kardeşi|yakınları)(?!\p{L})/u
/**
 * Düzeltmeden sonra da giriş arka planda kaldıysa asıl haberi söyleyen cümle öne alınır (kanca varsa hemen arkasına).
 * Sözcük değişmez; yalnız «Serkan Korkmaz ise …»deki karşıtlık bağı düşer. Yapay zekâ çağrısı yok.
 */
export function storyToFront(script: string, sourceTitle: string | null | undefined, body: string): string {
  const ss = sentencesOf(script)
  if (!openingMissesStory(ss.slice(0, 2).join(' '), sourceTitle, body)) return script
  const at = ss.findIndex((x, k) => k > 1 && !LEANING.test(x.toLocaleLowerCase('tr-TR')) && !openingMissesStory(x, sourceTitle, body))
  if (at < 0) return script
  const told = ss[at]!.replace(/^((?:\p{Lu}[\p{L}'’]+ ){1,3})ise /u, '$1')
  const rest = ss.filter((_, k) => k !== at)
  return (/!["'”’»]?$/u.test(rest[0]!) ? [rest[0]!, told, ...rest.slice(1)] : [told, ...rest]).join(' ')
}
/** Gelişmeyi duyuran manşet: önce kaynağınki, o duyurmuyorsa bizimki. */
const stepTitle = (i: DirectorInput): string => [i.sourceTitle ?? '', i.title].find((t) => developmentOf(t)) ?? ''
const allText = (i: DirectorInput): string => `${i.title}\n${i.summary}\n${i.body ?? ''}`
/**
 * Son güvence: düzeltmeden sonra da giriş eski olayı yeni gibi veriyorsa gelişmeyi söyleyen başlığımız giriş olur; ünlemli
 * eski olay kancası çıkar. Başlık tam cümle değilse gelişmeyi söyleyen cümle başa alınır. Yapay zekâ çağrısı yok.
 */
export function developmentFirst(script: string, i: DirectorInput): string {
  const t = stepTitle(i)
  const ss = sentencesOf(script)
  const half = halfVerdict(ss[0] ?? '', `${allText(i)}\n${i.sourceBody ?? ''}`)
  const dated = opensWithOldDate(ss[0] ?? '', i.sourceTitle || i.title)
  const ownerless = ownerlessLead(ss[0] ?? '')
  const demand = missesDemand(ss.slice(0, 2).join(' '), i.sourceTitle, allText(i)) && !missesDemand(i.title, i.sourceTitle, allText(i))
  if ((dated || ownerless) && !t) return ownerlessLead(i.title) || isOldEvent(i.title) || /[:|?]/.test(i.title) || titleLooksIncomplete(i.title) ? script : [`${i.title.replace(/\s+/g, ' ').trim().replace(/[.!?…]*$/u, '')}.`, ...ss].join(' ')
  if (!t || !(half || dated || ownerless || demand || opensWithOldEvent(ss, t, allText(i)))) return script
  const title = i.title.replace(/\s+/g, ' ').trim().replace(/[.!?…]*$/u, '')
  // «… beraatini istedi. Ancak … hapis istedi»: karşıtı hemen geliyorsa beraat cümlesi kalır, yoksa bilgi kaybolur
  // Yerine başlık konan kısa giriş ikinci cümle olarak kalmaz («Annesi, kızı için okul ismi ve şehitlik istiyor.»)
  const replaced = (ownerless || demand) && ss.length > 4 && ss[0]!.length <= 90 && !nums(ss[0]!).length
  const rest = replaced ? ss.slice(1) : half ? (/^(?:ancak|ama|fakat|buna karşın|öte yandan)(?!\p{L})/u.test((ss[1] ?? '').toLocaleLowerCase('tr-TR')) ? ss : ss.slice(1)) : ss.length > 2 && /!["'”’»]?$/u.test(ss[0]!) ? ss.slice(1) : ss
  if (!missesDevelopment(title, t, allText(i)) && !/[:|?]/.test(title) && !ownerlessLead(title) && !titleLooksIncomplete(title)) return [`${title}.`, ...rest].join(' ')
  const at = rest.findIndex((x) => !LEANING.test(x.toLocaleLowerCase('tr-TR')) && !missesDevelopment(x, t, allText(i)))
  return at < 0 ? script : [rest[at]!, ...rest.filter((_, k) => k !== at)].join(' ')
}
const focusLine = (i: DirectorInput): string => {
  const step = developmentLine(stepTitle(i), allText(i))
  const s = voiceFocus(i)
  const excerpt = voiceExcerpt(i)
  return (step ? `\n${step}` : '') + (s ? `\nHABERİN ODAĞI (giriş bunu söyler, arka plandaki skor / sayı / eski olay sonra ve kısaca gelir): ${s.slice(0, 350)}${excerpt ? `\nODAĞIN KAYNAKTAKİ BÖLÜMÜ (ilk iki cümle buna dayanır; sözün sahibini adıyla yaz, «bence» gibi birinci ağızdan yazma, belli değilse kimseye mal etme; haber metniyle çelişirse haber metni geçerli): ${excerpt}` : ''}` : '')
}

export function directorPrompt(i: DirectorInput, persona: ReelPersona, oneSentence: boolean): { system: string; user: string } {
  const voice = i.voice ?? VOICE_OPTIONS_DEFAULT
  const target = actionTarget(i, scriptTarget(i, voice.limit))
  // AKAN OLAY ANLATIMI: güncel asayiş ve kaza haberi kendi tutarlı talimatıyla yazılır
  const flow = !oneSentence && isStoryFlow(i)
  // Örneği olmayan türlerde de yazım talimatı akan anlatımdır; odak, geçmiş ve denetim eskisi gibi kalır
  const fluent = !oneSentence && flowKind(i) !== null
  const standard = oneSentence ? '' : `\n\n${voiceStandard({ limit: voice.limit, lo: target.lo, hi: target.hi, fatal: fatalStory(i), call: callsViewer(i) })}`
  return {
    system: (fluent ? flowSystem({ kind: flowKind(i) ?? 'incident', fire: isFire(i), limit: voice.limit, lo: target.lo, hi: target.hi, persona, social: voice.socialSafe ? SOCIAL : '', style: VOICE_STYLES[voice.style].label, toneHint: i.toneHint, structure: i.structure, linked: !flow && !!i.history?.trim(), loss: hasLoss(i) }) :
      // NAHABER VOICE EDITOR: bütün editörlerin ve sağlayıcıların ortak temel promptu
      voiceEditorBase(oneSentence ? 120 : voice.limit) + '\n\n' +
      (oneSentence ? '' : EAR_CORE_RULES + CLAIM_RULE + LEAD_TASTE_RULE) +
      'Kurallar: yalnızca verilen haberdeki bilgileri kullan, yeni bilgi/yorum/tahmin ekleme; iddiaları sahibine atfet; ' +
      'rakamları kaynakta yazıldığı gibi rakamla yaz (sesli okunuşa sistem çevirir); skorları "4-0" gibi yaz; emoji, etiket, link yok; ' +
      'KULAK İÇİN YAZ (ayrıntısı aşağıdaki SESLENDİRME YAZIMI bölümünde); ' +
      DEATH_LANGUAGE_RULE + ' ' +
      'özne ve yüklem net olsun, iç içe yan cümle kurma; kişi adını ilk geçtiği yerde haber metnindeki unvanıyla söyle; haber metninde unvan yoksa yalnızca adını söyle, kendi bildiğin unvanı ekleme (bilgin eski olabilir). ' +
      (oneSentence
        ? 'tek cümle, en fazla 120 karakter. '
        : NAHABER_VOICE_STYLE + ' ' +
          `UZUNLUK: ${target.lo}-${target.hi} karakter, ${target.sentences} cümle (${target.hi >= 400 ? `yaklaşık ${Math.round(target.lo / 14)}-${Math.round(target.hi / 14)} saniye` : 'kısa haber'}). Haberdeki bütün önemli bilgiler girer; süre doldurmak için aynı bilgiyi yineleme, kaynakta olmayan bilgi ekleme. ` +
          NEWS_FOCUS_RULE + ' ' +
          (i.history?.trim() ? 'BU HABER KESİN OLARAK BİR TAKİP HABERİDİR (kullanıcı mesajında OLAYIN GEÇMİŞİ var): orada yazan bilgiyi yeniden anlatma; eski haberin sayısını bugünkü sayı gibi verme. ' : '') +
          'KATEGORİYE GÖRE YAPI VE SUNUM (bu kategorinin anlatımı budur, başka kategorinin kalıbını kullanma): ' + (i.structure?.trim() || TONE_STRUCTURE.genel) + ' ' +
          'KONUM (haberde yer varsa): yer girişte BİR KEZ ve açık söylenir, ilçe haberinde il de verilir ("Bursa\'nın İnegöl ilçesinde"); mahalle, yol, mevki gibi ayrıntı ikinci cümleye kalır; il ve ilçe adını sonraki cümlelerde yeniden söyleme; ' +
          'geçmiş olayı gerekiyorsa en fazla tek cümleyle, tarihiyle ve "-mişti" ile hatırlat ("Kaza 20 Ekim\'de meydana gelmişti."); ' +
          'başlığı aynen tekrar etme, özetin cümlelerini kopyalama, kendi cümlelerinle anlat; ' +
          'selamlama, "merhaba", "bu haberde", "detaylar linkte" gibi kalıplar kullanma. ') +
      (i.toneHint ? `KATEGORİ TALİMATI: ${i.toneHint} ` : '') +
      'SUNUM: kategoriye yakışan deneyimli bir sunucu gibi; ilk cümle dinleyeni yakalayan bir giriş (soruyla başlama), sonra hikâyeyi sürükleyen akıcı ve ritmik cümleler; son cümle son durumu çerçeveleyen net bir kapanış ya da (yalnız hafif haberde) izleyiciye tek soru. ' +
      `Sunucu: ${persona.name} (${persona.title}). Yazım tarzı: ${persona.writingStyle}\n` +
      SPOKEN_SCRIPT_RULES +
      (oneSentence ? '' : `\n\n${voiceEditorBrief(voice, voiceCategoryOf(i), voiceRouteOf(i))}`) +
      (oneSentence
        ? '\nYanıtı yalnızca JSON ver: {"style":"haber|spor|magazin|analiz","script":"..."}'
        : '\nYanıtı yalnızca JSON ver: {"style":"haber|spor|magazin|analiz","facts":{"son_gelisme":"başlıktaki sonuç, tek cümle","kisiler":"her kişi: kullanılacak ad, varsa diğer adı, rolü, yaşı","sira":["olaylar oluş sırasıyla, her biri birkaç sözcük"]},"hook":"ilk 3 saniyede söylenecek kanca, en çok 70 karakter","script":"..."}')) + standard,
    user:
      `Bugün: ${formatTrDate(Date.now(), true)}\nKategori: ${i.categoryLabel}${i.place?.trim() ? `\nHaberin yeri: ${i.place.trim()} (metinde yer yoksa girişte bunu kullan)` : ''}\nBaşlık: ${i.title}\nÖzet: ${i.summary.slice(0, 900)}` +
      (oneSentence ? '' : flow ? (voiceFocus(i) ? `\nHABERİN ODAĞI (giriş bundan söz eder): ${voiceFocus(i)!.slice(0, 350)}` : '') : focusLine(i)) +
      (!oneSentence && i.body?.trim() ? `\nHaber metni: ${i.body.replace(/\s+/g, ' ').trim().slice(0, NEWS_BODY_MAX)}` : '') +
      (!oneSentence && i.facts?.trim() ? `\n\nEK BİLGİ (bu haberin parçasıdır; haber metninde olmayan kişi, yaş, yer, saat, hastane, neden ve son durum bilgisini seslendirmeye kat. Haberin konusu değişmez; yalnız aynı olayı anlatan bilgi alınır. Çelişkide önce editörün eki, sonra haber metni geçerlidir; yalnız daha yeni gelişme (yakalandı, tutuklandı, hayatını kaybetti) haber metninin önüne geçer. Kaynak adı ve plaka söyleme):\n${i.facts.trim().slice(0, FACTS_MAX)}` : '') +
      (i.history?.trim() ? `\n\n${flow ? flowHistory(i.history).slice(0, 1500) : i.history.trim().slice(0, 1500)}` : '') +
      (i.action
        ? `\n\nMEVCUT SESLENDİRME METNİ: ${i.action.text}\n\nİŞLEM: ${VOICE_ACTIONS[i.action.id].ask} Mevcut metindeki doğru bilgileri koru, yeni bilgi ekleme; metnin tamamını aynı JSON biçiminde ver.`
        : '') +
      // Son okunan istek: onlarca kural arasında kanca atlanıyordu (canlı deneme, 24 Ara 2026)
      (oneSentence || fluent || !voice.strongLead ? '' : `\n\nÖNCE KANCA: "hook" alanına ilk 3 saniyenin cümlesini yaz (en çok ${HOOK_TARGET} karakter, haberin odağındaki en çarpıcı somut ayrıntı). "script" AYNEN bu cümleyle başlar; ikinci cümle yeri ve olayı söyler.`),
  }
}

/** Vefat, ölümlü kaza ve cenaze haberi: ünlem, soru ve çağrı hiçbir yolda okunmaz */
const fatalStory = (i: DirectorInput, script = ''): boolean =>
  hasLoss(i) || voiceCategoryOf(i) === 'vefat' || (!!script && hasLoss({ ...i, title: '', summary: sentencesOf(script).slice(0, 2).join(' ') }))
/** Spor, magazin ve tartışmaya açık konular */
const DEBATE: ReadonlySet<VoiceCategoryId> = new Set<VoiceCategoryId>(['spor', 'futbol', 'oyun', 'magazin', 'ekonomi', 'siyaset', 'gundem', 'yasam', 'teknoloji', 'otomobil'])
const callsViewer = (i: DirectorInput): boolean =>
  i.call !== false && !fatalStory(i) && !voiceRouteOf(i).grave && classifySensitivity({ title: i.title, summary: i.summary }).level < 2 && (['sport', 'show', 'pocket'].includes(flowKind(i) ?? '') || DEBATE.has(voiceCategoryOf(i)))

/** Sınırı SESTEKİ uzunlukla uygular: «1.325.750 lira» ekranda kısa, okunurken uzundur. */
function fitVoice(text: string, max: number, title: string): string {
  let out = shortenToLimit(text, max, title)
  let room = max
  for (let k = 0; k < 6 && overLimit(out, max); k++) {
    room = Math.max(60, Math.min(room - 1, out.length - (spokenLength(out) - max)))
    out = shortenToLimit(text, room, title)
  }
  return out
}

/** VOICE DIRECTOR profili: editörün seçimi, yoksa haberden bulunan */
const voiceRouteOf = (i: DirectorInput) =>
  routeVoiceProfile({ categoryId: i.categoryId, title: i.title, summary: i.summary, body: i.body, breaking: i.breaking, profile: i.voice?.profile, voiceCategory: i.voice?.category })

const voiceCategoryOf = (i: DirectorInput): VoiceCategoryId => {
  if (i.voiceCategory) return i.voiceCategory
  const chosen = i.voice?.category
  return chosen && chosen !== 'auto' ? chosen : detectVoiceCategory(i)
}

/** «Daha kısa» mevcut metnin en çok dörtte üçü kadar olur; öbür işlemlerde hedef değişmez. */
function actionTarget<T extends { lo: number; hi: number; min: number }>(i: DirectorInput, t: T): T {
  if (i.action?.id !== 'kisa') return t
  const hi = Math.max(150, Math.min(t.hi, Math.round(i.action.text.length * 0.75)))
  return { ...t, hi, lo: Math.round(hi * 0.7), min: Math.min(t.min, Math.round(hi * 0.4)) }
}

/**
 * Seslendirme metni EKRANDA da görünür (altyazı, stüdyo metin kutusu): yazıldığı gibi kalır.
 * «CHP» → «Ce He Pe», «4-0» → «4 0» okunuşları yalnız sentezden hemen önce `toSpokenTurkish`
 * ile yapılır. Önceden burada harf harf yazılıyordu; altyazıya «Ce He Pe» düşüyor, çok dilli
 * sesler de onu İngilizce okuyordu.
 */
export function spokenForm(script: string): string {
  return script.replace(/\s+/g, ' ').trim()
}

/**
 * Seslendirme metni. Yazıldıktan sonra kaynakla karşılaştırılır (son okuma); son söz olarak ölen kişiye ceza ya da
 * başkasının sözü yüklenmez. Editörün kendi metnini işlediği «voiceAction» yolunda son okuma yapılmaz.
 */
export async function directReel(
  i: DirectorInput,
  persona: ReelPersona,
  llm: ((system: string, user: string) => Promise<string>) | null,
  opts: { oneSentence?: boolean; finalRead?: boolean } = {},
): Promise<DirectorResult> {
  const r = await readReel(i, persona, llm, opts)
  if (opts.oneSentence) return r
  // KORUMA KATMANI (1 Oca 2027): hangi yoldan gelirse gelsin son metin; önce ton, sonra sınır, en son kapanış çağrısı
  const limit = (i.voice ?? VOICE_OPTIONS_DEFAULT).limit
  const fatal = fatalStory(i, r.voiceText)
  const text = fitVoice(toneSafe(withoutCall(r.voiceText), fatal), limit, i.title)
  // Editörün işlediği metinde çağrı zaten varsa korunur
  const call = r.source === 'ai' && !fatal && (callsViewer(i) || (i.call !== false && !!i.action?.text.includes(CALL)))
  const voiceText = call ? closeWithCall(text, limit) : text
  return voiceText === r.voiceText ? r : { ...r, voiceText }
}

async function readReel(
  i: DirectorInput,
  persona: ReelPersona,
  llm: ((system: string, user: string) => Promise<string>) | null,
  opts: { oneSentence?: boolean; finalRead?: boolean } = {},
): Promise<DirectorResult> {
  const r = await writeReel(i, persona, llm, opts)
  const limit = (i.voice ?? VOICE_OPTIONS_DEFAULT).limit
  const ours = `${i.title}\n${i.summary}\n${i.body ?? ''}`
  const raw = `${i.sourceTitle ?? ''}\n${i.sourceBody ?? ''}`.trim()
  const extra = i.facts?.trim() ? `\n\nEK BİLGİ (aynı olay; editörün eki ve diğer kaynaklar, burada yazan bilgi de doğrudur):\n${i.facts.trim()}` : ''
  let script = r.voiceText
  const flow = !opts.oneSentence && r.source === 'ai' && isStoryFlow(i)
  if (opts.finalRead && llm && r.source === 'ai' && !i.action) {
    const facts = raw.length >= 200 ? `${raw}\n\nHABER METNİMİZ (kaynakla çelişirse kaynak doğrudur):\n${ours}${extra}` : `${ours}${extra}`
    const read = await finalRead({ script }, `${facts}${i.history?.trim() ? `\n\nÖNCEKİ GELİŞMELER:\n${i.history.trim().slice(0, 1500)}` : ''}`, async (system, user) => JSON.parse((await llm(system, user)).match(/\{[\s\S]*\}/)?.[0] ?? '') as Record<string, unknown>, { spoken: true })
    if (read.applied.length) script = spokenForm(pruneSpokenScript(read.fields.script, `${raw}\n${ours}${extra}`))
  }
  script = rightVictim(script, `${raw}\n${ours}${extra}`, i.title)
  // GİRİŞ (25 Ara 2026): aynı bilgi iki kez söylenmez, «ilk kez küçük uçak» «ilk kez uçak» olmaz
  if (r.source === 'ai' && !i.action && !opts.oneSentence) script = completeOpening(freshTense(sentencesOf(flow ? dropRetoldOpening(script) : dropTwinOpening(script)), stepTitle(i), `${raw}\n${ours}${extra}`, oldHistory(i.history)).map((x) => keepScope(x, `${raw}\n${ours}${extra}`)), `${raw}\n${ours}${extra}`, i.title).join(' ')
  // Mahkeme, sağlık ve kriz haberinde ünlem yok. En sonda yapılır: giriş onarımı eski olay cümlesini ünleminden tanıyor.
  if (r.source === 'ai' && !i.action && (i.voice ?? VOICE_OPTIONS_DEFAULT).ttsReady && voiceRouteOf(i).grave && !hopeful(i)) script = measuredPunctuation(script, true)
  // OLGU KAPISI: haberin yazmadığı aşama, kamera, «can kaybı yok», tarih, yüzde ya da alıntı okunmaz. Kusurlu ara cümle
  // çıkar; giriş kusurluysa haberden derlenen metin okunur (uydurma sayıdaki kural).
  if (r.source === 'ai' && !i.action && !opts.oneSentence) {
    const src = { title: i.title, summary: i.summary, body: `${raw}\n${i.body ?? ''}`, facts: `${i.facts ?? ''}\n${i.history ?? ''}` }
    const ss = sentencesOf(script)
    const kept = ss.filter((s, k) => k === 0 || !factProblem(s, src))
    const bad = factProblem(ss[0] ?? '', src) ?? (kept.length < Math.min(3, ss.length) ? factProblem(script, src) : null)
    if (bad) return { ...(await writeReel(i, persona, null, opts)), note: `fact_unverified:${bad}` }
    // SÖZÜN SAHİBİ: kaynakta başkasının olan söz bu kişiye söyletilmez; cümle çıkar
    const owned = kept.filter((s, k) => k === 0 || !wrongSpeaker(s, `${ours}${extra}\n${raw}`))
    const fair = owned.length >= Math.min(3, kept.length) ? owned : kept
    if (fair.length < ss.length) script = fair.join(' ')
  }
  return script === r.voiceText ? r : { ...r, voiceText: script.length > limit ? shortenToLimit(script, limit, i.title) : script }
}

/** Başarılı ameliyat ve insan hikâyesi umut verir: sağlık haberi de olsa ilk cümledeki ünlem kalır (kullanıcı, 27 Ara 2026) */
const hopeful = (i: DirectorInput): boolean => ['medical', 'human'].includes(flowKind(i) ?? '')

async function writeReel(
  i: DirectorInput,
  persona: ReelPersona,
  llm: ((system: string, user: string) => Promise<string>) | null,
  opts: { oneSentence?: boolean } = {},
): Promise<DirectorResult> {
  const ruleStyle = i.breaking ? 'haber' : styleByRules(i)
  const voice = i.voice ?? VOICE_OPTIONS_DEFAULT
  const limit = voice.limit
  const grave = !hopeful(i) && (classifySensitivity({ title: i.title, summary: i.summary }).level >= 2 || voiceCategoryOf(i) === 'vefat')
  // YAYIN DİLİ + SES TEMİZLİĞİ: yalnız AI'ın / kuralın yazdığı metne (kullanıcının metni bu işlevden hiç geçmez)
  const polish = (t: string): string => {
    const raw = withoutCall(sanitizeVoiceScript(t))
    let x = reportedToThirdPerson(voice.socialSafe ? softenVoiceLanguage(raw) : raw)
    if (voice.ttsReady) x = measuredPunctuation(cleanForVoice(x), grave)
    return x
  }
  // Kişinin kim olduğu (arkadaşı, sürücü …) önce kaynaktan, sonra haberimizden okunur
  const people = `${i.sourceBody ?? ''}\n${i.title}\n${i.summary}\n${i.body ?? ''}${i.facts ? `\n${i.facts}` : ''}`
  const fallbackText = opts.oneSentence
    ? polish(buildVoiceText(i.title, '', 120))
    : shortenToLimit(polish(ensureNewsLead(pruneSpokenScript(buildNewsScript(i.title, i.summary, i.body ?? '', scriptTarget(i, limit).hi), people), i, limit).script), limit, i.title)
  if (!llm) return { style: ruleStyle, voiceText: fallbackText, source: 'rules' }
  const one = !!opts.oneSentence
  const flow = !one && isStoryFlow(i)
  const fluent = !one && flowKind(i) !== null
  const p = directorPrompt(i, persona, one)
  const source = `${i.title} ${i.summary} ${i.body ?? ''}${one ? '' : ` ${voiceExcerpt(i)} ${i.facts ?? ''}`}${i.action ? ` ${i.action.text}` : ''}`
  const history = one ? '' : (i.history ?? '')
  // «Daha kısa» sonucu gerçekten kısa olur (canlı deneme: 800 karakterlik metin 859 dönmüştü)
  const max = one ? 140 : i.action?.id === 'kisa' ? Math.min(limit, Math.max(150, Math.round(i.action.text.length * 0.8))) : limit
  const target = actionTarget(i, scriptTarget(i, limit))
  type Draft = { style: ReelStyle; script: string; problem: string | null; flaws: string[]; hooked?: boolean; /** sınırı aşan, kısaltılmamış özgün metin */ long?: string }
  const oursText = storyBody(i)
  const focused = !one && !!voiceFocus(i)
  /** İLK 3 SANİYE: geçerli kancayı metnin başına koyar; kısa değilse, uydurma sayı taşıyorsa ya da odağı söylemiyorsa null. */
  const withHook = (raw: unknown, script: string): string | null => {
    if (typeof raw !== 'string' || !script) return null
    let h = guardRoles(polish(raw.replace(/\s+/g, ' ').trim()), source).text
    if (h && !/[.!…]["'”’»]?$/u.test(h)) h = /\?["'”’»]?$/u.test(h) ? '' : `${h}.`
    if (h.length < 18 || h.length > 85 || sentencesOf(h).length > 2 || slowLead(h) || BARE_LEAD.test(h) || firstPersonLeak(h) || !numbersInSource(h, source)) return null
    if (focused && !tellsSourceStory(h, i.sourceTitle, oursText)) return null
    h = dropLoadedWords(h, `${source} ${i.sourceBody ?? ''}`)
    if (woundDetail(h) || splitsEvent(h, `${source} ${i.sourceBody ?? ''}`)) return null
    if (missesDevelopment(h, stepTitle(i), allText(i)) || halfVerdict(h, `${source} ${i.sourceBody ?? ''}`) || ownerlessLead(h) || opensWithOldDate(h, i.sourceTitle || i.title) || dropsNaming(h, `${source} ${i.sourceBody ?? ''}`)) return null
    const said = contentStems(h)
    const rest = sentencesOf(script).filter((x) => x !== h && repeatedShare(x, said) < 0.7)
    // Kanca tek başına ya da ardından gelen cümleyle asıl haberi söylemeli
    if (focused && openingMissesStory([h, rest[0] ?? ''].join(' '), i.sourceTitle, oursText)) return null
    const next = shortenToLimit([h, ...rest].join(' '), max, i.title)
    return problemOf(next) ? null : next
  }
  const problemOf = (script: string): string | null =>
    scriptProblem(script, source, max, history) ??
    // A story with real body text must get a real news piece, not a one-liner.
    (!one && (i.body ?? '').length >= 300 && script.length < target.min ? 'too_short_for_story' : null)
  // «Alternatif giriş» yalnız ilk cümleyi değiştirir; kalan cümleler editörün metnindeki gibi kalır
  const keepRest = (script: string): string =>
    i.action?.id === 'giris' && script ? [sentencesOf(script)[0], ...sentencesOf(i.action.text).slice(1)].filter(Boolean).join(' ') : script
  const read = (raw: string): Draft => {
    let j: { style?: string; script?: string; hook?: string }
    try {
      j = JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim()) as { style?: string; script?: string; hook?: string }
    } catch {
      return { style: ruleStyle, script: '', problem: 'bad_json', flaws: [] }
    }
    const raw0 = typeof j?.script === 'string' ? pruneSpokenScript(tidyScriptPunctuation(j.script.replace(/\s+/g, ' ').trim()), people) : ''
    // SINIR: uzun metin sondan kesilmez; önemi en düşük ara cümleler çıkar, giriş ve son durum kalır.
    // AI-ROLE-1: kaynakta olmayan / eski unvan seslendirmeye girmez
    // Golcülerin gol sayısı kaynağın listesine göre (yalnız liste skorla tutuyorsa)
    const roles = guardGoals(guardRoles(one ? polish(raw0) : dropLoadedWords(dropHollowClosing(polish(raw0), source), `${source} ${i.sourceBody ?? ''}`), source).text, `${i.sourceBody ?? ''}\n${i.body ?? ''}`).text
    const whole = one ? roles : keepRest(fluent ? dropEchoClosing(sentencesOf(roles)).join(' ') : roles)
    const long = !one && overLimit(whole, limit) ? { long: whole } : {}
    const plain = one ? whole : fitVoice(whole, max, i.title)
    const first = sentencesOf(plain)[0] ?? ''
    // Model kancayı ayrı alana yazıp metne koymadıysa kod koyar; metin zaten kısa ve odakta açılıyorsa dokunulmaz
    const weak = !one && !flow && voice.strongLead && ((!fluent && slowLead(first)) || halfVerdict(first, `${source} ${i.sourceBody ?? ''}`) || opensWithOldDate(first, i.sourceTitle || i.title) || opensWithOldEvent(sentencesOf(plain), stepTitle(i), allText(i)) || (focused && !tellsSourceStory(first, i.sourceTitle, oursText)))
    const hooked = weak ? withHook(j.hook, plain) : null
    const script = hooked ?? plain
    // Giriş (ilk iki cümle) kaynağın manşetindeki haberi söylemiyorsa düzelttirilir
    // ya da kaynağın öne çıkarmadığı ölü / yaralı sayısıyla açılıyorsa düzelttirilir
    const ours = oursText
    const opening = sentencesOf(script)
    const offSource = !one && !!voiceFocus(i) && (!tellsSourceStory(opening.slice(0, 2).join(' '), i.sourceTitle, ours) || openingMissesStory(opening.slice(0, 2).join(' '), i.sourceTitle, ours) || tollInsteadOfStory(opening[0] ?? '', i.sourceTitle, ours, 1) || missesHeadlineNews(opening.slice(0, 2).join(' '), i.sourceTitle, ours))
    // Giriş kaynağın haberini söylüyorsa bizim (kaymış olabilecek) başlığımıza göre ayrıca ölçülmez
    const onSource = !!voiceFocus(i) && !offSource && tellsSourceStory(opening[0] ?? '', i.sourceTitle, ours)
    const late = one ? null : leadProblem(script, i.title)
    const lead = one ? null : halfVerdict(opening[0] ?? '', `${source} ${i.sourceBody ?? ''}`) ? 'lead_half_verdict' : opensWithOldEvent(opening, stepTitle(i), allText(i)) ? (late?.startsWith('lead_not_latest') ? late : 'lead_old_event') : opensWithOldDate(opening[0] ?? '', i.sourceTitle || i.title) ? 'lead_old_event' : dropsNaming(opening[0] ?? '', `${source} ${i.sourceBody ?? ''}`) ? 'lead_drops_naming' : ownerlessLead(opening[0] ?? '') ? 'lead_ownerless' : missesDemand(opening.slice(0, 2).join(' '), i.sourceTitle, allText(i)) ? 'lead_misses_demand' : offSource ? 'lead_off_source' : onSource ? null : late
    if (flow) return { style: ['general', 'pocket', 'travel', 'medical', 'human'].includes(flowKind(i) ?? '') ? ruleStyle : 'haber', script, ...long, problem: problemOf(script), flaws: [...(lead === 'lead_half_verdict' || lead === 'lead_ownerless' || (flowKind(i) === 'general' && (lead === 'lead_off_source' || lead === 'lead_misses_demand')) ? [lead] : []), ...flowFlaws(script, i)] }
    const slow = fluent ? guardedFlaws(script, i).filter((f) => !lead || !f.startsWith('flow_open')) : !one && voice.strongLead && opening[0] && slowLead(opening[0]) ? [`slowlead:${opening[0]}`] : []
    return {
      style: (['haber', 'spor', 'magazin', 'analiz'] as const).find((s) => s === j.style) ?? ruleStyle,
      script,
      problem: problemOf(script),
      ...long,
      ...(hooked ? { hooked: true } : {}),
      flaws: one ? [] : [...(lead ? [lead] : []), ...slow, ...(fluent ? fluentFlaws(script, placeNames(i.place, i.title, i.summary), i) : scriptFlaws(script, placeNames(i.place, i.title, i.summary)))],
    }
  }
  // GİRİŞ SERT KURAL: düzeltme turlarından sonra da giriş yoksa kuralla konur
  // Haberin odağını söyleyen giriş, yer geçmese de başlıkla değiştirilmez
  const withLead = (script: string, hooked = false) => (one || hooked || (flow && flowLead(sentencesOf(script)[0] ?? '', i)) || (!!voiceFocus(i) && !BARE_LEAD.test(script) && tellsSourceStory(sentencesOf(script)[0] ?? '', i.sourceTitle, oursText)) ? script : shortenToLimit(ensureNewsLead(script, i, max).script, max, i.title))
  // Yazarın «bence»si sunucunun görüşü gibi okunmaz; haberimiz zaten birinci ağızdansa (köşe yazısı) dokunulmaz
  const owned = (script: string): string =>
    i.action || speaksForItself(`${i.title}\n${i.summary}\n${i.body ?? ''}`)
      ? script
      : attributeOpinion(script, storySpeaker(i.sourceTitle ?? '', i.sourceBody ?? '', `${i.title}\n${i.summary}\n${i.body ?? ''}`))
  /** Tarihi yazılı eski olay «-mişti» ile anlatılır */
  const aged = (script: string): string => {
    if (one || i.action) return script
    const ss = sentencesOf(fixReversedNaming(script)).map((x, k) => (k ? agePast(settleOldEvent(x)) : settleOldEvent(x)))
    // Girişin hemen ardından aynı şeyi söyleyen cümle düşer («… şehitlik talep ediyor. Ağaoğlu ayrıca şehitlik talep ediyor.»)
    const said = contentStems(ss[0] ?? '')
    const known = new Set(nums(ss[0] ?? ''))
    const echo = ss.length > 4 && repeatedShare(ss[1]!, said) >= 0.7 && nums(ss[1]!).every((n) => known.has(n))
    return (echo ? ss.filter((_, k) => k !== 1) : ss).join(' ')
  }
  // Önce gelişme / talep girişi; cümle taşıma yalnız giriş hâlâ arka plandaysa
  const front = (script: string): string => (focused ? storyToFront(script, i.sourceTitle, oursText) : script)
  const done = (d: Draft, raw: string, note?: string, script = owned(raw)): DirectorResult => ({ style: i.breaking ? 'haber' : d.style, voiceText: spokenForm(withLead(one || i.action ? script : flow ? dropRetoldOpening(script) : aged(front(developmentFirst(speakerNewsFirst(script, i), i))), d.hooked)), source: 'ai', ...(note ? { note } : {}) })
  let best: Draft
  try {
    best = read(await llm(p.system, p.user))
  } catch (err) {
    return { style: ruleStyle, voiceText: fallbackText, source: 'rules', note: err instanceof Error ? err.message.slice(0, 80) : 'llm_error' }
  }
  // düzeltme turundan sonra da birinci kişi kalan cümle (giriş dışında) çıkar; metin çok kısalırsa kalır, editör uyarılır
  const dropFirstPerson = (script: string): string => {
    const ss = sentencesOf(script)
    const rest = ss.filter((s, k) => k === 0 || !firstPersonLeak(s))
    return rest.length < ss.length && rest.length >= 3 && !problemOf(rest.join(' ')) ? rest.join(' ') : script
  }
  // DENETLE → DÜZELTTİR (22 Ara 2026: en çok BİR ek AI çağrısı). Yerelde düzelen kusur için (yinelenen
  // cümle, uydurma sayılı ara cümle) AI'a gidilmez; yalnız metin sınırı aşıyorsa, kullanılamıyorsa, giriş
  // haberi sunmuyorsa ya da iki ve daha çok anlatım kusuru varsa bir düzeltme istenir.
  const salvage = (d: Draft): { script: string; bad: string } | null => {
    const bad = d.problem ? /^(?:number_not_in_source|old_number_as_new):(\d+)$/.exec(d.problem)?.[1] : undefined
    if (one || !bad) return null
    const ss = sentencesOf(d.script)
    const rest = ss.filter((s) => !scriptProblem(s, source, Infinity, history)?.includes(':'))
    return rest[0] === ss[0] && rest.length >= 3 && !problemOf(rest.join(' ')) ? { script: rest.join(' '), bad } : null
  }
  const askable = best.flaws.filter((f) => !f.startsWith('repeat:'))
  const weakHook = !one && voice.strongLead && best.flaws.some((f) => HOOK_FLAW.test(f))
  const leadFlaw = askable.some((f) => !HOOK_FLAW.test(f) && !(weakHook && /^(?:noplace|flow_(?:said|close|choppy))/.test(f)) && /^(?:lead_|flow_|noplace|barelead|placelead|glued|person)/.test(f))
  // SINIR (1 Oca 2027): sınırı aşan metin önce yazara kısalttırılır; yine aşarsa cümle çıkarılır
  const rewrite = !!best.long
  if (rewrite || (best.problem && (!salvage(best) || (flow && leadFlaw))) || (!best.problem && (leadFlaw || (!weakHook && askable.length >= 2)))) {
    const issues = [...(best.problem ? [best.problem] : []), ...best.flaws]
    try {
      const ask = `${p.user}\n\n${best.script ? `ÖNCEKİ METNİN: ${best.long ?? best.script}\n\n` : ''}DÜZELT:\n${best.long ? `- ${retryForLimit(limit)}\n` : ''}${issues.slice(0, 5).map((c) => `- ${fixFor(c, target)}`).join('\n')}\nMetnin tamamını yeniden yaz; aynı JSON biçiminde yanıt ver.`
      const next = read(await llm(p.system, ask))
      const rank = (d: Draft) => (d.problem ? 100 : 0) + d.flaws.length + (d.long ? 1 : 0)
      if (next.script && rank(next) <= rank(best)) best = next
    } catch {
      // ilk metin kalır
    }
  }
  // Giriş ilk 3 saniyede yakalamıyorsa metin baştan yazdırılmaz: kısa bir çağrıyla yalnız kanca istenir
  if (!one && !rewrite && voice.strongLead && !best.problem && best.flaws.some((f) => HOOK_FLAW.test(f))) {
    try {
      const raw = await llm(HOOK_SYSTEM, `Kategori: ${i.categoryLabel}\nBaşlık: ${i.title}${focusLine(i)}\nSESLENDİRME METNİ: ${best.script}`)
      const list = (JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim()) as { hooks?: unknown }).hooks
      const script = (Array.isArray(list) ? list : []).map((h) => withHook(h, best.script)).find(Boolean)
      if (script) best = { ...best, script, flaws: [], hooked: true }
    } catch {
      // ilk metin kalır
    }
  }
  if (!best.problem) {
    const clean = one ? best.script : dropRepeatedSentences(dropFirstPerson(best.script))
    return done(best, problemOf(clean) ? best.script : clean)
  }
  // Son çare yedek değil, kurtarma: uydurma sayı giriş dışındaki bir cümledeyse yalnız o cümle çıkar.
  const saved = salvage(best)
  if (saved) return done(best, dropRepeatedSentences(saved.script), `number_dropped:${saved.bad}`)
  return { style: ruleStyle, voiceText: fallbackText, source: 'rules', note: best.problem }
}

/**
 * Whole sentences of a text (trimmed, empty ones dropped). A sentence ends at . ! ? …
 * FOLLOWED BY A SPACE, so «1.200», «19.30» or «2.5» never split a sentence.
 */
export function sentencesOf(text: string): string[] {
  return maskInnerDots(text.replace(/\s+/g, ' ').trim())
    // sıra sayısı («15. haftasında», «2. Lig») cümle sonu değildir: noktadan sonra küçük harf gelirse bölünmez
    .split(/(?<=(?<!\d)[.!?…]["'»”’)\]]*|\d[!?…]["'»”’)\]]*|\d\.(?=\s+[^\p{Ll}\s]))\s+(?=[^\s])/u)
    .map((x) => x.trim())
    // «tırı kullanan A.O. (61) yaralandı»: baş harf noktası cümle sonu değildir
    .reduce<string[]>((acc, x) => {
      const prev = acc[acc.length - 1]
      // «"… bırakmayız." sözlerinin tehdit olduğunu söyledi»: tırnaktan sonra küçük harfle süren cümle bölünmez
      // «Kapıyı açtı... ve çocuğu buldu»: es veren üç nokta cümleyi bitirmez
      if (prev && /(?:[.!?…]["'»”’]|…|\.{3})$/u.test(prev) && /^\p{Ll}/u.test(x)) acc[acc.length - 1] = `${prev} ${x}`
      else if (prev && /(?<!\p{L})\p{Lu}\.$/u.test(prev) && !/^["'“«]?\p{Lu}/u.test(x)) acc[acc.length - 1] = `${prev} ${x}`
      else acc.push(x)
      return acc
    }, [])
    .map(unmaskDots)
    .filter((x) => x.length > 1)
}

/** Longest prefix of whole sentences that fits in max characters (the text itself when it fits). */
export function trimToSentences(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  let out = ''
  for (const s of sentencesOf(t)) {
    const next = out ? `${out} ${s}` : s
    if (next.length > max) break
    out = next
  }
  return out || t.slice(0, max)
}

const KEY_FACT = /hayatını kaybe|yaralan|gözaltı|tutukla|serbest bırak|soruşturma|hastane|kaldırıl|açıkla|karar|ceza|kazan|yendi|toplam|uyar/u
/** Haberde karşılığı olmayan yankı cümlesi: «Bu açıklama siyasi gündemde dikkat çekti.» Olgu taşımaz, uydurma sayılır. */
const HOLLOW = /(?:gündem|kamuoyu|sosyal medya|vatandaş|izleyici)\p{L}*[^.!?]*(?:dikkat(?:leri)? çek|yankı|ses getir|tartışma yarat|merak uyandır)|(?:büyük|geniş) yankı/u
const ECHO = /dikkat(?:leri)? çek|yankı|ses getir|tartışma yarat|merak uyandır/u
export function dropHollowClosing(script: string, source: string): string {
  if (ECHO.test(source.toLocaleLowerCase('tr-TR'))) return script
  const ss = sentencesOf(script)
  const rest = ss.filter((s, k) => k === 0 || !HOLLOW.test(s.toLocaleLowerCase('tr-TR')))
  return rest.length === ss.length || rest.length < 2 ? script : rest.join(' ')
}

const FILLER = /(?:açıklama|bilgi|ayrıntı)\p{L}* (?:yapılmadı|paylaşılmadı|verilmedi)|merak konusu|gözler .*çevrildi|büyük (?:ilgi|yankı)/u
/** Önceki cümleye yaslanan başlangıç: önündeki cümle çıkarsa anlam boşta kalır. */
const LEANS = /^(?:Bu|Bunun|Buna|Bunu|Bunlar|Burada|Ancak|Fakat|Üstelik|Böylece|Onun|Ona|O)(?!\p{L})/u
/**
 * KARAKTER SINIRI (22 Ara 2026): uzun metin sondan kesilmez. Giriş (ilk cümle) ve son durum (son cümle)
 * kalır; aradan önemi en düşük cümle bütün olarak çıkar, sınıra sığana kadar yinelenir. Yapay zekâ çağrısı yok.
 */
export function shortenToLimit(text: string, max: number, title = ''): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const ss = sentencesOf(t)
  const topic = contentStems(title)
  while (ss.length > 2 && ss.join(' ').length > max) {
    const over = ss.join(' ').length - max
    let pick = 1
    let low = Infinity
    for (let k = 1; k < ss.length - 1; k++) {
      const x = ss[k]!
      const lx = x.toLocaleLowerCase('tr-TR')
      const others = contentStems(ss.filter((_, n) => n !== k).join(' '))
      let score = (1 - repeatedShare(x, others)) * 3
      if (/\d/.test(x)) score += 2
      if (/\s\p{Lu}\p{Ll}+/u.test(x)) score += 1
      if (KEY_FACT.test(lx)) score += 2
      if ([...contentStems(x)].filter((w) => topic.has(w)).length >= 2) score += 1
      if (FILLER.test(lx)) score -= 3
      if (LEANS.test(ss[k + 1]!)) score += 1.5
      if (x.length < over) score += 0.5
      if (score < low) (low = score), (pick = k)
    }
    ss.splice(pick, 1)
  }
  let out = ss.join(' ')
  if (out.length > max) out = ss[0]!
  if (out.length <= max) return out
  // tek cümle bile sığmıyor: sığan son tam yan cümlede kapanır
  const cut = out.slice(0, max - 1)
  const comma = cut.lastIndexOf(', ')
  return `${cut.slice(0, comma > max * 0.4 ? comma : cut.lastIndexOf(' ')).replace(/[\s,]+$/u, '')}.`
}

/** İlk iki cümle birbirinin aynısıysa eksik olanı çıkar; bilgi taşıyan ikinci cümle ve kısa kanca kalır. */
export function dropTwinOpening(script: string): string {
  const ss = sentencesOf(script)
  const [a, b] = ss
  if (!a || !b || ss.length < 4) return script
  // Kuralla konan girişten sonra kalan kanca: aynı sayı, aynı sayılan ve aynı yüklem («40 kişi tahliye edildi»)
  const counted = [...b.toLocaleLowerCase('tr-TR').matchAll(/(?<![\p{L}\d.,])\d+ \p{L}+/gu)].map((m) => m[0])
  const verb = b.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+$/u, '').split(' ').slice(-2).join(' ')
  const lowA = a.toLocaleLowerCase('tr-TR')
  if (b.length <= 85 && counted.length && nums(b).length === counted.length && [...counted, verb].every((x) => lowA.includes(x))) return [a, ...ss.slice(2)].join(' ')
  // «kızı» / «kızının», «okul» / «okula»: kısa sözcükte ek farkı aynı bilgidir
  const share = (x: string, y: string) => {
    const [X, Y] = [[...contentStems(x)], [...contentStems(y)]]
    return X.filter((w) => Y.some((v) => w === v || (!/\d/.test(w + v) && (w.startsWith(v) || v.startsWith(w))))).length / Math.max(1, X.length)
  }
  const inB = share(a, b)
  const inA = share(b, a)
  const has = (x: string, y: string) => nums(x).every((n) => nums(y).includes(n))
  if (inB >= 0.75 && inA >= 0.6 && inB >= inA && has(a, b)) return ss.slice(1).join(' ')
  return inA >= 0.75 && inB >= 0.6 && has(b, a) ? [a, ...ss.slice(2)].join(' ') : script
}

/** Bir cümlenin içerik kökleri (Türkçe eklerden bağımsız: kelimenin ilk 5 harfi, kısa bağlaçlar hariç). */
const STOP = new Set(['için', 'ile', 'olan', 'oldu', 'olarak', 'gibi', 'daha', 'sonra', 'önce', 'kadar', 'göre', 'bir', 'iki', 'üç', 'ise', 'veya', 'yapılan', 'günü', 'saat'])
export function contentStems(text: string): Set<string> {
  const out = new Set<string>()
  for (const w of text.toLocaleLowerCase('tr-TR').replace(/['’][\p{L}]+/gu, '').split(/[^\p{L}\p{N}]+/u)) {
    if (!w || STOP.has(w)) continue
    if (/^\p{N}+$/u.test(w)) out.add(w)
    else if (w.length >= 3) out.add(w.slice(0, 5))
  }
  return out
}
/** Cümledeki bilginin ne kadarı daha önce söylendi (0–1). */
export function repeatedShare(sentence: string, said: Set<string>): number {
  const st = contentStems(sentence)
  if (!st.size) return 1
  let hit = 0
  for (const x of st) if (said.has(x)) hit++
  return hit / st.size
}

/**
 * REELS-13 rule script (no AI): headline, the summary and the opening sentences of
 * the article, whole sentences only, up to the target length. Never invents text.
 * AÇILIŞ (18 Ara 2026): özetin ilk cümlesi başlığı kapsıyorsa başlık yerine o okunur.
 * TEKRAR (13 Ara 2026): haber metni çoğu zaman başlığı ve özeti yeniden anlatır; bilgisinin
 * çoğu (%60+) zaten söylenmiş cümle atlanır — aynı olay 2-3 kez okunmaz.
 */
export function buildNewsScript(headline: string, summary: string, body: string, max = NEWS_SCRIPT_TARGET_MAX): string {
  const h = headline.replace(/\s+/g, ' ').trim().replace(/[.!?…]*$/, '.')
  const sum = sentencesOf(summary)
  // Özetin ilk cümlesi başlığı daha dolu anlatıyorsa (yer, sayı, sonuç) onunla açılır; ikisi art arda okunmaz.
  const lead = sum[0] && /[.!?…]["'”’»)\]]*$/u.test(sum[0]) && sum[0].length > h.length && sum[0].length <= 220 && repeatedShare(h, contentStems(sum[0])) >= 0.8 && contentStems(sum[0]).has([...contentStems(h)][0] ?? '') ? sum[0] : null
  const parts: string[] = [lead ?? h]
  const said = contentStems(parts[0]!)
  for (const raw of [...sum.slice(lead ? 1 : 0), ...sentencesOf(body)]) {
    // noktasız kısa parça ara başlık ya da etikettir; noktasız uzun cümle noktayla kapanır
    const closed = /[.!?…]["'”’»)\]]*$/u.test(raw)
    if (!closed && raw.split(' ').length <= 8) continue
    const sent = closed ? raw : `${raw.replace(/[\s,;:–-]+$/u, '')}.`
    if (sent.length < 25 || /https?:|@|#/.test(sent)) continue
    // rakamlarının hepsi zaten söylenmiş cümle (aynı sonucu yeniden anlatan) daha düşük eşikle atlanır
    const nums = sent.match(/\d+/g) ?? []
    const oldNums = nums.length > 0 && nums.every((n) => said.has(n))
    if (repeatedShare(sent, said) >= (oldNums ? 0.3 : 0.6)) continue
    const next = [...parts, sent].join(' ')
    if (next.length > max) break
    parts.push(sent)
    for (const x of contentStems(sent)) said.add(x)
  }
  return parts.join(' ')
}
