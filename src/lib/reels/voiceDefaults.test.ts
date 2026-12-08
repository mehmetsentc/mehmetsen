import { describe, expect, it } from 'vitest'
import { parseVoiceSettings, speechRateFor, RATE_PRESETS } from './voiceRules'
import { autoVoiceForCategory } from './voiceTones'
import { DEFAULT_PERSONAS, parsePersona } from './personas'
import { tierForVoice } from './ttsQuotaRules'

describe('varsayılan ses ve hız (8 Ara)', () => {
  it('hız: stüdyo > ayar > 1,0; tarz yalnız açıkken ve yarı etkiyle', () => {
    expect(speechRateFor({})).toBe(1)
    expect(speechRateFor({ settingsRate: 0.95 })).toBe(0.95)
    expect(speechRateFor({ studio: 1.2, settingsRate: 0.95, toneFactor: 1.08, toneRates: true })).toBe(1.2)
    expect(speechRateFor({ settingsRate: 1, toneFactor: 1.08 })).toBe(1)
    expect(speechRateFor({ settingsRate: 1, toneFactor: 1.08, toneRates: true })).toBe(1.04)
    expect(speechRateFor({ settingsRate: 1, toneFactor: 0.97, toneRates: true })).toBe(0.99)
    // eski şikâyet: 1,05 × 1,08 ≈ 1,13 — üst sınır 1,10
    expect(speechRateFor({ settingsRate: 1.08, toneFactor: 1.15, toneRates: true })).toBe(1.1)
    expect(RATE_PRESETS.find((p) => p.id === 'standart')?.rate).toBe(1)
  })
  it('ayar: toneRates ve kategori önerileri saklanır, bozuk olan atılır', () => {
    const s = parseVoiceSettings({ toneRates: true, categoryRecipes: { spor: { template: 'skor', effect: 'zoom-vurus', music: 'on' }, 'X Y': { template: 'a' }, ekonomi: { music: 'belki' } } })
    expect(s.toneRates).toBe(true)
    expect(s.categoryRecipes).toEqual({ spor: { template: 'skor', effect: 'zoom-vurus', music: 'on' } })
    expect(parseVoiceSettings({}).toneRates).toBe(false)
  })
  it('kategorinin otomatik sesi tarzdan gelir, hepsi ücretsiz WaveNet', () => {
    expect(autoVoiceForCategory('spor').voice).toBe('tr-TR-Wavenet-E')
    expect(autoVoiceForCategory('futbol').toneId).toBe('spor')
    expect(autoVoiceForCategory('ekonomi').voice).toBe('tr-TR-Wavenet-B')
    expect(autoVoiceForCategory('son-dakika').toneId).toBe('sondakika')
    expect(autoVoiceForCategory('magazin', { magazin: { voice: 'tr-TR-Wavenet-A' } }).voice).toBe('tr-TR-Wavenet-A')
    for (const id of ['gundem', 'siyaset', 'saglik', 'kultur', 'teknoloji', 'yerel-haber', 'tarim']) expect(tierForVoice(autoVoiceForCategory(id).voice)).toBe('wavenet')
  })
  it('varsayılan sunucular ücretsiz WaveNet, hız 1,0', () => {
    for (const p of DEFAULT_PERSONAS) {
      expect(tierForVoice(p.voice)).toBe('wavenet')
      expect(p.rate).toBe(1)
    }
    expect(parsePersona({ id: 'ali', name: 'Ali', voice: 'tr-TR-Wavenet-B' })?.rate).toBe(1)
  })
})
