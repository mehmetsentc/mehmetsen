/** 22 Ara 2026 canlı denemesinde görülen kusurlar (gerçek haber metinleri) */
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { directReel, dropHollowClosing, placeNames, sentencesOf } from '../director'

const persona = { name: 'Ece', title: 'Sunucu', writingStyle: 'sade' } as never
const fire = {
  title: 'Seyir halindeki otomobilin motor kısmında yangın çıktı', place: 'Kayseri', categoryId: 'yerel-asayis', categoryLabel: 'Yerel Asayiş',
  summary: "Aksaray'ın Hacılar Harmanı Mahallesi'nde seyir halindeki 68 AJ 285 plakalı Volkswagen marka otomobilin motor kısmında yangın çıktı. İtfaiye yangını kontrol altına alarak söndürdü; polis inceleme başlattı.",
  body: "Aksaray'da seyir halindeki bir otomobilin motor bölümünde yangın çıktı. Olay, Hacılar Harmanı Mahallesi'nde meydana geldi. Durumu fark eden sürücü son anda araçtan indi. Alevler kısa sürede aracı tamamen sardı. İtfaiye ekipleri yangını söndürdü. Polis ekipleri yangınla ilgili inceleme başlattı.",
}
const GOOD = "Aksaray'da seyir halindeki bir otomobilin motorunda yangın çıktı! Durumu fark eden sürücü son anda araçtan indi. Alevler kısa sürede otomobilin tamamını sardı. İtfaiye ekipleri yangını söndürdü. Polis inceleme başlattı."
const say = (script: string) => async () => JSON.stringify({ style: 'haber', script })

describe('canlı deneme', () => {
  it('il yanlış etiketlense de haberdeki ille kurulan giriş korunur', async () => {
    expect(placeNames(fire.place, fire.title, fire.summary)).toContain('aksaray')
    expect((await directReel(fire, persona, say(GOOD))).voiceText).toBe(GOOD)
  })
  it('özetten konan girişte plaka okunmaz', async () => {
    const d = await directReel(fire, persona, say(GOOD.replace("Aksaray'da seyir", 'Seyir')))
    expect(d.voiceText).toMatch(/^Aksaray'ın/)
    expect(d.voiceText).not.toContain('plakalı')
  })
  it('«Daha kısa» metni uzatamaz', async () => {
    const text = `${GOOD} ${'Ekipler çevrede güvenlik önlemi aldı ve yolu trafiğe kapattı. '.repeat(3)}`.trim()
    const d = await directReel({ ...fire, action: { id: 'kisa', text } }, persona, say(`${text} Yol daha sonra açıldı.`))
    expect(d.voiceText.length).toBeLessThanOrEqual(Math.round(text.length * 0.8))
    expect(sentencesOf(d.voiceText)[0]).toBe(sentencesOf(GOOD)[0])
  })
  it('haberde olmayan yankı cümlesi çıkar, haberde varsa kalır', () => {
    const t = "Ömer Çelik sözleri kınadı. Çelik sözleri seviyesiz olarak niteledi. Çelik'in bu açıklaması siyasi gündemde dikkat çekti."
    expect(dropHollowClosing(t, 'Çelik sözleri kınadı.')).toBe('Ömer Çelik sözleri kınadı. Çelik sözleri seviyesiz olarak niteledi.')
    expect(dropHollowClosing(t, 'Açıklama gündemde dikkat çekti.')).toBe(t)
  })
})
