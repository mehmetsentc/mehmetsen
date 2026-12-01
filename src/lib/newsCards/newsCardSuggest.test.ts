import { describe, expect, it } from 'vitest'
import { applyCardEdits, buildCardContent, parseSignature, suggestCardTemplate } from './newsCardModel'

describe('suggestCardTemplate', () => {
  it('vefat başlığı → Anma kartı', () => {
    expect(suggestCardTemplate({ title: 'Eski belediye başkanı hayatını kaybetti', categoryId: 'gundem' })).toBe('vefat')
  })
  it('spor + skor → Skor', () => {
    expect(suggestCardTemplate({ title: "Hatayspor, Adanaspor'u 2-1 yendi", categoryId: 'spor', categoryLabel: 'Spor' })).toBe('skor')
  })
  it('spor ama skor yok → Manşet', () => {
    expect(suggestCardTemplate({ title: 'Teknik direktör istifa etti', categoryId: 'spor' })).toBe('manset')
  })
  it('sağlık + maddeler → Sağlık seti', () => {
    const body = '<h3>Bol su için</h3><p>Günde iki litre su vücudu dinç tutar.</p><h3>Uyku düzeni</h3><p>Yedi saat uyku bağışıklığı güçlendirir.</p><h3>Yürüyüş</h3><p>Her gün otuz dakika yürüyüş yapın.</p>'
    expect(suggestCardTemplate({ title: 'Kışın hastalıklardan korunmanın yolları', categoryLabel: 'Sağlık', body })).toBe('saglik-seti')
  })
  it('hassas haber → Manşet (özel şablon yok)', () => {
    expect(suggestCardTemplate({ title: 'Kazada 3 kişi yaralandı', categoryId: 'asayis', sensitive: true })).toBe('manset')
  })
})

describe('applyCardEdits', () => {
  const base = buildCardContent('skor', { title: 'Maç sonucu', categoryLabel: 'Spor' })
  it('skor elle girilir ve sınırlanır', () => {
    const c = applyCardEdits(base, { score: { home: 'Hatayspor', away: 'Adana', hs: '2', as: 150, note: 'Maç sonu' } })
    expect(c.score).toEqual({ home: 'Hatayspor', away: 'Adana', hs: 2, as: 99, note: 'Maç sonu' })
  })
  it('bilinmeyen alanlar yok sayılır, doğru/yanlış seçilir', () => {
    const c = applyCardEdits(base, { verdict: 'yanlis', imageUrl: 'http://evil', headline: '  Yeni   başlık ' })
    expect(c.verdict).toBe('yanlis')
    expect(c.headline).toBe('Yeni başlık')
    expect(c.imageUrl).toBe(base.imageUrl)
  })
})

describe('parseSignature', () => {
  it('varsayılan NaHaber; özel boşsa imzasız', () => {
    expect(parseSignature(undefined)).toEqual({ mode: 'nahaber' })
    expect(parseSignature({ mode: 'custom', name: ' ' })).toEqual({ mode: 'none' })
    expect(parseSignature({ mode: 'custom', name: 'Antalya Rehberi', handle: '@antalyarehber' })).toEqual({ mode: 'custom', name: 'Antalya Rehberi', handle: 'antalyarehber' })
  })
})

describe('canlı örnekler', () => {
  it('«2-0 yenip» skoru tanınır', () => {
    expect(suggestCardTemplate({ title: "Konyaspor, Karabük İdmanyurdu'nu 2-0 yenip Türkiye Kupası'nda tur atladı", categoryId: 'yerel-futbol' })).toBe('skor')
  })
  it('elle girilen sıcaklığa derece işareti eklenir', () => {
    const c = applyCardEdits(buildCardContent('hava', { title: 'Kar' }), { weather: { place: 'Ankara', temp: '-2', cond: 'Kar' } })
    expect(c.weather?.temp).toBe('-2°')
  })
})
