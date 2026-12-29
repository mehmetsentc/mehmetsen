import { describe, expect, it } from 'vitest'
import { closingSegmentArgs, editFfmpegArgs, joinSegmentsArgs, stillArgs } from './editFfmpeg'
import { defaultClip, maxTotalMs, parseEdit, renderProblem, timeline, type EditProject, type TextItem, type VideoClip } from './editProject'
import { needsSections, sectionsOf, sectionTexts } from './editSections'

const img = { id: 'image1', kind: 'image' as const, source: 'upload' as const, url: 'https://x/i.png', name: 'i', durationMs: null, addedAt: 1 }
const clips = (n: number, ms: number): VideoClip[] => Array.from({ length: n }, (_, i) => ({ ...defaultClip(img, `clip${i}`), outMs: ms + (i % 7) * 13, transition: (['fade', 'none', 'dissolve'] as const)[i % 3]! }))
const text = (id: string, startMs: number, endMs: number): { item: TextItem } => ({ item: { id, text: id, startMs, endMs, style: 'altyazi', x: 0.5, y: 0.8, size: 50, color: '#FFFFFF' } })

const none = { audio: [], assets: [], aspect: '16:9' as const }

describe('uzun video bölümleri', () => {
  it('eski sınırlar içindeki proje tek seferde üretilir', () => {
    expect(needsSections({ ...none, clips: clips(30, 5000), texts: [] })).toBe(false)
    expect(needsSections({ ...none, clips: clips(40, 5000), texts: [] })).toBe(true)
    expect(needsSections({ ...none, clips: clips(5, 5000), texts: Array.from({ length: 41 }, (_, i) => text(`t${i}`, 0, 500).item) })).toBe(true)
    // klipler kısa, seslendirme uzun: son kare tutulduğu için video yine uzundur
    expect(needsSections({ ...none, clips: clips(5, 5000), texts: [], audio: [{ id: 'ses1', kind: 'voice', assetId: 'a', music: null, text: null, startMs: 0, endMs: 600_000, volume: 1, fade: false }] })).toBe(true)
  })
  it('bölümlerin kare toplamı videonun kare sayısıdır; kayma birikmez', () => {
    for (const [n, ms, hold] of [[240, 4987, 0], [300, 3333, 1234], [3, 59_000, 0], [1, 4000, 500]] as const) {
      const c = clips(n, ms)
      const s = sectionsOf(c, hold)
      expect(s.reduce((x, y) => x + y.frames, 0)).toBe(Math.round(((timeline(c).total + hold) * 30) / 1000))
      expect(s.map((x) => x.final)).toEqual(s.map((_, i) => i === s.length - 1))
    }
  })
  it('kesim geçişin bittiği yerdedir: sonraki klip iki bölümde de bulunur, kalan yerinden sürer', () => {
    const c = clips(60, 5000)
    const tl = timeline(c)
    const s = sectionsOf(c)
    for (let i = 1; i < s.length; i++) {
      expect(s[i]!.first).toBe(s[i - 1]!.last)
      const from = s[i]!.baseMs + s[i]!.skipMs
      expect(Math.abs(from - (tl.starts[s[i]!.first]! + tl.overlaps[s[i]!.first]!))).toBeLessThanOrEqual(17)
    }
  })
  it('yazı bölüm saatine çevrilir, sınırdaki yazı iki bölümde de görünür', () => {
    const c = clips(60, 5000)
    const s = sectionsOf(c)
    const cut = s[1]!.baseMs + s[1]!.skipMs
    const t = [text('once', 0, 1000), text('sinir', cut - 500, cut + 500), text('sonra', cut + 800, cut + 1800)]
    expect(sectionTexts(t, s[0]!).map((x) => x.item.id)).toEqual(['once', 'sinir'])
    const b = sectionTexts(t, s[1]!)
    expect(b.map((x) => x.item.id)).toEqual(['sinir', 'sonra'])
    expect(b[1]!.item.startMs).toBe(cut + 800 - s[1]!.baseMs)
  })
  it('iş parçacığı sayısı sunucunun çekirdek sayısıyla katlanmaz', () => {
    // sınırsızken 8 klip + 10 yazılık bölüm 48 çekirdekte ~1800 iş parçacığı açıyordu: «Resource temporarily unavailable» (ffmpeg 245)
    const c = clips(60, 5000)
    const s = sectionsOf(c)[1]!
    const input = { W: 1920, H: 1080, clips: c.slice(s.first, s.last + 1).map((clip, i) => ({ clip, kind: i ? ('image' as const) : ('video' as const), path: `/tmp/${i}`, hasAudio: false })), texts: [], audio: [], outro: null, output: '/tmp/p.mov' }
    for (const a of [editFfmpegArgs({ ...input, segment: s }), editFfmpegArgs(input), closingSegmentArgs({ W: 1920, H: 1080, outro: { image: '/tmp/o.jpg', sting: null }, output: '/tmp/c.mov' })]) {
      const g = a.indexOf('-filter_complex_threads')
      expect(g).toBeGreaterThan(-1)
      expect(Number(a[g + 1])).toBeLessThanOrEqual(4)
      const enc = a.indexOf('-threads', a.indexOf('-c:v'))
      expect(enc).toBeGreaterThan(-1)
      expect(Number(a[enc + 1])).toBeLessThanOrEqual(8)
    }
    const v = editFfmpegArgs({ ...input, segment: s })
    expect(v.slice(0, v.indexOf('/tmp/0'))).toContain('-threads')
    const still = stillArgs(input.clips[1]!, 1920, 1080, '/tmp/s.png')
    expect(still).toContain('-filter_complex_threads')
  })
  it('bölüm komutu tam kare yazar; birleştirme görüntüyü yeniden kodlamaz, sesi bir kez karıştırır', () => {
    const c = clips(60, 5000)
    const s = sectionsOf(c)[1]!
    const a = editFfmpegArgs({ W: 1920, H: 1080, clips: c.slice(s.first, s.last + 1).map((clip) => ({ clip, kind: 'image', path: '/tmp/i.png', hasAudio: false })), texts: [], audio: [], outro: null, output: '/tmp/p.mov', segment: s })
    expect(a[a.indexOf('-frames:v') + 1]).toBe(String(s.frames))
    expect(a).toContain('pcm_s16le')
    // ses de tam aynı uzunlukta; -t yuvarlaması ve damga yuvarlaması kare düşürüyordu
    const graph = a[a.indexOf('-filter_complex') + 1]!
    expect(graph).toContain('settb=1/30,setpts=N')
    expect(graph).toContain(`atrim=end_sample=${s.frames * 1600}`)
    expect(a.slice(a.indexOf('-filter_complex'))).not.toContain('-t')
    const j = joinSegmentsArgs({ list: '/tmp/l.txt', totalMs: 300_000, closing: true, output: '/tmp/o.mp4', audio: [{ item: { id: 'mus1', kind: 'music', assetId: null, music: 'sakin', text: null, startMs: 0, endMs: null, volume: 0.15, fade: true }, path: '/tmp/m.m4a', loop: true }] })
    expect(j[j.indexOf('-c:v') + 1]).toBe('copy')
    // müzik kapanış kartına taşmaz, ses videonun sonuna kadar vardır
    expect(j[j.indexOf('-filter_complex') + 1]).toMatch(/atrim=0:300\.000.*atrim=0:302\.600\[mix\]/)
    expect(closingSegmentArgs({ W: 1920, H: 1080, outro: { image: '/tmp/o.jpg', sting: null }, output: '/tmp/c.mov' })).toContain('78')
  })
  it('20 dakika yalnız 16:9 projede', () => {
    const p = { title: 't', caption: '', aspect: '16:9', assets: [img], clips: [], texts: [], audio: [], closing: true, newsVideo: false } as unknown as EditProject
    const long = clips(240, 5000)
    expect(maxTotalMs('16:9')).toBe(1_200_000)
    expect(parseEdit({ clips: long }, p).ok).toBe(true)
    expect(parseEdit({ clips: long, aspect: '9:16' }, p)).toMatchObject({ ok: false, message: expect.stringContaining('3 dakika') })
    expect(renderProblem({ assets: [],  clips: clips(260, 5000), aspect: '16:9' })).toContain('20 dakika')
  })
})
