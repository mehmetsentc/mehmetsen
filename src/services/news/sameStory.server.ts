import 'server-only'
import { and, gte, isNotNull } from 'drizzle-orm'
import { eq } from 'drizzle-orm'
import { getDb, hasDatabaseUrl } from '@/db'
import { newsSources, rawArticles } from '@/db/schema/crawler'
import { StoryIndex, titleStems } from '@/lib/news/storySimilarity'

/**
 * Son 48 saatteki ham haberler (Neon) üzerinden «aynı haber» araması.
 * Yayındaki haberlerin ~%98'i ham haberden gelir (rssFingerprint crawler-editor:<rawId>).
 * Pencere tek sorguyla okunur, 3 dk süreç içinde önbellekte tutulur — Firestore okuması yok.
 */
export const SAME_STORY_WINDOW_H = 48
const CACHE_MS = 3 * 60_000
const MAX_ROWS = 30_000

export interface WindowRow {
  id: string
  title: string
  source: string
  status: string
  newsId: string | null
  at: number
  stems: string[]
}

let cache: { at: number; rows: WindowRow[]; index: StoryIndex } | null = null

export async function loadStoryWindow(now = Date.now()): Promise<{ rows: WindowRow[]; index: StoryIndex }> {
  if (cache && now - cache.at < CACHE_MS) return cache
  if (!hasDatabaseUrl()) return { rows: [], index: new StoryIndex([]) }
  const db = getDb()
  const since = new Date(now - SAME_STORY_WINDOW_H * 3600_000)
  const res = await db
    .select({
      id: rawArticles.id,
      title: rawArticles.title,
      status: rawArticles.editorialStatus,
      newsId: rawArticles.editorialNewsId,
      fetchedAt: rawArticles.fetchedAt,
      source: newsSources.name,
    })
    .from(rawArticles)
    .leftJoin(newsSources, eq(newsSources.id, rawArticles.sourceId))
    .where(and(gte(rawArticles.fetchedAt, since), isNotNull(rawArticles.title)))
    .limit(MAX_ROWS)
  const rows: WindowRow[] = res
    .filter((r) => r.title)
    .map((r) => ({
      id: r.id,
      title: r.title!,
      source: r.source ?? '',
      status: r.status,
      newsId: r.newsId,
      at: r.fetchedAt?.getTime() ?? now,
      stems: titleStems(r.title!),
    }))
  cache = { at: now, rows, index: new StoryIndex(rows) }
  return cache
}

/** İl sayfası kaynaklarının («Sondakika.com · Ankara») aynı site sayılması için kök ad. */
export function sourceRoot(name: string): string {
  return name.split(' · ')[0]!.trim().toLowerCase()
}

export interface SameStoryInfo {
  /** Aynı olayı veren farklı kaynaklar (bu haber dahil). */
  sources: string[]
  /** Aynı olayın yayımlanmış başka haberleri. */
  published: Array<{ rawId: string; newsId: string; title: string; source: string }>
}

export function sameStoryFor(
  w: { rows: WindowRow[]; index: StoryIndex },
  input: { title: string; rawId?: string | null; newsId?: string | null; source?: string | null }
): SameStoryInfo {
  const stems = titleStems(input.title)
  const sources = new Map<string, string>()
  if (input.source) sources.set(sourceRoot(input.source), input.source.split(' · ')[0]!)
  const published: SameStoryInfo['published'] = []
  if (stems.length < 2) return { sources: [...sources.values()], published }
  for (const r of w.rows) {
    if (r.id === input.rawId) continue
    if (!w.index.same(stems, r.stems)) continue
    if (r.source) sources.set(sourceRoot(r.source), r.source.split(' · ')[0]!)
    if (r.status === 'PUBLISHED' && r.newsId && r.newsId !== input.newsId && !published.some((p) => p.newsId === r.newsId)) {
      published.push({ rawId: r.id, newsId: r.newsId, title: r.title, source: r.source })
    }
  }
  return { sources: [...sources.values()], published: published.slice(0, 5) }
}

export interface SameStoryBlock {
  rawArticleId: string
  outcome: 'already_published' | 'skipped'
  newsId?: string
  editPath?: string
  error: string
}

/**
 * «AI için onayla» öncesi: aynı olayı yayında olan ya da aynı seçimde ikinci kez gelen
 * ham haberleri ayırır. Kalanlar işlenir.
 */
export async function partitionSameStory(
  ids: string[],
  titleOf: (id: string) => Promise<{ title: string; source?: string | null } | null>
): Promise<{ keep: string[]; blocked: SameStoryBlock[] }> {
  const w = await loadStoryWindow()
  const byId = new Map(w.rows.map((r) => [r.id, r]))
  const keep: string[] = []
  const blocked: SameStoryBlock[] = []
  const kept: Array<{ id: string; stems: string[]; title: string }> = []
  for (const id of ids) {
    const row = byId.get(id)
    const meta = row ? { title: row.title, source: row.source } : await titleOf(id).catch(() => null)
    if (!meta?.title) {
      keep.push(id)
      continue
    }
    const info = sameStoryFor(w, { title: meta.title, rawId: id, source: meta.source })
    const live = info.published[0]
    if (live) {
      blocked.push({ rawArticleId: id, outcome: 'already_published', newsId: live.newsId, editPath: `/admin/news/${live.newsId}/edit`, error: `Aynı haber yayında: «${live.title.slice(0, 90)}» (${live.source})` })
      continue
    }
    const stems = titleStems(meta.title)
    const twin = kept.find((k) => w.index.same(stems, k.stems))
    if (twin) {
      blocked.push({ rawArticleId: id, outcome: 'skipped', error: `Aynı haber bu seçimde zaten var: «${twin.title.slice(0, 90)}»` })
      continue
    }
    kept.push({ id, stems, title: meta.title })
    keep.push(id)
  }
  return { keep, blocked }
}
