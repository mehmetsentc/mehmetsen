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
    expect(categoryLook({ categoryId: 'gundem', breaking: true, grave: true }).id).toBe('anma')
    expect(categoryLook({ categoryId: 'dunya', place: 'Almanya' }).second?.text).toBe('ALMANYA')
    expect(categoryLook({ categoryId: 'dunya' }).second).toBeNull()
    expect(categoryLook({ categoryId: 'yerel-gundem', cityAccent: '#00acc1' }).chip.bg).toBe('#00acc1')
    expect(categoryLook({ categoryId: 'gundem' }).second?.text).toBe('HABER')
  })
  it('görsel ekranın 2/3ü', () => {
    expect(PHOTO_H).toBe(1280)
    expect(photoRect('bant', false)).toMatchObject({ y: 0, h: 1280 })
    const k = photoRect('kart', false)
    expect(k.y + k.h).toBe(1280)
  })
})
