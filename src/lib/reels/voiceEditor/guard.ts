/**
 * SESLENDİRME KORUMA KATMANI (kullanıcının «TTS & Reels Metin Modülü» talimatı, 1 Oca 2027, adım 3).
 * Yapay zekânın metni sese gitmeden önce buradan geçer. Yapay zekâ çağrısı yapmaz; saf modül.
 *
 * Sayı ve kısaltmanın okunuşu burada DEĞİŞTİRİLMEZ (kullanıcı kararı, 1 Oca 2027: seste yazıyla, ekranda rakam).
 * Metin altyazıda da göründüğü ve uydurma sayı denetimi rakama baktığı için okunuşu sesten hemen önce
 * `toSpokenTurkish` çevirir ve rakam kalmadığını orada garanti eder.
 */
import { toSpokenTurkish } from '../ttsNormalize'

/** Parantez içindeki sahne / tonlama yönergesi; «(28)», «(AFAD)» gibi haber bilgisi değildir. */
const DIRECTION = String.raw`(?:fon |arka plan )?(?:müzi[kğ]|vurgu|efekt|ses (?:efekt|ton|yüksel|alçal)|duraks|sessizlik|nefes|alkış|jenerik|fısıltı|gülümse|heyecanl|hüzünl|enerjik|ciddi ton|yavaşça|es ver|es(?=\s*[)\]])|sahne|görüntü|geçiş|music|pause|sfx)`
const PAREN_DIRECTION = new RegExp(String.raw`\((?:\s*${DIRECTION}[^)]{0,60})\)`, 'giu')
/** «(742 karakter)», «Karakter sayısı: 742»; «Mesaj sınırı 280 karakter.» haber cümlesidir, kalır */
const COUNTER = /\s*(?:\(\s*(?:toplam\s+)?\d+\s*(?:\/\s*\d+\s*)?karakter\s*\)|\(?\s*karakter(?:\s+sayısı)?\s*:\s*\d+(?:\s*\/\s*\d+)?\s*\)?)\.?\s*$/iu
const LABEL = /^\s*(?:#+\s*)?(?:\*\*)?\s*(?:seslendirme(?: metni)?|reels metni|haber metni|metin|başlık|spiker|sunucu)\s*:\s*(?:\*\*)?\s*/iu

/** Başlık etiketi, sayaç, Markdown, emoji, etiket (#) ve yönerge çıkar; haberin bilgisine dokunulmaz. */
export function sanitizeVoiceScript(text: string): string {
  return text
    .replace(LABEL, '')
    .replace(COUNTER, '')
    .replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/gu, '$1')
    .replace(/\[[^\]]{0,80}\]/gu, ' ')
    .replace(PAREN_DIRECTION, ' ')
    .replace(/(?<![\p{L}\d])#[\p{L}_][\p{L}\d_]*/gu, ' ')
    .replace(/[*#`]+|__/gu, '')
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ' ')
    .replace(/\s+/gu, ' ')
    .replace(/\s+([,.!?…])/gu, '$1')
    .trim()
}

export const CALL = 'Yorumlarda buluşalım!'
/** İzleyiciyi etkileşime çağıran cümle: ölüm haberinde hiç okunmaz, öbür haberde yalnız sonda ve kodla eklenir. */
const CALL_SENTENCE = /(?<=^|[.!?…]\s)[^.!?…]*(?:yorumlarda (?:buluş|görüş)|yorumlar(?:da|a) (?:yaz|belirt|paylaş|bekl)|(?:bizi|sayfamızı|hesabımızı|kanalımızı|için)\s+takip (?:et|edin)|beğenmeyi|abone ol)[^.!?…]*[.!?…]+\s*/giu
export const withoutCall = (text: string): string => text.replace(CALL_SENTENCE, '').trim()

/** TON GÜVENLİĞİ: vefat, ölümlü kaza ve cenaze haberinde ünlem noktaya döner, etkileşim çağrısı çıkar. */
export const toneSafe = (text: string, fatal: boolean): string => (fatal ? withoutCall(text).replace(/!+/g, '.') : text)

/** İzleyiciye soruyla biten metni çağrıyla kapatır; sınıra sığmıyorsa ya da soru yoksa metin aynı kalır. */
export function closeWithCall(text: string, limit: number): string {
  const next = `${text} ${CALL}`
  return /\?["'”’»]?$/u.test(text) && !overLimit(next, limit) ? next : text
}

/** Sesin okuyacağı uzunluk: «1.325» ekranda 5, seste 24 karakterdir. */
export const spokenLength = (text: string): number => Math.max(text.length, toSpokenTurkish(text).length)
export const overLimit = (text: string, limit: number): boolean => text.length > limit || spokenLength(text) > limit

/** Sınırı aşan metin için yazara giden istek (860 → 800, öbür sınırlarda aynı oran). */
export const retryForLimit = (limit: number): string =>
  `Metin ${limit} karakteri aştı, hiçbir kuralı bozmadan ve anlamı koruyarak ${limit === 860 ? 800 : Math.round(limit * 0.93)} karakterin altına indir`
