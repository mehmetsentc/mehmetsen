import { describe, expect, it } from 'vitest'
import { dragFocus, outsideStorySafe, parseStill, push, redo, startHistory, undo } from './stillDraft'

const ok = { v: 1, at: 1000, tpl: 'manset', aspect: '4:5', content: { headline: 'A', items: [] }, story: null, caption: null }

describe('yarım kalan paylaşım düzenlemesi', () => {
  it('bozuk, eski ya da bilinmeyen kayıt açılmaz', () => {
    expect(parseStill(JSON.stringify(ok), 2000)?.content?.headline).toBe('A')
    expect(parseStill('{', 2000)).toBeNull()
    expect(parseStill(null, 2000)).toBeNull()
    expect(parseStill(JSON.stringify({ ...ok, at: undefined }), 2000)).toBeNull()
    expect(parseStill(JSON.stringify(ok), 1000 + 15 * 24 * 3600_000)).toBeNull()
    expect(parseStill(JSON.stringify({ ...ok, tpl: 'silinmis' }), 2000)).toBeNull()
    expect(parseStill(JSON.stringify({ ...ok, aspect: '16:9' }), 2000)).toBeNull()
    expect(parseStill(JSON.stringify({ ...ok, tpl: 'tema' }), 2000)).toBeNull()
  })
  it('geri al ve ileri al; hızlı yazılanlar tek adımdır, yeni değişiklik ileriyi siler', () => {
    let h = startHistory('a')
    h = push(h, 'b', 1000)
    h = push(h, 'bc', 1200)
    h = push(h, 'd', 5000)
    expect(undo(h).now).toBe('bc')
    expect(undo(undo(h)).now).toBe('a')
    expect(undo(undo(undo(h))).now).toBe('a')
    expect(redo(undo(h)).now).toBe('d')
    const again = push(undo(h), 'x', 9000)
    expect(redo(again).now).toBe('x')
    expect(push(undo(h), 'x', 5100).past.at(-1)).toBe('bc')
  })
})

describe('parmakla kırpma', () => {
  it('görsel parmağı izler, kenarda durur, pay yoksa kaymaz', () => {
    const f = { x: 0.5, y: 0.5, zoom: 1 }
    const wide = { w: 1600, h: 900 }
    const box = { w: 360, h: 450 }
    const a = dragFocus(f, 44, 30, box, wide)
    expect(a.x).toBeCloseTo(0.4)
    expect(a.y).toBe(0.5)
    expect(dragFocus(f, 9999, 0, box, wide).x).toBe(0)
    expect(dragFocus({ ...f, zoom: 2 }, 0, 45, box, wide).y).toBeCloseTo(0.4)
  })
  it('hikâyede düğmelerin kapattığı yazı bulunur', () => {
    const b = (y: number) => ({ x: 100, y, w: 200, h: 40, text: 't' })
    expect(outsideStorySafe([b(100), b(900), b(1700)]).map((x) => x.y)).toEqual([100, 1700])
  })
})
