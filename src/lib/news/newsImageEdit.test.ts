import { describe, expect, it } from 'vitest'
import { addImages, canRemoveImage, imagesPayload, makeCover, moveImage, newsImagesOf, newsVideoUrlOf, postPatchFromImages, removeImage, replaceImage, sameImageList } from './newsImageEdit'

const A = 'https://cdn.example.com/a.jpg'
const B = 'https://cdn.example.com/b.jpg'
const C = 'https://cdn.example.com/c.jpg'
const V = 'https://cdn.example.com/v.mp4'

const post = {
  coverImageUrl: A,
  imageCaption: 'Kapak',
  additionalImages: [{ url: B, caption: 'İkinci' }, { url: A }],
  mediaItems: [
    { type: 'video' as const, url: V, thumbnailUrl: A, caption: null, order: 0 },
    { type: 'image' as const, url: C, thumbnailUrl: C, caption: 'Üçüncü', order: 3 },
    { type: 'image' as const, url: B, thumbnailUrl: B, caption: null, order: 2 },
  ],
}

describe('Haber listesi — görseller', () => {
  it('sıra: kapak → ek görseller → yalnız mediaItems; tekrar yok', () => {
    expect(newsImagesOf(post).map((x) => x.url)).toEqual([A, B, C])
    expect(newsImagesOf(post)[0]!.caption).toBe('Kapak')
    expect(newsVideoUrlOf(post)).toBe(V)
  })

  it('kapaksız taranan haber: mediaItems sırası', () => {
    expect(newsImagesOf({ coverImageUrl: null, mediaItems: post.mediaItems }).map((x) => x.url)).toEqual([B, C])
  })

  it('sil / değiştir / ekle / taşı / kapak yap', () => {
    const l = newsImagesOf(post)
    expect(removeImage(l, 1).map((x) => x.url)).toEqual([A, C])
    expect(replaceImage(l, 0, 'https://x.com/n.jpg')[0]).toEqual({ url: 'https://x.com/n.jpg', caption: '', alt: '', filename: '' })
    expect(replaceImage(l, 0, B)).toBe(l) // aynı görsel ikinci kez eklenmez
    expect(addImages(l, [C, 'https://x.com/d.jpg']).map((x) => x.url)).toEqual([A, B, C, 'https://x.com/d.jpg'])
    expect(moveImage(l, 2, -1).map((x) => x.url)).toEqual([A, C, B])
    expect(moveImage(l, 0, -1)).toBe(l)
    expect(makeCover(l, 2).map((x) => x.url)).toEqual([C, A, B])
    expect(sameImageList(l, newsImagesOf(post))).toBe(true)
  })

  it('son görsel silinemez', () => {
    const one = newsImagesOf({ coverImageUrl: A, mediaItems: [] })
    expect(canRemoveImage(one)).toBe(false)
    expect(removeImage(one, 0)).toBe(one)
  })

  it('kayıt gövdesi: ilk görsel kapak, video korunur, imageAlt gönderilmez', () => {
    const p = imagesPayload(makeCover(newsImagesOf(post), 1), V)
    expect(p.thumbnail).toBe(B)
    expect(p.imageCaption).toBe('İkinci')
    expect(p.additionalImages.map((x) => x.url)).toEqual([A, C])
    expect(p.videoUrl).toBe(V)
    expect('imageAlt' in p).toBe(false)
    expect(() => imagesPayload([], '')).toThrow()
  })

  it('satır güncellemesi sunucunun mediaItems biçimiyle aynı sırada', () => {
    const patch = postPatchFromImages(newsImagesOf(post), V, post.mediaItems)
    expect(patch.coverImageUrl).toBe(A)
    expect(patch.mediaItems!.map((m) => m.type)).toEqual(['video', 'image', 'image', 'image'])
    expect(patch.mediaItems!.map((m) => m.order)).toEqual([0, 1, 2, 3])
  })

  it('ÇOKLU VİDEO: videoUrls dizisi verilince önceki video öğeleri o sırayla korunur', () => {
    const V2 = 'https://cdn.example.com/v2.mp4'
    const media = [{ type: 'video' as const, url: V2, thumbnailUrl: null, caption: 'iki', order: 1 }, ...post.mediaItems]
    const patch = postPatchFromImages(newsImagesOf(post), [V, V2], media)
    expect(patch.mediaItems!.slice(0, 2).map((m) => m.url)).toEqual([V, V2])
    expect(patch.mediaItems![1]!.caption).toBe('iki')
    expect(patch.mediaItems!.map((m) => m.order)).toEqual([0, 1, 2, 3, 4])
    expect(postPatchFromImages(newsImagesOf(post), V, media).mediaItems!.filter((m) => m.type === 'video').map((m) => m.url)).toEqual([V])
  })
})
