import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => new Map<string, Record<string, unknown>>())
vi.mock('@/lib/firebase/admin', () => {
  const ref = (id: string) => ({ id, get: async () => ({ exists: store.has(id), data: () => structuredClone(store.get(id)) }), set: async (v: Record<string, unknown>) => void store.set(id, v) })
  const col = () => ({ doc: (id = 'auto') => ref(id), add: async () => ref('audit') })
  return { getAdminFirestore: () => ({ collection: col, runTransaction: async (fn: (tx: unknown) => unknown) => fn({ get: (r: ReturnType<typeof ref>) => r.get(), set: (r: ReturnType<typeof ref>, v: Record<string, unknown>) => void store.set(r.id, v) }) }) }
})
vi.mock('@/lib/reels/musicLibrary', async (orig) => ({
  ...(await orig<object>()),
  listTracks: async () => [
    { id: 'acik', name: 'Açık parça', url: 'https://x.invalid/a.mp3', active: true, volume: 1, durationMs: 9000 },
    { id: 'kapali', name: 'Kapalı parça', url: 'https://x.invalid/b.mp3', active: false, volume: 1 },
  ],
}))
import { addAssets, createEditProject } from './editStore'

describe('kütüphaneden projeye müzik (M33, T17)', () => {
  let id = ''
  beforeEach(async () => {
    store.clear()
    const p = await createEditProject('u1', { name: 'P', ratio: '9:16' } as never, 1)
    id = (p as { value?: { id: string }; id?: string }).value?.id ?? (p as unknown as { id: string }).id
  })
  const add = (trackId: string) => addAssets('u1', id, { kind: 'track', trackId } as never, 2)
  it('açık parça müzik izine girer, ikinci kez eklenmez', async () => {
    const r = await add('acik')
    expect(r.ok && r.value.project.audio).toHaveLength(1)
    expect(await add('acik')).toMatchObject({ ok: false, code: 'already_added' })
  })
  it('kapalı ya da bilinmeyen parça kurguya giremez', async () => {
    expect(await add('kapali')).toMatchObject({ ok: false, code: 'track_off' })
    expect(await add('yok')).toMatchObject({ ok: false, code: 'track_not_found' })
  })
})
