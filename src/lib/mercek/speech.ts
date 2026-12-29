/** Seslendirme hesapları (saf): karakter bütçesi, altyazı, süre dağıtımı. */
import { DEFAULT_CPS } from './config'

/** Ölçülmüş hız: karakter toplamı / saniye toplamı. Ölçüm yoksa başlangıç değeri. */
export type Pace = { chars: number; seconds: number }
export const cpsOf = (p: Pace | null | undefined, rate: number) => (p && p.seconds >= 10 ? p.chars / p.seconds : DEFAULT_CPS * rate)
export function charBudget(seconds: number, cps: number): { min: number; max: number } {
  return { min: Math.round((seconds * cps * 0.92) / 10) * 10, max: Math.round((seconds * cps * 1.04) / 10) * 10 }
}
export const secondsFor = (text: string, cps: number) => Math.round((spoken(text).length / cps) * 10) / 10
export const spoken = (s: string) => s.replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim()

/** Seslendirilen paragraflar; senaryonun bölümleriyle aynı yerden ayrılır. Başlık işareti okunmaz. */
export const paragraphs = (s: string): string[] => s.split(/\n{2,}/).map(spoken).filter(Boolean)

export type Cue = { startMs: number; endMs: number; text: string }
/** Metni ekranda rahat okunan parçalara böler; önce noktalama, sonra sözcük sınırı. */
export function splitCues(text: string, max = 74): string[] {
  const out: string[] = []
  for (const sentence of spoken(text).match(/[^.!?…]+[.!?…]*["”']?\s*/g) ?? []) {
    let rest = sentence.trim()
    while (rest.length > max) {
      const head = rest.slice(0, max + 1)
      const comma = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': '))
      const at = comma > max * 0.45 ? comma + 1 : head.lastIndexOf(' ')
      if (at <= 0) break
      out.push(rest.slice(0, at).trim())
      rest = rest.slice(at).trim()
    }
    if (rest) out.push(rest)
  }
  return out
}
/** Süreyi parçalara uzunluklarına göre dağıtır (cümle sonu duraklaması ağırlığa eklenir). */
export function timeCues(parts: string[], totalMs: number): Cue[] {
  const w = parts.map((p) => p.length + (/[.!?…]["”']?$/.test(p) ? 6 : /[,;:]$/.test(p) ? 3 : 0))
  const sum = w.reduce((a, b) => a + b, 0) || 1
  let t = 0
  return parts.map((text, i) => {
    const startMs = Math.round(t)
    t += (w[i]! / sum) * totalMs
    return { text, startMs, endMs: Math.round(t) }
  })
}
/** Altyazı, paragrafın seste ölçülen başlangıcına bağlanır; kayma bir paragrafın dışına taşmaz. */
export function timeStoryCues(paras: string[], marks: number[], totalMs: number, max = 74): Cue[] {
  return paras.flatMap((p, i) => {
    const from = marks[i]!
    const end = marks[i + 1] === undefined ? totalMs : Math.max(from, marks[i + 1]! - PARA_GAP_MS)
    return timeCues(splitCues(p, max), end - from).map((c) => ({ ...c, startMs: c.startMs + from, endMs: c.endMs + from }))
  })
}
const PARA_GAP_MS = 950
const stamp = (ms: number) => { const p = (n: number, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}` }
export const toSrt = (cues: Cue[]) => cues.map((c, i) => `${i + 1}\n${stamp(c.startMs)} --> ${stamp(c.endMs)}\n${c.text}\n`).join('\n')

/** 16 bit PCM WAV süresi. */
export function wavSeconds(b: Buffer): number {
  const sr = b.readUInt32LE(24)
  const ch = b.readUInt16LE(22)
  return sr && ch ? (b.length - 44) / (sr * ch * 2) : 0
}
