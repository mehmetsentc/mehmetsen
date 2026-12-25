import { describe, expect, it } from 'vitest'
import { MAX_AUDIO, parseAudio, timeline } from '@/lib/edit/editProject'
import { clipEffect, joinCuts, LOOK_OPTIONS, lookOf, soundtrack, type Cut, type Look, type Mark } from './editPlan'
import type { Scene } from './shots'

const on = { auto: true, grave: false }
const loud: Scene = { part: 'HOOK', text: 'x', transition: 'zoomin', effect: 'flas-giris', sound: 'whoosh-up', music: 'enerjik' }
const look = (o: Partial<Look> = {}): Look => ({ transition: 'none', effect: null, sound: null, music: null, ...o })
const marks = (l: Array<[number, Partial<Look>]>): Mark[] => { let t = 0; return l.map(([s, o]) => ({ startMs: t, endMs: (t += s * 1000), look: look(o) })) }

describe('otomatik kurgu', () => {
  it('önerilen görünüm uygulanır; tanınmayan değer yok sayılır; kapalıyken düz kesme', () => {
    expect(lookOf(loud, on)).toEqual({ transition: 'zoomin', effect: 'flas-giris', sound: 'whoosh-up', music: 'enerjik' })
    expect(lookOf({ part: 'x', text: 'x', transition: 'patlama', effect: 'none' }, on)).toEqual(look())
    expect(lookOf(loud, { auto: false, grave: false })).toEqual(look())
  })
  it('ağır konuda flaş, sarsıntı, müzik ve ses efekti hiçbir yoldan girmez', () => {
    const grave = { auto: true, grave: true }
    expect(lookOf(loud, grave)).toEqual(look())
    expect(lookOf({ ...loud, transition: 'dissolve', effect: 'siyah-beyaz-dram' }, grave)).toEqual(look({ transition: 'dissolve', effect: 'siyah-beyaz-dram' }))
    const o = LOOK_OPTIONS(true)
    expect([o.sound, o.music]).toEqual([['none'], ['none']])
    for (const e of ['flas-giris', 'deprem', 'glitch', 'kamera-flasi', 'polis-isigi']) expect(o.effect).not.toContain(e)
    expect(o.transition).not.toContain('fadewhite')
  })
  it('belge okunur kalır; vuruş yalnız bölümün ilk görüntüsünde; efektsiz fotoğraf yakınlaşır', () => {
    const e = (effect: string | null, kind: string, first: boolean, still = true) => clipEffect(look({ effect }), on, { kind, still, first })
    expect(e('glitch', 'DOCUMENT', true)).toBeNull()
    expect(e('bulanik-sansur', 'DOCUMENT', false)).toBe('bulanik-sansur')
    expect([e('flas-giris', 'PHOTO', true), e('flas-giris', 'PHOTO', false), e('flas-giris', 'VIDEO', false, false)]).toEqual(['flas-giris', 'yavas-zoom', null])
    expect(e('film-greni', 'VIDEO', false, false)).toBe('film-greni')
    expect(clipEffect(look(), { auto: false, grave: false }, { kind: 'PHOTO', still: true, first: true })).toBeNull()
  })
  it('geçişler görüntüyü sesten kaydırmaz: her klip tam zamanında yerleşir', () => {
    const cut = (ms: number, transition: Cut['transition']): Cut => ({ assetId: 'a', ms, transition, effect: null })
    const cuts = [cut(4000, 'none'), cut(3000, 'dissolve'), cut(600, 'fade'), cut(500, 'zoomin'), cut(5000, 'none'), cut(7000, 'slideleft')]
    const t = timeline(joinCuts(cuts).map((c) => ({ ...c, speed: 1 })))
    let end = 0
    cuts.forEach((c, i) => { end += c.ms; expect(t.ends[i]).toBe(end) })
    expect(t.total).toBe(20_100)
  })
  it('müzik sahneden sahneye zıplamaz, geçişte örtüşür, video bitene kadar sürer', () => {
    const s = soundtrack(marks([[20, { music: 'sondakika' }], [5, {}], [20, { music: 'sakin' }], [6, { music: 'modern' }]]))
    expect(s.map((x) => [x.music, x.startMs, x.endMs])).toEqual([['sondakika', 0, 25_750], ['sakin', 24_250, null]])
    expect(soundtrack(marks([[5, { music: 'sakin' }], [5, { music: 'modern' }]])).map((x) => x.music)).toEqual(['sakin'])
    expect(soundtrack(marks([[30, {}]]))).toEqual([])
  })
  it('ses efektleri sıkışmaz, sınırı aşmaz ve seslendirmeye yer kalır; hepsini Kurgu kabul eder', () => {
    const s = soundtrack(marks([[10, { sound: 'whoosh-up' }], [2, { sound: 'click' }], [1, { sound: 'whoosh-down' }], [10, { sound: 'whoosh-down' }]]))
    expect(s.map((x) => [x.sfx, x.startMs])).toEqual([['whoosh-up', 0], ['click', 10_000]])
    const many = soundtrack(marks(Array.from({ length: 120 }, (_, i): [number, Partial<Look>] => [5, { sound: 'whoosh-up', music: i % 2 ? 'sakin' : 'modern' }])))
    expect(many.length).toBe(MAX_AUDIO - 1)
    for (const a of many) expect(parseAudio(a, [])).toEqual({ ok: true, value: a })
  })
})
