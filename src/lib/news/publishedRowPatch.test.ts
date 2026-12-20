import { describe, expect, it } from 'vitest'
import { publishedRowPatch } from './publishedRowPatch'

describe('publishedRowPatch', () => {
  it('yayına geçen taslağın satırı yeni haber kimliğini alır', () => {
    expect(publishedRowPatch({ ok: true, collection: 'newsDrafts', newsId: 'n1', slug: 's' })).toEqual({ id: 'n1', slug: 's', adminSource: 'news' })
  })
  it('kimlik yoksa satır değişmez', () => {
    expect(publishedRowPatch({ ok: true, collection: 'news' })).toEqual({})
    expect(publishedRowPatch(null)).toEqual({})
  })
})
