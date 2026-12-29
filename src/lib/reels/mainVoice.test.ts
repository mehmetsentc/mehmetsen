import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { fixedCategoryVoice } from './categoryVoice'
import { everywhere, mainVoice } from './mainVoice'
import { parseVoiceSettings } from './voiceRules'

const EMA = 'api:onysoft|ema/ema-lightning|ema'
describe('bütün haberlerde tek ses', () => {
  it('her kategoride ve genel seste aynı ses okur; kayıttan geçince eksilmez', () => {
    const s = parseVoiceSettings(everywhere(EMA, { spor: 'tr-TR-Wavenet-B', 'eski-kategori': 'tr-TR-Wavenet-B' }))
    expect(s.defaultVoice).toBe(EMA)
    for (const c of DEFAULT_CATEGORIES) expect(fixedCategoryVoice(c.id, s.categoryVoices)?.voice).toBe(EMA)
    expect(s.categoryVoices['eski-kategori']).toBe(EMA)
  })
  it('üstte görünen ses, haberlerin çoğunu gerçekten okuyan sestir', () => {
    const of = (id: string) => (id === 'spor' ? 'B' : 'A')
    expect(mainVoice(['gundem', 'spor', 'dunya'], of, 'C')).toEqual({ voice: 'A', others: ['spor'], textVideo: 'C' })
    expect(mainVoice(['gundem', 'dunya'], of, 'A')).toEqual({ voice: 'A', others: [], textVideo: null })
  })
})
