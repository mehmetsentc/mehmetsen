import { describe, expect, it } from 'vitest'
import { extractVideoUrls } from './videos'
import { pickMedia } from '../sourceSettings'

describe('haber videosu bulma', () => {
  it('og:video dosyası, makale içi <video>, YouTube; reklam oynatıcısı alınmaz', () => {
    const html = `<html><head><meta property="og:video" content="https://cdn.site.com/v/haber.mp4"></head><body><article>
      <video src="/media/ikinci.mp4"></video>
      <iframe src="https://www.youtube.com/embed/abcdefghijk"></iframe>
      <iframe src="https://ads.example.com/outstream/vast.mp4"></iframe></article></body></html>`
    expect(extractVideoUrls(html, 'https://site.com/haber/1')).toEqual([
      'https://cdn.site.com/v/haber.mp4',
      'https://site.com/media/ikinci.mp4',
      'https://www.youtube.com/watch?v=abcdefghijk',
    ])
  })
  it('video yoksa boş', () => {
    expect(extractVideoUrls('<html><body><p>metin</p></body></html>', 'https://site.com/')).toEqual([])
  })
})

describe('kaynak kazıma ayarı', () => {
  const a = { mainImageUrl: 'https://s.com/1.jpg', imageUrls: ['https://s.com/1.jpg', 'https://s.com/2.jpg', 'https://s.com/3.jpg', 'https://s.com/4.jpg'], videoUrls: ['https://s.com/v.mp4'] }
  it('görsel sayısı ve video seçimi', () => {
    expect(pickMedia(a, { images: 2, video: false })).toEqual({ cover: 'https://s.com/1.jpg', extras: ['https://s.com/2.jpg'], video: null })
    expect(pickMedia(a, { images: 0, video: true }).extras).toHaveLength(3)
    expect(pickMedia(a, { images: 0, video: true }).video).toBe('https://s.com/v.mp4')
  })
})
