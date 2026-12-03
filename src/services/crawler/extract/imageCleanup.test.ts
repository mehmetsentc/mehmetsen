import { describe, expect, it } from 'vitest'
import { cleanArticleImageUrls, imageKey, isIconLike, pathDate } from './imageCleanup'

describe('haber görseli temizliği', () => {
  it('Bloomberg HT: başka güne ait 640x360 kart görselleri atılır', () => {
    const main = 'https://geoim.bloomberght.com/l/2026/12/03/ver1/3796509/jpg/960x540'
    const others = ['https://geoim.bloomberght.com/l/2026/11/28/ver2/3796001/jpg/640x360', 'https://geoim.bloomberght.com/l/2026/11/28/ver3/3796000/jpg/640x360']
    expect(cleanArticleImageUrls(main, others)).toEqual([main])
  })
  it('aynı gün içerik görseli kalır', () => {
    const main = 'https://x.com/uploads/2026/12/03/a.jpg'
    expect(cleanArticleImageUrls(main, ['https://x.com/uploads/2026/12/03/b.jpg'])).toHaveLength(2)
  })
  it('paylaşım simgeleri ve svg atılır', () => {
    expect(isIconLike('https://www.sondakika.com/mstatic/images/x.svg')).toBe(true)
    expect(isIconLike('https://site.com/img/whatsapp.png')).toBe(true)
    expect(isIconLike('https://site.com/u/share-facebook-white.png')).toBe(true)
    expect(isIconLike('https://site.com/uploads/2026/12/logo.png')).toBe(true)
    expect(isIconLike('https://site.com/uploads/2026/12/instagram-erisim-engeli.jpg')).toBe(false)
    expect(isIconLike('https://site.com/uploads/2026/12/apple-iphone-17.jpg')).toBe(false)
    expect(isIconLike('https://site.com/uploads/2026/12/vali-ziyaret.jpg')).toBe(false)
    expect(cleanArticleImageUrls('https://www.sondakika.com/mstatic/images/x.svg', ['https://www.sondakika.com/mstatic/images/facebook.svg', 'https://img.sondakika.com/haber/2026/12/03/a.jpg'])).toEqual(['https://img.sondakika.com/haber/2026/12/03/a.jpg'])
  })
  it('aynı görselin tekrarı ve boyut varyantı tek sayılır', () => {
    expect(imageKey('https://a.com/u/2026/12/kopru-300x200.jpg?v=2')).toBe(imageKey('https://a.com/u/2026/12/kopru.jpg'))
    expect(cleanArticleImageUrls('https://n.com/images/loto-563913.jpg', ['https://n.com/images/super-loto.jpg', 'https://n.com/images/loto-563913.jpg'])).toHaveLength(2)
  })
  it('ay yolu farklıysa (gün yok) atılır', () => {
    expect(pathDate('https://b.com/uploads/2026/12/a.jpg').ym).toBe(202612)
    expect(cleanArticleImageUrls('https://b.com/uploads/2026/12/a.jpg', ['https://b.com/uploads/2026/10/eski.jpg'])).toHaveLength(1)
  })
})
