import { describe, expect, it, vi } from 'vitest'
import { mediaLinkPatch, resolveMediaLink, type MediaLinkDeps } from './adminMediaLink'

const deps = (o: Partial<MediaLinkDeps> = {}): MediaLinkDeps => ({
  importMedia: vi.fn(async () => ({ url: 'https://depo/x.jpg', type: 'image' as const })),
  scrapeVideo: vi.fn(async () => { throw new Error('video yok') }),
  loadsAsImage: vi.fn(async () => true),
  ...o,
})

describe('resolveMediaLink', () => {
  it('görsel kendi depomuza kopyalanır', async () => {
    expect(await resolveMediaLink('https://a.com/x.jpg', deps())).toEqual({ url: 'https://depo/x.jpg', type: 'image' })
  })
  it('kaynak site indirmeyi engellerse görselin bağlantısı kullanılır', async () => {
    const d = deps({ importMedia: async () => { throw new Error('403') } })
    expect(await resolveMediaLink(' https://a.com/x.jpg ', d)).toEqual({ type: 'image', url: 'https://a.com/x.jpg' })
  })
  it('açılmayan görsel eklenmez, hata verir', async () => {
    const d = deps({ importMedia: async () => { throw new Error('403') }, loadsAsImage: async () => false })
    await expect(resolveMediaLink('https://a.com/x.jpg', d)).rejects.toThrow('403')
  })
  it('uzantısız görsel adresi video aranmadan görsel sayılır', async () => {
    const d = deps()
    expect((await resolveMediaLink('https://a.com/resim/123', d)).type).toBe('image')
    expect(d.scrapeVideo).not.toHaveBeenCalled()
  })
  it('YouTube ve sayfa bağlantısı video olarak kalır', async () => {
    const d = deps({ loadsAsImage: vi.fn(async () => false), scrapeVideo: async () => ({ playUrl: 'v', thumbnailUrl: 't', source: 'page' }) })
    expect(await resolveMediaLink('https://www.youtube.com/watch?v=1', d)).toMatchObject({ type: 'video', url: 'v' })
    expect(d.loadsAsImage).not.toHaveBeenCalled()
    expect(await resolveMediaLink('https://site.com/haber', d)).toMatchObject({ type: 'video', fromPage: true })
  })
})

describe('mediaLinkPatch', () => {
  const img = { type: 'image' as const, url: 'n' }
  it('kapak yoksa kapak, varsa ek görsel olur; mevcutlar korunur', () => {
    expect(mediaLinkPatch({ thumbnail: '', additionalImages: [] }, img)).toEqual({ thumbnail: 'n' })
    expect(mediaLinkPatch({ thumbnail: 'k', additionalImages: [{ url: 'a' }] }, img).additionalImages?.map((x) => x.url)).toEqual(['a', 'n'])
    expect(mediaLinkPatch({ thumbnail: 'n', additionalImages: [] }, img)).toEqual({})
  })
})
