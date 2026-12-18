/**
 * REELS-1 — pure timing / text helpers for the news reel (no I/O).
 * Length follows the voice-over: intro sting → voice → short tail → end card.
 */

import { acronym, isSpelledLetters, spacedSpelling } from './ttsNormalize'

export const REEL_W = 1080
export const REEL_H = 1920
export const REEL_FPS = 30
/** Brand sting plays before the voice starts. */
export const INTRO_S = 1.05
/**
 * AÇILIŞ (18 Ara 2026 kullanıcı kararı): «video açılır açılmaz konuşmaya başlıyor». Spiker konuşmadan önce
 * başlık ekranda, müzik çalarken kısa bir giriş olur; ses bu süreden sonra başlar.
 */
export const VOICE_LEAD_IN_S = 1.5
/** Breath after the voice before the end card. */
export const TAIL_S = 0.45
export const END_CARD_S = 2.1
/** Typewriter speed for the headline (chars per second), as on the site. */
export const TYPE_CPS = 24
export const VOICE_MAX_CHARS = 220

export type ReelTimeline = {
  total: number
  frames: number
  voiceStart: number
  typeStart: number
  typeEnd: number
  summaryStart: number
  endStart: number
}

export function buildTimeline(voiceSeconds: number, headlineChars: number, introS = INTRO_S, endS = END_CARD_S): ReelTimeline {
  const voice = Math.max(0, Number.isFinite(voiceSeconds) ? voiceSeconds : 0)
  const typeStart = Math.max(0.35, introS)
  const typeEnd = typeStart + Math.max(0, headlineChars) / TYPE_CPS
  const total = Math.max(introS, 0.35) + voice + TAIL_S + endS
  return {
    total,
    frames: Math.ceil(total * REEL_FPS),
    voiceStart: Math.max(introS, 0.35),
    typeStart,
    typeEnd,
    summaryStart: typeEnd + 0.15,
    endStart: total - endS,
  }
}

export function ease(x: number): number {
  const t = Math.max(0, Math.min(1, x))
  return 1 - (1 - t) ** 3
}

/**
 * All-caps words: names with vowels read as a word («GESTAŞ» → «Gestaş»), consonant-only
 * acronyms spelled the newsreader way («CHP» → «Ce He Pe»). REELS-10: see ttsNormalize.
 */
export function speakable(text: string): string {
  return text.replace(/(?<!\p{L})([A-ZÇĞİÖŞÜ]{3,})(?!\p{L})/gu, (w) => acronym(w))
}

/**
 * EKRAN YAZISI (Aralık 2026): seslendirme metnindeki okunuşlar («Ce He Pe», «Add») altyazıda
 * haberdeki asıl yazımıyla («CHP», «ADD») gösterilir. Yalnız kaynak metinde geçen kısaltmalar geri çevrilir.
 * Yeni seslendirme metinleri kısaltmayı zaten yazıldığı gibi saklar (okunuş yalnız sentezde,
 * `toSpokenTurkish`); bu adım eski / stüdyoda elle yazılmış metinler içindir. Büyük-küçük harf
 * ve ek («Ce He Pe'nin», «ce he penin») fark etmez.
 */
export function screenCaptions(spoken: string, sources: Array<string | null | undefined>): string {
  const words = new Set<string>()
  for (const src of sources) for (const m of (src ?? '').matchAll(/(?<!\p{L})([A-ZÇĞİÖŞÜ]{2,})(?!\p{L})/gu)) words.add(m[1]!)
  let out = spoken
  for (const w of [...words].sort((a, b) => b.length - a.length)) {
    const say = acronym(w)
    if (say === w) continue
    // bitişik harf okunuşu («Cehepe», «Cehepenin»): büyük-küçük harf ve ek fark etmez
    if (!say.includes(' ') && isSpelledLetters(say)) {
      const re = new RegExp(`(?<!\\p{L})${say}(\\p{Ll}*)(?!\\p{L})`, 'giu')
      out = out.replace(re, (_m, suf?: string) => (suf ? `${w}'${suf}` : w))
    }
    // eski ayrık okunuş («Ce He Pe») da çevrilir; «Afad» gibi sözcük okunuşu olduğu gibi
    const spaced = say.includes(' ') || !isSpelledLetters(say) ? say : spacedSpelling(w)
    const parts = spaced.split(' ').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    if (parts.length > 1) {
      // harf adları (büyük-küçük harf fark etmez); son harfe yapışmış ek: «Ce He Penin» → «CHP'nin»
      const re = new RegExp(`(?<!\\p{L})${parts.join('[\\s-]+')}(?:'?(\\p{Ll}+))?(?!\\p{L})`, 'giu')
      out = out.replace(re, (_m, suf?: string) => (suf ? `${w}'${suf}` : w))
    } else {
      // «Add» gibi sözcük okunuşu: yalnız birebir yazım (sıradan «add» sözcüğüne dokunma)
      out = out.replace(new RegExp(`(?<!\\p{L})${parts[0]}(?!\\p{L})`, 'gu'), w)
    }
  }
  return out
}

function firstSentence(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim()
  const m = t.match(/^(.{20,}?[.!?])(\s|$)/)
  return (m ? m[1] : t).trim()
}

/** Voice-over: headline + one short summary sentence; never invents text. */
export function buildVoiceText(headline: string, summary: string, maxChars = VOICE_MAX_CHARS): string {
  const h = headline.replace(/\s+/g, ' ').trim().replace(/[.!?]*$/, '.')
  let s = firstSentence(summary || '')
  if (s && !/[.!?]$/.test(s)) s += '.'
  let out = s && !s.toLocaleLowerCase('tr-TR').startsWith(h.slice(0, 30).toLocaleLowerCase('tr-TR')) ? `${h} ${s}` : h
  if (out.length > maxChars) {
    const cut = out.slice(0, maxChars)
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(', '))
    out = end > h.length ? cut.slice(0, end + 1) : h
  }
  // kısaltma yazıldığı gibi kalır (CHP); okunuş yalnız sentezde (toSpokenTurkish)
  return out
}

/** Click timestamps for typed (non-space) characters. */
export function clickTimes(typedText: string, typeStart: number, cps = TYPE_CPS): number[] {
  const out: number[] = []
  for (let i = 0; i < typedText.length; i++) {
    if (typedText[i]!.trim()) out.push(typeStart + i / cps)
  }
  return out
}

/** Greedy word wrap with a measuring function (canvas measureText). */
export function wrapLines(measure: (s: string) => number, text: string, width: number, maxLines = Infinity): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (measure(t) <= width || !cur) cur = t
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    kept[maxLines - 1] = kept[maxLines - 1]!.replace(/[\s,;:]*\S*$/, '') + '…'
    return kept
  }
  return lines
}
