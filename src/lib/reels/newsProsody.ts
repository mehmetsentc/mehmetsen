/**
 * HABER SPİKERİ TONLAMASI (3 Ara 2026) — Google Standard / WaveNet / Neural2 sesleri için SSML.
 *
 * Giriş cümlesinden sonra kısa bir nefes; gövde doğal (3 Ara 2026: perde yükseltme/indirme
 * kaldırıldı, yapay duyuluyordu). «Sakin» kartlarda (vefat, afet,
 * asayiş, siyaset) yükselme yok, yalnız cümle araları biraz daha uzun. Yavaşlatma ile duygu
 * verilmez (eski 0,88 hız yapay duruyordu).
 *
 * Maliyet: aynı ses fiyatı (Standard = WaveNet = 4 $/1 milyon karakter, ayda 4 milyon ücretsiz);
 * SSML etiketleri karakter sayısına girer, haber başına yaklaşık 100-130 karakter (~%15).
 * Chirp 3 HD ve Gemini SSML okumaz: onlara düz metin gider.
 * Saf modül (I/O yok).
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'
import { PRONUNCIATIONS, pronunciationsIn } from './pronunciation'

export type ProsodyMood = 'lively' | 'calm'
/** VOICE DIRECTOR durakları (ms): giriş sonrası ve ara cümleler; son cümleden sonra durak yok */
export type SentencePauses = { leadMs: number; midMs: number }
const ms = (n: number) => Math.min(650, Math.max(0, Math.round(n) || 0))

export function supportsSsmlProsody(voice: string): boolean {
  return /^[a-z]{2}-[A-Z]{2}-(Standard|Wavenet|Neural2)-/.test(voice)
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function wordRe(word: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\d])${word}(?=$|[^\\p{L}]|l[ıi]|da|de|ta|te|dan|den|tan|ten|a|e|ın|in|ı|i)`, 'gu')
}

function withPhonemes(escaped: string, raw: string): string {
  let s = escaped
  for (const p of pronunciationsIn(raw)) s = s.replace(wordRe(p.word), `<phoneme alphabet="ipa" ph="${esc(p.ipa)}">${p.word}</phoneme>`)
  return s
}
void PRONUNCIATIONS

/** Cümleler (nokta / ünlem / soru + boşluk; «1.200», «19.30» bölünmez). */
function sentences(text: string): string[] {
  return maskInnerDots(text.replace(/\s+/g, ' ').trim())
    .split(/(?<=[.!?…])\s+(?=[^\s])/u)
    .map((s) => unmaskDots(s).trim())
    .filter(Boolean)
}

/**
 * Metni haber tonlamalı SSML'e çevirir. Tek cümlelik ya da çok kısa metinde (≤ 1 cümle) yalnız
 * telaffuz düzeltmesi uygulanır; o da yoksa null (düz metin gönderilir).
 */
export function newsProsodySsml(text: string, mood: ProsodyMood, pauses?: SentencePauses | null): string | null {
  const parts = sentences(text)
  if (parts.length < 2) {
    if (!pronunciationsIn(text).length) return null
    return `<speak>${withPhonemes(esc(text), text)}</speak>`
  }
  const out: string[] = []
  parts.forEach((raw, i) => {
    const s = withPhonemes(esc(raw), raw)
    const first = i === 0
    // 3 Ara 2026: perde (pitch) oynatma kaldırıldı — WaveNet seste yapay/bozuk duyuluyordu.
    // Yalnız girişten sonra kısa nefes; ses, editörün dinleyip seçtiği gibi doğal okunur.
    if (pauses) out.push(i === parts.length - 1 ? s : `${s}<break time="${ms(first ? pauses.leadMs : pauses.midMs)}ms"/>`)
    else if (first) out.push(`${s}<break time="${mood === 'lively' ? 250 : 350}ms"/>`)
    else out.push(s)
  })
  return `<speak>${out.join(' ')}</speak>`
}

/** Uzun anlatımda durak iletebildiğimiz sesler. Chirp 3 HD de SSML <s> ve <break> okur (resmî belge, 29 Ara 2026). */
export const supportsBreaks = (voice: string): boolean => supportsSsmlProsody(voice) || /^[a-z]{2}-[A-Z]{2}-Chirp3-HD-/.test(voice)

const TURN = /^(?:Ama|Ancak|Fakat|Oysa|Peki|Yani|Üstelik|Buna rağmen|Bir de)(?=[\s,])/u
/** Uzun anlatımda cümle sonu durağı (ms): soru havada kalır, kısa vurucu cümle yerine oturur, dönüşten önce nefes alınır. */
export function storyPauseMs(sentence: string, next: string): number {
  if (/\?["”»’']*$/.test(sentence)) return 700
  const n = [...sentence].length
  // sesin kendisi uzun cümleden sonra yaklaşık 0,7 sn nefes alıyor; <break> onun yerine geçtiği için kısaltmamalı
  if (n > 100) return 720
  if (TURN.test(next)) return 620
  return n < 40 ? 580 : 480
}
/** Tek paragrafın SSML'i: her cümle kendi içinde biter (<s>), ardından durağı gelir. Söz eklenmez, çıkarılmaz. */
export function storySsml(text: string): string {
  const parts = sentences(text)
  return `<speak>${parts.map((raw, i) => `<s>${withPhonemes(esc(raw), raw)}</s>${i + 1 < parts.length ? `<break time="${storyPauseMs(raw, parts[i + 1]!)}ms"/>` : ''}`).join('')}</speak>`
}
