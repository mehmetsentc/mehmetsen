import { describe, expect, it } from 'vitest'
import { parseJobRequest } from './model'
import { longVideoCost, paidCalls, paidKind } from './paid'
import { longDescription, planParts } from './parts'
import { freeCapacity } from './freeCapacity'

describe('ücretli iş kuralları', () => {
  it('yalnız desteklenen adım ücretli olur', () => {
    expect(paidKind('film', {})).toBe('video')
    expect(paidKind('uzun', {})).toBe('image')
    expect(paidKind('muzik', { musicKind: 'efekt' })).toBe('sfx')
    for (const t of ['tts', 'avatar', 'ceviri', 'kalite', 'v2v'] as const) expect(paidKind(t, {})).toBeNull()
  })
  it('çağrı sayısı plandan çıkar; plan yoksa hesaplanmaz', () => {
    expect(paidCalls('image', { text: 'x', count: 3 })).toMatchObject([{ times: 3 }])
    expect(paidCalls('film', { text: 'x' })).toEqual([])
    const film = paidCalls('film', { text: 'x', scenes: [{ prompt: 'a', narration: '' }, { prompt: 'b', narration: 'k'.repeat(120) }] })
    expect(film.reduce((n, c) => n + c.times, 0)).toBeGreaterThanOrEqual(4)
    const seg = { narration: 'Bir cümle.', prompt: 'a harbor' }
    const uzun = paidCalls('uzun', { text: 'x', longPlan: { title: 'T', description: '', thumbnail: '', chapters: [{ title: 'B', segments: [seg, seg] }] } })
    // İki görsel ve kapak
    expect(uzun.reduce((n, c) => n + c.times, 0)).toBe(3)
  })
  it('geçersiz ücretli seçim reddedilir, seçilmezse iş ücretsizdir', () => {
    const body = { type: 'image', text: 'bir liman', paid: { provider: 'openai', model: 'gpt-image-2.6-flare', maxUsd: 0.1 } }
    expect(parseJobRequest(body)).toMatchObject({ ok: true, input: { paid: { maxUsd: 0.1 } } })
    expect(parseJobRequest({ ...body, paid: undefined })).not.toHaveProperty('input.paid')
    for (const paid of [{}, { ...body.paid, maxUsd: -1 }, { ...body.paid, maxUsd: 'x' }, { ...body.paid, provider: '../a' }]) expect(parseJobRequest({ ...body, paid }).ok).toBe(false)
  })
  it('jingle ve efekt süresi türün sınırında kalır, söz taşımaz', () => {
    expect(parseJobRequest({ type: 'muzik', text: 'alkış sesi', musicKind: 'efekt', duration: 90, lyrics: 'söz' })).toMatchObject({ ok: true, input: { duration: 22, lyrics: '', musicKind: 'efekt' } })
    expect(parseJobRequest({ type: 'muzik', text: 'haber açılışı', musicKind: 'jingle' })).toMatchObject({ ok: true, input: { duration: 10 } })
    expect(parseJobRequest({ type: 'muzik', text: 'sakin piyano' })).toMatchObject({ ok: true, input: { duration: 60 } })
  })
  it('uzun video: yalnız seçilen sahneler ücretlidir', () => {
    const c = longVideoCost({ minutes: 10, images: 60, imageUsd: null, scenes: 6, videoUsdPerSecond: 0.1 })
    expect(c.totalUsd).toBeCloseTo(3)
    expect(c.fullVideoUsd).toBeCloseTo(60)
    expect(longVideoCost({ minutes: 30, images: 180, imageUsd: null, scenes: 0, videoUsdPerSecond: null })).toMatchObject({ totalUsd: 0, fullVideoUsd: null })
  })
  it('stok sözcüğü yalnız seçilince kullanılır, atıf açıklamaya yazılır', () => {
    const longPlan = { title: 'T', description: 'D', thumbnail: '', chapters: [{ title: 'B', segments: [{ narration: 'Bir cümle.', prompt: 'a harbor', search: 'harbor' }] }] }
    expect(planParts('uzun', { text: 'x', longPlan })[0]!.image).not.toHaveProperty('search')
    expect(planParts('uzun', { text: 'x', longPlan, archive: true })[0]!.image).toMatchObject({ search: 'harbor' })
    const text = longDescription({ text: 'x', longPlan }, [], ['Ayşe · CC BY 4.0 · Wikimedia Commons — https://c'])
    expect(text).toContain('Ayşe · CC BY 4.0')
    expect(text).toContain('yapay zekâ ile üretilmiştir')
  })
  it('ücretli adım seçiliyse yalnız öbür adımların ücretsiz servisi aranır', () => {
    const none = { ready: false, reason: null, providers: [] }
    const e = { on: true, stock: false, voice: true, stockSources: [], paid: [], image: none, video: none, avatar: none, music: none, sfx: none, upscaleImage: none, upscaleVideo: none, stt: none } as never
    expect(freeCapacity(e, 'uzun')!.ready).toBe(false)
    expect(freeCapacity(e, 'uzun', undefined, { paid: 'image' })!.ready).toBe(true)
    expect(freeCapacity(e, 'sunum', undefined, { paid: 'image' })!.ready).toBe(false)
  })
})
