import { describe, expect, it } from 'vitest'
import { newsProblems } from './newsProblems'

describe('newsProblems', () => {
  it('yerel haber + il yok', () => {
    expect(newsProblems({ categoryId: 'yerel-asayis', citySlug: '' })).toContain('il_yok')
  })
  it('ilçe başka ile ait', () => {
    expect(newsProblems({ categoryId: 'yerel-asayis', citySlug: 'ankara', districtSlug: 'alanya' })).toContain('ilce_uyumsuz')
    expect(newsProblems({ categoryId: 'yerel-asayis', citySlug: 'antalya', districtSlug: 'alanya' })).toEqual([])
  })
  it('genel yerel: alt kategori eksik', () => {
    expect(newsProblems({ categoryId: 'yerel-haber', citySlug: 'antalya' })).toEqual(['yerel_kategori_eksik'])
  })
  it('ulusal haber sorunsuz', () => {
    expect(newsProblems({ categoryId: 'siyaset' })).toEqual([])
  })
})
