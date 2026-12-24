import { describe, expect, it } from 'vitest'
import { accountTabForPath } from './nav'

describe('accountTabForPath — hesap değişince iş değişmez', () => {
  it('hesap sayfasında aynı sekme korunur', () => {
    expect(accountTabForPath('/admin/sosyal/hesap/instagram_1/yorumlar')).toBe('yorumlar')
    expect(accountTabForPath('/admin/sosyal/hesap/instagram_1')).toBe('genel')
    expect(accountTabForPath('/admin/sosyal/hesap/instagram_1/ayarlar')).toBe('ayarlar')
  })
  it('genel ekranda karşılık gelen hesap sekmesi açılır', () => {
    expect(accountTabForPath('/admin/sosyal/gelen-kutusu')).toBe('mesajlar')
    expect(accountTabForPath('/admin/sosyal/yorumlar')).toBe('yorumlar')
    expect(accountTabForPath('/admin/sosyal/paylasimlar')).toBe('paylasimlar')
    expect(accountTabForPath('/admin/sosyal/takvim')).toBe('takvim')
    expect(accountTabForPath('/admin/sosyal/analiz')).toBe('analiz')
    expect(accountTabForPath('/admin/sosyal/otomasyonlar')).toBe('otomasyon')
  })
  it('karşılığı olmayan ekranda ve yabancı adreste genel bakış açılır', () => {
    expect(accountTabForPath('/admin/sosyal/ekip')).toBe('genel')
    expect(accountTabForPath('/admin/sosyal')).toBe('genel')
    expect(accountTabForPath('/admin/news')).toBe('genel')
  })
})
