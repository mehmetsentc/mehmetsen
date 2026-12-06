import { describe, expect, it } from 'vitest'
import { audioFilterGraph, bedLevel, templateAudioGraph } from './audio'

describe('MÜZİK-ORİJİNAL SES: haberin kendi sesi çalarken müzik yok', () => {
  const base = { voiceStart: 6.2, voiceEnd: 15, endStart: 15.5, bedVolume: 0.5 }
  it('video_only + sesli video: müzik susturulur', () => {
    const g = templateAudioGraph({ ...base, mode: 'video_only', videoAudio: true })
    expect(g).toMatch(/\[2:a\][^;]*volume=0,/)
  })
  it('video_then_voice: müzik sunucu başlayınca girer', () => {
    const g = templateAudioGraph({ ...base, mode: 'video_then_voice', videoAudio: true })
    expect(g).toContain('afade=t=in:st=5.900:d=0.8')
  })
  it('sessiz videoda müzik baştan çalar ve sonda kısılır', () => {
    const g = templateAudioGraph({ ...base, mode: 'video_only', videoAudio: false })
    expect(g).not.toMatch(/\[2:a\][^;]*volume=0,/)
    expect(g).toContain('afade=t=out:st=15.000')
  })
  it('sahne grafiği: ilk 5 sn müzik yok, sonda kısılır, düzey en çok 0.9', () => {
    const g = audioFilterGraph(0, 1.44, { bedFrom: 5, total: 30 })
    expect(g).toContain('volume=0.9,afade=t=in:st=5.000:d=0.8,afade=t=out:st=28.400:d=1.5')
    expect(g).toContain('ratio=8')
    expect(bedLevel(-1)).toBe(0)
  })
})
