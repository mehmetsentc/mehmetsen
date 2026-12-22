import { describe, expect, it } from 'vitest'
import { parseArticleContent } from './articleBodyUtils'
import * as cleanup from './newsContentCleanup'

const KONYA = "Karatay'da çöken 6 katlı binada 2 kişi hayatını kaybetti, 11 kişi kurtarıldı"

describe('uzun manşet cümle ortasında kesilmez (Konya haberi, 22 Ara 2026)', () => {
  it('temizlenen manşet ve haber sayfasının başlığı tamdır', () => {
    expect(cleanup.cleanupNewsTitle(KONYA)).toBe(KONYA)
    expect(parseArticleContent({ title: KONYA, summary: '', content: 'Metin.' } as never).articleTitle).toBe(KONYA)
  })
  it('SEO başlığı sınırda kalır, yan cümleden ya da kelime sonundan kısalır', () => {
    expect(cleanup.shortenTitle(KONYA, 70)).toBe("Karatay'da çöken 6 katlı binada 2 kişi hayatını kaybetti")
    const t = cleanup.shortenTitle('Bakanlık okullarda uygulanacak yeni sınav takvimini öğretmenlerle velilere duyurdu', 70)
    expect(t.length).toBeLessThanOrEqual(70)
    expect(t).toBe('Bakanlık okullarda uygulanacak yeni sınav takvimini öğretmenlerle')
    expect(cleanup.shortenTitle('Euro 1,5 lira arttı', 70)).toBe('Euro 1,5 lira arttı')
  })
})
