import { describe, expect, it } from 'vitest'
import { extractEditorialImages } from './images'

const page = 'https://www.ornek.com/haber/kopru-acildi-123'
const ld = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'NewsArticle', '@id': page, url: page, headline: 'Köprü açıldı', image: [{ '@type': 'ImageObject', url: 'https://cdn.ornek.com/2026/12/03/kopru-960x540.jpg', width: 960, height: 540 }] },
    { '@type': 'ItemList', itemListElement: [
      { '@type': 'ListItem', item: { '@type': 'NewsArticle', url: 'https://www.ornek.com/haber/baska-1', image: 'https://cdn.ornek.com/2026/11/28/baska-1.jpg' } },
      { '@type': 'ListItem', item: { '@type': 'NewsArticle', url: 'https://www.ornek.com/haber/baska-2', image: 'https://cdn.ornek.com/2026/11/28/baska-2.jpg' } },
    ] },
  ],
})
const html = `<html><head><script type="application/ld+json">${ld}</script></head><body>
<article><h1>Köprü açıldı</h1><p>${'Metin '.repeat(80)}</p>
<figure><img src="https://cdn.ornek.com/2026/12/03/kopru-ic.jpg" width="900" height="600"><figcaption>Açılış</figcaption></figure>
<a href="https://www.ornek.com/haber/baska-3"><img src="https://cdn.ornek.com/2026/12/03/baska-3.jpg" width="900" height="600"></a>
</article></body></html>`

describe('ilgili haber görselleri', () => {
  it('JSON-LD listesindeki ve başka habere bağlantı veren görseller alınmaz; haberin kendi görselleri kalır', () => {
    const r = extractEditorialImages(html, page, { adapter: null })
    const urls = r.accepted.map((c) => c.sourceUrl)
    expect(urls.some((u) => u.includes('kopru-960x540'))).toBe(true)
    expect(urls.some((u) => u.includes('kopru-ic'))).toBe(true)
    expect(urls.some((u) => u.includes('baska-'))).toBe(false)
  })
})
