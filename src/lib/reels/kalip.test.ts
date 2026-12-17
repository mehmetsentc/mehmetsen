import { describe, expect, it } from 'vitest'
import { KALIP_DEFS, kalipCatsFor } from './kalipCatalog'
import { kalipFacts } from './kalipFacts'
import { kalipResolve } from './newsStyles9'
import { groupGallery, GALLERY_ITEMS, newsGalleryGroups } from './templateGallery'
import { suggestTemplates } from './templatePrefs'

describe('kalıp şablonları (10 Ara 2026)', () => {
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
    const top = (categoryId: string, headline: string) => groupGallery(GALLERY_ITEMS, newsGalleryGroups({ categoryId, headline }))[0]!.group.id
    expect(top('ekonomi', 'Dolar 35 lirayı aştı')).toBe('ekonomi')
    expect(top('turizm', 'Kapadokya balon turları başladı')).toBe('yasam')
    expect(top('asayis', 'Hırsızlık şüphelisi yakalandı')).toBe('haber')
    expect(top('magazin', 'Ünlü şarkıcı albüm açıkladı')).toBe('eglence')
  })

  it('öneri: haberin kategori tasarımı «Önerilen» listesinde', () => {
    const s = suggestTemplates({ videos: 0, photos: 2, categoryId: 'gundem', headline: "Malatya'da 5,8 büyüklüğünde deprem" }, null, Date.now(), 4)
    expect(s[0]!.id).toBe('d_deprem')
    const v = suggestTemplates({ videos: 1, photos: 2, categoryId: 'ekonomi', headline: 'Borsa günü yükselişle kapattı' }, null, Date.now(), 4)
    expect(v[0]!.id).toBe('sosyal_haber')
    expect(v.find((x) => x.id === 'd_ekonomi')?.reasons.join(' ')).toMatch(/kategorisine uygun/u)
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
