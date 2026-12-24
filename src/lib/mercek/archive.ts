/** NaHaber arşivi: Postgres aynasında (news_read_mirror) arama. Firestore okuması ve AI çağrısı yok, ücretsiz. */
import 'server-only'
import { rows, sql } from './store'
import { keywords, slugTr } from './text'

export type ArchiveHit = { id: string; slug: string; title: string; summary: string; text: string; publishedAt: string | null; image: string | null }

export async function searchArchive(q: string, o: { limit?: number; from?: string | null; to?: string | null; city?: string | null } = {}): Promise<ArchiveHit[]> {
  // Türkçe ekler için kökçe (ilk 5 harf): "depremleri" ile "deprem", "konutlar" ile "konut" eşleşir.
  const words = [...new Set(keywords(q, 12).map(slugTr).filter((w) => w.length >= 3 && !/^\d+$/.test(w)).map((w) => w.slice(0, 5)))]
  if (!words.length) return []
  // Eşleşme başlık adresinde (slug) aranır: sütun küçüktür, haber gövdeleri yalnız seçilen satırlarda okunur.
  const score = sql.join(words.map((w) => sql`(('-' || slug) LIKE ${`%-${w}%`})::int`), sql` + `)
  // Kısa sorguda bütün sözcükler, uzun sorguda en az yarısı geçmeli.
  const need = words.length >= 3 ? Math.max(2, Math.ceil(words.length / 2)) : words.length
  const list = await rows<{ id: string; slug: string; published_at: string | null; doc: Record<string, unknown> }>(sql`
    WITH hit AS (SELECT id, ${score} AS score, published_at FROM news_read_mirror WHERE status = 'published'
      ${o.from ? sql`AND published_at >= ${o.from}::timestamptz` : sql``} ${o.to ? sql`AND published_at < ${o.to}::timestamptz + interval '1 day'` : sql``} ${o.city ? sql`AND city_slug = ${o.city}` : sql``})
    SELECT n.id, n.slug, n.published_at, n.doc FROM (SELECT * FROM hit WHERE score >= ${need} ORDER BY score DESC, published_at DESC NULLS LAST LIMIT ${Math.min(o.limit ?? 8, 30)}) h JOIN news_read_mirror n ON n.id = h.id ORDER BY h.score DESC, n.published_at DESC NULLS LAST`)
  return list.map(toHit)
}
export async function archiveById(id: string): Promise<ArchiveHit | null> {
  const [r] = await rows<{ id: string; slug: string; published_at: string | null; doc: Record<string, unknown> }>(sql`SELECT id, slug, published_at, doc FROM news_read_mirror WHERE id = ${id} AND status = 'published'`)
  return r ? toHit(r) : null
}
const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
function toHit(r: { id: string; slug: string; published_at: string | null; doc: Record<string, unknown> }): ArchiveHit {
  const d = r.doc
  return { id: r.id, slug: r.slug, title: s(d.title), summary: s(d.summary), text: s(d.content) || s(d.description), publishedAt: r.published_at ? new Date(r.published_at).toISOString() : null, image: s(d.coverImageUrl) || s(d.thumbnail) || null }
}
export const archiveUrl = (slug: string) => `https://www.nahaber.com/haber/${slug}`
