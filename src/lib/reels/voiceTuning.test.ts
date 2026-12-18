import { describe, expect, it } from 'vitest'
import { parseVoiceTuning, parseVoiceTuningMap, tuningAudioConfig, tuningSummary } from './voiceTuning'
import { categoryVoiceTuning } from './categoryVoice'
import { parseVoiceSettings } from './voiceRules'

describe('kategori ses ayarları', () => {
  it('sınırlar ve varsayılanlar saklanmaz', () => {
    expect(parseVoiceTuning({ rate: 1, pitch: 0, volume: 0 })).toBeNull()
    expect(parseVoiceTuning({ rate: 3, pitch: -40, volume: '2', profile: 'handset', mood: 'calm' })).toEqual({ rate: 1.5, pitch: -6, volume: 2, profile: 'handset', mood: 'calm' })
    expect(parseVoiceTuning({ rate: 1.07, pitch: 1.3 })).toEqual({ rate: 1.05, pitch: 1.5 })
    expect(parseVoiceTuning({ profile: 'uzay', mood: 'kızgın', rate: 'x' })).toBeNull()
  })
  it('ayar listesi: geçersiz kategori adı ve boş ayar düşer; ayarlar kaydında korunur', () => {
    expect(parseVoiceTuningMap({ spor: { rate: 1.1 }, 'Kötü Ad': { rate: 1.1 }, gundem: {} })).toEqual({ spor: { rate: 1.1 } })
    expect(parseVoiceSettings({ categoryTuning: { spor: { pitch: 2 } } }).categoryTuning).toEqual({ spor: { pitch: 2 } })
  })
  it('alt kategori üst kategorinin ayarını alır', () => {
    const map = { spor: { rate: 1.1 }, 'yerel-haber': { volume: 3 } }
    expect(categoryVoiceTuning('futbol', map)).toEqual({ rate: 1.1 })
    expect(categoryVoiceTuning('yerel-futbol', map)).toEqual({ volume: 3 })
    expect(categoryVoiceTuning('teknoloji', map)).toBeNull()
  })
  it('Google ayarı: Chirp 3 HD sesine perde gönderilmez', () => {
    const t = { pitch: 2, volume: -3, profile: 'handset' as const }
    expect(tuningAudioConfig(t, 'tr-TR-Wavenet-D')).toEqual({ pitch: 2, volumeGainDb: -3, effectsProfileId: ['handset-class-device'] })
    expect(tuningAudioConfig(t, 'tr-TR-Chirp3-HD-Kore')).toEqual({ volumeGainDb: -3, effectsProfileId: ['handset-class-device'] })
    expect(tuningAudioConfig(null, 'tr-TR-Wavenet-D')).toEqual({})
  })
  it('özet', () => {
    expect(tuningSummary({ rate: 1.1, pitch: -1.5, volume: 2, profile: 'headphone', mood: 'calm' })).toBe('Hız 1,1 · Ton -1,5 · Düzey +2 dB · Kulaklık · Sakin')
  })
})
