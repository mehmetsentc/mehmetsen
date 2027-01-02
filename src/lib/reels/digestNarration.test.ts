import { beforeEach, describe, expect, it, vi } from 'vitest'

const N = 3
const body = (i: number) => `Haber ${i} ayrıntısı. `.repeat(30)
const { planReel, spoken, render, set } = vi.hoisted(() => ({
  planReel: vi.fn(),
  spoken: [] as string[],
  render: vi.fn(async (_: { items: { text?: string }[] }) => ({ mp4: Buffer.from('x'), seconds: 187 })),
  set: vi.fn(),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => ({
    getAll: async (...r: { id: string }[]) => r.map(({ id }) => ({ exists: true, data: () => ({ id, status: 'published' }) })),
    collection: () => ({ doc: (id: string) => ({ id, set }) }),
  }),
  getAdminStorage: () => ({ bucket: () => ({ file: () => ({ save: async () => undefined, makePublic: async () => undefined }) }) }),
}))
vi.mock('./digestExtras', () => ({ digestCoverVariant: () => null, digestLibraryMusic: async () => null, saveDigestCover: async () => null }))
vi.mock('./personas', () => ({ parsePersonas: () => [], personaFor: () => ({ id: 'a', name: 'A', title: 'B', voice: 'tr-TR-Standard-D' }) }))
vi.mock('./reelService', () => ({
  loadPresenterPhoto: async () => null,
  reelsEnabled: () => true,
  reelSourceFromDoc: (d: { id: string }) => ({ headline: `Başlık ${d.id}`, category: 'Turizm', body: body(1), place: null }),
  resolveReelMedia: async () => ({ media: { kind: 'none' }, tmp: null }),
  planReel,
}))
vi.mock('./renderDigest', () => ({ DIGEST_TRANSITIONS: ['fade'], renderDigest: render }))
vi.mock('./voiceSettings', () => ({ getReelVoiceSettings: async () => ({}) }))
vi.mock('./voice', () => ({ synthesizeReelVoiceEx: async (t: string) => (spoken.push(t), { wav: Buffer.from(t) }), readSameVoice: async (ps: Array<{ text: string }>) => ps.map((p) => (spoken.push(p.text), { wav: Buffer.from(p.text) })) }))

import { directReel, directorPrompt } from './director'
import { DIGEST_HINT, DIGEST_VOICE, captionPages, storyCue } from './digestNarration'
import { digestShareProblem } from './digestShare'
import { STORY_LEAD, STORY_TAIL, chimeClip, storyTransitionFx } from './digestTransition'
import { buildDigest } from './digestService'

beforeEach(() => {
  spoken.length = 0
  planReel.mockReset()
})

describe('toplu haber videosu (Günün Öne Çıkanları, bütün bülten başlıkları)', () => {
  it('her haber sırası söylenerek ayrıntısıyla okunur; uzun video kesilmez', async () => {
    // Yapay zekâ yanıtları farklı sürede döner: sıra seçilen sıradır
    planReel.mockImplementation(async (src: { headline: string }) => {
      const i = Number(src.headline.slice(-1))
      await new Promise((r) => setTimeout(r, (N - i) * 15))
      return { voiceText: `${src.headline} oldu. ${body(i).trim()}`, style: 'haber', voice: 'v', persona: {} }
    })
    const rec = await buildDigest({ newsIds: ['haber0', 'haber1', 'haber2'], title: 'Turizm Gündemi', actorUid: 'u' })
    expect(rec.lines.map((l) => l.slice(0, 40))).toEqual(['İlk haberimiz. Başlık haber0 oldu. Haber', 'İkinci haberimiz. Başlık haber1 oldu. Ha', 'Son haberimiz. Başlık haber2 oldu. Haber'])
    expect(rec.lines.every((l) => l.length > 500)).toBe(true)
    expect(spoken.slice(0, 3)).toEqual(rec.lines)
    expect(rec.seconds).toBe(187)
    expect(render.mock.calls[0]![0].items.map((x) => x.text)).toEqual(rec.lines)
    for (const [, o] of planReel.mock.calls) expect(o).toMatchObject({ digest: true })
  })
  it('gelişme haberi: onaylanan metin seçim sırasıyla, saatiyle ve değişmeden okunur', async () => {
    planReel.mockImplementation(async (_: unknown, o: { voiceText: string }) => ({ voiceText: o.voiceText, style: 'haber', voice: 'v', persona: {} }))
    const s = (newsId: string, time: string) => ({ newsId, time, day: '2027-01-02', kind: 'olay' as const, text: `${newsId} için onaylanan gelişme metni burada.` })
    const rec = await buildDigest({ newsIds: ['haber1', 'haber0'], development: true, title: 'ABD-İran Hattı', segments: [s('haber0', '15.05'), s('haber1', '14.20')], actorUid: 'u' })
    expect(rec.lines).toEqual(['Öğleden sonra saat 14.20. haber1 için onaylanan gelişme metni burada.', 'Öğleden sonra saat 15.05. haber0 için onaylanan gelişme metni burada.'])
    expect(spoken).toEqual([...rec.lines, 'ABD-İran Hattı.', expect.any(String)])
    expect((render.mock.lastCall![0].items as Array<{ time?: string }>).map((x) => x.time)).toEqual(['14.20', '15.05'])
    expect(rec.caption).toContain('14.20 · Başlık haber1')
  })
  it('sıra sözleri', () => {
    expect([0, 1].map((i) => storyCue(i, 2))).toEqual(['İlk haberimiz.', 'Son haberimiz.'])
    expect(new Set([0, 1, 2, 3, 4, 5, 6].map((i) => storyCue(i, 7))).size).toBe(7)
  })
  const news = { title: 'Pamukkale’de ziyaretçi rekoru kırıldı', summary: 'Pamukkale’yi bu yıl 2 milyon kişi gezdi.', categoryId: 'turizm', categoryLabel: 'Turizm', voice: DIGEST_VOICE, toneHint: DIGEST_HINT, body: "Denizli'deki Pamukkale'yi bu yıl 2 milyon kişi ziyaret etti. Geçen yıl bu sayı 1 milyon 700 bindi. En çok ziyaretçi ağustosta geldi. Ziyaretçilerin 900 bini yurt dışından geldi. Müdürlük, yaz aylarında gece ziyaretinin süreceğini açıkladı. Ören yerinde yeni yürüyüş yolu yapıldı. Yolun uzunluğu 3 kilometreyi buluyor." }
  const persona = { id: 'a', name: 'Ada', title: 'Sunucu', writingStyle: 'yalın' } as never
  it('yazardan tek cümle değil, özet anlatım istenir', () => {
    const p = directorPrompt(news, persona, false)
    expect(p.system).toContain('TOPLU HABER')
    expect(p.system).not.toContain('tek cümle, en fazla 120 karakter')
    expect(p.user).toContain('3 kilometreyi')
  })
  it('yapay zekâ yanıt vermezse de yalnız başlık okunmaz', async () => {
    const r = await directReel(news, persona, null)
    expect(r.voiceText.length).toBeGreaterThan(200)
    expect(r.voiceText).toContain('900 bini')
  })
  it('okunan metin ekranda sayfa sayfa, boşluksuz ve sesin sonuna kadar akar', () => {
    const wrap = (x: string) => x.match(/.{1,20}(?:\s|$)/g)!.map((l) => l.trim())
    const pages = captionPages(news.body, wrap, 40)
    expect(pages[0]!.from).toBe(0)
    expect(pages.at(-1)!.to).toBeCloseTo(40)
    pages.slice(1).forEach((p, i) => expect(p.from).toBeCloseTo(pages[i]!.to))
    expect(pages.every((p) => p.lines.length <= 4)).toBe(true)
    expect(pages.flatMap((p) => p.lines).join(' ')).toBe(news.body)
  })
  it('uzun video yalnız sınırı aşan platformda paylaşılamaz', () => {
    expect(digestShareProblem('facebook', 'reel', 187)).toContain('90 saniye')
    expect(digestShareProblem('instagram', 'reel', 187)).toBeNull()
    expect(digestShareProblem('threads', 'reel', 187)).toBeNull()
    expect(digestShareProblem('instagram', 'video_story', 187)).toContain('60 saniye')
    expect(digestShareProblem('facebook', 'reel', 80)).toBeNull()
  })
  it('her geçiş türünde ses vardır ve anlatımın üstüne binmez', () => {
    const len = { rise: 0.5, fall: 0.55, chime: 0.6 }
    for (const kind of ['fade', 'slide', 'number'] as const) {
      const fx = storyTransitionFx(kind, 10)
      expect(fx.map((x) => x.clip)).toEqual(expect.arrayContaining(['rise', 'chime']))
      for (const x of fx) {
        expect(x.at).toBeGreaterThanOrEqual(10 - STORY_TAIL)
        expect(x.at + len[x.clip]).toBeLessThanOrEqual(10 + STORY_LEAD + 0.05)
        expect(x.gain).toBeGreaterThanOrEqual(0.3)
      }
    }
  })
  it('çan sesi bozulmaz ve sessizlikle biter', () => {
    for (let i = 0; i < 7; i++) {
      const { data } = chimeClip(44100, i)
      expect(Math.max(...data.map(Math.abs))).toBeLessThan(1)
      expect(Math.abs(data[data.length - 1]!)).toBeLessThan(0.01)
    }
  })
})
