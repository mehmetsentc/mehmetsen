import { describe, expect, it } from 'vitest'
import { isVideoEffectId, videoEffect } from '@/lib/edit/videoEffects'
import { TOPIC_THEMES, topicEffectDefault, topicTheme } from './topicTheme'

describe('KONU TEMASI (9 Ara 2026)', () => {
  it('kar, yağmur ve asayiş haberleri tanınır', () => {
    expect(topicTheme({ headline: 'Erzurum\'da kar yağışı ulaşımı aksattı' })?.id).toBe('kar')
    expect(topicTheme({ headline: 'Şehir beyaza büründü', summary: 'Gece boyunca lapa lapa yağdı' })?.id).toBe('kar')
    expect(topicTheme({ headline: 'Sağanak yağış caddeleri göle çevirdi' })?.id).toBe('yagmur')
    expect(topicTheme({ headline: 'Dere taştı, evleri su bastı' })?.id).toBe('yagmur')
    expect(topicTheme({ headline: 'Uyuşturucu operasyonunda 12 gözaltı' })?.id).toBe('asayis')
    expect(topicTheme({ headline: 'Mahallede kavga çıktı', categoryId: 'yerel-asayis' })?.id).toBe('asayis')
  })
  it('ilgisiz haber ve benzer kelimeler tema seçtirmez', () => {
    expect(topicTheme({ headline: 'Şirketin kârı yüzde 20 arttı' })).toBeNull()
    expect(topicTheme({ headline: 'Yeni araç tipi tanıtıldı' })).toBeNull()
    expect(topicTheme({ headline: 'Selin\'in konseri ertelendi' })).toBeNull()
  })
  it('her temanın efekti tanımlı; hassas haberde konu efekti yok', () => {
    for (const t of Object.values(TOPIC_THEMES)) expect(isVideoEffectId(t.effect)).toBe(true)
    expect(topicEffectDefault(TOPIC_THEMES.kar, 'zoom-vurus', false)).toBe('kar-yagisi')
    expect(topicEffectDefault(TOPIC_THEMES.kar, 'zoom-vurus', true)).toBe('zoom-vurus')
    expect(topicEffectDefault(null, 'flas-giris', false)).toBe('flas-giris')
  })
  it('efekt grafikleri etiketleri önekle tekilleştirir', () => {
    for (const id of ['kar-yagisi', 'yagmur', 'polis-isigi']) {
      const g = videoEffect(id)!.graph({ W: 1080, H: 1920, p: 'zz' })
      expect(g).toContain('[zza]')
      expect(g).not.toMatch(/\[(a|b|s)\]/)
    }
  })
})
