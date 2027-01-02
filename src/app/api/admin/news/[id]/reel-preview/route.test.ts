import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ doc: null as Record<string, unknown> | null, options: [{}] as unknown[], image: Buffer.from('x') as Buffer | null, draw: vi.fn(async (_: { headline: string }) => Buffer.from('jpg')) }))
vi.mock('@/lib/social/accounts/connect/actorRoute', () => ({ requireActor: async () => ({ actor: { uid: 'u1' } }) }))
vi.mock('@/lib/social/accounts/manualTargets', () => ({ manualTargetsForNews: async () => ({ ok: true, options: h.options }) }))
vi.mock('@/lib/social/ogImageEmbed', () => ({ fetchImageAsJpegBuffer: async () => h.image }))
vi.mock('@/lib/reels/reelCover', () => ({ renderDesignCover: h.draw }))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: !!h.doc, data: () => h.doc }) }) }) }) }))
import { CATEGORY_DESIGNS } from '@/lib/reels/categoryDesigns'
import { REEL_TEMPLATES } from '@/lib/reels/reelTemplates'
import { POST } from './route'

const send = async (template: unknown, id = 'haber1') => {
  const r = await POST(new Request('http://x/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ template }) }), { params: Promise.resolve({ id }) })
  return { status: r.status, body: await r.json() }
}
const designed = REEL_TEMPLATES.find((t) => t.design)!.id

describe('şablonun gerçek haberle önizlemesi (M20, M42, M43)', () => {
  beforeEach(() => {
    h.draw.mockClear(); h.options = [{}]; h.image = Buffer.from('x')
    h.doc = { status: 'published', title: 'Sahil yolunda çalışma başladı', summary: 'Özet', imageUrl: 'https://x.invalid/a.jpg', category: 'gundem' }
  })
  it('tasarım haberin kendi başlığıyla çizilir', async () => {
    const r = await send(designed)
    expect(r.status).toBe(200)
    expect(r.body.image).toMatch(/^data:image\/jpeg;base64,/)
    expect(h.draw.mock.calls[0]![0].headline).toContain('Sahil yolunda')
    expect(CATEGORY_DESIGNS).toBeTruthy()
  })
  it('bilinmeyen şablon, yayında olmayan haber, yetkisiz kullanıcı reddedilir', async () => {
    expect((await send('yok-boyle')).status).toBe(400)
    h.options = []
    expect((await send(designed)).status).toBe(403)
    h.options = [{}]; h.doc = { ...h.doc, status: 'draft' }
    expect((await send(designed)).body.code).toBe('not_published')
    expect(h.draw).not.toHaveBeenCalled()
  })
  it('görsel okunamazsa sahte önizleme yerine neden döner', async () => {
    h.image = null
    expect((await send(designed)).body).toMatchObject({ image: null, reason: 'Haberin görseli okunamadı.' })
  })
})
