import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = new Map<string, Record<string, unknown>>()
vi.mock('server-only', () => ({}))
vi.mock('@/lib/social/accounts/audit', () => ({ writeSocialAudit: vi.fn(async () => undefined) }))
vi.mock('@/lib/media/mediaStore', () => ({ libraryVideoMeta: vi.fn() }))
vi.mock('@/lib/firebase/admin', () => {
  const ref = (id: string) => ({ id, get: async () => ({ exists: db.has(id), data: () => db.get(id) }), set: async (v: Record<string, unknown>) => void db.set(id, v) })
  return {
    getAdminFirestore: () => ({
      collection: () => ({ doc: ref }),
      runTransaction: (fn: (tx: unknown) => unknown) => fn({ get: (r: ReturnType<typeof ref>) => r.get(), set: (r: ReturnType<typeof ref>, v: Record<string, unknown>) => void db.set(r.id, v) }),
    }),
  }
})
import { createStory, updateStory } from './storyStore'

const scenes = (t: string) => [{ id: 'sahne1', text: t, highlights: [], label: null, visual: { kind: 'card' }, keepAudio: false, reason: null, need: null }]
const A = (baseRev: number, editSeq: number) => ({ baseRev, editSession: 'pencere-aaaa', editSeq })
const B = (baseRev: number, editSeq: number) => ({ baseRev, editSession: 'pencere-bbbb', editSeq })

describe('hikâye projesi: iki pencere', () => {
  let id = ''
  beforeEach(async () => {
    db.clear()
    const r = await createStory('u1', { title: 'Başlık', topic: 'Konu', rights: { kind: 'owned' } }, 1)
    if (!r.ok) throw new Error(r.message)
    id = r.value.id
  })
  it('eski sürümle gelen ikinci pencere reddedilir, ilk kayıt korunur', async () => {
    expect(await updateStory('u1', id, { scenes: scenes('Birinci pencerenin metni.'), ...A(0, 1) }, 2)).toMatchObject({ ok: true })
    expect(await updateStory('u1', id, { scenes: scenes('İkinci pencerenin metni.'), ...B(0, 1) }, 3)).toMatchObject({ ok: false, status: 409, code: 'edit_conflict' })
    expect((db.get(id)!.scenes as Array<{ text: string }>)[0]!.text).toBe('Birinci pencerenin metni.')
  })
  it('aynı pencerenin geciken isteği yeni kaydı geri almaz', async () => {
    await updateStory('u1', id, { scenes: scenes('Yeni metin burada.'), ...A(0, 2) }, 2)
    expect(await updateStory('u1', id, { scenes: scenes('Eski metin burada.'), ...A(0, 1) }, 3)).toMatchObject({ ok: true })
    expect((db.get(id)!.scenes as Array<{ text: string }>)[0]!.text).toBe('Yeni metin burada.')
  })
  it('sürüm yollamayan eski istemci çalışır ve sürümü artırır', async () => {
    const r = await updateStory('u1', id, { scenes: scenes('Sürümsüz kayıt metni.') }, 2)
    expect(r).toMatchObject({ ok: true, value: { edit: { rev: 1, by: null } } })
  })
})
