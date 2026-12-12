import { describe, expect, it } from 'vitest'
import { AI_JOB_TYPES, AI_LIBRARY_CATS, PROTECTED_OUTPUT_PATHS, cleanJobTitle, libraryCatOf, sortFilterJobs, type AiJob } from './model'
import { applyFolderOp, normalizeFolderState, parseFolderOp, projectKey } from '@/lib/media/projectFolders'

const j = (id: string, p: Partial<AiJob> & { title?: string | null } = {}) =>
  ({ id, type: 'image', status: 'hazir', createdAt: 0, gpuSeconds: null, input: { text: '' }, title: null, ...p }) as AiJob & { title?: string | null }

describe('AI Stüdyo kütüphanesi', () => {
  it('her iş türü tam bir kategoriye düşer', () => {
    for (const t of AI_JOB_TYPES) expect(AI_LIBRARY_CATS.filter((c) => (c.types as readonly string[]).includes(t))).toHaveLength(1)
    expect(libraryCatOf('muzik')).toBe('muzik')
    expect(libraryCatOf('v2v')).toBe('video')
    expect(libraryCatOf('skec')).toBe('sunum')
  })
  it('sıralama ve süzgeç', () => {
    const list = [
      j('a', { createdAt: 1, status: 'hata', type: 'muzik', gpuSeconds: 5 }),
      j('b', { createdAt: 3, status: 'hazir', type: 'image', title: 'Boğaz gün batımı' }),
      j('c', { createdAt: 2, status: 'calisiyor', type: 'video', input: { text: 'İstanbul drone' }, gpuSeconds: 90 }),
    ]
    expect(sortFilterJobs(list, { sort: 'yeni' }).map((x) => x.id)).toEqual(['b', 'c', 'a'])
    expect(sortFilterJobs(list, { sort: 'eski' }).map((x) => x.id)).toEqual(['a', 'c', 'b'])
    expect(sortFilterJobs(list, { sort: 'durum' }).map((x) => x.id)).toEqual(['c', 'a', 'b'])
    expect(sortFilterJobs(list, { sort: 'gpu' }).map((x) => x.id)).toEqual(['c', 'a', 'b'])
    expect(sortFilterJobs(list, { sort: 'yeni', status: 'hata' }).map((x) => x.id)).toEqual(['a'])
    expect(sortFilterJobs(list, { sort: 'yeni', cat: 'video' }).map((x) => x.id)).toEqual(['c'])
    expect(sortFilterJobs(list, { sort: 'yeni', q: 'boğaz' }).map((x) => x.id)).toEqual(['b'])
    expect(sortFilterJobs(list, { sort: 'yeni', q: 'İSTANBUL' }).map((x) => x.id)).toEqual(['c'])
  })
  it('ad temizlenir', () => {
    expect(cleanJobTitle('  Yeni   şarkı ')).toBe('Yeni şarkı')
    expect(cleanJobTitle('   ')).toBeNull()
    expect(cleanJobTitle(5)).toBeNull()
    expect(cleanJobTitle('x'.repeat(200))).toHaveLength(80)
  })
  it('hazır avatar portreleri silinmeye karşı korunur', () => {
    expect(PROTECTED_OUTPUT_PATHS.size).toBeGreaterThan(0)
    for (const p of PROTECTED_OUTPUT_PATHS) expect(p.startsWith('ai-studio/out/')).toBe(true)
  })
  it('AI işleri ortak klasörlere taşınabilir', () => {
    const op = parseFolderOp({ op: 'create', id: 'fabc1234', name: 'Müzikler', color: 'violet' })
    expect(op.ok).toBe(true)
    let st = applyFolderOp(normalizeFolderState(null), (op as { value: never }).value, 1)
    expect(st.ok).toBe(true)
    const mv = parseFolderOp({ op: 'move', keys: [projectKey('ai', 'aj0123456789abcdef'), 'edit:x1'], folderId: 'fabc1234' })
    expect(mv.ok).toBe(true)
    st = applyFolderOp((st as { value: never }).value, (mv as { value: never }).value, 2)
    const v = normalizeFolderState((st as { value: unknown }).value)
    expect(v.assign['ai:aj0123456789abcdef']).toBe('fabc1234')
    expect(parseFolderOp({ op: 'move', keys: ['bad:x'], folderId: null }).ok).toBe(false)
  })
})
