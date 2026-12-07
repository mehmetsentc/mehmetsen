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
    expect(defaultTemplateFor({ ...m(1, 1), breaking: true, categoryId: 'spor' })).toMatchObject({ template: 'sondakika', music: 'off' })
    expect(defaultTemplateFor({ ...m(0, 1), categoryId: 'son-dakika' })).toMatchObject({ template: 'sondakika', music: 'off' })
    expect(defaultTemplateFor({ ...m(0, 1), categoryId: 'siyaset' })).toMatchObject({ template: 'klasik', music: 'off' })
  })
  it('yerel: videolu da videosuz da Konum (81 İl), müziksiz', () => {
    expect(defaultTemplateFor({ ...m(1, 2), categoryId: 'yerel-yasam' })).toMatchObject({ template: 'konum', music: 'off' })
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'yerel-haber' })).toMatchObject({ template: 'konum', music: 'off' })
    expect(defaultTemplateFor({ ...m(0, 0), categoryId: 'yerel-haber' }).template).toBe('kart')
  })
  it('spor, ekonomi, magazin, genel', () => {
    // YENİ TARZLAR (Aralık 2026): spor → Skor, magazin → Magazin, dünya → Kutulu, teknoloji → Teknoloji Kartı
    expect(defaultTemplateFor({ ...m(1, 0), categoryId: 'spor' }).template).toBe('skor')
    expect(defaultTemplateFor({ ...m(0, 1), categoryId: 'spor' }).template).toBe('skor')
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'dunya' }).template).toBe('kutulu')
    expect(defaultTemplateFor({ ...m(0, 0), categoryId: 'teknoloji' }).template).toBe('teknoloji')
    expect(defaultTemplateFor({ ...m(0, 2), categoryId: 'muzik' }).template).toBe('vurgu')
    expect(defaultTemplateFor({ ...m(0, 1), categoryId: 'ekonomi' })).toMatchObject({ template: 'analiz', music: 'on' })
    expect(defaultTemplateFor({ ...m(0, 3), categoryId: 'magazin' })).toMatchObject({ template: 'magazin', music: 'on' })
    expect(defaultTemplateFor({ ...m(1, 4), categoryId: 'gundem' })).toMatchObject({ template: 'standart', music: 'on' })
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
    expect(spoken).toContain('Ce He Pe')
    expect(screenCaptions(spoken, [src])).toBe(src)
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
