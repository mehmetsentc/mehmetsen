/**
 * Takip edilen sayfalar: yalnız kullanıcının eklediği adresler, seçtiği saatlerde denetlenir. AI çağrısı yapmaz, ücretsizdir.
 * İlk denetim var olan haberleri "eski" işaretler; sonrakiler yalnız yeni eklenenleri getirir. Bulunanlar Mercek'te bekler.
 */
import 'server-only'
import { parseListingPage } from '@/services/crawler/discovery/listing'
import { parseRssOrAtom } from '@/services/crawler/discovery/rss'
import { readListing } from './fetchSource'
import { normUrl, urlKey } from './file'
import { audit, fail, j, newId, one, rows, sql } from './store'

export type WatchPage = { id: string; name: string; url: string; hours: number[]; take_media: boolean; active: boolean; baseline_at: string | null; checked_at: string | null; checked_slot: string | null; last_error: string | null }

export async function addPage(p: { name: string; url: string; hours: number[]; takeMedia: boolean }, uid: string): Promise<string> {
  const url = normUrl(p.url)
  if (!url) throw fail('INVALID_URL', 400, 'Adres geçersiz.')
  const id = newId('mw')
  const r = await rows(sql`INSERT INTO mercek_watch_pages (id, name, url, url_hash, hours, take_media, created_by) VALUES (${id}, ${p.name}, ${url}, ${urlKey(url)}, ${j(p.hours)}, ${p.takeMedia}, ${uid}) ON CONFLICT (url_hash) DO NOTHING RETURNING id`)
  if (!r.length) throw fail('EXISTS', 409, 'Bu sayfa zaten takipte.')
  await audit({ actor: uid, action: 'watch.add', type: 'watch', id })
  return id
}

export async function checkPage(id: string): Promise<{ found: number; fresh: number; baseline: boolean }> {
  const p = await one<WatchPage>(sql`SELECT * FROM mercek_watch_pages WHERE id = ${id}`)
  if (!p) throw fail('NOT_FOUND', 404, 'Sayfa bulunamadı.')
  try {
    const page = await readListing(p.url)
    const items = (page.xml ? parseRssOrAtom(page.body, page.url) : parseListingPage(page.body, page.url)).slice(0, 80)
    if (!items.length) throw new Error('Sayfada haber bağlantısı bulunamadı')
    const baseline = !p.baseline_at
    let fresh = 0
    // En yeni üstte: ters sırayla yazılınca ilk görülme zamanı sayfadaki sırayı korur.
    for (const x of items.reverse()) {
      const url = normUrl(x.url)
      if (!url) continue
      const at = x.publishedAt ? new Date(x.publishedAt) : null
      const r = await rows(sql`INSERT INTO mercek_watch_items (id, page_id, url, url_hash, title, summary, image_url, published_at, state)
        VALUES (${newId('mwi')}, ${id}, ${url}, ${urlKey(url)}, ${(x.title ?? '').slice(0, 300)}, ${(x.description ?? '').slice(0, 600)}, ${p.take_media && x.imageUrl?.startsWith('https://') ? x.imageUrl : null}, ${at && !Number.isNaN(+at) ? at.toISOString() : null}, ${baseline ? 'BASELINE' : 'NEW'})
        ON CONFLICT (page_id, url_hash) DO NOTHING RETURNING id`)
      fresh += r.length
    }
    await rows(sql`UPDATE mercek_watch_pages SET checked_at = now(), baseline_at = COALESCE(baseline_at, now()), last_error = NULL WHERE id = ${id}`)
    return { found: items.length, fresh: baseline ? 0 : fresh, baseline }
  } catch (e) {
    const message = (e instanceof Error ? e.message : 'Okunamadı').slice(0, 200)
    await rows(sql`UPDATE mercek_watch_pages SET checked_at = now(), last_error = ${message} WHERE id = ${id}`)
    throw fail('WATCH_FAILED', 502, message)
  }
}

/** Zamanlayıcı saatte bir çağırır; aynı saat dilimi iki kez işlenmez. */
export async function runDue(now = new Date()): Promise<{ checked: number; fresh: number; failed: number }> {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]))
  const slot = `${p.year}-${p.month}-${p.day}T${p.hour}`
  const due = await rows<{ id: string }>(sql`UPDATE mercek_watch_pages SET checked_slot = ${slot} WHERE active AND hours @> ${j([Number(p.hour)])} AND checked_slot IS DISTINCT FROM ${slot} RETURNING id`)
  const out = { checked: 0, fresh: 0, failed: 0 }
  for (const x of due) {
    out.checked++
    try { out.fresh += (await checkPage(x.id)).fresh } catch { out.failed++ }
  }
  return out
}
