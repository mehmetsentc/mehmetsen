/** Elle yazılan seslendirme metninin denetleneceği haber metni: yapay zekâ ve ses çağrısı olmadan gelir. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '@/lib/social/accounts/testing/fakeFirestore'
import { factProblem } from '@/lib/reels/voiceEditor/claims'
import type { VoiceSource } from '@/lib/reels/voiceEditor/quality'

const h = vi.hoisted(() => ({ db: null as unknown, signedIn: true, llm: vi.fn(), raw: vi.fn() }))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => h.db }))
vi.mock('@/lib/social/accounts/connect/routeHelpers', () => ({
  json: (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
}))
vi.mock('@/lib/social/accounts/connect/actorRoute', () => ({
  requireActor: async () => (h.signedIn ? { actor: { uid: 'u1' } } : { response: new Response('{}', { status: 401 }) }),
}))
vi.mock('@/lib/reels/directorLlm', () => ({ reelsEditorLlm: h.llm }))
vi.mock('@/services/crawler/editorial/rawSourceText', () => ({ loadRawArticleText: h.raw }))
vi.mock('@/services/news/storyFacts.server', () => ({ siblingFacts: async () => ({ text: '', sources: [] }) }))

import { GET } from './route'

const ask = (id: string) => GET(new Request(`https://x/api/admin/social/reels/voice-source?newsId=${id}`))
const long = 'Ekipler bölgede çalışmalarını sürdürdü ve vatandaşlar güvenli alana alındı. '

describe('GET /api/admin/social/reels/voice-source', () => {
  beforeEach(async () => {
    h.signedIn = true
    h.llm.mockReset()
    h.raw.mockReset().mockResolvedValue(null)
    const fs = new FakeFirestore()
    h.db = fs
    await fs.collection('news').doc('yangin1').set({ status: 'published', categoryId: 'yerel-asayis', city: 'Diyarbakır', title: 'Bina yangını: 40 kişi tahliye edildi', summary: 'Bağlar ilçesinde çıkan yangında 40 kişi tahliye edildi.', content: '<p>Yangın itfaiye ekiplerince söndürüldü. Yangının çıkış nedeni araştırılıyor.</p>' })
    await fs.collection('news').doc('uzun1').set({ status: 'published', categoryId: 'yerel-asayis', title: 'Sel sonrası çalışma', summary: 'Çalışma sürüyor.', content: `<p>${long.repeat(60)}Olayda can kaybı yaşanmadı.</p>` })
    await fs.collection('news').doc('taslak1').set({ status: 'draft', title: 'Taslak' })
  })

  it('haberin metnini döner; elle yazılan uydurma bilgi yakalanır, yapay zekâ çağrılmaz', async () => {
    const res = await ask('yangin1')
    const { source } = (await res.json()) as { source: VoiceSource }
    expect(res.status).toBe(200)
    expect(source).toMatchObject({ categoryId: 'yerel-asayis', place: 'Diyarbakır' })
    expect(factProblem('Yangında 40 kişi tahliye edildi. Yangında can kaybı yaşanmadı.', source)).toBe('Haber can kaybı olmadığını yazmıyor.')
    expect(factProblem('Yangında 40 kişi tahliye edildi.', source)).toBeNull()
    expect(h.llm).not.toHaveBeenCalled()
  })
  it('uzun haberin sonundaki bilgi uydurma sayılmaz', async () => {
    const { source } = (await (await ask('uzun1')).json()) as { source: VoiceSource }
    expect(factProblem('Selde can kaybı yaşanmadı.', source)).toBeNull()
  })
  it('oturum yoksa, haber yayında değilse ya da kimlik geçersizse metin verilmez', async () => {
    expect((await ask('taslak1')).status).toBe(404)
    expect((await ask('yok12345')).status).toBe(404)
    expect((await ask('a/b')).status).toBe(400)
    h.signedIn = false
    expect((await ask('yangin1')).status).toBe(401)
  })
})
