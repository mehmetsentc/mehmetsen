import { describe, expect, it } from 'vitest'
import { defaultClip, parseClip, renderProblem, timeline, type EditAsset, type VideoClip } from './editProject'
import { clearSlot, emptySlots, fillEmpty, fillSlot, nextEmpty, rollEdge, skipSlot, splitSlot, swapSlots, holdTiming, wavPeaks, slotGroups, type ClipSlot } from './slots'

const asset = (id: string, o: Partial<EditAsset> = {}): EditAsset => ({ id, kind: 'image', source: 'upload', url: `https://x.test/${id}`, name: id, durationMs: null, addedAt: 0, ...o })
const EMPTY = asset('bos0', { source: 'slot' })
const PHOTO = asset('foto')
const SHORT = asset('kisa', { kind: 'video', durationMs: 2_000 })
const LONG = asset('uzun', { kind: 'video', durationMs: 60_000 })
const ALL = [EMPTY, PHOTO, SHORT, LONG]
const slot = (key: string): ClipSlot => ({ key, kind: 'PHOTO', add: `Görüntü ${key}`, find: 'Arşiv', source: null, part: 'Giriş' })
const clip = (id: string, a: EditAsset, ms: number, o: Partial<VideoClip> = {}): VideoClip => ({ ...defaultClip(a, id), inMs: 0, outMs: ms, ...o })
const make = () => [
  clip('c001', PHOTO, 4_000, { slot: slot('aaaa') }),
  clip('c002', EMPTY, 7_000, { slot: slot('bbbb'), transition: 'fade', effect: 'yavas-zoom' }),
  clip('c003', EMPTY, 5_000, { slot: slot('cccc') }),
]
const total = (c: VideoClip[]) => timeline(c).total

describe('çizelgedeki boş görüntü yerleri', () => {
  it('boş yerler sırayla bulunur; sıradaki eksik, bulunulan andan sonrakidir, yoksa başa döner', () => {
    const c = make()
    expect(emptySlots(c, ALL).map((g) => g.slot.key)).toEqual(['bbbb', 'cccc'])
    expect(nextEmpty(c, ALL, 'bbbb')?.slot.key).toBe('cccc')
    expect(nextEmpty(c, ALL, 'cccc')?.slot.key).toBe('bbbb')
    expect(nextEmpty(fillEmpty(c, ALL), ALL, null)).toBeNull()
  })
  it('yer dolunca süre değişmez, geçiş kalır, görüntünün ne olduğu unutulmaz', () => {
    const c = fillSlot(make(), 'bbbb', PHOTO)
    expect(c).toHaveLength(3)
    expect(c[1]).toMatchObject({ assetId: 'foto', transition: 'fade', effect: 'yavas-zoom', outMs: 7_000, slot: { key: 'bbbb' } })
    expect(total(c)).toBe(total(make()))
  })
  it('uzun video kesilir; kısa video yer dolana dek yinelenir; videonun sesi kapalıdır', () => {
    const long = fillSlot(make(), 'bbbb', LONG)
    expect(long[1]).toMatchObject({ assetId: 'uzun', inMs: 0, outMs: 7_000, mute: true })
    expect(long[1]!.effect).toBeUndefined()
    const short = fillSlot(make(), 'bbbb', SHORT)
    const mine = short.filter((x) => x.slot?.key === 'bbbb')
    expect(mine.length).toBeGreaterThan(3)
    expect(mine.every((x) => x.outMs - x.inMs <= 2_000 && x.outMs - x.inMs >= 300)).toBe(true)
    expect(new Set(short.map((x) => x.id)).size).toBe(short.length)
    expect(Math.abs(total(short) - total(make()))).toBeLessThanOrEqual(2)
    // tek yer sayılır ve başka görüntüyle yine tek parçaya iner
    expect(slotGroups(short)).toHaveLength(3)
    const again = fillSlot(short, 'bbbb', PHOTO)
    expect(again).toHaveLength(3)
    expect(Math.abs(total(again) - total(make()))).toBeLessThanOrEqual(2)
  })
  it('çok kısa video yumuşak geçişlerin arasında yinelense de sonraki görüntüler kaymaz', () => {
    const tiny = asset('mini', { kind: 'video', durationMs: 1_000 })
    for (const ms of [3_100, 4_250, 5_730, 7_000]) {
      const base = [clip('c001', PHOTO, 4_000), clip('c002', EMPTY, ms, { slot: slot('bbbb'), transition: 'dissolve' }), clip('c003', PHOTO, 5_000, { transition: 'dissolve' })]
      const c = fillSlot(base, 'bbbb', tiny)
      expect(Math.abs(timeline(c).starts.at(-1)! - timeline(base).starts[2]!)).toBeLessThanOrEqual(2)
      expect(c.every((x) => x.outMs - x.inMs >= 200 && (x.assetId !== 'mini' || x.outMs <= 1_000))).toBe(true)
    }
  })
  it('bir dakikadan uzun yer, görsel sınırına uyan parçalarla dolar', () => {
    const c = fillSlot([clip('c001', EMPTY, 60_000, { slot: slot('aaaa') }), clip('c002', EMPTY, 40_000, { slot: slot('aaaa') })], 'aaaa', PHOTO)
    for (const x of c) expect(parseClip(x, ALL)).toMatchObject({ ok: true, value: { outMs: x.outMs } })
    expect(Math.abs(total(c) - 99_960)).toBeLessThanOrEqual(2)
  })
  it('boşaltılan yer aynı sürede yine boş kutu olur', () => {
    const c = clearSlot(fillSlot(make(), 'bbbb', SHORT), 'bbbb', ALL)
    expect(emptySlots(c, ALL).map((g) => g.slot.key)).toEqual(['bbbb', 'cccc'])
    expect(Math.abs(total(c) - total(make()))).toBeLessThanOrEqual(2)
  })
  it('atlanan yerde önceki görüntü sürer; video kaldığı yerden devam eder; baştaki boşluğa sonraki görüntü gelir', () => {
    expect(skipSlot(make(), 'bbbb', ALL)[1]!.assetId).toBe('foto')
    const v = skipSlot(fillSlot(make(), 'aaaa', LONG), 'bbbb', ALL)[1]!
    expect(v).toMatchObject({ assetId: 'uzun', inMs: 4_000, outMs: 11_000, transition: 'none' })
    const head = [clip('c001', EMPTY, 4_000, { slot: slot('aaaa') }), clip('c002', PHOTO, 3_000)]
    expect(skipSlot(head, 'aaaa', ALL)[0]!.assetId).toBe('foto')
    const none = [clip('c001', EMPTY, 4_000, { slot: slot('aaaa') })]
    expect(skipSlot(none, 'aaaa', [EMPTY])).toBe(none)
  })
  it('boş yer varken video üretilmez; eksikler doldurulunca üretilir', () => {
    expect(renderProblem({ aspect: '16:9', clips: make(), assets: ALL })).toContain('2 görüntü')
    expect(renderProblem({ aspect: '16:9', clips: fillEmpty(make(), ALL), assets: ALL })).toBeNull()
  })
  it('kayıtta yer bilgisi korunur, bozuk bilgi atılır', () => {
    expect(parseClip(make()[1], ALL)).toMatchObject({ ok: true, value: { slot: slot('bbbb') } })
    const bad = parseClip({ ...make()[1], slot: { key: '<x>', add: 5 } }, ALL)
    expect(bad.ok && bad.value.slot).toBeUndefined()
  })
  it('sesli projede kenar çekilince komşu klip telafi eder, toplam süre kaymaz', () => {
    const c = rollEdge(make(), 1, 'r', 1_000, ALL)
    expect(c.map((x) => x.outMs)).toEqual([4_000, 8_000, 4_000])
    expect(total(c)).toBe(total(make()))
    expect(rollEdge(make(), 1, 'l', 1_000, ALL).map((x) => x.outMs)).toEqual([5_000, 6_000, 5_000])
    expect(rollEdge(make(), 1, 'r', 99_000, ALL)[2]!.outMs).toBeGreaterThanOrEqual(300)
    const v = [clip('c001', SHORT, 1_500), clip('c002', PHOTO, 5_000)]
    expect(rollEdge(v, 0, 'r', 3_000, ALL).map((x) => x.outMs)).toEqual([2_000, 4_500])
  })
  it('bölünen yerin ikinci yarısı ayrı bir yer olur', () => {
    const [a, b] = splitSlot(make()[1]!, 3_000)
    expect([a.outMs, b.inMs, b.outMs]).toEqual([3_000, 3_000, 7_000])
    expect(b.slot!.key).not.toBe('bbbb')
    expect(parseClip(b, ALL)).toMatchObject({ ok: true, value: { slot: { key: b.slot!.key, add: 'Görüntü bbbb' } } })
  })
  it('iki yerin görüntüsü değişir; süreler yerinde kalır', () => {
    const c = swapSlots(fillSlot(make(), 'bbbb', LONG), 'aaaa', 'bbbb', ALL)
    expect(c.map((x) => [x.assetId, x.outMs - x.inMs])).toEqual([['uzun', 4_000], ['foto', 7_000], ['bos0', 5_000]])
    expect(timeline(c).starts).toEqual(timeline(make()).starts)
    expect(swapSlots(c, 'aaaa', 'aaaa', ALL)).toBe(c)
  })
  it('hız ya da geçiş değişince sonraki görüntüler yerinden oynamaz', () => {
    const base = fillSlot(make(), 'aaaa', LONG)
    const same = (next: VideoClip[]) => expect(timeline(next).starts.map((x, i) => Math.abs(x - timeline(base).starts[i]!) <= 2)).toEqual([true, true, true])
    const fast = holdTiming(base, base.map((x, i) => (i ? x : { ...x, speed: 2 })), ALL)
    expect(fast[0]).toMatchObject({ speed: 2, outMs: 8_000 })
    same(fast)
    const soft = holdTiming(base, base.map((x, i) => (i === 2 ? { ...x, transition: 'dissolve' as const } : i === 1 ? { ...x, transition: 'none' as const } : x)), ALL)
    same(soft)
    expect(Math.abs(total(soft) - total(base))).toBeLessThanOrEqual(2)
    // kaynak yetmezse hız düşer, yer kısalmaz
    const short = [clip('c001', SHORT, 2_000, { slot: slot('aaaa') }), clip('c002', PHOTO, 3_000)]
    const slow = holdTiming(short, [{ ...short[0]!, speed: 4 }, short[1]!], ALL)
    expect(slow[0]).toMatchObject({ inMs: 0, outMs: 2_000, speed: 1 })
    // yalnız kenar çekildiyse dokunulmaz
    const roll = rollEdge(base, 0, 'r', 500, ALL)
    expect(holdTiming(base, roll, ALL)).toBe(roll)
  })
  it('dalga biçimi sesin yüksek ve sessiz yerlerini gösterir', () => {
    const wav = Buffer.alloc(44 + 4_800 * 2)
    for (let i = 2_400; i < 4_800; i++) wav.writeInt16LE(i % 2 ? 9_000 : -9_000, 44 + i * 2)
    const p = wavPeaks(wav, 100)
    expect(p).toHaveLength(100)
    expect([p[10], p[90]]).toEqual(['0', 'z'])
    expect(wavPeaks(Buffer.alloc(60), 100)).toBe('')
  })
})
