import { describe, expect, it } from 'vitest'
import { analyzeVoice, concatWithGaps, encodeWav, parseQualitySummary, sliceWindow } from './voiceQuality'

const SR = 8000

/** «konuşma»: 220 Hz ton, genlik a; «sessizlik»: düşük gürültü */
function signal(parts: { sec: number; amp: number; noise?: number }[], seed = 1): Float32Array {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
  const total = parts.reduce((t, p) => t + Math.round(p.sec * SR), 0)
  const out = new Float32Array(total)
  let o = 0
  for (const p of parts) {
    const n = Math.round(p.sec * SR)
    for (let i = 0; i < n; i++) out[o + i] = p.amp * Math.sin((2 * Math.PI * 220 * i) / SR) + (p.noise ?? 0.001) * rnd()
    o += n
  }
  return out
}

describe('ses klonlama — kalite ölçümü', () => {
  it('temiz, yeterli kayıt iyi sayılır ve tamamı kullanılır', () => {
    const q = analyzeVoice(signal([{ sec: 1, amp: 0 }, { sec: 18, amp: 0.3 }, { sec: 1, amp: 0 }]), SR)
    expect(q.durationSec).toBe(20)
    expect(q.speechSec).toBeGreaterThan(17)
    expect(q.snrDb).toBeGreaterThan(30)
    expect(q.score).toBe('iyi')
    expect(q.best).toEqual({ startSec: 0, endSec: 20 })
  })

  it('çok kısa konuşma hata verir', () => {
    const q = analyzeVoice(signal([{ sec: 3, amp: 0.3 }, { sec: 5, amp: 0 }]), SR)
    expect(q.issues.find((i) => i.code === 'INSUFFICIENT_AUDIO')?.level).toBe('hata')
    expect(q.score).toBe('zayif')
  })

  it('gürültülü ve patlayan kayıt uyarı alır', () => {
    const q = analyzeVoice(signal([{ sec: 15, amp: 1.2, noise: 0.5 }, { sec: 3, amp: 0, noise: 0.5 }]), SR)
    const codes = q.issues.map((i) => i.code)
    expect(codes).toContain('CLIPPING')
    expect(codes).toContain('NOISY')
    expect(q.score).not.toBe('iyi')
  })

  it('uzun kayıtta en yoğun konuşma bölümünü seçer', () => {
    // 0–40 sn çoğunlukla sessiz, 40–75 sn sürekli konuşma
    const parts = [{ sec: 40, amp: 0 }, { sec: 35, amp: 0.3 }, { sec: 5, amp: 0 }]
    const q = analyzeVoice(signal(parts), SR)
    expect(q.durationSec).toBe(80)
    expect(q.best.endSec - q.best.startSec).toBeCloseTo(30, 0)
    expect(q.best.startSec).toBeGreaterThanOrEqual(39)
    expect(q.best.endSec).toBeLessThanOrEqual(76)
  })

  it('WAV başlığı ve uzunluğu doğru', () => {
    const w = encodeWav(new Float32Array(SR), SR)
    const s = (a: number, n: number) => String.fromCharCode(...Array.from(w.subarray(a, a + n)))
    expect(s(0, 4)).toBe('RIFF')
    expect(s(8, 4)).toBe('WAVE')
    expect(w.length).toBe(44 + SR * 2)
    expect(new DataView(w.buffer).getUint32(24, true)).toBe(SR)
  })

  it('kırpma ve birleştirme', () => {
    const a = signal([{ sec: 2, amp: 0.3 }])
    const cut = sliceWindow(a, SR, 0.5, 1.5)
    expect(cut.length).toBe(SR)
    expect(Math.abs(cut[0])).toBeLessThan(0.01)
    const joined = concatWithGaps([a, a], SR, 0.5)
    expect(joined.length).toBe(a.length * 2 + SR / 2)
  })

  it('özet yalnız geçerli alanları kabul eder', () => {
    expect(parseQualitySummary({ durationSec: 12.34, speechSec: 10, snrDb: 25.6, score: 'iyi', files: 2 })).toEqual({
      durationSec: 12.3,
      speechSec: 10,
      snrDb: 26,
      score: 'iyi',
      trimmed: null,
      files: 2,
    })
    expect(parseQualitySummary({ durationSec: 'x' })).toBeNull()
    expect(parseQualitySummary({ durationSec: 90, speechSec: 60, snrDb: 30, score: 'orta', trimmed: { startSec: 10, endSec: 40, ofSec: 90 } })?.trimmed).toEqual({
      startSec: 10,
      endSec: 40,
      ofSec: 90,
    })
  })
})
