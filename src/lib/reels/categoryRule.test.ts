import { describe, expect, it } from 'vitest'
import { chooseVideoStyle, defaultTemplateFor, fallbackTemplate } from './reelTemplates'
import { suggestedGalleryId } from './templateGallery'
import { screenCaptions, speakable } from './timeline'

const m = (videos: number, photos: number) => ({ videos, photos })

describe('KATEGORİ KURALI: şablon seçilmezse', () => {
  it('hassas haber: kart, müziksiz, olay videosu yok (video olsa da)', () => {
    expect(defaultTemplateFor({ ...m(2, 3), sensitive: true, categoryId: 'yerel-asayis' })).toEqual({ template: 'kart', music: 'off', neutralMedia: true })
  })
  it('son dakika ve siyaset müziksiz', () => {
    // son dakika spor haberi «SON DAKİKA» yazısız Spor Flaş ile çıkar; müziksiz kuralı korunur
    expect(defaultTemplateFor({ ...m(0, 1), breaking: true, categoryId: 'spor' })).toMatchObject({ template: 'spor_flas', music: 'off' })
    // 12 Ara 2026: videolu haberde ilk öneri Sosyal Haber (haberin kendi sesi, müziksiz)
    expect(defaultTemplateFor({ ...m(1, 1), breaking: true, categoryId: 'spor' })).toMatchObject({ template: 'sosyal_haber', music: 'off' })
    expect(defaultTemplateFor({ ...m(0, 0), breaking: true, categoryId: 'spor' })).toMatchObject({ template: 'sondakika', music: 'off' })
    expect(defaultTemplateFor({ ...m(0, 1), categoryId: 'son-dakika' })).toMatchObject({ template: 'sondakika', music: 'off' })
    expect(defaultTemplateFor({ ...m(0, 1), categoryId: 'siyaset' })).toMatchObject({ template: 'klasik', music: 'off' })
  })
  it('yerel: Konum (81 İl) otomatik seçilmez — alt türün kuralı, yoksa Standart', () => {
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'yerel-yasam' }).template).toBe('magazin')
    expect(defaultTemplateFor({ ...m(1, 2), categoryId: 'yerel-yasam' }).template).toBe('sosyal_haber')
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'yerel-haber' }).template).toBe('standart')
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'yerel-spor' }).template).toBe('skor')
    expect(defaultTemplateFor({ ...m(0, 0), categoryId: 'yerel-haber' }).template).toBe('kart')
  })
  it('spor, ekonomi, magazin, genel', () => {
    // YENİ TARZLAR (Aralık 2026): spor → Skor, magazin → Magazin, dünya → Kutulu, teknoloji → Teknoloji Kartı
    expect(defaultTemplateFor({ ...m(1, 0), categoryId: 'spor' }).template).toBe('sosyal_haber')
    expect(defaultTemplateFor({ ...m(0, 1), categoryId: 'spor' }).template).toBe('skor')
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'dunya' }).template).toBe('kutulu')
    expect(defaultTemplateFor({ ...m(0, 0), categoryId: 'teknoloji' }).template).toBe('teknoloji')
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'muzik' }).template).toBe('vurgu')
    expect(defaultTemplateFor({ ...m(0, 1), categoryId: 'ekonomi' })).toMatchObject({ template: 'analiz', music: 'on' })
    expect(defaultTemplateFor({ ...m(0, 3), categoryId: 'magazin' })).toMatchObject({ template: 'magazin', music: 'on' })
    expect(defaultTemplateFor({ ...m(1, 4), categoryId: 'gundem' })).toMatchObject({ template: 'sosyal_haber', music: 'off' })
    expect(defaultTemplateFor({ ...m(0, 4), categoryId: 'gundem' })).toMatchObject({ template: 'standart', music: 'on' })
    expect(defaultTemplateFor({ ...m(0, 4) })).toMatchObject({ template: 'standart', music: 'on' })
  })
  it('görsel / video yoksa kart (siyaset hariç)', () => {
    expect(defaultTemplateFor({ ...m(0, 0), categoryId: 'ekonomi' }).template).toBe('kart')
    expect(chooseVideoStyle({ ...m(0, 0), categoryId: 'magazin' })).toBeNull()
  })
  it('galerideki «Önerilen» sunucu kuralıyla aynı', () => {
    expect(suggestedGalleryId({ ...m(0, 1), categoryId: 'ekonomi' })).toBe('analiz')
    expect(suggestedGalleryId({ ...m(1, 1), sensitive: true })).toBe('kart')
    expect(suggestedGalleryId({ ...m(0, 0) })).toBe('kart')
  })
  it('videosuz spor şablonu Standart Habere düşer', () => {
    expect(fallbackTemplate('spor')).toBe('standart')
  })
})

describe('EKRAN YAZISI: okunuş altyazıya geçmez', () => {
  it('kısaltmalar haberdeki yazımıyla gösterilir', () => {
    const src = "CHP Malatya il başkanına ADD ve TBMM'den destek"
    const spoken = speakable(src)
    expect(spoken).toContain('Cehepe')
    expect(screenCaptions(spoken, [src])).toBe(src)
  })
  it('eski / elle yazılmış okunuş: büyük-küçük harf ve ek fark etmez', () => {
    const src = 'CHP Genel Başkanı açıklama yaptı'
    expect(screenCaptions("ce he pe'nin açıklaması ve Ce He Penin kararı.", [src])).toBe("CHP'nin açıklaması ve CHP'nin kararı.")
  })
  it('kaynakta olmayan kelimeye dokunmaz', () => {
    expect(screenCaptions('Pe Ce yazısı kalır.', ['başlık'])).toBe('Pe Ce yazısı kalır.')
  })
})

describe('OLAY GÖRÜNTÜSÜ: ağır yaralanmalı haber', () => {
  it('ağır yaralı kaza hassas şablona gider, hafif kaza gitmez', async () => {
    const { avoidIncidentFootage } = await import('@/lib/social/sensitiveNews')
    expect(avoidIncidentFootage({ title: "Gazipaşa'da cip ile çarpışan motosiklet sürücüsü ağır yaralandı" })).toBe(true)
    expect(avoidIncidentFootage({ title: 'Kazada yaralanan sürücü hayati tehlikeyi atlatamadı' })).toBe(true)
    expect(avoidIncidentFootage({ title: 'İki otomobil çarpıştı, 2 kişi hafif yaralandı' })).toBe(false)
    expect(avoidIncidentFootage({ title: 'Demet Özdemir Mardin\'de halay çekti' })).toBe(false)
  })
})

describe('SPOR TASARIMLARI (9 Ara 2026)', () => {
  const m = (videos: number, photos: number) => ({ videos, photos })
  it('skorlu maç haberi Maç Sonucu, analiz haberi Futbol Analiz, diğerleri Skor', () => {
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'spor', headline: 'Galatasaray, Konyaspor\'u 3-1 yendi' }).template).toBe('mac_sonucu')
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'spor', headline: 'Derbinin taktik analizi: orta saha neden çöktü?' }).template).toBe('futbol_analiz')
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'spor', headline: 'Milli takım kampa girdi' }).template).toBe('skor')
  })
  it('spor dışı haberde skor sayısı spor tasarımı seçtirmez', () => {
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'ekonomi', headline: 'Meclis oylaması 3-1 bitti' }).template).not.toBe('mac_sonucu')
  })
})
