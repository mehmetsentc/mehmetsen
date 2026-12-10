import { describe, expect, it } from 'vitest'
import { KALIP_DEFS, kalipById, kalipCatsFor, kalipsForNews } from './kalipCatalog'
import { kalipFacts } from './kalipFacts'
import { kalipResolve } from './newsStyles9'
import { REEL_TEMPLATES, isReelTemplateId } from './reelTemplates'
import { galleryGroupOf, groupGallery, GALLERY_ITEMS, newsGalleryGroups } from './templateGallery'
import { suggestTemplates } from './templatePrefs'
import { templateEffect } from './reelTemplates'

describe('kalıp şablonları (10 Ara 2026)', () => {
  it('her tanım kayıtta, kimlikler eşsiz, polis efekti yok', () => {
    expect(new Set(KALIP_DEFS.map((d) => d.id)).size).toBe(KALIP_DEFS.length)
    for (const d of KALIP_DEFS) {
      const t = REEL_TEMPLATES.find((x) => x.id === d.id)
      expect(t?.textStyle).toBe('kalip')
      expect(t?.kalip).toBe(d.id)
      expect(isReelTemplateId(d.id)).toBe(true)
      expect(templateEffect(d.id)).not.toBe('polis-isigi')
      expect(galleryGroupOf(d.id)).toBe(`kalip_${d.cat}`)
    }
  })

  it('kategori eşleşmesi: deprem metinden, futbol skordan', () => {
    expect(kalipCatsFor({ categoryId: 'gundem', headline: "Malatya'da 5,8 büyüklüğünde deprem" })).toContain('deprem')
    expect(kalipCatsFor({ categoryId: 'spor', headline: 'Boğaz FK, Karadeniz SK ile 2-1 kazandı' })[0]).toBe('futbol')
    expect(kalipCatsFor({ categoryId: 'ekonomi', headline: 'Borsa günü yükselişle kapattı' })).toContain('ekonomi')
  })

  it('bilgi yoksa sade düzene düşer (uydurma yok)', () => {
    const skor = KALIP_DEFS.find((d) => d.layout === 'skor')!
    const kf = kalipFacts({ headline: 'Takım antrenmanlara başladı', body: 'Hazırlıklar sürüyor.', place: null })
    expect(kalipResolve(skor, kf, 1)).toBe('bant')
    const ok = kalipFacts({ headline: 'Boğaz FK, Karadeniz SK ile 2-1 kazandı', body: 'Maç bitti.', place: null })
    expect(kalipResolve(skor, ok, 1)).toBe('skor')
    const kadro = KALIP_DEFS.find((d) => d.layout === 'kadro')!
    expect(kalipResolve(kadro, kf, 1)).toBe('bant')
  })

  it('galeride haberin kategorisi en üstte', () => {
    const first = newsGalleryGroups({ categoryId: 'ekonomi', headline: 'Dolar 35 lirayı aştı' })
    expect(first[0]).toBe('kalip_ekonomi')
    expect(groupGallery(GALLERY_ITEMS, first)[0]!.group.id).toBe('kalip_ekonomi')
  })

  it('her kategoride o kategorinin bölümleri en üstte (eski şablonlar dahil)', () => {
    expect(groupGallery(GALLERY_ITEMS, newsGalleryGroups({ categoryId: 'turizm', headline: 'Kapadokya balon turları başladı' }))[0]!.group.id).toBe('turizm_is')
    const asayis = newsGalleryGroups({ categoryId: 'asayis', headline: 'Silahlı saldırı' })
    expect(asayis.slice(0, 2)).toEqual(['kalip_asayis', 'asayis'])
    expect(newsGalleryGroups({ categoryId: 'magazin', headline: 'Ünlü şarkıcı albüm açıkladı' }).slice(0, 2)).toEqual(['kalip_magazin', 'kultur'])
    expect(newsGalleryGroups({ categoryId: 'egitim', headline: 'LGS sonuçları açıklandı' })[0]).toBe('kalip_egitim')
  })

  it('öneri: alt türe uyan kalıp «Önerilen» listesinde', () => {
    const s = suggestTemplates({ videos: 0, photos: 2, categoryId: 'gundem', headline: "Malatya'da 5,8 büyüklüğünde deprem" }, null, Date.now(), 4)
    const k = s.filter((x) => kalipById(x.id))
    expect(k.length).toBeGreaterThan(0)
    expect(k[0]!.reasons.join(' ')).toMatch(/uygun/u)
    expect(kalipsForNews({ categoryId: 'gundem', headline: "Malatya'da 5,8 büyüklüğünde deprem" }).some((x) => x.subMatch)).toBe(true)
  })

  it('hassas haberde yalnız kart', () => {
    expect(suggestTemplates({ videos: 1, photos: 1, categoryId: 'asayis', sensitive: true, headline: 'Silahlı saldırı' }, null).map((s) => s.id)).toEqual(['kart'])
  })
})

describe('sabit yazı yok / skor (10 Ara)', () => {
  it('yer eki takım adına karışmaz', async () => {
    const { parseScore } = await import('./scoreParse')
    const s = parseScore("Porto, Anfield'da Liverpool'u 2-1 yendi: İngiltere'deki 25 maçlık galibiyet hasreti bitti")
    expect(s).toMatchObject({ home: 'Porto', away: 'Liverpool', a: 2, b: 1 })
    expect(parseScore("Trabzonspor, Çorum FK'yi 3-0 mağlup etti")).toMatchObject({ home: 'Trabzonspor', away: 'Çorum FK' })
  })
  it('doğrulama damgası haberin kendi hükmünden', async () => {
    const { verdictOf, saidIn } = await import('./newsStyles9')
    expect(verdictOf('iddia gerçeği yansıtmıyor')).toBe('YANLIŞ')
    expect(verdictOf('video bağlamından koparılarak yayıldı')).toBe('YANILTICI')
    expect(verdictOf('köprü zammı iddiası doğru çıktı')).toBe('DOĞRU')
    expect(verdictOf('belediye yeni park açtı')).toBeNull()
    expect(saidIn('basın toplantısında açıkladı', 'Basın toplantısı')).toBe(true)
    expect(saidIn('kar yağışı bekleniyor', 'Basın toplantısı')).toBe(false)
  })
})
