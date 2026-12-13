import { describe, expect, it } from 'vitest'
import { newsListUrl, parseNewsListParams } from './publicNewsList'

const parse = (qs: string) => parseNewsListParams(new URL(`https://x.test/api/public/news-list?${qs}`))

describe('FinOps 13 Dec: public news-list params', () => {
  it('parses categories, city, cursor and clamps the limit', () => {
    expect(parse('cats=spor,ekonomi&city=Antalya&before=1700000000000&limit=999')).toEqual({
      cats: ['spor', 'ekonomi'],
      city: 'antalya',
      beforeMs: 1700000000000,
      limit: 40,
    })
    expect(parse('')).toEqual({ cats: [], limit: 15 })
  })

  it('drops bad category ids and rejects bad city / cursor', () => {
    expect(parse("cats=spor,'drop,son-dakika")?.cats).toEqual(['spor', 'son-dakika'])
    expect(parse('city=an%20talya')).toBeNull()
    expect(parse('before=abc')).toBeNull()
  })

  it('builds the same-origin URL', () => {
    expect(newsListUrl({ cats: ['spor'], beforeMs: 12.7, limit: 5 })).toBe(
      '/api/public/news-list?cats=spor&before=12&limit=5'
    )
  })
})
