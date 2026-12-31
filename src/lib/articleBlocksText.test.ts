import { describe, expect, it } from 'vitest'
import { applyTextToArticleBlocks, articleBlocksToPlainText, type ArticleBlock } from './articleBlocks'

const blocks: ArticleBlock[] = [
  { id: 'a', type: 'paragraph', text: 'İlk paragraf.' },
  { id: 'b', type: 'video', url: 'https://x/v.mp4', caption: 'Kaza anı' },
  { id: 'c', type: 'heading', level: 2, text: 'Olay yeri' },
  { id: 'd', type: 'paragraph', text: 'İkinci paragraf.' },
  { id: 'e', type: 'image', url: 'https://x/g.jpg' },
]

describe('applyTextToArticleBlocks', () => {
  it('düzeltilen metin kaydedilecek bölümlere geçer, ara başlık ve medya korunur', () => {
    const edited = articleBlocksToPlainText(blocks).replace('İkinci paragraf.', 'Düzeltilmiş paragraf.')
    const next = applyTextToArticleBlocks(edited, blocks)
    expect(next.map((b) => b.type)).toEqual(['paragraph', 'heading', 'paragraph', 'video', 'image'])
    expect(articleBlocksToPlainText(next)).toContain('Düzeltilmiş paragraf.')
    expect(articleBlocksToPlainText(next)).not.toContain('İkinci paragraf.')
    expect(articleBlocksToPlainText(next).match(/Kaza anı/g)).toHaveLength(1)
  })
  it('«##» ile yazılan satır ara başlık olur', () => {
    expect(applyTextToArticleBlocks('Bir.\n\n## Ne değişti?', [])[1]).toMatchObject({ type: 'heading', level: 2, text: 'Ne değişti?' })
  })
  it('bölümü olmayan haberde metin paragraflara ayrılır', () => {
    expect(applyTextToArticleBlocks('Bir.\n\nİki.', [])).toHaveLength(2)
  })
})
