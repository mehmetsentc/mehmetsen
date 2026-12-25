import { describe, expect, it } from 'vitest'
import { defaultClip, renderKeyFor, timeline, voiceHoldMs, VOICE_TAIL_MS, type AudioItem, type EditAsset, type EditProject } from './editProject'
import { editFfmpegArgs } from './editFfmpeg'
import { alignScenesToVoice, planScenes, sceneSentences } from '@/lib/reels/scenePlan'

const voice = (startMs: number, endMs: number | null, assetId = 'v0001'): AudioItem => ({ id: 'a0001', kind: 'voice', assetId, music: null, text: 'x', startMs, endMs, volume: 1, fade: false })
const vAsset = (durationMs: number | null): EditAsset => ({ id: 'v0001', kind: 'audio', source: 'tts', url: 'https://x/v.wav', name: 'v', durationMs, posterUrl: null, addedAt: 0 })

describe('SES-SÜRE: seslendirme bitmeden video bitmez', () => {
  it('voiceHoldMs: ses kliplerden uzunsa fark + kuyruk kadar bekleme', () => {
    expect(voiceHoldMs(10_000, [voice(0, 8_000)], [], '9:16')).toBe(0)
    expect(voiceHoldMs(10_000, [voice(2_000, 12_000)], [], '9:16')).toBe(2_000 + VOICE_TAIL_MS)
    // endMs yoksa dosyanın ölçülmüş süresi
    expect(voiceHoldMs(5_000, [voice(1_000, null)], [vAsset(6_000)], '9:16')).toBe(2_000 + VOICE_TAIL_MS)
    // müzik sayılmaz; klip yoksa bekleme yok; 3 dk sınırı
    expect(voiceHoldMs(5_000, [{ ...voice(0, 60_000), kind: 'music' }], [], '9:16')).toBe(0)
    expect(voiceHoldMs(0, [voice(0, 9_000)], [], '9:16')).toBe(0)
    expect(voiceHoldMs(170_000, [voice(0, 200_000)], [], '9:16')).toBe(10_000)
  })

  it('editFfmpeg: son kare tutulur, klip sesi uzar, karışım uzun toplama kırpılır', () => {
    const clip = { ...defaultClip({ id: 'c0001', kind: 'video', durationMs: 4_000 }), id: 'k0001' }
    const base = {
      W: 1080,
      H: 1920,
      clips: [{ clip, kind: 'video' as const, path: '/tmp/v.mp4', hasAudio: true }],
      texts: [{ item: { id: 't0001', text: 'Alt', startMs: 0, endMs: 4_000, style: 'altbant' as const, x: 0.5, y: 0.8, size: 60, color: '#FFFFFF' }, png: '/tmp/t.png' }],
      audio: [{ item: voice(0, 6_000), path: '/tmp/v.wav', loop: false }],
      outro: null,
      output: '/tmp/o.mp4',
      duckUnderVoice: true,
    }
    const g0 = editFfmpegArgs(base).join(' ')
    expect(g0).not.toContain('tpad=stop_mode')
    const hold = voiceHoldMs(4_000, [voice(0, 6_000)], [], '9:16')
    const args = editFfmpegArgs({ ...base, holdMs: hold })
    const graph = args[args.indexOf('-filter_complex') + 1]!
    expect(graph).toContain(`tpad=stop_mode=clone:stop_duration=${(hold / 1000).toFixed(3)}`)
    expect(graph).toContain('apad,atrim=0:6.600')
    expect(graph).toContain('[pz][sc0]sidechaincompress')
    expect(graph).toMatch(/amix=inputs=2:duration=first:normalize=0,atrim=0:6\.600\[mix\]/)
    // seslendirme kırpılmaz (6 sn tam)
    expect(graph).toContain('atrim=0:6.000')
    // klibin sonuna kadar süren yazı bekleme boyunca ekranda kalır
    expect(graph).toContain("between(t,0.000,6.600)")
  })

  it('renderKeyFor: yalnız bekleme gerektiğinde anahtar değişir', () => {
    const clip = { ...defaultClip({ id: 'c0001', kind: 'video', durationMs: 4_000 }), id: 'k0001' }
    const p = { aspect: '9:16', closing: true, clips: [clip], texts: [], assets: [vAsset(3_000)], audio: [voice(0, 3_000)] } as unknown as EditProject
    const k1 = renderKeyFor(p)
    expect(renderKeyFor({ ...p, audio: [voice(0, 3_000)] })).toBe(k1)
    expect(renderKeyFor({ ...p, audio: [voice(0, 5_000)] })).not.toBe(k1)
    expect(timeline(p.clips).total).toBe(4_000)
  })

  it('alignScenesToVoice: sahneler cümlenin seslendirmedeki payı kadar; ilk sahne orijinal sesi kapsar', () => {
    const out = alignScenesToVoice(['a'.repeat(40), 'b'.repeat(120)], 5, 16)
    expect(out[0]).toBeCloseTo(4 + 5, 1)
    expect(out[1]).toBeCloseTo(12 + 0.5, 1)
    expect(out.reduce((x, y) => x + y, 0)).toBeGreaterThanOrEqual(5 + 16 + 0.5)
    expect(alignScenesToVoice(['kısa', 'b'.repeat(200)], 0, 10)[0]).toBe(2.5)
    expect(alignScenesToVoice(['x'.repeat(30)], 0, 0)).toEqual([3.3])
  })
  it('sceneSentences: 7 sahneyi aşan cümleler atılmaz, birleşir', () => {
    const text = Array.from({ length: 10 }, (_, i) => `Bu ${i + 1}. cümle haberin önemli bir ayrıntısını anlatıyor.`).join(' ')
    const out = sceneSentences(text)
    expect(out).toHaveLength(7)
    for (let i = 1; i <= 10; i++) expect(out.join(' ')).toContain(`Bu ${i}. cümle`)
  })
  it('planScenes verilen süreleri kullanır', () => {
    const plan = planScenes(['Bir cümle burada.', 'İkinci cümle burada.'], [{ kind: 'image' }], [7, 8])
    expect(plan.map((s) => s.dur)).toEqual([7, 8])
    expect(plan[1]!.start).toBe(7)
  })
})

import { eventMainMs, newListItem } from '@/lib/listStudio/listModel'

describe('SES-SÜRE: etkinlik bölümü anlatıma göre uzar', () => {
  const item = (durationMs: number | null, voiceMs: number) => ({
    ...newListItem('Konser'),
    narrStartMs: 1_000,
    media: { kind: 'video' as const, url: 'https://x/v.mp4', name: 'v', durationMs, inMs: 2_000, outMs: 8_000 },
    voice: { url: 'https://x/a.wav', durationMs: voiceMs, hash: 'h', createdAt: 0 } as never,
  })
  it('kaynakta yer varsa video devam eder; yoksa kesilmiş aralık kalır (son kare tutulur)', () => {
    expect(eventMainMs({ voiceOn: true }, item(30_000, 3_000))).toBe(6_000)
    expect(eventMainMs({ voiceOn: true }, item(30_000, 9_000))).toBe(11_200)
    expect(eventMainMs({ voiceOn: true }, item(9_000, 9_000))).toBe(7_000)
    expect(eventMainMs({ voiceOn: false }, item(30_000, 9_000))).toBe(6_000)
  })
})

describe('KURGU SÜRE SINIRI: ağır projede hızlı kodlama', () => {
  it('kısa 1080p proje varsayılan hızda, uzun / 4K / HDR / zoom projesi hızlı', async () => {
    const { autoEditPreset } = await import('./editFfmpeg')
    const hd = 1920 * 1080
    expect(autoEditPreset({ seconds: 30, srcPixels: hd, hdrClips: 0, zoomClips: 0 })).toBe('veryfast')
    expect(autoEditPreset({ seconds: 120, srcPixels: hd, hdrClips: 0, zoomClips: 0 })).toBe('superfast')
    expect(autoEditPreset({ seconds: 60, srcPixels: 3840 * 2160, hdrClips: 0, zoomClips: 0 })).toBe('superfast')
    expect(autoEditPreset({ seconds: 90, srcPixels: 3840 * 2160, hdrClips: 2, zoomClips: 0 })).toBe('ultrafast')
    expect(autoEditPreset({ seconds: 40, srcPixels: hd, hdrClips: 0, zoomClips: 6 })).toBe('superfast')
  })
  it('hızlı kodlamada ölçekleme bicubic, varsayılanda lanczos', async () => {
    const { editFfmpegArgs } = await import('./editFfmpeg')
    const clip = { ...defaultClip({ id: 'c0001', kind: 'video', durationMs: 4_000 }), id: 'k0001' }
    const base = { W: 1080, H: 1920, clips: [{ clip, kind: 'video' as const, path: '/tmp/v.mp4', hasAudio: true }], texts: [], audio: [], outro: null, output: '/tmp/o.mp4' }
    expect(editFfmpegArgs(base).join(' ')).toContain('flags=lanczos')
    const fast = editFfmpegArgs({ ...base, preset: 'superfast' }).join(' ')
    expect(fast).toContain('flags=bicubic')
    expect(fast).toContain('-preset superfast')
  })
})

describe('KURGU SÜRE SINIRI: çalıştığı yere göre', () => {
  it("Vercel'de kalan süre (800 sn içinde), Railway'de 40 dk", async () => {
    const { ffmpegBudgetMs } = await import('./editRender')
    expect(ffmpegBudgetMs(0, false)).toBe(730_000)
    expect(ffmpegBudgetMs(200_000, false)).toBe(530_000)
    expect(ffmpegBudgetMs(700_000, false)).toBe(120_000)
    expect(ffmpegBudgetMs(0, true)).toBe(40 * 60 * 1000)
  })
})
