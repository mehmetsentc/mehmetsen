import { beforeEach, describe, expect, it, vi } from 'vitest'

const slot = (key: string, kind: string, add: string) => ({ key, kind, add, find: '', source: null, part: 'Beraatten sonra ne oldu?' })
const project = { id: 'p', aspect: '16:9', mercek: { contentId: 'c' }, assets: [], clips: [slot('aaaa', 'SCREENSHOT', 'Beraat haberinin başlığını gösteren ekran görüntüsü ekle.'), slot('bbbb', 'TIMELINE', 'Süreci göster.'), slot('cccc', 'PHOTO', "Kadir İnanır'ın portresini ekle; altında \"26 Haziran 2026\" yazsın."), slot('dddd', 'CHART', 'Suçlamayı yaz.')].map((s, i) => ({ id: `k${i}`, assetId: 'x', slot: s })) }
const m = vi.hoisted(() => ({ claude: vi.fn(), photoOf: vi.fn(), card: vi.fn(async () => Buffer.from('x')), add: vi.fn(async (_u: string, _p: string, a: unknown) => ({ ok: true, value: { project: {}, added: [{ id: 'yeni', a }] } })) }))
vi.mock('server-only', () => ({}))
vi.mock('./claude', () => ({ callClaude: m.claude }))
vi.mock('./cards', () => ({ renderCard: m.card }))
vi.mock('./media', () => ({ storeImage: vi.fn(async () => 'https://r2/x.png') }))
vi.mock('./file', () => ({ fileText: async () => ({ text: 'Mahkeme sekiz Mayıs iki bin yirmi altıda beraat verdi.' }) }))
vi.mock('./engine', () => ({ nonceOf: () => 'n' }))
vi.mock('./realPhotos', () => ({ photoOf: m.photoOf, photoBytes: vi.fn(), wikiGet: vi.fn() }))
vi.mock('@/lib/draw/freeDraw', () => ({ DrawError: class extends Error {}, drawReady: () => true, freeDraw: vi.fn() }))
vi.mock('@/lib/edit/editStore', () => ({ getEditProject: async () => project, addAssets: m.add }))
vi.mock('./store', () => ({ audit: vi.fn(), getResearch: async () => ({}), getSettings: async () => ({ models: { writeOwn: 'x' }, profiles: { arastirmaci: {} } }), fail: (code: string, status: number, message: string) => Object.assign(new Error(message), { code, status }) }))
import { findVisual, planVisuals } from './visualMake'

const content = { id: 'c', research_id: 'r', title: 'Sanat', body: 'Beraat.' } as Parameters<typeof planVisuals>[0]
const blank = { prompt: '', title: '', bars: [], places: [], events: [], lines: [], reason: '' }
beforeEach(() => vi.clearAllMocks())

describe('hiçbir görüntü yeri boş kalmaz', () => {
  it('ekran görüntüsü isteyen yer de planlanır; NONE ve uydurma sayı bölüm adına döner', async () => {
    m.claude.mockResolvedValue({ data: { items: [{ ...blank, n: 1, type: 'WORDS', lines: ['8 Mayıs 2026: Beraat'] }, { ...blank, n: 2, type: 'WORDS', lines: ['9 yıl hapis'] }, { ...blank, n: 3, type: 'NONE', reason: 'Gerçeği gerekir' }] } })
    const { items } = await planVisuals(content, 'p', ['aaaa', 'bbbb', 'dddd'], 'u')
    expect(items.map((x) => x.spec)).toEqual([{ type: 'WORDS', lines: ['8 Mayıs 2026: Beraat'] }, { type: 'WORDS', lines: ['Beraatten sonra ne oldu?'] }, { type: 'WORDS', lines: ['Beraatten sonra ne oldu?'] }])
  })
  it('fotoğrafı bulunamayan kişinin adı yazılır, eksik olarak bildirilir', async () => {
    m.photoOf.mockResolvedValue(null)
    expect((await findVisual(content, 'p', 'cccc', 'u')).missing).toEqual(['Kadir İnanır'])
    expect(m.card).toHaveBeenCalledWith({ kind: 'WORDS', lines: ['26 Haziran 2026: Kadir İnanır'] }, '16:9', undefined)
  })
  it('arşiv yanıt vermezse önce bildirilir, son turda ad kartı yapılır', async () => {
    m.photoOf.mockRejectedValue(new Error('WIKI_429'))
    await expect(findVisual(content, 'p', 'cccc', 'u')).rejects.toMatchObject({ code: 'PHOTO_BUSY' })
    expect((await findVisual(content, 'p', 'cccc', 'u', true)).assetId).toBe('yeni')
  })
})
