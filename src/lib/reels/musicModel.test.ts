import { describe, expect, it } from 'vitest'
import { candidatesFor, parseTrackPatch, pickTrack, type LibraryTrack } from './musicModel'

const tr = (id: string, categories: LibraryTrack['categories'], active = true, createdAt = 1): LibraryTrack => ({ id, name: id, url: `https://x/${id}.m4a`, storagePath: '', durationMs: 1, startMs: 0, volume: 1, categories, active, createdBy: 'u', createdAt, updatedAt: 1 })

describe('müzik deposu', () => {
  it('önce kategorinin müzikleri, yoksa tüm kategoriler; arşivdekiler çalmaz', () => {
    const list = [tr('a', ['spor']), tr('b', ['tum']), tr('c', ['spor'], false)]
    expect(candidatesFor(list, 'spor').map((t) => t.id)).toEqual(['a'])
    expect(candidatesFor(list, 'ekonomi').map((t) => t.id)).toEqual(['b'])
    expect(candidatesFor([tr('c', ['spor'], false)], 'spor')).toEqual([])
  })
  it('varsayılan müzik: kategoriye özel yoksa o çalar, «tüm kategoriler»in ve stokun yerine geçer', () => {
    const def = { ...tr('d', ['ekonomi']), isDefault: true }
    const list = [tr('a', ['spor']), tr('b', ['tum']), def]
    expect(candidatesFor(list, 'spor').map((t) => t.id)).toEqual(['a'])
    expect(candidatesFor(list, 'siyaset').map((t) => t.id)).toEqual(['d'])
    expect(candidatesFor([tr('b', ['tum']), { ...def, active: false }], 'siyaset').map((t) => t.id)).toEqual(['b'])
    expect(parseTrackPatch({ isDefault: true }).isDefault).toBe(true)
  })
  it('aynı haber aynı müziği alır', () => {
    const list = [tr('a', ['spor'], true, 1), tr('b', ['spor'], true, 2), tr('c', ['spor'], true, 3)]
    expect(pickTrack(list, 'spor', 'news1')?.id).toBe(pickTrack(list, 'spor', 'news1')?.id)
    const seen = new Set(['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'].map((s) => pickTrack(list, 'spor', s)?.id))
    expect(seen.size).toBeGreaterThan(1)
    expect(pickTrack([], 'spor', 'x')).toBeNull()
  })
  it('düzenleme sınırları', () => {
    expect(parseTrackPatch({ volume: 9, categories: ['spor', 'xx', 'spor'], name: '  Akşam <b>' })).toEqual({ volume: 1.6, categories: ['spor'], name: 'Akşam b' })
  })
})
