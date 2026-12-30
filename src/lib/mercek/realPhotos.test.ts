import { describe, expect, it, vi } from 'vitest'
import { dateOf, isFree, peopleOf, spellings, wordsOf } from './findable'
import { photoOf, type WikiGet, wikiGet } from './realPhotos'

const slot = (add: string, kind = 'PHOTO') => ({ add, kind })
describe('ücretsiz bulunabilen yerler', () => {
  it('kişi adları yalnız cümlenin başındaki ad öbeğinden okunur', () => {
    expect(peopleOf(slot("Alpay, Soner Olgun ve Nev'in arşiv portrelerini yan yana koy."))).toEqual(['Alpay', 'Soner Olgun', 'Nev'])
    expect(peopleOf(slot("İlber Ortaylı’nın arşiv portresini ekle; altında \"13 Mart 2026\" yazsın."))).toEqual(['İlber Ortaylı'])
    expect(peopleOf(slot('Boş bir sahne fotoğrafı ekle.'))).toEqual([])
    expect(peopleOf(slot("Mabel Matiz'in davasını gösteren belge", 'DOCUMENT'))).toEqual([])
  })
  it('tarih ve yazı kartı satırları', () => {
    expect(dateOf(slot('Portre ekle; altında "13 Mart 2026" yazsın.'))).toBe('13 Mart 2026')
    expect(wordsOf(slot('Ekranı ikiye böl: "8 Mayıs: Beraat" ve "Ağustos: Yeni soruşturma" yaz.', 'CHART'))).toEqual(['8 Mayıs: Beraat', 'Ağustos: Yeni soruşturma'])
    expect(wordsOf(slot('Türkiye haritasında "İstanbul" yaz.', 'CHART'))).toEqual([])
    expect(isFree(slot('Boş salon'))).toBe(false)
  })
  it('okunuşuyla yazılmış sahne adı rakamla da aranır', () => expect(spellings('Blok Üç')).toEqual(['Blok3', 'Blok 3', 'Blok Üç']))
})

const info = (title: string, o: Record<string, unknown> = {}) => ({ title: `File:${title}`, imageinfo: [{ mime: 'image/jpeg', width: 1600, height: 1200, url: `https://upload.wikimedia.org/${title}?utm=1`, descriptionurl: `https://commons.wikimedia.org/${title}`, extmetadata: { LicenseShortName: { value: 'CC BY 4.0' }, Artist: { value: '<a href="#">Ay&amp;şe</a>' } }, ...o }] })
const wiki = (articles: unknown[], lead: unknown[], category: unknown[], search: unknown[] = []) => {
  const get: WikiGet = async (host, q) => ({ query: { pages: host.startsWith('tr.') ? articles : q.titles ? lead : q.generator === 'allimages' ? search : category } })
  return get
}
const person = { title: 'Ada Kaya', description: 'Türk şarkıcı', pageimage: 'Ada Kaya.jpg' }
describe('gerçek fotoğraf', () => {
  it('maddedeki fotoğraf lisans ve fotoğrafçıyla gelir', async () => {
    expect(await photoOf('Ada Kaya', new Set(), wiki([person], [info('Ada Kaya.jpg')], []))).toMatchObject({ author: 'Ay&şe', license: 'CC BY 4.0', url: 'https://upload.wikimedia.org/Ada Kaya.jpg' })
  })
  it('büyük fotoğrafın küçültülmüş hali ayrı adresten gelir; başka site kabul edilmez', async () => {
    const at = (thumburl: string) => wiki([person], [info('Ada Kaya.jpg', { width: 2448, height: 3264, thumburl })], [])
    expect(await photoOf('Ada Kaya', new Set(), at('https://thumb.wikimedia.org/a/1920px-Ada.jpg?utm=1'))).toMatchObject({ url: 'https://thumb.wikimedia.org/a/1920px-Ada.jpg' })
    expect(await photoOf('Ada Kaya', new Set(), at('https://example.com/a.jpg'))).toBeNull()
  })
  it('kişiye göre kırpılmış kare kalabalık kareden önce gelir', async () => {
    const list = [info('Ada Kaya at the big music awards rehearsal.jpg', { height: 3000 }), info('Ada Kaya 2012 (cropped).jpg')]
    expect(await photoOf('Ada Kaya', new Set(), wiki([{ ...person, pageimage: '' }], [], list))).toMatchObject({ file: 'File:Ada Kaya 2012 (cropped).jpg' })
  })
  it('küçük, lisanssız, plaket ya da toplu fotoğraf alınmaz', async () => {
    const bad = [info('Ada Kaya 1.jpg', { width: 300, height: 400 }), info('Ada Kaya 2.jpg', { extmetadata: {} }), info('Star of Ada Kaya.jpg'), info('Ada Kaya ve Can Er.jpg'), info('Başkası.jpg')]
    expect(await photoOf('Ada Kaya', new Set(), wiki([person], [bad[0]], bad, bad))).toBeNull()
  })
  it('sanatçı olmayan, bulunmayan ya da aynı adı taşıyan iki kişi boş kalır', async () => {
    const all = [info('Ada Kaya.jpg')]
    expect(await photoOf('Ada Kaya', new Set(), wiki([{ ...person, description: 'köy' }], all, all))).toBeNull()
    expect(await photoOf('Ada Kaya', new Set(), wiki([{ title: 'Ada Kaya', missing: true }], all, all))).toBeNull()
    expect(await photoOf('Ada Kaya', new Set(), async (h, q) => ({ query: { pages: h.startsWith('tr.') ? (q.titles ? [] : [{ ...person, title: 'Ada Kaya (şarkıcı)' }, { ...person, title: 'Ada Kaya (oyuncu)', description: 'oyuncu' }]) : all } }))).toBeNull()
  })
  it('projede duran fotoğraf yerine kişinin başka fotoğrafı seçilir', async () => {
    const used = new Set(['https://commons.wikimedia.org/Ada Kaya.jpg'])
    expect((await photoOf('Ada Kaya', used, wiki([person], [info('Ada Kaya.jpg')], [info('Ada Kaya konser.jpg')])))?.file).toBe('File:Ada Kaya konser.jpg')
  })
})

describe('arşiv yanıtları', () => {
  it('aynı soru bir daha sorulmaz; hatalı yanıt saklanmaz', async () => {
    const ask = vi.fn(async () => new Response(JSON.stringify({ query: { pages: [] } })))
    vi.stubGlobal('fetch', ask)
    await wikiGet('tr.wikipedia.org', { titles: 'Deneme' })
    await wikiGet('tr.wikipedia.org', { titles: 'Deneme' })
    expect(ask).toHaveBeenCalledTimes(1)
    ask.mockImplementation(async () => new Response('', { status: 404 }))
    await expect(wikiGet('tr.wikipedia.org', { titles: 'Başka' })).rejects.toThrow('WIKI_404')
    await expect(wikiGet('tr.wikipedia.org', { titles: 'Başka' })).rejects.toThrow('WIKI_404')
    expect(ask).toHaveBeenCalledTimes(3)
    vi.unstubAllGlobals()
  })
})
