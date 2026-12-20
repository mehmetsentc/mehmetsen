import { describe, expect, it } from 'vitest'
import { categoryMusic, categoryMusicText } from './categoryMusic'
import type { LibraryTrack } from './musicModel'

const id = (n: number) => `mu${String(n).padStart(16, '0')}`
const tr = (n: number, o: Partial<LibraryTrack> = {}): LibraryTrack => ({ id: id(n), name: `Parça ${n}`, url: 'https://x/a.m4a', storagePath: '', durationMs: 1, startMs: 0, volume: 1, categories: ['tum'], active: true, createdBy: 'u', createdAt: n, updatedAt: 1, ...o })
const names = (m: ReturnType<typeof categoryMusic>) => (m.kind === 'tracks' ? m.tracks.map((t) => t.name) : m.kind)

describe('kategoride çalan müzik özeti', () => {
  it('kategoride seçilen müzik > tarzın müziği > depo > hazır müzik', () => {
    const all = [tr(1), tr(2), tr(3, { categories: ['spor'] })]
    expect(names(categoryMusic('spor', { spor: { music: id(1) } }, { spor: { musicTrackId: id(2) } }, all))).toEqual(['Parça 1'])
    expect(names(categoryMusic('spor', {}, { spor: { musicTrackId: id(2) } }, all))).toEqual(['Parça 2'])
    expect(names(categoryMusic('spor', {}, {}, all))).toEqual(['Parça 3'])
    expect(categoryMusic('spor', {}, {}, []).kind).toBe('builtin')
  })
  it('müziksiz seçimi tarz müziğini de susturur; kapalı müzik seçilmemiş sayılır', () => {
    expect(names(categoryMusic('spor', { spor: { music: 'off' } }, { spor: { musicTrackId: id(1) } }, [tr(1)]))).toBe('off')
    expect(categoryMusic('spor', { spor: { music: id(1) } }, {}, [tr(1, { active: false })]).kind).toBe('builtin')
  })
  it('sistemin müziksiz bıraktığı kategoride tarz için seçilen müzik çalar', () => {
    expect(names(categoryMusic('son-dakika', {}, {}, [tr(1)]))).toBe('off')
  })
  it('okunur metin', () => {
    expect(categoryMusicText({ kind: 'off' }, {})).toBe('Müziksiz')
    expect(categoryMusicText({ kind: 'tracks', tracks: [tr(1)] }, {})).toBe('Parça 1')
    expect(categoryMusicText({ kind: 'tracks', tracks: [tr(1), tr(2)] }, {})).toBe('2 müzik sırayla')
  })
})
