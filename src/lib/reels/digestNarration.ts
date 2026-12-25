/**
 * TOPLU HABER ANLATIMI (25 Ara 2026) — bütün bülten başlıkları ve toplu seçilen haberler (saf).
 * Eskiden her haber için tek cümle (120 karakter) okunuyordu; şimdi her haber sırası söylenerek özetlenir.
 * Toplam süre sınırı yoktur: video, haberlerin anlatımı ne kadar sürerse o kadar olur.
 */
import { sentencesOf } from './director'
import { VOICE_OPTIONS_DEFAULT, type VoiceEditorOptions } from './voiceEditor/options'

/** Haber başına özet: yaklaşık 30-40 saniye. */
export const DIGEST_VOICE: VoiceEditorOptions = { ...VOICE_OPTIONS_DEFAULT, limit: 600 }

export const DIGEST_HINT =
  'TOPLU HABER: bu metin birkaç haberin art arda okunduğu bültenin bir bölümüdür. Yalnız başlığı söyleme; haberi hiç bilmeyen biri için özetle: ' +
  'önce ne olduğu, sonra nerede ve kiminle ilgili olduğu, nasıl geliştiği, en önemli ayrıntı ya da sayı ve en son durum. ' +
  'Olayları anlaşılır bir sırayla, kısa cümlelerle anlat. "İlk haberimiz", "sıradaki haber" gibi sıra sözü yazma; onu sistem ekler. İzleyiciye soru sorma, bültene veda etme.'

const ORDER = ['İlk', 'İkinci', 'Üçüncü', 'Dördüncü', 'Beşinci', 'Altıncı', 'Yedinci']
/** Haberin başında okunan sıra sözü: dinleyen yeni habere geçildiğini anlar. */
export const storyCue = (index: number, count: number): string => `${count > 1 && index === count - 1 ? 'Son' : ORDER[index] ?? 'Sıradaki'} haberimiz.`

export type CaptionPage = { lines: string[]; from: number; to: number }
/** Okunan metnin ekran sayfaları: cümleler bölünür, süre karakter payına göre dağıtılır (saniye, sesin başından). */
export function captionPages(text: string, wrap: (s: string) => string[], seconds: number, maxLines = 4): CaptionPage[] {
  const pages: string[][] = []
  for (const s of sentencesOf(text)) {
    const lines = wrap(s)
    // uzun cümle dengeli bölünür: son sayfada tek sözcük kalmaz
    const size = Math.ceil(lines.length / Math.ceil(lines.length / maxLines))
    for (let i = 0; i < lines.length; i += size) pages.push(lines.slice(i, i + size))
  }
  const weight = (p: string[]) => p.join(' ').length
  const total = pages.reduce((n, p) => n + weight(p), 0) || 1
  let at = 0
  return pages.map((lines) => {
    const from = (at / total) * seconds
    at += weight(lines)
    return { lines, from, to: (at / total) * seconds }
  })
}
