/**
 * SES KLONLAMA — örnek kayıt kalite ölçümü (saf; tarayıcıda WebAudio ile çözülmüş PCM üzerinde çalışır).
 *
 * Ölçülenler: süre, konuşma süresi, sessizlik oranı, patlama (clipping), gürültü tabanı, konuşma düzeyi, SNR.
 * Uzun kayıtta en yoğun ve en temiz ≤30 sn'lik pencere seçilir; GPU sunucusu örneğin yalnız ilk 30 sn'sini kullandığı için
 * seçilen pencere tarayıcıda WAV'a çevrilip yüklenir.
 */

export const VOICE_WINDOW_SEC = 30
/** worker.py: ≤30,5 sn kayıtta okunan metin «prompt_text» olarak kullanılır */
export const VOICE_TEXT_MAX_SEC = 30.5
const FRAME_SEC = 0.02

export type VoiceIssueCode = 'INSUFFICIENT_AUDIO' | 'LOW_SPEECH' | 'NOISY' | 'CLIPPING' | 'QUIET' | 'SILENT_GAPS'

export interface VoiceIssue {
  code: VoiceIssueCode
  level: 'hata' | 'uyari'
  text: string
}

export interface VoiceQuality {
  durationSec: number
  speechSec: number
  /** 0–1 */
  silenceRatio: number
  /** 0–1: |örnek| ≥ 0,99 olan örneklerin oranı */
  clipRatio: number
  noiseDb: number
  speechDb: number
  snrDb: number
  score: 'iyi' | 'orta' | 'zayif'
  issues: VoiceIssue[]
  /** Kullanılacak bölüm (kayıt ≤30 sn ise tamamı) */
  best: { startSec: number; endSec: number }
}

const r1 = (n: number) => Math.round(n * 10) / 10

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return -100
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))
  return sorted[i]
}

/** Kanalları ortalayarak tek kanala indirger. */
export function mixToMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0]
  const n = Math.min(...channels.map((c) => c.length))
  const out = new Float32Array(n)
  for (const c of channels) for (let i = 0; i < n; i++) out[i] += c[i] / channels.length
  return out
}

/** Birden çok kaydı aralarına kısa sessizlik koyarak birleştirir (hepsi aynı örnekleme hızında olmalı). */
export function concatWithGaps(parts: Float32Array[], sampleRate: number, gapSec = 0.4): Float32Array {
  const gap = Math.round(gapSec * sampleRate)
  const total = parts.reduce((s, p) => s + p.length, 0) + gap * Math.max(0, parts.length - 1)
  const out = new Float32Array(total)
  let o = 0
  parts.forEach((p, i) => {
    out.set(p, o)
    o += p.length + (i < parts.length - 1 ? gap : 0)
  })
  return out
}

/**
 * @param noiseFloorDb Bilinen gürültü tabanı (kesilen bölüm ölçülürken tüm kayıttan gelir; sürekli konuşmada
 *   bölümün kendi sessiz anı olmayabilir).
 */
export function analyzeVoice(samples: Float32Array, sampleRate: number, windowSec = VOICE_WINDOW_SEC, noiseFloorDb?: number): VoiceQuality {
  const frame = Math.max(1, Math.round(sampleRate * FRAME_SEC))
  const nFrames = Math.floor(samples.length / frame)
  const db: number[] = new Array(nFrames)
  const clipF: number[] = new Array(nFrames)
  let clipped = 0
  for (let f = 0; f < nFrames; f++) {
    let sum = 0
    let c = 0
    for (let i = f * frame, e = i + frame; i < e; i++) {
      const v = samples[i]
      sum += v * v
      if (v >= 0.99 || v <= -0.99) c++
    }
    db[f] = 10 * Math.log10(sum / frame + 1e-12)
    clipF[f] = c
    clipped += c
  }
  const durationSec = samples.length / sampleRate
  const sorted = [...db].sort((a, b) => a - b)
  const noiseDb = noiseFloorDb ?? Math.max(-90, percentile(sorted, 0.05))
  // konuşma eşiği: gürültü tabanının 10 dB üstü (çok sessiz kayıtta en az -55 dBFS)
  const thr = Math.max(noiseDb + 10, -55)
  const speech = db.map((d) => d > thr)
  const speechFrames = speech.filter(Boolean).length
  const speechSorted = db.filter((_, i) => speech[i]).sort((a, b) => a - b)
  const speechDb = speechSorted.length ? percentile(speechSorted, 0.5) : -90
  const speechSec = speechFrames * FRAME_SEC
  const silenceRatio = nFrames ? 1 - speechFrames / nFrames : 1
  const clipRatio = samples.length ? clipped / samples.length : 0
  const snrDb = speechSorted.length ? speechDb - noiseDb : 0

  // en iyi pencere: konuşma kareleri − patlayan kare cezası; 0,5 sn adımlarla
  const win = Math.min(nFrames, Math.round(windowSec / FRAME_SEC))
  let bestStart = 0
  if (win < nFrames) {
    const pre = new Float64Array(nFrames + 1)
    for (let f = 0; f < nFrames; f++) pre[f + 1] = pre[f] + (speech[f] ? 1 : 0) - (clipF[f] > 2 ? 4 : 0)
    const step = Math.max(1, Math.round(0.5 / FRAME_SEC))
    let best = -Infinity
    for (let s = 0; s + win <= nFrames; s += step) {
      const v = pre[s + win] - pre[s]
      if (v > best) {
        best = v
        bestStart = s
      }
    }
    // kelime ortasından başlamasın: geriye doğru en yakın sessiz kareye (en çok 0,6 sn)
    for (let k = 0; k <= 30 && bestStart - k >= 0; k++) {
      if (!speech[bestStart - k]) {
        bestStart -= k
        break
      }
    }
  }
  const best = { startSec: r1(bestStart * FRAME_SEC), endSec: r1(Math.min(durationSec, (bestStart + win) * FRAME_SEC)) }
  if (win >= nFrames) best.endSec = r1(durationSec)

  const issues: VoiceIssue[] = []
  if (speechSec < 5) issues.push({ code: 'INSUFFICIENT_AUDIO', level: 'hata', text: `Kayıtta yalnız ${fmtNum(r1(speechSec))} sn konuşma var — en az 10 sn net konuşma gerekli.` })
  else if (speechSec < 10) issues.push({ code: 'LOW_SPEECH', level: 'uyari', text: `Konuşma süresi kısa (${fmtNum(r1(speechSec))} sn). 15–30 sn konuşma benzerliği artırır.` })
  if (speechSorted.length && snrDb < 12) issues.push({ code: 'NOISY', level: snrDb < 6 ? 'hata' : 'uyari', text: `Arka plan gürültülü (SNR ${Math.round(snrDb)} dB). Sessiz bir odada, müziksiz kaydedin.` })
  if (clipRatio > 0.001) issues.push({ code: 'CLIPPING', level: 'uyari', text: 'Ses yer yer patlıyor (clipping). Mikrofondan biraz uzaklaşın ya da kazancı düşürün.' })
  if (speechSorted.length && speechDb < -38) issues.push({ code: 'QUIET', level: 'uyari', text: 'Ses çok kısık. Mikrofona yaklaşın.' })
  if (durationSec >= 8 && silenceRatio > 0.6) issues.push({ code: 'SILENT_GAPS', level: 'uyari', text: `Kaydın %${Math.round(silenceRatio * 100)}'i sessizlik.` })

  const errors = issues.filter((i) => i.level === 'hata').length
  const score: VoiceQuality['score'] = errors ? 'zayif' : issues.length >= 2 ? 'orta' : issues.length === 1 && issues[0].code !== 'SILENT_GAPS' ? 'orta' : 'iyi'
  return {
    durationSec: r1(durationSec),
    speechSec: r1(speechSec),
    silenceRatio: Math.round(silenceRatio * 100) / 100,
    clipRatio: Math.round(clipRatio * 10000) / 10000,
    noiseDb: Math.round(noiseDb),
    speechDb: Math.round(speechDb),
    snrDb: Math.round(snrDb),
    score,
    issues,
    best,
  }
}

/** Tek kanal 16-bit PCM WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const n = samples.length
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => Array.from(s).forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + n * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Uint8Array(buf)
}

/** Seçilen pencere; uçlarda 20 ms yumuşak geçiş (tık sesi olmasın). */
export function sliceWindow(samples: Float32Array, sampleRate: number, startSec: number, endSec: number): Float32Array {
  const a = Math.max(0, Math.round(startSec * sampleRate))
  const b = Math.min(samples.length, Math.round(endSec * sampleRate))
  const out = samples.slice(a, b)
  const fade = Math.min(Math.round(sampleRate * 0.02), Math.floor(out.length / 2))
  for (let i = 0; i < fade; i++) {
    const g = i / fade
    out[i] *= g
    out[out.length - 1 - i] *= g
  }
  return out
}

/** Firestore'a yazılan özet (liste kartında gösterilir). */
export interface VoiceQualitySummary {
  durationSec: number
  speechSec: number
  snrDb: number
  score: VoiceQuality['score']
  /** Uzun kayıttan seçilen bölüm (özgün süre içinde) */
  trimmed: { startSec: number; endSec: number; ofSec: number } | null
  files: number
}

const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 10) / 10)) : null)

export function parseQualitySummary(raw: unknown): VoiceQualitySummary | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const durationSec = num(o.durationSec, 0, 36000)
  const speechSec = num(o.speechSec, 0, 36000)
  const snrDb = num(o.snrDb, -100, 120)
  const score = o.score === 'iyi' || o.score === 'orta' || o.score === 'zayif' ? o.score : null
  if (durationSec == null || speechSec == null || snrDb == null || !score) return null
  let trimmed: VoiceQualitySummary['trimmed'] = null
  if (o.trimmed && typeof o.trimmed === 'object') {
    const t = o.trimmed as Record<string, unknown>
    const s = num(t.startSec, 0, 36000)
    const e = num(t.endSec, 0, 36000)
    const of = num(t.ofSec, 0, 36000)
    if (s != null && e != null && of != null && e > s) trimmed = { startSec: s, endSec: e, ofSec: of }
  }
  const files = typeof o.files === 'number' && o.files >= 1 && o.files <= 10 ? Math.round(o.files) : 1
  return { durationSec, speechSec, snrDb: Math.round(snrDb), score, trimmed, files }
}

export function fmtSec(s: number): string {
  const m = Math.floor(s / 60)
  const r = Math.round(s - m * 60)
  return m ? `${m}:${String(r).padStart(2, '0')}` : `${r} sn`
}

/** 13.8 → «13,8» */
export const fmtNum = (n: number): string => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 })
