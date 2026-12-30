import { describe, expect, it } from 'vitest'
import { audioLenMs, defaultClip, parseAudio, renderKeyFor, timeline, voiceHoldMs, type AudioItem, type EditAsset, type EditProject, type TextItem, type VideoClip } from './editProject'
import { gainAt, retime, splitAudio, trimAudio, type Timed } from './audioEdit'
import { planNarration, setCutSound, cutSound } from './narration'
import { transitionLook } from './transitionLook'
import { editFfmpegArgs } from './editFfmpeg'

const wav: EditAsset = { id: 'ses01', kind: 'audio', source: 'tts', url: 'https://x/v.wav', name: 'v', durationMs: 20_000, addedAt: 0 }
const img = (id: string): EditAsset => ({ id, kind: 'image', source: 'upload', url: `https://x/${id}.png`, name: id, durationMs: null, addedAt: 0 })
const assets = [wav, img('img01'), img('img02'), img('img03'), img('img04')]
const voice = (v: Partial<AudioItem> = {}): AudioItem => ({ id: 'v0001', kind: 'voice', assetId: 'ses01', music: null, text: 'Birinci cümle burada. İkinci cümle burada.', startMs: 0, endMs: null, volume: 1, fade: false, ...v })
const clip = (n: number, ms: number, v: Partial<VideoClip> = {}): VideoClip => ({ ...defaultClip(img(`img0${n}`)), id: `clip${n}`, outMs: ms, ...v })
const cap = (id: string, text: string, startMs: number, endMs: number): TextItem => ({ id, text, startMs, endMs, style: 'altyazi', x: 0.5, y: 0.8, size: 60, color: '#FFFFFF' })
const base = (v: Partial<Timed> = {}): Timed => ({ clips: [clip(1, 5000), clip(2, 5040), clip(3, 5040), clip(4, 5040)], texts: [cap('t0001', 'Birinci cümle burada.', 0, 10_000), cap('t0002', 'İkinci cümle burada.', 10_000, 20_000)], audio: [voice()], ...v })

describe('ses düzenleme', () => {
  it('süre, kaynak başlangıcı ve hızdan hesaplanır', () => {
    expect(audioLenMs(voice(), 20_000)).toBe(20_000)
    expect(audioLenMs(voice({ inMs: 5000, speed: 1.5 }), 20_000)).toBe(10_000)
    expect(audioLenMs(voice({ startMs: 1000, endMs: 4000, speed: 2 }), 20_000)).toBe(3000)
    expect(voiceHoldMs(5000, [voice({ speed: 2 })], assets, '16:9')).toBe(10_000 - 5000 + 600)
  })
  it('bölünen iki parça kaynakta ve çizelgede kesintisiz sürer', () => {
    const [a, b] = splitAudio(voice({ startMs: 1000, inMs: 2000, speed: 1.5 }), 7000, 20_000)!
    expect(a).toMatchObject({ startMs: 1000, endMs: 7000, inMs: 2000, fadeOutMs: 0 })
    expect(b).toMatchObject({ startMs: 7000, endMs: null, inMs: 11_000, speed: 1.5, fadeInMs: 0 })
    expect(b.id).not.toBe(a.id)
    expect(`${a.text} ${b.text}`).toBe(voice().text)
    expect(splitAudio(voice(), 100, 20_000)).toBeNull()
    expect(splitAudio(voice(), 25_000, 20_000)).toBeNull()
  })
  it('kenar kırpılınca kalan bölüm yerinden oynamaz, dosyanın dışına çıkmaz', () => {
    expect(trimAudio(voice({ speed: 2 }), 'l', 3000, 20_000)).toMatchObject({ startMs: 3000, inMs: 6000, endMs: null })
    expect(trimAudio(voice({ startMs: 3000, inMs: 1000 }), 'l', 0, 20_000)).toMatchObject({ startMs: 2000, inMs: 0 })
    expect(trimAudio(voice(), 'r', 8000, 20_000).endMs).toBe(8000)
    expect(trimAudio(voice({ endMs: 8000 }), 'r', 90_000, 20_000).endMs).toBeNull()
  })
  it('hız değişince görüntü, yazı ve efekt sesle birlikte taşınır', () => {
    const sfx: AudioItem = { ...voice(), id: 'fx001', kind: 'sfx', sfx: 'click', assetId: null, startMs: 10_000 }
    const d = base({ audio: [voice(), sfx] })
    const out = retime(d, 'v0001', 1.25, assets, true)
    const [was, now] = [timeline(d.clips), timeline(out.clips)]
    was.starts.forEach((s, i) => expect(Math.abs(now.starts[i]! - s / 1.25)).toBeLessThanOrEqual(1))
    expect(Math.abs(now.total - was.total / 1.25)).toBeLessThanOrEqual(1)
    expect(out.texts[1]).toMatchObject({ startMs: 8000, endMs: 16_000 })
    expect(out.audio[1]!.startMs).toBe(8000)
    const back = retime(out, 'v0001', 1, assets, true)
    expect(Math.abs(timeline(back.clips).total - was.total)).toBeLessThanOrEqual(2)
    expect(back.audio[0]!.speed).toBeUndefined()
  })
  it('yalnız ses seçilince başka hiçbir şey kaymaz; sonraki parçalar ötelenir', () => {
    const d = base()
    const alone = retime(d, 'v0001', 0.8, assets, false)
    expect(alone.clips).toBe(d.clips)
    expect(alone.texts).toBe(d.texts)
    const two = retime(base({ audio: [voice({ endMs: 10_000 }), voice({ id: 'v0002', startMs: 10_000, inMs: 10_000 })] }), 'v0001', 2, assets, true)
    expect(two.audio[0]).toMatchObject({ endMs: 5000, speed: 2 })
    expect(two.audio[1]).toMatchObject({ startMs: 5000, inMs: 10_000 })
  })
  it('kayıtta yeni alanlar korunur, varsayılanlar yazılmaz; eski anahtarlar değişmez', () => {
    const r = parseAudio({ ...voice(), inMs: 500, speed: 9, fadeInMs: 200 }, assets)
    expect(r.ok && r.value).toMatchObject({ inMs: 500, speed: 2, fadeInMs: 200 })
    const plain = parseAudio({ ...voice(), inMs: 0, speed: 1 }, assets)
    expect(plain.ok && Object.keys(plain.value).sort()).toEqual(Object.keys(voice()).sort())
    const p = { aspect: '16:9', closing: true, assets, ...base() } as unknown as EditProject
    expect(renderKeyFor({ ...p, audio: [voice({ speed: 1.1 })] })).not.toBe(renderKeyFor(p))
  })
  it('dışa aktarma: önce kaynak kesilir, sonra perde bozulmadan hızlanır', () => {
    const args = editFfmpegArgs({ W: 1920, H: 1080, clips: [{ clip: clip(1, 5000), kind: 'image', path: '/a.png', hasAudio: false }], texts: [], audio: [{ item: voice({ inMs: 2000, speed: 1.5, endMs: 4000, fadeInMs: 500, fadeOutMs: 0 }), path: '/v.wav', loop: false }], outro: null, output: '/o.mp4' })
    const g = args[args.indexOf('-filter_complex') + 1]!
    expect(g).toMatch(/atrim=start=2\.000,asetpts=N\/SR\/TB,atempo=1\.5000,atrim=0:4\.000/)
    expect(g).toContain('afade=t=in:st=0:d=0.50')
    expect(g).not.toContain('afade=t=out')
    expect(Number(args[args.indexOf('/v.wav') - 2])).toBeGreaterThanOrEqual(8)
  })
  it('önizleme düzeyi yumuşatmayı izler', () => {
    const a = voice({ endMs: 10_000, fadeInMs: 1000, fadeOutMs: 2000 })
    expect(gainAt(a, 500, 10_000)).toBeCloseTo(0.5)
    expect(gainAt(a, 5000, 10_000)).toBe(1)
    expect(gainAt(a, 9000, 10_000)).toBeCloseTo(0.5)
  })
})

describe('anlatıma uygun geçişler', () => {
  const slot = (key: string, part: string, kind = 'PHOTO') => ({ key, kind, add: 'x', find: '', source: null, part })
  const story = () => base({
    clips: [clip(1, 5000, { slot: slot('aaaa', 'Giriş') }), clip(2, 5040, { slot: slot('bbbb', 'Giriş') }), clip(3, 5040, { slot: slot('cccc', 'Belgeler') }), clip(4, 5040, { slot: slot('dddd', 'Belgeler', 'DOCUMENT') })],
    texts: [cap('t0001', 'Aile o gün', 0, 5000), cap('t0002', 'evden çıktı.', 5000, 10_000), cap('t0003', 'Belgeler başka söylüyor.', 10_000, 15_000), cap('t0004', 'Kayıt burada.', 15_000, 20_000)],
  })
  it('cümle ortasında düz kesme, bölüm başında güçlü geçiş; çizelge kaymaz', () => {
    const d = story()
    const r = planNarration(d, assets, { grave: false, sound: true })
    expect(r.d.clips.map((c) => c.transition)).toEqual(['none', 'none', 'fadeblack', 'fade'])
    expect(r.d.audio.filter((a) => a.auto).map((a) => a.sfx)).toEqual(['impact'])
    const [was, now] = [timeline(d.clips), timeline(r.d.clips)]
    was.starts.forEach((s, i) => expect(Math.abs(now.starts[i]! - s)).toBeLessThanOrEqual(1))
    expect(r.d.audio[0]).toEqual(d.audio[0])
  })
  it('ağır konuda yalnız sakin geçiş ve yumuşak ses; yeniden uygulayınca ses çoğalmaz', () => {
    const r = planNarration(story(), assets, { grave: true, sound: true })
    for (const c of r.d.clips) expect(['none', 'fade', 'fadeblack']).toContain(c.transition)
    for (const a of r.d.audio.filter((x) => x.kind === 'sfx')) expect(['soft-air', 'page']).toContain(a.sfx)
    const again = planNarration(r.d, assets, { grave: true, sound: true })
    expect(again.d.audio.length).toBe(r.d.audio.length)
    expect(planNarration(r.d, assets, { grave: true, sound: false }).d.audio).toHaveLength(1)
  })
  it('anlatımda geçen söz kendi sesini getirir; ağır konuda yalnız kâğıt sesi kalır', () => {
    const d = base({ clips: [clip(1, 40_000)], texts: [cap('t0001', 'Mahkeme dosya istedi.', 1000, 5000), cap('t0002', 'O paylaşım silindi.', 12_000, 16_000), cap('t0003', 'Yılın ödülünü aldı.', 24_000, 28_000)] })
    const sounds = (grave: boolean) => planNarration(d, assets, { grave, sound: true }).d.audio.filter((x) => x.auto).map((x) => x.sfx)
    expect(sounds(false)).toEqual(['page', 'click', 'chime'])
    expect(sounds(true)).toEqual(['page'])
  })
  it('elle eklenen ses silinmez', () => {
    const own: AudioItem = { ...voice(), id: 'fx001', kind: 'sfx', sfx: 'click', assetId: null, startMs: 2000 }
    const d = story()
    const r = planNarration({ ...d, audio: [...d.audio, own] }, assets, { grave: false, sound: false })
    expect(r.d.audio).toContainEqual(own)
  })
  it('tek geçişin sesi seçilir, değişir ve kaldırılır', () => {
    const one = setCutSound(story(), 2, 'chime')
    expect(cutSound(one, 2)?.sfx).toBe('chime')
    const two = setCutSound(one, 2, 'page')
    expect(two.audio.filter((a) => a.kind === 'sfx').map((a) => a.sfx)).toEqual(['page'])
    expect(setCutSound(two, 2, null).audio).toHaveLength(1)
  })
  it('önizleme: geçişin başında eski, sonunda yeni görüntü görünür', () => {
    for (const t of ['fade', 'fadeblack', 'slideleft', 'wipeleft', 'circleopen', 'zoomin', 'hblur', 'radial', 'smoothleft'] as const) expect(transitionLook(t, 0.5), t).not.toBeNull()
    expect(transitionLook('none', 0.5)).toBeNull()
    expect(transitionLook('fade', 0)!.out.opacity).toBe(1)
    expect(transitionLook('fade', 1)!.out.opacity).toBe(0)
  })
})
