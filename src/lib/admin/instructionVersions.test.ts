import { describe, expect, it } from 'vitest'
import { pickVersions } from './instructionVersions'

const rows = [1, 2, 3].map((version) => ({ version, content: `metin ${version}` }))

describe('pickVersions', () => {
  it('en yeniyi değil etkin sürümü gösterir ve bekleyen yeni sürümü söyler', () => {
    const r = pickVersions(rows, 2)
    expect([r.shown?.version, r.previous?.version, r.newer?.version, r.activeMissing]).toEqual([2, 1, 3, false])
  })
  it('etkin sürüm en yeniyse bekleyen yok', () => {
    const r = pickVersions(rows, 3)
    expect([r.shown?.version, r.previous?.version, r.newer]).toEqual([3, 2, null])
  })
  it('etkin sürüm listede yoksa bunu bildirir; tek sürümde önceki yok', () => {
    expect(pickVersions(rows, 9)).toMatchObject({ activeMissing: true, shown: { version: 3 } })
    expect(pickVersions([rows[0]], 1).previous).toBeNull()
    expect(pickVersions([], 1).shown).toBeNull()
  })
})
