import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DraftSaver, RETRY_MS, type Fields, type SaveResult } from './draftSaver'
import { checkGuard, EDIT_CONFLICT, nextRev, serverRev, splitGuard, type EditRev } from './editRev'
import { applyRev } from './sameContent'

/** Gerçek sürüm kurallarıyla çalışan küçük sunucu. */
function server() {
  const s = {
    doc: null as (Fields & { edit?: EditRev }) | null,
    fail: null as null | { status: number; error: string },
    loseReply: false,
    creates: 0,
    async patch(raw: Fields): Promise<SaveResult<Fields>> {
      if (s.fail) return { ok: false, ...s.fail }
      const { guard, fields } = splitGuard(raw)
      const g = checkGuard(s.doc!.edit, guard)
      if (g === 'conflict') return { ok: false, status: 409, code: EDIT_CONFLICT, error: 'çakışma', rev: s.doc!.edit?.rev ?? 0 }
      if (g === 'ok') s.doc = { ...s.doc, ...fields, edit: nextRev(s.doc!.edit, guard) }
      if (s.loseReply) {
        s.loseReply = false
        throw new Error('ağ')
      }
      return { ok: true, rev: s.doc!.edit!.rev, data: s.doc! }
    },
    async create(): Promise<SaveResult<Fields>> {
      if (s.fail) return { ok: false, ...s.fail }
      s.creates++
      s.doc ??= {}
      return { ok: true, rev: 0, data: s.doc }
    },
  }
  return s
}
function client(s: ReturnType<typeof server>, isNew = false) {
  const pending: Fields = {}
  const saver = new DraftSaver<Fields>({
    peek: () => (Object.keys(pending).length ? { ...pending } : null),
    saved: (sent) => Object.keys(sent).forEach((k) => pending[k] === sent[k] && delete pending[k]),
    send: (b) => s.patch(b),
    ...(isNew ? { create: () => s.create() } : {}),
  })
  return { pending, saver, set: (f: Fields) => (Object.assign(pending, f), saver.touch()) }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('DraftSaver', () => {
  it('başarısız kaydı bırakmaz, «kaydedildi» demez ve sunucu düzelince kendisi kaydeder', async () => {
    const s = server()
    s.doc = { title: 'eski' }
    const c = client(s)
    s.fail = { status: 500, error: 'sunucu' }
    c.set({ title: 'yeni' })
    await vi.advanceTimersByTimeAsync(800)
    expect(c.saver.state.status).toBe('error')
    expect(c.pending).toEqual({ title: 'yeni' })
    s.fail = null
    await vi.advanceTimersByTimeAsync(RETRY_MS[0]!)
    expect(s.doc?.title).toBe('yeni')
    expect(c.saver.state.status).toBe('saved')
  })

  it('geçersiz alanı (400) tekrar tekrar denemez; sonraki düzenleme dener', async () => {
    const s = server()
    s.doc = {}
    const c = client(s)
    const spy = vi.spyOn(s, 'patch')
    s.fail = { status: 400, error: 'geçersiz' }
    c.set({ a: 1 })
    await vi.advanceTimersByTimeAsync(120_000)
    expect(spy).toHaveBeenCalledTimes(1)
    s.fail = null
    c.set({ a: 2 })
    await vi.advanceTimersByTimeAsync(800)
    expect(s.doc?.a).toBe(2)
  })

  it('iki pencere: ikinci kayıt öncekini ezmez; seçim kullanıcınındır', async () => {
    const s = server()
    s.doc = { title: 'ilk' }
    const a = client(s)
    const b = client(s)
    a.set({ title: 'A' })
    await a.saver.flush()
    b.set({ title: 'B' })
    expect(await b.saver.flush()).toBe(false)
    expect(b.saver.state.status).toBe('conflict')
    expect(s.doc?.title).toBe('A')
    b.set({ title: 'B2' })
    await vi.advanceTimersByTimeAsync(5_000)
    expect(s.doc?.title).toBe('A')
    expect(await b.saver.keepMine()).toBe(true)
    expect(s.doc?.title).toBe('B2')
    a.set({ title: 'A2' })
    expect(await a.saver.flush()).toBe(false)
  })

  it('cevabı kaybolan kaydın tekrarı çakışma sayılmaz', async () => {
    const s = server()
    s.doc = {}
    const c = client(s)
    s.loseReply = true
    c.set({ a: 1 })
    await vi.advanceTimersByTimeAsync(800)
    expect(c.saver.state.status).toBe('error')
    await vi.advanceTimersByTimeAsync(RETRY_MS[0]!)
    expect(c.saver.state.status).toBe('saved')
  })

  it('kayıt sürerken yapılan değişiklik de kaydedilir', async () => {
    const s = server()
    s.doc = {}
    const c = client(s)
    c.set({ a: 1 })
    const p = c.saver.flush()
    c.set({ a: 2 })
    await p
    expect(s.doc?.a).toBe(2)
    expect(c.saver.hasUnsaved()).toBe(false)
  })

  it('yeni taslak: içerik yoksa kayıt açılmaz; ilk içerik ve çift çağrı tek kayıt açar', async () => {
    const s = server()
    const c = client(s, true)
    expect(await c.saver.flush()).toBe(true)
    c.saver.close()
    expect(s.creates).toBe(0)
    c.saver.open()
    c.set({ a: 1 })
    await Promise.all([c.saver.ensure(), c.saver.ensure(), c.saver.flush()])
    expect(s.creates).toBe(1)
    expect(s.doc?.a).toBe(1)
  })

  it('«kaydetmeden çık» sonrası hiçbir şey gönderilmez', async () => {
    const s = server()
    s.doc = {}
    const c = client(s)
    c.set({ a: 1 })
    c.saver.close(true)
    c.saver.close()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(s.doc).toEqual({})
    expect(c.saver.hasUnsaved()).toBe(false)
    expect(c.saver.closingBody()).toBeNull()
  })
})

describe('applyRev', () => {
  const cur = { title: 'a', clips: [{ id: '1', x: 2 }], updatedAt: 1, edit: { rev: 3, by: 'pencere-1', seq: 4 } }
  it('içerik aynıysa sürüm artmaz, aynı pencerenin sırası ilerler', () => {
    const same = { ...cur, clips: [{ x: 2, id: '1' }], updatedAt: 9 }
    expect(applyRev(cur, same, { session: 'pencere-1', baseRev: 2, seq: 5 }).edit).toEqual({ rev: 3, by: 'pencere-1', seq: 5 })
    expect(applyRev(cur, same, { session: 'pencere-2', baseRev: 3, seq: 1 })).toBe(cur)
    expect(applyRev(cur, same, null)).toBe(cur)
  })
  it('içerik değişirse sürüm artar', () => {
    expect(applyRev(cur, { ...cur, title: 'b' }, { session: 'pencere-2', baseRev: 3, seq: 1 }).edit).toEqual({ rev: 4, by: 'pencere-2', seq: 1 })
  })
})

describe('editRev', () => {
  const g = (session: string, baseRev: number, seq: number) => ({ session, baseRev, seq })
  it('eski istemci reddedilmez ama sürümü artırır', () => {
    const { guard, fields } = splitGuard({ title: 'x' })
    expect(guard).toBeNull()
    expect(fields).toEqual({ title: 'x' })
    expect(checkGuard({ rev: 4, by: 'pencere-1', seq: 2 }, guard)).toBe('ok')
    expect(nextRev({ rev: 4, by: 'pencere-1', seq: 2 }, guard)).toEqual({ rev: 5, by: null, seq: 0 })
  })
  it('sürüm alanları projeye yazılmaz', () => {
    expect(splitGuard({ a: 1, baseRev: 0, editSession: 'pencere-1', editSeq: 1 }).fields).toEqual({ a: 1 })
  })
  it('aynı pencerenin geciken isteği yazılmaz', () => {
    expect(checkGuard({ rev: 3, by: 'pencere-1', seq: 5 }, g('pencere-1', 2, 4))).toBe('stale')
  })
  it('seslendirme: günceli gören pencere sahiplenir, görmeyen sahiplenemez', () => {
    expect(serverRev({ rev: 2, by: 'pencere-2', seq: 1 }, g('pencere-1', 2, 0))).toEqual({ rev: 3, by: 'pencere-1', seq: 0 })
    expect(serverRev({ rev: 2, by: 'pencere-2', seq: 1 }, g('pencere-1', 1, 0)).by).toBeNull()
  })
})
