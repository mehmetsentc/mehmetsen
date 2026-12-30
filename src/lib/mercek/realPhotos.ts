/**
 * Kişinin gerçek fotoğrafı. Kimlik Türkçe Vikipedi maddesinden, dosya Wikimedia Commons'tan gelir:
 * maddesi bulunamayan, aynı adı taşıyan birden çok sanatçı olan ya da lisansı yazmayan kişi için fotoğraf konmaz. Yüz üretilmez, değiştirilmez.
 */
import { spellings } from './findable'

export interface RealPhoto { name: string; file: string; pageUrl: string; url: string; width: number; height: number; author: string; license: string; licenseUrl: string }
type Json = Record<string, unknown>
export type WikiGet = (host: 'tr.wikipedia.org' | 'commons.wikimedia.org', q: Record<string, string>) => Promise<Json>

const obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Json
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const pages = (r: Json) => (Array.isArray(obj(r.query).pages) ? (obj(r.query).pages as Json[]) : [])
const low = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim()
const bare = (title: string) => title.replace(/ \([^)]*\)$/, '')
const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", nbsp: ' ' }
const plain = (html: unknown) => str(html).replace(/<[^>]+>/g, '').replace(/&(#?\w+);/g, (m, k: string) => ENTITY[k] ?? m).replace(/\s+/g, ' ').trim()

const ARTIST = /şarkıcı|oyuncu|sanatçı|müzisyen|rapçi|besteci|bestekâr|söz yazarı|komedyen|tarihçi|yazar|yönetmen|yapımcı|ressam|akademisyen|sunucu|karikatürist|müzik grubu|kız grubu|gitarist|aktör|aktris|model|manken|gazeteci|heykeltıraş|gravür/i
type Article = { title: string; image: string }
const ARTICLE = { action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'pageprops|pageimages|description', piprop: 'name' }

export async function articleOf(name: string, get: WikiGet): Promise<Article | null> {
  const usable = (p: Json) => !p.missing && !('disambiguation' in obj(p.pageprops)) && ARTIST.test(str(p.description))
  const article = (p: Json): Article => ({ title: str(p.title), image: str(p.pageimage) })
  for (const n of spellings(name)) {
    const exact = pages(await get('tr.wikipedia.org', { ...ARTICLE, titles: n })).filter(usable)
    if (exact[0]) return article(exact[0])
    const found = pages(await get('tr.wikipedia.org', { ...ARTICLE, generator: 'allpages', gapprefix: n, gaplimit: '30' })).filter((p) => usable(p) && low(bare(str(p.title))) === low(n))
    // Aynı adlı iki sanatçı: yanlış yüz göstermektense yer boş kalır.
    if (found.length > 1) return null
    if (found[0]) return article(found[0])
  }
  return null
}

const INFO = { action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url|size|mime|user|extmetadata', iiurlwidth: '1920', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl' }
/** Kartta fotoğraf 1080p'de en az bu boyutta çizilir; küçüğü büyütülüp bulanıklaşacağı için hiç konmaz. */
const MIN_WIDTH = 560
const MIN_HEIGHT = 670
/** Kişinin kendisini göstermeyen dosyalar. */
const NOT_PERSON = /\b(star|plaque|grave|tomb|signature|autograph|statue|wax|tussauds|poster|logo|album|cover|mural|graffiti|caricature|drawing|painting|walk of fame|house|street)\b|yıldız[ıi]|plaket|mezar|kabri|imza|heykel|afiş|albüm|kapak|sokağı|caddesi|karikatür|duvar resmi/iu
/** Birden çok kişinin adı geçen dosyada kimin kim olduğu belirsizdir. */
const GROUP = /,| ve | ile | and | with | et | und | & /iu
function photo(name: string, p: Json): RealPhoto | null {
  const i = obj((Array.isArray(p.imageinfo) ? p.imageinfo : [])[0])
  const x = obj(i.extmetadata)
  const meta = (k: string) => plain(obj(x[k]).value)
  const [width, height] = [Number(i.width) || 0, Number(i.height) || 0]
  const url = (str(i.thumburl) || str(i.url)).split('?')[0]!
  const license = meta('LicenseShortName')
  if (!license || !/^image\/(jpeg|png)$/.test(str(i.mime)) || width < MIN_WIDTH || height < MIN_HEIGHT || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url)) return null
  return { name, file: str(p.title), pageUrl: str(i.descriptionurl), url, width, height, author: (meta('Artist') || str(i.user) || 'Bilinmiyor').slice(0, 80), license: license.slice(0, 40), licenseUrl: str(obj(x.LicenseUrl).value).slice(0, 300) }
}

/** Kişiye göre kırpılmış ya da yalnız adını taşıyan dosyada kişi büyük ve tek görünür; kalabalık kare en sona kalır. */
const solo = (p: RealPhoto) => (/crop|kırp|portre|portrait|headshot/iu.test(p.file) ? 2 : 0) + (p.file.replace(/^File:|\.\w+$/g, '').replace(/[\d\s().,_-]+/g, '').length <= p.name.replace(/\s/g, '').length + 6 ? 1 : 0)

/** `used`: projede duran dosya sayfaları; kişinin başka fotoğrafı varsa o seçilir. */
export async function photoOf(name: string, used: ReadonlySet<string>, get: WikiGet): Promise<RealPhoto | null> {
  const a = await articleOf(name, get)
  if (!a) return null
  const person = bare(a.title)
  const named = (p: Json) => low(str(p.title)).includes(low(person)) && !NOT_PERSON.test(str(p.title)) && !GROUP.test(str(p.title))
  const find = async (q: Record<string, string>) => pages(await get('commons.wikimedia.org', { ...INFO, ...q }))
  const lead = a.image && !NOT_PERSON.test(a.image) ? (await find({ titles: `File:${a.image}` })).map((p) => photo(name, p)).find(Boolean) ?? null : null
  if (lead && !used.has(lead.pageUrl)) return lead
  const pick = (list: Json[]) => list.filter(named).map((p) => photo(name, p)).filter((p): p is RealPhoto => !!p).sort((x, y) => solo(y) - solo(x) || Math.min(y.height, 1600) - Math.min(x.height, 1600))
  // Önce kişinin kendi kategorisi. Dosya adına yalnız ad ve soyadla bakılır: «Nev» gibi tek sözcük başkalarını da getirir.
  let own = pick(await find({ generator: 'categorymembers', gcmtitle: `Category:${person}`, gcmtype: 'file', gcmlimit: '50' }))
  if (!own.some((p) => !used.has(p.pageUrl)) && person.includes(' ')) own = [...own, ...pick(await find({ generator: 'allimages', gaiprefix: person, gailimit: '40' }))]
  return own.find((p) => !used.has(p.pageUrl)) ?? lead ?? own[0] ?? null
}

const UA = { 'user-agent': 'media-library/1.0' }
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
/** İstekler tek sıradan ve aralıklı gider; kaynak sıkı hız sınırı uygular. */
const GAP_MS = 1_200
let line: Promise<unknown> = Promise.resolve()
const inLine = (): Promise<unknown> => (line = line.then(() => wait(GAP_MS)))
/** Kaynak yoğunken HTTP 200 içinde de hata döndürür; bu «bulunamadı» sayılmaz, beklenip yeniden denenir. */
async function polite<T>(url: string, read: (r: Response) => Promise<T | null>): Promise<T> {
  for (let n = 0; ; n++) {
    await inLine()
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15_000), redirect: 'error' })
    const v = r.ok ? await read(r) : null
    if (v !== null) return v
    if (n >= 2 || (!r.ok && r.status !== 429 && r.status < 500)) throw new Error(`WIKI_${r.status}`)
    await wait(Math.min(15_000, (Number(r.headers.get('retry-after')) || 2 ** n) * 1000))
  }
}
/** Alınan yanıtlar bir saat saklanır: arşiv yarıda sınır koyarsa sonraki deneme kaldığı yerden sürer. */
const KEEP_MS = 3_600_000
const seen = new Map<string, { at: number; json: Json }>()
export const wikiGet: WikiGet = async (host, q) => {
  const url = `https://${host}/w/api.php?${new URLSearchParams(q)}`
  const old = seen.get(url)
  if (old && Date.now() - old.at < KEEP_MS) return old.json
  const json = await polite(url, async (r) => { const j = obj(await r.json()); return j.error ? null : j })
  if (seen.size >= 400) seen.delete(seen.keys().next().value!)
  seen.set(url, { at: Date.now(), json })
  return json
}
const MAX_BYTES = 12_000_000
export async function photoBytes(p: RealPhoto): Promise<Buffer> {
  const b = await polite(p.url, async (r) => (Number(r.headers.get('content-length')) > MAX_BYTES ? Buffer.alloc(0) : Buffer.from(await r.arrayBuffer())))
  if (!b.length || b.length > MAX_BYTES) throw new Error('WIKI_TOO_BIG')
  return b
}
