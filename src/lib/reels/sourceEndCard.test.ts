import { describe, expect, it } from 'vitest'
import { endCardStart, isSourceVideo, parseTailLog, sourceEndAt } from './sourceEndCard'
import { tailOffset } from './scenePlan'

describe('kaynak tanıtımı', () => {
  it('SonDakika: donuk biten kart, önceki sahne kesmesinden atılır', () => {
    const log = '[Parsed_showinfo_4 @ 0x1] n:0 pts:1 pts_time:7.84 x\n[Parsed_freezedetect_1 @ 0x2] lavfi.freezedetect.freeze_start: 12.92'
    expect(endCardStart(parseTailLog(log, 173, 189))).toBeCloseTo(180.84, 2)
  })
  it('donmadan biten haber görüntüsüne dokunulmaz', () => {
    expect(endCardStart({ duration: 60, cuts: [52], freezeStart: null, blackStart: null })).toBeNull()
    const log = 'lavfi.freezedetect.freeze_start: 3\nlavfi.freezedetect.freeze_end: 6'
    expect(parseTailLog(log, 44, 60).freezeStart).toBeNull()
  })
  it('tek planlı sabit kamera (kesme yok) kesilmez', () => {
    expect(endCardStart({ duration: 30, cuts: [], freezeStart: 26, blackStart: null })).toBeNull()
  })
  it('siyah kapanışta yalnız siyah bölüm atılır', () => {
    expect(endCardStart({ duration: 60, cuts: [50], freezeStart: 57, blackStart: 57 })).toBe(57)
  })
  it('videonun yarısından fazlası kalmıyorsa kesilmez', () => {
    expect(endCardStart({ duration: 14, cuts: [6], freezeStart: 11, blackStart: null })).toBeNull()
  })
})

describe('hangi video kesilir', () => {
  it('kaynaktan alınan evet, cihazdan yüklenen hayır', () => {
    const base = 'https://storage.googleapis.com/b/news-videos/'
    expect(isSourceVideo({ url: `${base}admin/1797370583822_scraped.mp4`, origin: 'nahaber' })).toBe(true)
    expect(isSourceVideo({ url: 'https://site.com/v.mp4', origin: 'external' })).toBe(true)
    expect(isSourceVideo({ url: `${base}uid1/1797370583822_video.mp4`, origin: 'nahaber' })).toBe(false)
  })
  it('kart bulunamazsa uzun kaynak videosunun son 3 saniyesi atılır, kısa video kalır', () => {
    expect(sourceEndAt(180.84, 189)).toBeCloseTo(180.59, 2)
    expect(sourceEndAt(null, 60)).toBe(57)
    expect(sourceEndAt(null, 10)).toBeNull()
  })
})

describe('tailOffset', () => {
  it('seslendirmenin bittiği yerden sürer, sona atlamaz', () => {
    expect(tailOffset([{ media: 0, offset: 32.8, dur: 9.5 }], 0, 180.6, 4)).toBe(42.3)
  })
  it('kalan görüntü yetmezse videonun sonundan alınır', () => {
    expect(tailOffset([{ media: 0, offset: 10, dur: 9 }], 0, 20, 4)).toBe(15.7)
  })
})
