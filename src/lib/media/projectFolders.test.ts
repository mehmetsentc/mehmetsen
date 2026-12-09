import { describe, expect, it } from 'vitest'
import { applyFolderOp, normalizeFolderState, parseFolderOp, EMPTY_FOLDERS, type FolderState } from './projectFolders'

const F1 = 'fabc123'
const F2 = 'fdef456'
const base: FolderState = { folders: [{ id: F1, name: 'Seçim', color: 'red', createdAt: 1 }], assign: { 'edit:ep1': F1 } }

describe('proje klasörleri', () => {
  it('klasör oluşturur, aynı adı (büyük/küçük harf farkı dahil) reddeder', () => {
    const r = applyFolderOp(base, { op: 'create', id: F2, name: 'Spor', color: 'sky' }, 5)
    expect(r.ok && r.value.folders.map((f) => f.name)).toEqual(['Seçim', 'Spor'])
    expect(applyFolderOp(base, { op: 'create', id: F2, name: 'SEÇİM', color: 'sky' }, 5).ok).toBe(false)
  })

  it('yeniden adlandırır ve renk değiştirir', () => {
    const r = applyFolderOp(base, { op: 'update', id: F1, name: 'Seçim 2026', color: 'emerald' }, 5)
    expect(r.ok && r.value.folders[0]).toMatchObject({ name: 'Seçim 2026', color: 'emerald' })
    expect(applyFolderOp(base, { op: 'update', id: F2, name: 'x' }, 5).ok).toBe(false)
  })

  it('klasör silinince projeler silinmez, klasörsüz olur', () => {
    const r = applyFolderOp(base, { op: 'delete', id: F1 }, 5)
    expect(r.ok && r.value).toEqual({ folders: [], assign: {} })
  })

  it('projeleri taşır ve klasörden çıkarır; olmayan klasöre taşımaz', () => {
    const moved = applyFolderOp(base, { op: 'move', keys: ['story:s1', 'edit:ep1'], folderId: F1 }, 5)
    expect(moved.ok && moved.value.assign).toEqual({ 'edit:ep1': F1, 'story:s1': F1 })
    const out = applyFolderOp(base, { op: 'move', keys: ['edit:ep1'], folderId: null }, 5)
    expect(out.ok && out.value.assign).toEqual({})
    expect(applyFolderOp(base, { op: 'move', keys: ['edit:ep1'], folderId: F2 }, 5).ok).toBe(false)
  })

  it('istemci işlemini doğrular', () => {
    expect(parseFolderOp({ op: 'create', id: F2, name: '  Yerel   haber ', color: 'pink' })).toEqual({ ok: true, value: { op: 'create', id: F2, name: 'Yerel haber', color: 'pink' } })
    expect(parseFolderOp({ op: 'create', id: 'bad id', name: 'x' }).ok).toBe(false)
    expect(parseFolderOp({ op: 'create', id: F2, name: '   ' }).ok).toBe(false)
    expect(parseFolderOp({ op: 'update', id: F1, color: 'gold' }).ok).toBe(false)
    expect(parseFolderOp({ op: 'move', keys: ['edit:../x'], folderId: F1 }).ok).toBe(false)
    expect(parseFolderOp({ op: 'move', keys: [], folderId: F1 }).ok).toBe(false)
    expect(parseFolderOp({ op: 'drop' }).ok).toBe(false)
  })

  it('bozuk kaydı temizler: geçersiz klasör, yetim eşleme atılır', () => {
    const n = normalizeFolderState({ folders: [{ id: F1, name: 'A', color: 'nope' }, { id: 'x', name: 'B' }], assign: { 'edit:ep1': F1, 'edit:ep2': F2, bogus: F1 } })
    expect(n).toEqual({ folders: [{ id: F1, name: 'A', color: 'slate', createdAt: 0 }], assign: { 'edit:ep1': F1 } })
    expect(normalizeFolderState(null)).toEqual(EMPTY_FOLDERS)
  })
})
