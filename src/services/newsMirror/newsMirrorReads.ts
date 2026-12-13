import 'server-only'
import { sql } from 'drizzle-orm'
import { getDb, hasDatabaseUrl } from '@/db'

/**
 * FinOps Neon migration, phase 2: public reads from news_read_mirror.
 *
 * Each surface has its own flag so it can be switched on, measured and switched back
 * without a code change. Callers fall back to Firestore when a mirror read throws.
 * Live surfaces: sitemap (NEWS_PG_READ_SITEMAP, 15 Nov 2026); tag and author lists
 * (NEWS_PG_READ_TAG_AUTHOR, 17 Nov 2026).
 *
 * Parity rule: a mirror query returns exactly the documents the Firestore query it
 * replaces would return. Firestore range queries on `publishedAt` only match numeric
 * values (Timestamp-typed legacy docs sort in a different type bucket), so the
 * mirror queries filter on `jsonb_typeof(doc->'publishedAt') = 'number'` too.
 */

export type MirrorSurface = 'sitemap' | 'tagAuthor' | 'city' | 'feed'

const FLAGS: Record<MirrorSurface, string> = {
  sitemap: 'NEWS_PG_READ_SITEMAP',
  tagAuthor: 'NEWS_PG_READ_TAG_AUTHOR',
  city: 'NEWS_PG_READ_CITY',
  feed: 'NEWS_PG_READ_FEED',
}

const TRUTHY = new Set(['1', 'true', 'yes', 'on'])
const warnedFlags = new Set<string>()

/**
 * FinOps 25 Nov: NEWS_PG_READ_TAG_AUTHOR was set in Vercel but the mirror was never
 * read (no tag/author query in Neon for 2 days) — the stored value was not exactly '1'.
 * Accept common truthy spellings and surrounding whitespace; log once per instance when a
 * flag is set to something unrecognised (length only, never the value).
 */
export function isFlagOn(raw: string | undefined): boolean {
  return TRUTHY.has((raw ?? '').trim().toLowerCase())
}

export function isMirrorReadEnabled(surface: MirrorSurface): boolean {
  const name = FLAGS[surface]
  const raw = process.env[name]
  const on = isFlagOn(raw)
  if (!on && raw !== undefined && raw.trim() !== '' && raw.trim() !== '0' && !warnedFlags.has(name)) {
    warnedFlags.add(name)
    console.warn(`[newsMirror] ${name} is set but not recognised as on (length ${raw.length})`)
  }
  return on && hasDatabaseUrl()
}

/**
 * FinOps 13 Dec 2026: NEWS_PG_READ_TAG_AUTHOR has been set in Vercel since 21 Nov, yet the
 * mirror tag/author queries never reached Neon (pg_stat_statements: 0 calls; Firestore
 * tags IN still ~55k reads/day). Environment values are hidden and need a redeploy to
 * change, so a surface can now also be switched on in Neon, with no redeploy:
 *
 *   on:  insert into news_read_mirror_state (key, value, updated_at) values ('mirror_read_tagAuthor', 'on', now())
 *        on conflict (key) do update set value = 'on', updated_at = now();
 *   off: update news_read_mirror_state set value = 'off', updated_at = now() where key = 'mirror_read_tagAuthor';
 *
 * The environment variable still wins: '1'/'true'/'yes'/'on' turns a surface on; an
 * explicit '0'/'off'/'false'/'no' is a kill switch that keeps it off whatever Neon says.
 * Neon is read at most once per 30 s per instance; any read error means off (Firestore).
 */
const FALSY = new Set(['0', 'off', 'false', 'no'])
const STATE_CACHE_MS = 30_000
let stateCache: { at: number; values: Map<string, string> } | null = null

export function mirrorStateKey(surface: MirrorSurface): string {
  return `mirror_read_${surface}`
}

export function __resetMirrorStateCacheForTests(): void {
  stateCache = null
}

async function readMirrorState(now: number): Promise<Map<string, string>> {
  if (stateCache && now - stateCache.at < STATE_CACHE_MS) return stateCache.values
  const values = new Map<string, string>()
  try {
    const res = await getDb().execute(
      sql`select key, value from news_read_mirror_state where key like 'mirror_read_%'`
    )
    for (const r of rowsOf(res)) values.set(String(r.key), String(r.value ?? ''))
  } catch (error) {
    console.warn('[newsMirror] state read failed, mirror reads off', error instanceof Error ? error.message : error)
  }
  stateCache = { at: now, values }
  return values
}

export async function mirrorReadEnabled(surface: MirrorSurface, now = Date.now()): Promise<boolean> {
  if (!hasDatabaseUrl()) return false
  const raw = process.env[FLAGS[surface]]
  if (isFlagOn(raw)) return true
  if (FALSY.has((raw ?? '').trim().toLowerCase())) return false
  const values = await readMirrorState(now)
  return isFlagOn(values.get(mirrorStateKey(surface)))
}

type Row = Record<string, unknown>

function rowsOf(res: unknown): Row[] {
  const r = res as { rows?: Row[] } | Row[]
  return Array.isArray(r) ? r : (r.rows ?? [])
}

/** jsonb_build_object('a', doc->'a', …) — only the fields a surface needs leave Neon. */
/**
 * FinOps 13 Dec: Postgres functions take at most 100 arguments, so jsonb_build_object
 * can carry 50 fields; card field lists are ~55 → build in chunks and merge with ||.
 */
const PICK_CHUNK = 40

function pickFields(fields: readonly string[]) {
  const parts = fields.map((f) => {
    if (!/^[A-Za-z0-9_]+$/.test(f)) throw new Error(`bad field name: ${f}`)
    return sql.raw(`'${f}', doc->'${f}'`)
  })
  if (parts.length === 0) return sql`'{}'::jsonb`
  const chunks = []
  for (let i = 0; i < parts.length; i += PICK_CHUNK) {
    chunks.push(sql`jsonb_build_object(${sql.join(parts.slice(i, i + PICK_CHUNK), sql`, `)})`)
  }
  return chunks.length === 1 ? chunks[0] : sql`(${sql.join(chunks, sql` || `)})`
}

/**
 * Same rows as the Firestore month scan in loadFirestoreMonthDocs:
 * status == 'published', numeric publishedAt in [startMs, upperMs), newest first.
 */
export async function loadMirrorMonthDocs(
  startMs: number,
  upperMs: number,
  fields: readonly string[]
): Promise<{ id: string; data: Record<string, unknown> }[]> {
  const res = await getDb().execute(sql`
    select id, ${pickFields(fields)} as data
    from news_read_mirror
    where status = 'published'
      and jsonb_typeof(doc->'publishedAt') = 'number'
      and (doc->>'publishedAt')::double precision >= ${startMs}
      and (doc->>'publishedAt')::double precision < ${upperMs}
    order by (doc->>'publishedAt')::double precision desc, id desc
  `)
  return rowsOf(res).map((r) => ({ id: String(r.id), data: (r.data ?? {}) as Record<string, unknown> }))
}

/** Non-empty months (YYYY-MM, UTC) with a numeric publishedAt below upperMs, newest first. */
export async function discoverMirrorMonths(upperMs: number): Promise<string[]> {
  const res = await getDb().execute(sql`
    select distinct to_char(to_timestamp((doc->>'publishedAt')::double precision / 1000) at time zone 'UTC', 'YYYY-MM') as month
    from news_read_mirror
    where status = 'published'
      and jsonb_typeof(doc->'publishedAt') = 'number'
      and (doc->>'publishedAt')::double precision < ${upperMs}
    order by month desc
  `)
  return rowsOf(res)
    .map((r) => String(r.month ?? ''))
    .filter((m) => /^\d{4}-\d{2}$/.test(m))
}

const MAX_LIST_LIMIT = 200

function clampLimit(limit: number): number {
  return Math.max(1, Math.min(MAX_LIST_LIMIT, Math.floor(limit)))
}

/**
 * Tag page list (replaces `status == published AND tags array-contains-any variants LIMIT n`).
 * Firestore returned an arbitrary n matches (document-id order) that the caller then sorted
 * by date; the mirror returns the n newest matches — same set when a tag has ≤ n stories.
 */
export async function loadMirrorTagDocs(
  variants: readonly string[],
  limit: number,
  fields: readonly string[]
): Promise<{ id: string; data: Record<string, unknown> }[]> {
  const tags = variants.filter((t) => typeof t === 'string' && t.trim() !== '').slice(0, 30)
  if (tags.length === 0) return []
  const arr = sql`ARRAY[${sql.join(tags.map((t) => sql`${t}`), sql`, `)}]::text[]`
  const res = await getDb().execute(sql`
    select id, ${pickFields(fields)} as data
    from news_read_mirror
    where status = 'published'
      and tags && ${arr}
    order by published_at desc nulls last, id desc
    limit ${clampLimit(limit)}
  `)
  return rowsOf(res).map((r) => ({ id: String(r.id), data: (r.data ?? {}) as Record<string, unknown> }))
}

/**
 * Author page list (replaces `status == published AND authorId == id ORDER BY publishedAt DESC
 * LIMIT n`). Firestore's orderBy drops docs without publishedAt, so the mirror does too.
 */
export async function loadMirrorAuthorDocs(
  authorId: string,
  limit: number,
  fields: readonly string[]
): Promise<{ id: string; data: Record<string, unknown> }[]> {
  const id = authorId.trim()
  if (!id) return []
  const res = await getDb().execute(sql`
    select id, ${pickFields(fields)} as data
    from news_read_mirror
    where status = 'published'
      and author_id = ${id}
      and published_at is not null
    order by published_at desc, id desc
    limit ${clampLimit(limit)}
  `)
  return rowsOf(res).map((r) => ({ id: String(r.id), data: (r.data ?? {}) as Record<string, unknown> }))
}

/**
 * City list (replaces `status == published AND citySlug == slug ORDER BY publishedAt DESC
 * LIMIT n`, the largest Firestore read on 13 Dec 2026: ~74k reads/day across the city
 * feed and the city featured scan). Firestore's orderBy drops docs without publishedAt,
 * so the mirror does too.
 */
export async function loadMirrorCityDocs(
  citySlug: string,
  limit: number,
  fields: readonly string[]
): Promise<{ id: string; data: Record<string, unknown> }[]> {
  const slug = citySlug.trim()
  if (!slug) return []
  const res = await getDb().execute(sql`
    select id, ${pickFields(fields)} as data
    from news_read_mirror
    where status = 'published'
      and city_slug = ${slug}
      and published_at is not null
    order by published_at desc, id desc
    limit ${clampLimit(limit)}
  `)
  return rowsOf(res).map((r) => ({ id: String(r.id), data: (r.data ?? {}) as Record<string, unknown> }))
}


/**
 * FinOps 13 Dec (Firebase exit G2): generic list read for the public news feeds
 * (home pool, category rails, featured, breaking, day feed, most read, suggested).
 * Mirrors `status == published [AND filter] ORDER BY publishedAt desc LIMIT n`.
 */
export type MirrorFeedSpec = {
  categoryIds?: readonly string[]
  citySlug?: string
  /** Boolean doc field that must be true (featured / isBreaking / isEditorPick). */
  flag?: 'featured' | 'isBreaking' | 'isEditorPick'
  /** published_at >= sinceMs */
  sinceMs?: number
  /** published_at < beforeMs */
  beforeMs?: number
  order?: 'published' | 'featuredAt' | 'views'
  limit: number
  /** Omit for the full document. */
  fields?: readonly string[]
}

const MAX_FEED_LIMIT = 1000

export async function loadMirrorFeedDocs(
  spec: MirrorFeedSpec
): Promise<{ id: string; data: Record<string, unknown> }[]> {
  const conds = [sql`status = 'published'`]
  const cats = (spec.categoryIds ?? []).map((c) => c.trim()).filter(Boolean)
  if (spec.categoryIds && cats.length === 0) return []
  if (cats.length === 1) conds.push(sql`category_id = ${cats[0]}`)
  else if (cats.length > 1) conds.push(sql`category_id in (${sql.join(cats.map((c) => sql`${c}`), sql`, `)})`)
  if (spec.citySlug !== undefined) {
    const slug = spec.citySlug.trim().toLowerCase()
    if (!slug) return []
    conds.push(sql`city_slug = ${slug}`)
  }
  if (spec.flag) {
    if (!/^[A-Za-z]+$/.test(spec.flag)) throw new Error('bad flag')
    conds.push(sql.raw(`doc->'${spec.flag}' = 'true'::jsonb`))
  }
  if (spec.sinceMs !== undefined) conds.push(sql`published_at >= ${new Date(spec.sinceMs).toISOString()}::timestamptz`)
  if (spec.beforeMs !== undefined) conds.push(sql`published_at < ${new Date(spec.beforeMs).toISOString()}::timestamptz`)
  if (spec.order !== 'views') conds.push(sql`published_at is not null`)

  const order =
    spec.order === 'views'
      ? sql`views desc, published_at desc nulls last, id desc`
      : spec.order === 'featuredAt'
        ? sql.raw(
            `(case when jsonb_typeof(doc->'featuredAt') = 'number' then (doc->>'featuredAt')::double precision ` +
              `when jsonb_typeof(doc->'featuredAt') = 'string' and doc->>'featuredAt' ~ '^\\d{4}-\\d{2}-\\d{2}' ` +
              `then extract(epoch from (doc->>'featuredAt')::timestamptz) * 1000 end) desc nulls last, published_at desc, id desc`
          )
        : sql`published_at desc, id desc`
  const limit = Math.max(1, Math.min(MAX_FEED_LIMIT, Math.floor(spec.limit)))
  const data = spec.fields ? pickFields(spec.fields) : sql`doc`

  const res = await getDb().execute(sql`
    select id, ${data} as data
    from news_read_mirror
    where ${sql.join(conds, sql` and `)}
    order by ${order}
    limit ${limit}
  `)
  return rowsOf(res).map((r) => ({ id: String(r.id), data: (r.data ?? {}) as Record<string, unknown> }))
}

/** Mirror rows shaped like Firestore QueryDocumentSnapshots (id / data() / get()). */
export function mirrorRowsAsDocs<T>(rows: { id: string; data: Record<string, unknown> }[]): T[] {
  return rows.map(
    (r) =>
      ({
        id: r.id,
        exists: true,
        data: () => r.data,
        get: (field: string) => r.data[field],
      }) as unknown as T
  )
}
