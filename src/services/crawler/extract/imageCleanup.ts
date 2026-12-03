/**
 * HABER GÖRSELİ TEMİZLİĞİ (4 Ara 2026) — çekilen görsel listesinden haberin kendisine ait
 * olmayanları ayıklar. Saf modül (I/O yok); hem çekim sırasında (pipeline) hem kullanım anında
 * (AI yazımı, video) uygulanır, böylece eski ham haberler de temiz liste verir.
 *
 * Atılanlar:
 *  - simge / logo / paylaşım düğmeleri (svg, facebook.svg, whatsapp, icon, logo, avatar …)
 *  - aynı görselin boyut / sorgu farkıyla tekrarı
 *  - yolunda tarih olan sitelerde ana görselden farklı güne ait görseller (başka haberin görseli)
 *  - ana görselden belirgin küçük, aynı boyutta sıralanmış kart görselleri (ilgili haber şeridi)
 */

/** Dosya adında geçerse kesin süs/simge (haber görseli adında pek geçmez) */
const STRONG_TOKENS = new Set(['icon', 'icons', 'ico', 'favicon', 'sprite', 'avatar', 'placeholder', 'spacer', 'pixel', 'blank', 'loader', 'loading', 'lazy', 'reklam', 'advert', 'adsense'])
/** Yalnız dosya adı tamamen bunlardan oluşuyorsa simge («facebook.png», «share-whatsapp.svg»); «instagram-erisim-engeli.jpg» haber görselidir */
const ONLY_TOKENS = new Set(['logo', 'logos', 'default', 'banner', 'ad', 'ads', 'facebook', 'fb', 'twitter', 'x', 'whatsapp', 'wp', 'instagram', 'insta', 'telegram', 'linkedin', 'youtube', 'tiktok', 'pinterest', 'share', 'social', 'google', 'news', 'gnews', 'app', 'store', 'play', 'apple', 'android', 'ios', 'white', 'black', 'dark', 'light', 'color', 'mobile', 'small', 'big', 'button', 'btn', 'follow', 'us', 'mail', 'email', 'print', 'rss', 'search', 'menu', 'close', 'arrow', 'up', 'down', 'left', 'right'])
const STATIC_DIR = /\/(?:m?static|assets\/(?:icons?|img\/(?:social|icons?))|themes?\/[^/]+\/(?:img|images|assets)|icons?)\//i
const BAD_EXT = /\.(?:svg|ico|gif)(?:$|[?#])/i

/** Yol içindeki tarih: /2026/12/03/ → 20261203, /2026/12/ → 202612 (gün yok) */
export function pathDate(url: string): { ymd: number | null; ym: number | null } {
  let path = url
  try {
    path = new URL(url).pathname
  } catch {
    /* göreli */
  }
  const full = path.match(/\/(20\d{2})\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])(?:\/|$)/)
  if (full) return { ymd: Number(full[1] + full[2] + full[3]), ym: Number(full[1] + full[2]) }
  const ym = path.match(/\/(20\d{2})\/(0[1-9]|1[0-2])(?:\/|$)/)
  return { ymd: null, ym: ym ? Number(ym[1] + ym[2]) : null }
}

function ymdToDays(ymd: number): number {
  const y = Math.floor(ymd / 10000)
  const m = Math.floor((ymd % 10000) / 100)
  const d = ymd % 100
  return Date.UTC(y, m - 1, d) / 86_400_000
}

/** «…/960x540», «-300x200.jpg», «_640x360» → genişlik */
export function encodedWidth(url: string): number | null {
  const m = url.match(/[\/_-](\d{2,4})x(\d{2,4})(?=[\/._-]|$)/i)
  return m ? Number(m[1]) : null
}

/** Aynı görselin varyantları için anahtar: sorgu, boyut eki, «-scaled», «_thumb» atılır. */
export function imageKey(url: string): string {
  let u = url
  try {
    const x = new URL(url)
    u = x.host + x.pathname
  } catch {
    u = url.split(/[?#]/)[0]!
  }
  return u
    .toLowerCase()
    .replace(/[\/_-]\d{2,4}x\d{2,4}(?=[\/._-]|$)/g, '')
    .replace(/[-_](?:scaled|thumb|thumbnail|small|medium|large|big|orig|original)(?=\.)/g, '')
    .replace(/\.(?:jpe?g|png|webp|avif)(?:\.(?:webp|avif))?$/, '')
}

export function isIconLike(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return true
  if (BAD_EXT.test(url)) return true
  let path = url
  try {
    path = new URL(url).pathname
  } catch {
    /* */
  }
  if (STATIC_DIR.test(path)) return true
  const base = (path.split('/').pop() ?? '').toLowerCase().replace(/\.[a-z0-9]+$/, '')
  const tokens = base.split(/[-_.\s]+/).filter((t) => t && !/^\d+$/.test(t) && !/^\d+x\d+$/.test(t) && !/^@?\dx$/.test(t))
  if (!tokens.length) return false
  if (tokens.some((t) => STRONG_TOKENS.has(t))) return true
  return tokens.every((t) => ONLY_TOKENS.has(t) || STRONG_TOKENS.has(t))
}

/**
 * Ana görsel + ekler → temiz liste (ilk öğe ana görsel). Ana görsel simgeyse atılır,
 * sıradaki uygun görsel ana olur.
 */
export function cleanArticleImageUrls(main: string | null | undefined, urls: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>()
  const list: string[] = []
  for (const u of [main, ...urls]) {
    if (!u || typeof u !== 'string') continue
    const url = u.trim()
    if (isIconLike(url)) continue
    const key = imageKey(url)
    if (seen.has(key)) continue
    seen.add(key)
    list.push(url)
  }
  if (list.length <= 1) return list
  const [first, ...rest] = list as [string, ...string[]]
  const mainDate = pathDate(first)
  const mainW = encodedWidth(first)
  // ilgili haber şeridi: ana görselden küçük ve aynı boyutta 2+ görsel
  const sizeCount = new Map<number, number>()
  for (const r of rest) {
    const w = encodedWidth(r)
    if (w) sizeCount.set(w, (sizeCount.get(w) ?? 0) + 1)
  }
  const kept = rest.filter((r) => {
    const d = pathDate(r)
    if (mainDate.ymd && d.ymd && Math.abs(ymdToDays(mainDate.ymd) - ymdToDays(d.ymd)) > 2) return false
    if (!mainDate.ymd && mainDate.ym && d.ym && d.ym !== mainDate.ym) return false
    const w = encodedWidth(r)
    if (mainW && w && w < mainW * 0.8 && (sizeCount.get(w) ?? 0) >= 2) return false
    return true
  })
  return [first, ...kept]
}
