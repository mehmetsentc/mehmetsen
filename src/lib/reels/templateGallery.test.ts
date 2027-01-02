import { describe, expect, it } from 'vitest'
import { GALLERY_GROUPS, GALLERY_ITEMS, filterGallery, foldTr, groupGallery, suggestedGalleryId } from './templateGallery'
import { REEL_TEMPLATES, isReelTemplateId } from './reelTemplates'

const ids = (xs: { id: string }[]) => xs.map((x) => x.id)

describe('ŞABLON GALERİSİ', () => {
  it('bütün şablonlar + Otomatik + Kategori kartı; kimlikler sunucunun kabul ettikleri', () => {
    expect(GALLERY_ITEMS).toHaveLength(REEL_TEMPLATES.length + 2)
    for (const it of GALLERY_ITEMS) expect(it.id === 'auto' || it.id === 'kart' || isReelTemplateId(it.id)).toBe(true)
    expect(new Set(ids(GALLERY_ITEMS)).size).toBe(GALLERY_ITEMS.length)
  })
  it('Türkçe harf duyarsız arama', () => {
    expect(foldTr('SON DAKİKA Şık Ğüöç')).toBe('son dakika sik guoc')
    expect(ids(filterGallery(GALLERY_ITEMS, 'son dakika', 'tumu'))).toContain('d_son_dakika')
    expect(ids(filterGallery(GALLERY_ITEMS, 'ALTYAZILI', 'tumu'))).toEqual(expect.arrayContaining(['altyazili', 'altyazili_orijinal']))
    expect(filterGallery(GALLERY_ITEMS, 'qqqzzz', 'tumu')).toHaveLength(0)
  })
  it('filtreler', () => {
    const muz = filterGallery(GALLERY_ITEMS, '', 'muzikli')
    expect(ids(muz)).toEqual(expect.arrayContaining(['altyazili']))
    expect(muz.every((x) => !x.voice && !x.original)).toBe(true)
    expect(filterGallery(GALLERY_ITEMS, '', 'seslendirmeli').every((x) => x.voice)).toBe(true)
    expect(filterGallery(GALLERY_ITEMS, '', 'orijinal').every((x) => x.original)).toBe(true)
    expect(ids(filterGallery(GALLERY_ITEMS, '', 'yazisiz'))).toEqual(expect.arrayContaining(['temiz', 'orijinal']))
  })
  it('önerilen: videolu → Sosyal Haber, fotoğraflı → kategori tasarımı, yoksa kart; «Önerilen» filtresi Otomatik + öneri', () => {
    expect(suggestedGalleryId({ videos: 1, photos: 0 })).toBe('sosyal_haber')
    expect(suggestedGalleryId({ videos: 0, photos: 3 })).toBe('d_gundem')
    expect(suggestedGalleryId({ videos: 0, photos: 0 })).toBe('kart')
    expect(ids(filterGallery(GALLERY_ITEMS, '', 'onerilen', 'standart')).sort()).toEqual(['auto', 'standart'])
  })
  it('bölümler: Otomatik dışındaki her şablon tam bir bölümde, sıra GALLERY_GROUPS sırası', () => {
    const groups = groupGallery(GALLERY_ITEMS)
    const all = groups.flatMap((g) => ids(g.items))
    expect(all.sort()).toEqual(ids(GALLERY_ITEMS).filter((x) => x !== 'auto').sort())
    expect(groups.map((g) => g.group.id)).toEqual(GALLERY_GROUPS.map((g) => g.id))
  })
  it('seslendirmesiz müzikli şablon', () => {
    expect(GALLERY_ITEMS.find((x) => x.id === 'altyazili')).toMatchObject({ voice: false, original: false })
  })
})

describe('videoTemplateProblem', () => {
  it('hikâyeye uzun orijinal video, videosuz habere video isteyen şablon uygun değildir', async () => {
    const { videoTemplateProblem } = await import('./templateGallery')
    expect(videoTemplateProblem('video_story', { id: 'auto', needsVideo: false }, 0)).toBeNull()
    expect(videoTemplateProblem('reel', { id: 'auto', needsVideo: true }, 0)).toMatch(/video yok/)
    expect(videoTemplateProblem('reel', { id: 'auto', needsVideo: true }, 1)).toBeNull()
  })
})
