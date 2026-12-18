import { describe, expect, it } from 'vitest'
import { REEL_TEMPLATES, fallbackTemplate, isReelTemplateId, readingSeconds, recommendTemplate, reelTemplate, templateHasVoice } from './reelTemplates'
import { templateAudioGraph } from './audio'

describe('REELS-T1 templates', () => {
  it('every template has a unique id and a Turkish label', () => {
    const ids = REEL_TEMPLATES.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const t of REEL_TEMPLATES) expect(t.label.length).toBeGreaterThan(2)
  })
  it('no-voice templates spend no TTS', () => {
    expect(templateHasVoice(reelTemplate('orijinal'))).toBe(false)
    expect(templateHasVoice(reelTemplate('altyazili'))).toBe(false)
    expect(templateHasVoice(reelTemplate('sosyal_haber'))).toBe(true)
  })
  it('suggests by story type', () => {
    // 12 Ara 2026: videolu haberde ilk öneri Sosyal Haber (hassas haber hariç)
    expect(recommendTemplate({ breaking: true, hasVideo: true })).toBe('sosyal_haber')
    expect(recommendTemplate({ breaking: true })).toBe('d_son_dakika')
    expect(recommendTemplate({ hasVideo: true, sensitive: true })).toBe('d_gundem')
    // 17 Ara 2026: otomatik seçim haberin kategori tasarımı
    expect(recommendTemplate({ style: 'spor', hasVideo: true })).toBe('sosyal_haber')
    expect(recommendTemplate({ style: 'spor' })).toBe('d_spor')
    expect(recommendTemplate({ hasVideo: true })).toBe('sosyal_haber')
    expect(recommendTemplate({ style: 'analiz' })).toBe('d_gundem')
    expect(recommendTemplate({})).toBe('d_gundem')
  })
  it('falls back when the story has no video sound, keeping the voice rule', () => {
    expect(fallbackTemplate('sosyal_haber')).toBe('standart')
    expect(fallbackTemplate('sahadan')).toBe('standart')
    expect(fallbackTemplate('orijinal')).toBe('altyazili')
    expect(templateHasVoice(reelTemplate(fallbackTemplate('orijinal')))).toBe(false)
    expect(fallbackTemplate('d_ekonomi')).toBe('d_ekonomi')
  })
  it('validates ids', () => {
    expect(isReelTemplateId('d_spor')).toBe(true)
    expect(isReelTemplateId('sahadan')).toBe(true)
    expect(isReelTemplateId('klasik')).toBe(false)
    expect(isReelTemplateId('auto')).toBe(false)
    expect(isReelTemplateId(null)).toBe(false)
  })
  it('reading time stays within 8–40 s', () => {
    expect(readingSeconds('kısa')).toBe(8)
    expect(readingSeconds('x'.repeat(5000))).toBe(40)
  })
})

describe('REELS-T1 audio graphs', () => {
  const base = { voiceStart: 6.2, voiceEnd: 15, endStart: 15.5, bedVolume: 0.5 }
  it('video_then_voice ducks the original sound before the voice', () => {
    const g = templateAudioGraph({ ...base, mode: 'video_then_voice', videoAudio: true })
    expect(g).toContain('[4:a]')
    expect(g).toContain("volume='if(lt(t,5.600),1")
    expect(g).toContain('amix=inputs=4')
  })
  it('music_only has no dangling voice split', () => {
    const g = templateAudioGraph({ ...base, mode: 'music_only', videoAudio: false })
    expect(g).not.toContain('[vsc]')
    expect(g).toContain('amix=inputs=3')
  })
  it('video_only mixes the story sound at full level', () => {
    const g = templateAudioGraph({ ...base, mode: 'video_only', videoAudio: true })
    expect(g).toContain('[4:a]')
    expect(g).toContain('[vsc]sidechaincompress')
  })
})

describe('recommendTemplate — Türkçe kategori adı', () => {
  it('etiketten kategori tasarımı', () => {
    expect(recommendTemplate({ categoryId: 'Sağlık' })).toBe('d_saglik')
    expect(recommendTemplate({ categoryId: 'Eğitim' })).toBe('d_egitim')
    expect(recommendTemplate({ categoryId: 'Spor' })).toBe('d_spor')
    expect(recommendTemplate({ categoryId: 'Gündem' })).toBe('d_gundem')
  })
})
