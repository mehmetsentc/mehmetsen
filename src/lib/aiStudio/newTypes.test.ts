import { describe, expect, it } from 'vitest'
import { estimateSeconds, isAllowedMediaPath, parseJobRequest, parseLongPlan, longPlanSegments } from './model'
import { acceptFor, sniffMedia } from './upload'

const bytes = (...parts: Array<string | number[]>) => {
  const out: number[] = []
  for (const p of parts) out.push(...(typeof p === 'string' ? Array.from(p, (c) => c.charCodeAt(0)) : p))
  while (out.length < 16) out.push(0)
  return new Uint8Array(out)
}

describe('AI Stüdyo yeni iş türleri', () => {
  it('videodan video: kaynak video ve tarif şart', () => {
    expect(parseJobRequest({ type: 'v2v', text: 'watercolor style' }).ok).toBe(false)
    expect(parseJobRequest({ type: 'v2v', text: 'watercolor style', sourcePath: 'ai-studio/uploads/1-a.jpg' }).ok).toBe(false)
    const p = parseJobRequest({ type: 'v2v', text: 'watercolor style', sourcePath: 'ai-studio/uploads/1700000000000-ab12cd34.mp4', strength: 'guclu' })
    expect(p.ok && p.input.strength).toBe('guclu')
  })
  it('kalite: görselde 4×, videoda yalnız 2×', () => {
    const img = parseJobRequest({ type: 'kalite', sourcePath: 'ai-studio/out/aj0123456789abcdef/gorsel-1.jpg', scale: 4 })
    expect(img.ok && img.input.scale).toBe(4)
    const vid = parseJobRequest({ type: 'kalite', sourcePath: 'ai-studio/uploads/1-a.mp4', scale: 4, smooth: true })
    expect(vid.ok && vid.input.scale).toBe(2)
    expect(vid.ok && vid.input.smooth).toBe(true)
    expect(parseJobRequest({ type: 'kalite', sourcePath: 'https://example.com/x.mp4' }).ok).toBe(false)
  })
  it('müzik: süre sınırlanır, sözsüz olabilir', () => {
    const p = parseJobRequest({ type: 'muzik', text: 'Türkçe pop, piyano', duration: 999, musicLang: 'xx' })
    expect(p.ok && p.input.duration).toBe(240)
    expect(p.ok && p.input.musicLang).toBe('tr')
    expect(p.ok && p.input.lyrics).toBe('')
  })
  it('uzun video: süre 3–30 dk, plan doğrulanır', () => {
    const p = parseJobRequest({ type: 'uzun', text: 'Kapadokya nasıl oluştu', minutes: 90 })
    expect(p.ok && p.input.minutes).toBe(30)
    const plan = parseLongPlan({
      title: 'Kapadokya',
      chapters: [{ title: 'Giriş', segments: [{ narration: 'Merhaba', prompt: 'valley at dawn' }, { narration: '', prompt: 'x' }] }, { title: 'Boş', segments: [] }],
    })
    expect(plan?.chapters.length).toBe(1)
    expect(longPlanSegments(plan ?? undefined)).toBe(1)
    expect(estimateSeconds('uzun', { text: '', longPlan: plan! })).toBeGreaterThan(240)
  })
  it('çeviri: yüklenen video da kabul edilir', () => {
    const p = parseJobRequest({ type: 'ceviri', lang: 'en', sourcePath: 'ai-studio/uploads/1-a.mov' })
    expect(p.ok && p.input.sourcePath).toBe('ai-studio/uploads/1-a.mov')
    expect(parseJobRequest({ type: 'ceviri', lang: 'en' }).ok).toBe(false)
  })
  it('medya yolu yalnız kendi klasörlerimiz', () => {
    expect(isAllowedMediaPath('ai-studio/uploads/1-a.mp4')).toBe(true)
    expect(isAllowedMediaPath('ai-studio/voices/1-a.mp3')).toBe(false)
    expect(isAllowedMediaPath('ai-studio/uploads/../secret.mp4')).toBe(false)
  })
})

describe('yükleme türü (dosya başından)', () => {
  it('video / görsel / ses ayrımı', () => {
    expect(sniffMedia(bytes([0, 0, 0, 0x18], 'ftypisom'))?.ext).toBe('mp4')
    expect(sniffMedia(bytes([0, 0, 0, 0x14], 'ftypqt  '))?.ext).toBe('mov')
    expect(sniffMedia(bytes([0, 0, 0, 0x20], 'ftypM4A '))?.kind).toBe('audio')
    expect(sniffMedia(bytes([0xff, 0xd8, 0xff, 0xe0]))?.kind).toBe('image')
    expect(sniffMedia(bytes('RIFF', [0, 0, 0, 0], 'WAVE'))?.ext).toBe('wav')
  })
  it('amaç: ses klonlamaya video/görsel girmez, medyaya ses girmez', () => {
    expect(acceptFor('voice', sniffMedia(bytes([0xff, 0xd8, 0xff, 0xe0])))).toBeNull()
    expect(acceptFor('voice', sniffMedia(bytes([0x1a, 0x45, 0xdf, 0xa3])))?.type).toBe('audio/webm')
    expect(acceptFor('media', sniffMedia(bytes('ID3', [3, 0]))) ).toBeNull()
    expect(acceptFor('media', sniffMedia(bytes([0, 0, 0, 0x18], 'ftypisom')))?.kind).toBe('video')
  })
})
