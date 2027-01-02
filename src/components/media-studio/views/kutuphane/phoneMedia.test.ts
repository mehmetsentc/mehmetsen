import { describe, expect, it } from 'vitest'
import { audioItem, filterMedia, imageItem, mixKinds, videoItem } from './phoneMedia'

const v = (over: object) => videoItem({ id: 'vid1', title: 'Sahil', status: 'READY', rightsStatus: 'OWNED', originalStorageKey: 'a/b.mp4', durationMs: 1000, ...over } as never)
const track = (active: boolean) => audioItem({ id: 'mu1', name: 'Sakin', url: 'https://x.test/a.m4a', storagePath: 'a.m4a', durationMs: 9000, active } as never)

describe('telefon medya kütüphanesi', () => {
  it('hakkı belirsiz ya da hazır olmayan video projeye eklenemez', () => {
    expect(v({}).blocked).toBeNull()
    expect(v({ rightsStatus: 'UNKNOWN' })).toMatchObject({ right: 'unknown', rightLabel: 'Hak belirsiz' })
    expect(v({ rightsStatus: 'UNKNOWN' }).blocked).toMatch(/hak/i)
    expect(v({ rightsStatus: 'YENI_DEGER' }).blocked).toBeTruthy()
    expect(v({ status: 'FAILED' }).blocked).toMatch(/hazır değil/)
  })
  it('görsel yalnız haberde izinliyse açıktır; görselsiz haber listelenmez', () => {
    expect(imageItem({ newsId: 'n1', title: 'A', imageUrl: 'https://x.test/a.jpg', rightsOk: true })?.blocked).toBeNull()
    expect(imageItem({ newsId: 'n1', title: 'A', imageUrl: 'https://x.test/a.jpg' })?.blocked).toBeTruthy()
    expect(imageItem({ newsId: 'n1', title: 'A', imageUrl: null })).toBeNull()
  })
  it('tür, hak ve arama ayrı süzülür', () => {
    const all = [v({}), v({ id: 'vid2', title: 'Belirsiz', rightsStatus: 'UNKNOWN' }), track(true)]
    expect(filterMedia(all, { kind: 'audio', right: 'all', q: '' }).map((m) => m.kind)).toEqual(['audio'])
    expect(filterMedia(all, { kind: 'all', right: 'unknown', q: '' }).map((m) => m.title)).toEqual(['Belirsiz'])
    expect(filterMedia(all, { kind: 'all', right: 'all', q: 'SAHİL' })).toHaveLength(1)
    expect(track(false).blocked).toMatch(/kapalı/)
    // hazır olmayan dosya «kullanılabilir» sayılmaz
    expect(filterMedia([v({ status: 'FAILED' }), track(false), track(true)], { kind: 'all', right: 'ok', q: '' })).toHaveLength(1)
  })
  it('türler karışık sıralanır, kayıt kaybolmaz', () => {
    expect(mixKinds([v({}), v({ id: 'vid2' })], [track(true)]).map((m) => m.kind)).toEqual(['video', 'audio', 'video'])
  })
})
