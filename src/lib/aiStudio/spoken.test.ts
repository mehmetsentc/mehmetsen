import { describe, expect, it } from 'vitest'
import { withSpokenText } from './spoken'

describe('AI Stüdyo GPU seslendirmesi: Türkçe okunuş', () => {
  it('tts / avatar: spoken eklenir, özgün metin korunur', () => {
    const r = withSpokenText('tts', { text: "Dr. Ayşe saat 19.30'da %15 dedi." })
    expect(r.text).toBe("Dr. Ayşe saat 19.30'da %15 dedi.")
    expect(r.spoken).toContain('Doktor')
    expect(r.spoken).toContain('akşam saat yedi otuz')
    expect(r.spoken).toContain('yüzde on beş')
  })
  it('film sahneleri ve uzun video parçaları', () => {
    const f = withSpokenText('film', { text: 'x', scenes: [{ prompt: 'p', narration: '3 kişi geldi.' }] })
    expect(f.scenes![0]!.narration).toBe('3 kişi geldi.')
    expect(f.scenes![0]!.spoken).toBe('üç kişi geldi.')
    const u = withSpokenText('uzun', { text: 'x', longPlan: { title: 't', description: 'd', thumbnail: 'h', chapters: [{ title: 'c', segments: [{ narration: '1923 yılında.', prompt: 'p' }] }] } })
    expect(u.longPlan!.chapters[0]!.segments[0]!.spoken).toBe('bin dokuz yüz yirmi üç yılında.')
  })
  it('görsel / müzik işlerine dokunmaz', () => {
    const i = { text: '3 kedi' }
    expect(withSpokenText('image', i)).toBe(i)
  })
})
