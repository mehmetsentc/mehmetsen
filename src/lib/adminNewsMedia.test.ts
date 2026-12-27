import { describe, expect, it } from 'vitest'
import { buildEditorMediaItems } from './adminNewsMedia'

const T = 'https://cdn.example.com/t.jpg'
const V1 = 'https://cdn.example.com/1.mp4'
const V2 = 'https://cdn.example.com/2.mp4'

describe('ÇOKLU VİDEO: buildEditorMediaItems', () => {
  it('videoUrls sırayla video öğesi olur; aynı adres (sorgu farklı) ve boşlar atılır', () => {
    const items = buildEditorMediaItems({ thumbnail: T, videoUrls: [V1, `${V1}?x=1`, '', V2] })
    expect(items.filter((m) => m.type === 'video').map((m) => m.url)).toEqual([V1, V2])
    expect(items.map((m) => m.order)).toEqual([0, 1, 2])
    expect(items[0]!.thumbnailUrl).toBe(T)
    expect(items[2]).toMatchObject({ type: 'image', url: T })
  })

  it('en çok 4 video', () => {
    const items = buildEditorMediaItems({ videoUrls: [1, 2, 3, 4, 5].map((i) => `https://cdn.example.com/${i}.mp4`) })
    expect(items).toHaveLength(4)
  })

  it('yalnız videoUrl verilirse eskisi gibi tek video', () => {
    const items = buildEditorMediaItems({ thumbnail: T, videoUrl: V1 })
    expect(items.filter((m) => m.type === 'video').map((m) => m.url)).toEqual([V1])
  })
})
