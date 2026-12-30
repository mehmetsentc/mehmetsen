import { describe, expect, it } from 'vitest'
import type { EngineStatus } from '@/lib/apiCenter/media'
import { freeCapacity, freeEstimate, freeUnsupported } from './freeCapacity'
import { AI_JOB_TYPES, type AiJobInput } from './model'
import { captionCues, clipsFor, fitTempo, longDescription, mergeSpeech, partFrames, planParts, quietCuts, segmentArgs, srt } from './parts'
import { SKEC_CAST_PRESETS } from './presentation'

const kind = (ready: boolean) => ({ ready, reason: ready ? null : 'NOT_CONFIGURED', providers: [] })
const engine = (on: string[], voice = true) => ({ on: true, stock: false, voice, ...Object.fromEntries(['image', 'video', 'avatar', 'music', 'upscaleImage', 'upscaleVideo', 'stt'].map((k) => [k, kind(on.includes(k))])) }) as unknown as EngineStatus
const ready = (e: EngineStatus) => AI_JOB_TYPES.filter((t) => freeCapacity(e, t)!.ready)

describe('hangi araç hangi servisi ister', () => {
  it('yalnız görsel servisi: görsel, uzun video ve skeç açılır', () => expect(ready(engine(['image']))).toEqual(['tts', 'image', 'uzun', 'skec']))
  it('bütün servisler bağlıyken videodan video dışında hepsi açılır', () => {
    const e = engine(['image', 'video', 'avatar', 'music', 'upscaleImage', 'upscaleVideo', 'stt'])
    expect(AI_JOB_TYPES.filter((t) => !ready(e).includes(t))).toEqual(['v2v'])
    expect(freeCapacity(e, 'v2v')!.reason).toBe('NO_FREE_SERVICE')
  })
  it('ses kapalıysa sesli araçlar kapalı; motor kapalıysa karar GPU tarafındadır', () => {
    expect(freeCapacity(engine(['video'], false), 'film')!.missing).toEqual(['seslendirme'])
    expect(freeCapacity({ ...engine([]), on: false }, 'film')).toBeNull()
  })
  it('kalite artırma kaynağın türüne bakar', () => {
    const e = engine(['upscaleImage'])
    expect(freeCapacity(e, 'kalite', false)!.ready).toBe(true)
    expect(freeCapacity(e, 'kalite', true)!.ready).toBe(false)
  })
  it('yapılamayan seçenek sessizce atlanmaz', () => {
    expect(freeUnsupported('tts', { text: 'a', voiceId: 'vc1' })).toContain('Klon ses')
    expect(freeUnsupported('ceviri', { text: '', ownVoice: true })).toContain('kendi sesiyle')
    expect(freeUnsupported('film', { text: '' })).toBeNull()
  })
})

describe('parça planı', () => {
  it('skeçte karakter başına tek görsel istenir', () => {
    const input = { text: 'x', cast: SKEC_CAST_PRESETS.slice(0, 2), skecPlan: { title: 'T', scene: 'office', lines: [0, 1, 0].map((speaker) => ({ speaker, text: 'Merhaba.', expression: 'normal' as const })) } } as AiJobInput
    const p = planParts('skec', input)
    expect(p.map((x) => x.image!.key)).toEqual(['k0', 'k1', 'k0'])
    expect(p[0]!.tone).toBe(SKEC_CAST_PRESETS[0]!.tone)
    expect(freeEstimate('skec', input)).toBeGreaterThan(30)
  })
  it('sahne klipleri süreyi doldurur; en çok 0,6 saniye son kare beklenir', () => {
    expect([4, 5.5, 5.7, 10.6, 11].map((s) => clipsFor(s * 30))).toEqual([1, 1, 2, 2, 3])
    expect(partFrames(0, 0.4)).toBe(150)
  })
  it('avatar sesi sessiz yerden bölünür, örnek kaybolmaz', () => {
    const rate = 1000
    const data = new Float32Array(25 * rate).fill(0.5)
    data.fill(0, 8000, 8200)
    const cuts = quietCuts(data, rate, 9.8)
    expect(cuts[0]![1]).toBeGreaterThan(8000)
    expect(cuts[0]![1]).toBeLessThan(8200)
    expect(cuts.every(([a, b]) => b - a <= 9800 && b > a)).toBe(true)
    expect(cuts.at(-1)![1]).toBe(data.length)
    cuts.slice(1).forEach((c, i) => expect(c[0]).toBe(cuts[i]![1]))
  })
  it('altyazı bütün sözcükleri taşır ve süreyi doldurur', () => {
    const text = 'Belediye, yeni parkı bugün açtı. Açılışa yüzlerce kişi katıldı; çocuklar oyun alanını ilk gün doldurdu.'
    const c = captionCues(text, 8)
    expect(c.map((x) => x.text).join(' ')).toBe(text)
    expect(c.every((x) => x.text.length <= 34)).toBe(true)
    expect(c.at(-1)!.to).toBeCloseTo(8)
    expect(srt([{ from: 0, to: 61.5, text: 'a' }])).toBe('1\n00:00:00,000 --> 00:01:01,500\na\n')
  })
  it('çeviri: kısa parçalar cümleye toplanır, okuma en çok 1,6 kat hızlanır', () => {
    expect(mergeSpeech([{ start: 0, end: 1, text: 'Bugün' }, { start: 1.2, end: 2, text: 'hava güzel.' }, { start: 2.1, end: 3, text: 'Yarın yağmur var.' }]).map((x) => x.text)).toEqual(['Bugün hava güzel.', 'Yarın yağmur var.'])
    expect([fitTempo(2, 4), fitTempo(5, 4), fitTempo(20, 4)]).toEqual([1, 1.25, 1.6])
  })
  it('uzun video açıklamasında bölüm saatleri parçaların gerçek süresinden gelir', () => {
    const s = (n: number) => Array.from({ length: n }, () => ({ narration: 'a', prompt: 'b' }))
    const d = longDescription({ text: '', longPlan: { title: 'Başlık', description: 'Açıklama', thumbnail: '', chapters: [{ title: 'Giriş', segments: s(2) }, { title: 'Son', segments: s(1) }] } }, [900, 1200, 300].map((f) => ({ s: 1, f, c: 0, k: true })))
    expect(d).toContain('0:00 Giriş\n1:10 Son')
    expect(d).toContain('yapay zekâ')
  })
  it('segment komutunda kare sayısı sabittir ve ses yoktur', () => {
    const a = segmentArgs({ canvas: { w: 720, h: 1280 }, frames: 90, output: 'o.mp4', layout: 'gorsel', clips: [], image: 'g.jpg', zoomIn: true, layers: [] })
    expect(a[a.indexOf('-frames:v') + 1]).toBe('90')
    expect(a).toContain('-an')
  })
})
