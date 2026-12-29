import { describe, expect, it } from 'vitest'
import type { ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { DEFAULT_VOICES } from './config'
import { choiceId, allVoices, pickVoice, quotaBlock, spareFor } from './voiceChoice'

const quota = (metric: string, remaining: number | null) => ({ name: 'q', metric, period: 'MONTH', limit: 1000, remaining, resetsAt: null, verified: true })
const API: ApiVoicesResponse = {
  providers: [{ id: 'onysoft', name: 'Onysoft', licence: 'ALLOWED', blocked: null, voices: 1, quotas: [quota('CHARACTER', 9000), quota('REQUEST', 100)] }, { id: 'azure-speech', name: 'Azure', licence: 'NOT_ALLOWED', blocked: 'ACCOUNT_DISABLED', voices: 1, quotas: [] }],
  voices: [
    { name: 'api:onysoft|ema/ema-lightning|ema', label: 'Ema', provider: 'onysoft', providerName: 'Onysoft', modelName: 'Ema Lightning', gender: 'FEMALE', licence: 'ALLOWED', speed: true, blocked: null },
    { name: 'api:azure-speech|neural|emel', label: 'Emel', provider: 'azure-speech', providerName: 'Azure', modelName: 'Neural', gender: 'FEMALE', licence: 'NOT_ALLOWED', speed: true, blocked: 'ACCOUNT_DISABLED' },
  ],
}
describe('stüdyoda ses seçimi', () => {
  it('hazır profil ya da herhangi bir ses adı kabul edilir; uydurma ad edilmez', () => {
    expect(pickVoice(DEFAULT_VOICES, 'belgesel')).toMatchObject({ rate: 0.88 })
    expect(pickVoice(DEFAULT_VOICES, 'api:onysoft|ema/ema-lightning|ema')).toMatchObject({ voice: 'api:onysoft|ema/ema-lightning|ema', rate: 1 })
    expect(pickVoice(DEFAULT_VOICES, 'tr-TR-Wavenet-E')).toMatchObject({ name: 'Emir', voice: 'tr-TR-Wavenet-E' })
    expect(choiceId.safeParse('olmayan').success).toBe(false)
    expect(choiceId.safeParse('api:onysoft|ema/ema-lightning|ema').success).toBe(true)
  })
  it('kota metne ve istek sayısına yetmiyorsa söylenir; ölçülemeyen kota yok sayılmaz, bilinmiyor kalır', () => {
    expect(quotaBlock([quota('CHARACTER', 9000), quota('REQUEST', 100)], 8600, 24)).toBeNull()
    expect(quotaBlock([quota('CHARACTER', 8000)], 8600, 24)).toContain('8.000 karakter')
    expect(quotaBlock([quota('REQUEST', 10)], 8600, 24)).toContain('10 istek')
    expect(quotaBlock([quota('CHARACTER', null)], 8600, 24)).toBeNull()
  })
  it('liste: her sağlayıcı görünür, kullanılamayan gerekçesiyle kalır', () => {
    const l = allVoices(API)
    expect(new Set(l.map((v) => v.provider))).toEqual(new Set(['Google', 'Onysoft', 'Azure']))
    expect(l.find((v) => v.label === 'Emel')!.blocked).toBe('Hesap kapalı')
    expect(l.find((v) => v.label === 'Ema')!.blocked).toBeNull()
  })
  it('yedek ses aynı cinsiyettedir', () => {
    expect(spareFor('MALE')).toBe('tr-TR-Wavenet-B')
    expect(spareFor('FEMALE')).toBe('tr-TR-Wavenet-A')
  })
})
