import { describe, expect, it } from 'vitest'
import { defaultClip, overlapMs, timeline, type EditAsset, type VideoClip } from '@/lib/edit/editProject'
import { chapterAt, chaptersOf } from './chapters'

const img: EditAsset = { id: 'a', kind: 'image', source: 'upload', url: 'https://x/a.png', name: 'a', durationMs: null, addedAt: 0 }
const clip = (id: string, part?: string, key = id): VideoClip => ({ ...defaultClip(img, id), inMs: 0, outMs: 2_000, ...(part ? { slot: { key, kind: 'PHOTO', add: id, find: '', source: null, part } } : {}) })

describe('bölüm rehberi', () => {
  it('yan yana klipleri bölümde toplar; süre aralıkları boşluksuz ilerler', () => {
    const clips = [clip('k1', 'Giriş'), clip('k2', 'Giriş'), clip('k3'), clip('k4', 'Kanıt'), clip('k5', 'Kanıt', 'k4')]
    const tl = timeline(clips)
    const l = chaptersOf(clips, tl)
    expect(l.map((c) => [c.no, c.title, c.from, c.to, c.keys.length])).toEqual([[1, 'Giriş', 0, 2, 2], [2, 'Kanıt', 3, 4, 1]])
    expect(l[1]!.start).toBe(l[0]!.end)
    expect(l[1]!.end).toBe(tl.total)
    expect(chapterAt(l, 0)?.title).toBe('Giriş')
    expect(chapterAt(l, tl.total + 5_000)?.title).toBe('Kanıt')
    expect(chapterAt([], 0)).toBeNull()
  })
  it('geçiş süresi ayarı klip sınırını aşmaz; ayarsız eski projede süre değişmez', () => {
    const a = clip('a1')
    const b = { ...clip('b1'), transition: 'fade' as const }
    expect(overlapMs(a, b)).toBe(500)
    expect(overlapMs(a, { ...b, transitionMs: 350 })).toBe(350)
    expect(overlapMs({ ...a, outMs: 600 }, { ...b, transitionMs: 1_000 })).toBe(300)
    expect(overlapMs(a, { ...b, transition: 'none', transitionMs: 900 })).toBe(40)
  })
})
