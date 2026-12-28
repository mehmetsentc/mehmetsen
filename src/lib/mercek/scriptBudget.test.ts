import { describe, expect, it } from 'vitest'
import { callTimeoutMs, DEFAULT_CPS, DURATION_MAX, DURATIONS, MODEL_MAX_OUTPUT, scriptTokens, shotSeconds, THINKING_TOKENS } from './config'
import { charBudget } from './speech'

const LEASE_MS = 20 * 60_000
const total = (s: number, shots = true) => scriptTokens(charBudget(s, DEFAULT_CPS).max, s, shots) + THINKING_TOKENS

describe('senaryo çıktı sınırı', () => {
  // 28 Ara 2026: 10 dakikalık YouTube senaryosu 22.034 tokenda kesildi (TOO_LONG); çekim listesi hesapta yoktu.
  it('10 dakikada çekim listesine de yer bırakır', () => expect(total(600)).toBeGreaterThan(44_000))
  it.each([...DURATIONS, DURATION_MAX])('%i saniye: metin ve çekim listesi sığar, model tavanını aşmaz', (s) => {
    expect(total(s)).toBeGreaterThanOrEqual(charBudget(s, DEFAULT_CPS).max / 2.3 + (s / shotSeconds(s)[0]) * 120 + THINKING_TOKENS)
    expect(total(s)).toBeLessThanOrEqual(MODEL_MAX_OUTPUT)
  })
  it('hızlı seste de model tavanını aşmaz', () => expect(scriptTokens(200_000, DURATION_MAX, true) + THINKING_TOKENS).toBe(MODEL_MAX_OUTPUT))
  it('görüntüsüz podcast için boşuna bütçe ayırmaz', () => expect(total(600, false)).toBeLessThan(total(600) / 2))
})

describe('uzun yanıtın süresi', () => {
  it('kısa çağrıda ayardaki süre geçerlidir', () => expect(callTimeoutMs(600, 6_000)).toBe(600_000))
  it('uzun senaryoda süre uzar ama iş kilidinden önce biter', () => {
    const ms = callTimeoutMs(600, total(DURATION_MAX) - THINKING_TOKENS)
    expect(ms).toBeGreaterThan(total(DURATION_MAX) / 115 * 1000)
    expect(ms).toBeLessThan(LEASE_MS)
  })
})
