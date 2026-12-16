import { describe, expect, it } from 'vitest'
import { humanEditClearsRawFallback, isRawFallbackDoc } from './rawFallbackDraft'

const legacy = {
  aiGenerated: true,
  title: 'Gözaçan’ın avukatı suç duyurusu yaptı',
  originalTitle: 'Gözaçan’ın avukatı  suç duyurusu yaptı',
  sourceUrl: 'https://example.invalid/a',
  content: '(MANİSA) – Uşak Belediyesine yönelik yürütülen soruşturma kapsamında…',
  bodyBlocks: [{ type: 'paragraph' }],
}

describe('isRawFallbackDoc', () => {
  it('açık işaret her zaman geçerlidir', () => {
    expect(isRawFallbackDoc({ aiFallback: true })).toBe(true)
    expect(isRawFallbackDoc({ ...legacy, aiFallback: false })).toBe(false)
  })
  it('işaretsiz eski ham taslağı tanır', () => {
    expect(isRawFallbackDoc(legacy)).toBe(true)
  })
  it('AI yazmış, elle girilmiş, trend ve okur haberlerine dokunmaz', () => {
    expect(isRawFallbackDoc({ ...legacy, title: 'Başka manşet' })).toBe(false)
    expect(isRawFallbackDoc({ ...legacy, bodyBlocks: [{ type: 'heading' }] })).toBe(false)
    expect(isRawFallbackDoc({ ...legacy, aiGenerated: false })).toBe(false)
    expect(isRawFallbackDoc({ ...legacy, editorType: 'trend' })).toBe(false)
    expect(isRawFallbackDoc({ ...legacy, aiFallback: true, source: 'ugc' })).toBe(false)
  })
})

describe('humanEditClearsRawFallback', () => {
  it('yalnız metin gerçekten değişince', () => {
    expect(humanEditClearsRawFallback({ content: 'a b' }, { content: 'a  b' })).toBe(false)
    expect(humanEditClearsRawFallback({ content: 'a b' }, { categoryId: 'x' })).toBe(false)
    expect(humanEditClearsRawFallback({ content: 'a b' }, { content: 'a c' })).toBe(true)
  })
})
