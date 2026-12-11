import { describe, expect, it } from 'vitest'
import { EXTRA_STYLES, extraChunking, extraHeadStays, isExtraStyle, keywordOf, parseQuote, parseScore } from './newsStyles2'
import { REEL_TEMPLATES } from './reelTemplates'
import { GALLERY_ITEMS, groupGallery } from './templateGallery'

describe('YENİ HABER TARZLARI (Aralık 2026)', () => {
  it('her tarzın bir şablonu var ve galeride bir bölümde', () => {
    for (const s of EXTRA_STYLES) {
      expect(isExtraStyle(s)).toBe(true)
      expect(REEL_TEMPLATES.find((t) => t.id === s)?.textStyle).toBe(s)
      expect(extraChunking(s)[0]).toBeGreaterThan(0)
    }
    const grouped = groupGallery(GALLERY_ITEMS).flatMap((g) => g.items.map((i) => i.id))
    for (const s of EXTRA_STYLES) expect(grouped).toContain(s)
    expect(isExtraStyle('akis')).toBe(false)
    expect(extraHeadStays('cerceve')).toBe(true)
    expect(extraHeadStays('teknoloji')).toBe(false)
    expect(extraHeadStays('kutulu')).toBe(false)
  })
  it('başlıktan skor ve takımlar', () => {
    expect(parseScore("Trabzonspor, Çorum FK'yi 3-0 mağlup etti")).toEqual({ home: 'Trabzonspor', away: 'Çorum FK', a: 3, b: 0 })
    expect(parseScore('Galatasaray ile Fenerbahçe 2-2 berabere kaldı')).toEqual({ home: 'Galatasaray', away: 'Fenerbahçe', a: 2, b: 2 })
    expect(parseScore('Kartalspor, Demirgücü deplasmanda 3-1 yendi')).toMatchObject({ home: 'Kartalspor', away: 'Demirgücü' })
    expect(parseScore('Beşiktaş deplasmanda 6-2 kazandı')).toMatchObject({ a: 6, b: 2 })
    expect(parseScore('Yeni sezon 2026-2027 programı açıklandı')).toBeNull()
    expect(parseScore('Arda Güler bu sezon 5. kez maçın oyuncusu seçildi')).toBeNull()
  })
  it('alıntı ve kilit kelime', () => {
    expect(parseQuote('Soyer: “Hayata yeniden başlıyormuş kadar heyecanlıyım”')).toBe('Hayata yeniden başlıyormuş kadar heyecanlıyım')
    expect(parseQuote('Trabzonspor kazandı')).toBeNull()
    expect(keywordOf('Vergi borcunda 72 ay taksit dönemi')).toBe('72 AY')
    expect(keywordOf('Emekliye bayram ikramiyesi 5 bin lira oldu')).toBe('5 BİN')
    expect(keywordOf('Spotify yıllık özeti yayımlandı')).toBe('YAYIMLANDI')
  })
})

describe('KATEGORİYE GÖRE RENK', () => {
  it('kategori rengi, son dakika kırmızı, hassas gri', async () => {
    const { extraPalette, mix } = await import('./newsStyles2')
    expect(extraPalette('Spor', false, false).main.toLowerCase()).toBe('#15803d')
    expect(extraPalette('Ekonomi', false, false).main.toLowerCase()).toBe('#b45309')
    expect(extraPalette('Dünya', false, false).id).toBe('dunya')
    expect(extraPalette('Spor', true, false).main.toLowerCase()).toBe('#e31b23')
    expect(extraPalette('Spor', false, true).id).toBe('hassas')
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
})
