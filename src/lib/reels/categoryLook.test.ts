import { describe, expect, it } from 'vitest'
import { categoryLook, lookIdFor, photoRect, PHOTO_H } from './categoryLook'

describe('categoryLook', () => {
  it('kategori → görünüm', () => {
    expect(lookIdFor('yerel-asayis')).toBe('asayis')
    expect(lookIdFor('yerel-gundem')).toBe('yerel')
    expect(lookIdFor('yerel-futbol')).toBe('spor')
    expect(lookIdFor('spor')).toBe('spor')
    expect(lookIdFor('ekonomi')).toBe('ekonomi')
    expect(lookIdFor('kibris-haberleri')).toBe('dunya')
    expect(lookIdFor('meteoroloji')).toBe('hava')
    expect(lookIdFor('kultur')).toBe('kultur')
    expect(lookIdFor('etkinlikler')).toBe('etkinlik')
    expect(lookIdFor('gundem')).toBe('gundem')
    expect(lookIdFor(null)).toBe('gundem')
  })
  it('son dakika ve anma önce gelir; il etiketleri', () => {
    expect(categoryLook({ categoryId: 'spor', breaking: true }).id).toBe('sondakika')
    // ölümlü olay: siyah-beyaz «ANMA» değil, renkli gerçek görüntü + «HABER» etiketi
    const g = categoryLook({ categoryId: 'gundem', breaking: true, grave: true })
    expect(g.id).toBe('gundem')
    expect(g.chipText).toBe('HABER')
    expect(g.gray).toBeFalsy()
    expect(g.ribbon).toBeFalsy()
    expect(g.band).toBeFalsy()
    expect(g.second?.text).not.toBe('HABER')
    expect(categoryLook({ categoryId: 'asayis', grave: true }).id).toBe('asayis')
    expect(categoryLook({ categoryId: 'dunya', place: 'Almanya' }).second?.text).toBe('ALMANYA')
    expect(categoryLook({ categoryId: 'dunya' }).second).toBeNull()
    expect(categoryLook({ categoryId: 'yerel-gundem', cityAccent: '#00acc1' }).chip.strip).toBe('#00acc1')
    // okunurluk revizyonu: beyaz etiket + kategori şeridi; yanında ikinci renkli etiket yok
    expect(categoryLook({ categoryId: 'gundem' }).second).toBeNull()
    expect(categoryLook({ categoryId: 'asayis' }).chip).toMatchObject({ bg: '#ffffff', fg: '#111111' })
  })
  it('görsel ekranın 2/3ü', () => {
    expect(PHOTO_H).toBe(1280)
    expect(photoRect('bant', false)).toMatchObject({ y: 0, h: 1280 })
    const k = photoRect('kart', false)
    expect(k.y + k.h).toBe(1280)
  })
})
