import { describe, expect, it } from 'vitest'
import { storyPreviewSummary } from './storyPreview'

const news = { title: 'Meclis ulaşım bütçesini görüştü', summary: 'Belediye meclisi ulaşım bütçesini görüştü. Yeni hatlar konuşuldu.', content: '<p>Belediye meclisi ulaşım bütçesini görüştü. Yeni hatlar konuşuldu.</p>' }

describe('hikâye önizleme özeti', () => {
  it('editörün metnini korur', () => {
    expect(storyPreviewSummary('Belediye meclisi ulaşım bütçesini görüştü.', news)).toBe('Belediye meclisi ulaşım bütçesini görüştü.')
  })
  it('boşsa haberin özetini, o da yoksa başlığı kullanır', () => {
    expect(storyPreviewSummary('', news)).toContain('Yeni hatlar konuşuldu.')
    expect(storyPreviewSummary('', { title: 'Yalnız başlık' })).toBe('Yalnız başlık.')
  })
  it('uzun metni tam cümlede bitirir', () => {
    const out = storyPreviewSummary(
      'Belediye meclisi ulaşım bütçesini görüştü. Yeni hatlar konuşuldu. Üyeler mahallelerden gelen talepleri dinledi. Komisyon raporu oylamadan önce okundu. Toplantı akşam saatlerinde sona erdi. Sonraki oturumun günü ayrıca duyurulacak.',
      news,
    )
    expect(out.length).toBeLessThanOrEqual(232)
    expect(out).toMatch(/^Belediye meclisi.*[a-zçğıöşü]\.$/)
  })

  it('bozuk (yinelenen) metin yerine haberin özetini kullanır', () => {
    expect(storyPreviewSummary('Meclis bütçeyi görüştü. '.repeat(12), news)).toContain('Yeni hatlar konuşuldu.')
  })
})
