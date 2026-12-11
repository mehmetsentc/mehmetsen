/**
 * KARAOKE-1 (Aralık 2026) — seslendirmeden kelime zamanları (GPU'suz, ücretsiz, saf hesap).
 *
 * Eski yol altyazı kelimelerini harf sayısına göre konuşma süresine eşit yayıyordu: baştaki sessizlik,
 * cümle arası duraklar ve rakamların uzun okunuşu altyazıyı sesten 0,5–1 sn kaydırıyordu.
 *
 * Bu modül seslendirme WAV'ının enerji zarfından konuşmanın başını/sonunu ve duraklarını bulur,
 * durakları metindeki kelime sınırlarına (öncelik noktalama) dinamik programlamayla eşler, aradaki
 * kelimeleri Türkçe okunuşlarının hece ağırlığıyla yerleştirir. Hangi TTS motoru olursa olsun çalışır
 * (Google, Gemini, GPU klon sesi); dış servis, model, ücret yok.
 */
import { readWav, type Pcm } from './audio'
import { toSpokenTurkish } from './ttsNormalize'

export type AlignedWord = { word: string; start: number; end: number }
/** Altyazı kelimeden bir tık önce yanar (göz sesten önce okur); ölçülen başlangıçtan çıkarılır. */
export const CAPTION_LEAD = 0.06
export type Pause = { start: number; end: number }
export type SpeechShape = { start: number; end: number; pauses: Pause[] }

const HOP = 0.01
const WIN = 0.025
/** bundan kısa sessizlik durak sayılmaz (p/t/k kapanması ~50–100 ms) */
const MIN_PAUSE = 0.11

/** 10 ms adımlı RMS zarfı (dB). */
export function envelopeDb(pcm: Pcm): Float32Array {
  const hop = Math.max(1, Math.round(pcm.sampleRate * HOP))
  const win = Math.max(hop, Math.round(pcm.sampleRate * WIN))
  const n = Math.max(0, Math.floor((pcm.data.length - win) / hop) + 1)
  const out = new Float32Array(n)
  for (let f = 0; f < n; f++) {
    let s = 0
    const o = f * hop
    for (let i = 0; i < win; i++) {
      const v = pcm.data[o + i]!
      s += v * v
    }
    out[f] = 10 * Math.log10(s / win + 1e-12)
  }
  return out
}

function percentile(a: Float32Array, p: number): number {
  const s = Float32Array.from(a).sort()
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))]!
}

/** Konuşmanın başı, sonu ve içindeki duraklar (saniye). */
export function speechShape(pcm: Pcm): SpeechShape {
  const env = envelopeDb(pcm)
  const total = pcm.data.length / pcm.sampleRate
  if (env.length < 5) return { start: 0, end: total, pauses: [] }
  const floor = Math.max(-90, percentile(env, 0.05))
  const peak = percentile(env, 0.95)
  if (peak - floor < 10) return { start: 0, end: total, pauses: [] }
  // TTS çıktısı temiz: sessizlik zemine yakın, konuşma tepeye yakın
  const thr = Math.max(floor + 8, peak - 30)
  // ses parçaları (aralarında ≥ MIN_PAUSE sessizlik)
  type Run = { a: number; b: number }
  const runs: Run[] = []
  let cur: Run | null = null
  let gap = 0
  const minGap = Math.round(MIN_PAUSE / HOP)
  for (let f = 0; f < env.length; f++) {
    if (env[f]! > thr) {
      if (cur && gap < minGap) cur.b = f
      else {
        cur = { a: f, b: f }
        runs.push(cur)
      }
      gap = 0
    } else gap++
  }
  // nefes, tıslama, yankı kuyruğu: güçlü ses içermeyen parça konuşma sayılmaz
  const strong = (r: Run) => percentile(env.subarray(r.a, r.b + 1), 0.8) >= peak - 16
  const speech = runs.filter(strong)
  if (!speech.length) return { start: 0, end: total, pauses: [] }
  const t = (f: number) => f * HOP + WIN / 2
  const start = Math.max(0, t(speech[0]!.a) - 0.03)
  const end = Math.min(total, t(speech[speech.length - 1]!.b) + 0.03)
  const pauses: Pause[] = []
  for (let i = 1; i < speech.length; i++) pauses.push({ start: t(speech[i - 1]!.b), end: t(speech[i]!.a) })
  return { start, end, pauses }
}

const VOWELS = /[aeıioöuüâîû]/giu
const CONSONANTS = /[bcçdfgğhjklmnprsştvyzqwx]/giu

/** Kelimenin okunuş ağırlığı: Türkçe okunuşunun hece (ünlü) sayısı + ünsüz payı. */
export function spokenWeight(word: string): number {
  const say = toSpokenTurkish(word).toLocaleLowerCase('tr-TR')
  const v = say.match(VOWELS)?.length ?? 0
  const c = say.match(CONSONANTS)?.length ?? 0
  return Math.max(0.6, v + 0.18 * c)
}

/** Kelimeden sonraki sınırın noktalama gücü: cümle sonu 3, virgül vb. 2, yok 0. */
function boundaryStrength(word: string): number {
  if (/[.!?…]["'”’»)]*$/u.test(word)) return 3
  if (/[,;:—–]["'”’»)]*$/u.test(word)) return 2
  return 0
}

/**
 * Kelimeleri konuşma şekline yerleştirir. Saf — test edilebilir.
 * Dönüş: her kelime için WAV başına göre saniye.
 */
export function alignToShape(words: string[], shape: SpeechShape): AlignedWord[] {
  const n = words.length
  if (!n) return []
  const w = words.map(spokenWeight)
  const W = w.reduce((a, b) => a + b, 0)
  const cum: number[] = [] // cum[b] = 0..b kelimelerinin ağırlığı (b. kelimeden sonraki sınır)
  w.reduce((a, x, i) => ((cum[i] = a + x), a + x), 0)
  const P = shape.pauses
  const speechTotal = shape.end - shape.start - P.reduce((a, p) => a + (p.end - p.start), 0)
  const S = Math.max(0.1, speechTotal)
  // durak öncesi saf konuşma süresi (konuşma-zamanı ekseni)
  const before: number[] = []
  let acc = 0
  let prevEnd = shape.start
  for (const p of P) {
    acc += Math.max(0, p.start - prevEnd)
    before.push(acc)
    prevEnd = p.end
  }
  const B = n - 1 // kelime sınırları 0..n-2
  const assignCost = (pi: number, b: number) => {
    const p = P[pi]!
    const len = p.end - p.start
    const drift = Math.abs(before[pi]! - (S * cum[b]!) / W)
    const st = boundaryStrength(words[b]!)
    const punct = st === 3 ? -0.35 : st === 2 ? -0.18 : 0.12 + 0.6 * Math.max(0, len - 0.2)
    return drift + punct
  }
  const skipCost = (pi: number) => {
    const len = P[pi]!.end - P[pi]!.start
    return 0.05 + 2.2 * Math.max(0, len - 0.12) + (len > 0.4 ? 1.5 : 0)
  }
  // dp[i][j]: ilk i durak işlendi, son çapa sınırı j-1 (j=0: henüz yok). back: -1 atla, ≥0 önceki j
  const INF = 1e9
  const m = P.length
  const dp: Float64Array[] = Array.from({ length: m + 1 }, () => new Float64Array(B + 1).fill(INF))
  const back: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(B + 1).fill(-1))
  dp[0]![0] = 0
  for (let i = 1; i <= m; i++) {
    const sk = skipCost(i - 1)
    for (let j = 0; j <= B; j++) {
      const s = dp[i - 1]![j]! + sk
      if (s < dp[i]![j]!) {
        dp[i]![j] = s
        back[i]![j] = -1
      }
    }
    let best = INF
    let bestJ = 0
    for (let b = 0; b < B; b++) {
      if (dp[i - 1]![b]! < best) {
        best = dp[i - 1]![b]!
        bestJ = b
      }
      if (best >= INF) continue
      const c = best + assignCost(i - 1, b)
      if (c < dp[i]![b + 1]!) {
        dp[i]![b + 1] = c
        back[i]![b + 1] = bestJ
      }
    }
  }
  let j = 0
  for (let k = 1; k <= B; k++) if (dp[m]![k]! < dp[m]![j]!) j = k
  const anchor: Array<{ b: number; p: Pause }> = []
  for (let i = m; i >= 1; i--) {
    const f = back[i]![j]!
    if (f === -1) continue
    anchor.push({ b: j - 1, p: P[i - 1]! })
    j = f
  }
  anchor.reverse()
  const skipped = P.filter((p) => !anchor.some((a) => a.p === p))
  // bloklar: çapa duraklar arası kelimeler hece ağırlığıyla
  const out: AlignedWord[] = new Array(n)
  let k0 = 0
  let t0 = shape.start
  const blocks = [...anchor.map((a) => ({ last: a.b, end: a.p.start, next: a.p.end })), { last: n - 1, end: shape.end, next: shape.end }]
  // blok başına süre/ağırlık; olağan hız = ağırlıklı ortanca. Olağandan çok uzun blok (TTS'in sondaki
  // nefes/yankı/fazladan sesi) kelimeleri yaymasın: kelimeler olağan hızla yerleşir, artan süre kuyrukta kalır.
  const spans: Array<{ rate: number; wt: number }> = []
  {
    let a0 = 0
    let s0 = shape.start
    for (const blk of blocks) {
      const wt = w.slice(a0, blk.last + 1).reduce((a, b) => a + b, 0)
      if (wt > 0) spans.push({ rate: Math.max(0.01, blk.end - s0) / wt, wt })
      a0 = blk.last + 1
      s0 = blk.next
    }
  }
  const sorted = [...spans].sort((x, y) => x.rate - y.rate)
  let half = sorted.reduce((a, x) => a + x.wt, 0) / 2
  let rate = sorted[0]?.rate ?? 0.2
  for (const x of sorted) {
    rate = x.rate
    if ((half -= x.wt) <= 0) break
  }
  for (const blk of blocks) {
    const ws = w.slice(k0, blk.last + 1)
    const tot = ws.reduce((a, b) => a + b, 0) || 1
    const span = Math.max(0.05, Math.min(blk.end - t0, tot * rate * 1.45))
    let a = 0
    for (let k = k0; k <= blk.last; k++) {
      let st = t0 + (span * a) / tot
      // atlanan kısa durak yakınsa kelime başı ona oturur
      for (const p of skipped) if (k > k0 && Math.abs(p.end - st) < 0.12) st = p.end
      out[k] = { word: words[k]!, start: st, end: 0 }
      a += w[k]!
    }
    for (let k = k0; k <= blk.last; k++) out[k]!.end = k < blk.last ? out[k + 1]!.start : Math.min(blk.end, t0 + span)
    k0 = blk.last + 1
    t0 = blk.next
  }
  return out
}

/** WAV (PCM16) + gösterilecek kelimeler → kelime zamanları; ses okunamazsa null. */
export function alignWordsToWav(words: string[], wav: Buffer): AlignedWord[] | null {
  try {
    const pcm = readWav(wav)
    if (pcm.data.length < pcm.sampleRate * 0.2) return null
    return alignToShape(words, speechShape(pcm))
  } catch {
    return null
  }
}
