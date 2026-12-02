/**
 * HABER SPİKERİ TONLAMASI (3 Ara 2026) — Google Standard / WaveNet / Neural2 sesleri için SSML.
 *
 * Global haber sunumu kalıbı: giriş cümlesi bir ton yüksek ve canlı (kanca), ardından kısa bir
 * nefes; gövde doğal; son cümle hafifçe inen, kapanış tonunda. «Sakin» kartlarda (vefat, afet,
 * asayiş, siyaset) yükselme yok, yalnız cümle araları biraz daha uzun. Yavaşlatma ile duygu
 * verilmez (eski 0,88 hız yapay duruyordu).
 *
 * Maliyet: aynı ses fiyatı (Standard = WaveNet = 4 $/1 milyon karakter, ayda 4 milyon ücretsiz);
 * SSML etiketleri karakter sayısına girer, haber başına yaklaşık 100-130 karakter (~%15).
 * Chirp 3 HD ve Gemini SSML okumaz: onlara düz metin gider.
 * Saf modül (I/O yok).
 */
import { PRONUNCIATIONS, pronunciationsIn } from './pronunciation'

export type ProsodyMood = 'lively' | 'calm'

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
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?…])\s+(?=[^\s])/u)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * Metni haber tonlamalı SSML'e çevirir. Tek cümlelik ya da çok kısa metinde (≤ 1 cümle) yalnız
 * telaffuz düzeltmesi uygulanır; o da yoksa null (düz metin gönderilir).
 */
export function newsProsodySsml(text: string, mood: ProsodyMood): string | null {
  const parts = sentences(text)
  if (parts.length < 2) {
    if (!pronunciationsIn(text).length) return null
    return `<speak>${withPhonemes(esc(text), text)}</speak>`
  }
  const out: string[] = []
  parts.forEach((raw, i) => {
    const s = withPhonemes(esc(raw), raw)
    const first = i === 0
    const last = i === parts.length - 1
    if (first) {
      out.push(mood === 'lively' ? `<prosody pitch="+1.5st" rate="104%">${s}</prosody><break time="250ms"/>` : `${s}<break time="350ms"/>`)
    } else if (last) {
      out.push(`<prosody pitch="-1st">${s}</prosody>`)
    } else out.push(s)
  })
  return `<speak>${out.join(' ')}</speak>`
}
