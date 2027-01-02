import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { hasDatabaseUrl } from '@/db'
import { DrizzleCrawlerStore } from '@/services/crawler/store/drizzle'
import { clampPageSize, parseEditorialStatus, parseHasImage, parseQueueTab, parseSortColumn, parseSortOrder } from '@/services/crawler/editorial/query'
import {
  AI_PUBLISH_BATCH_CAP,
  authorizeEditorAiPublish,
  publishRawArticlesWithAi,
  type AiPublishItemResult,
} from '@/services/crawler/editorial/aiPublish'
import { AI_PUBLISH_IN_PROGRESS_TR as IN_PROGRESS_TR, aiPublishBlockReasonTr } from '@/services/crawler/editorial/aiPublishEligibility'
import { BULK_ID_CAP, FILTER_MATCH_CAP } from '@/services/crawler/editorial/bulk'
import type { CrawlerQualityStatus } from '@/services/crawler/types'
import type { RawArticleListQuery, RawArticleSort } from '@/services/crawler/store/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// arka plan yazımı (background: true) yanıt verildikten sonra aynı fonksiyonda sürer
export const maxDuration = 800

function parseDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function filterFrom(body: Record<string, unknown>): RawArticleListQuery {
  const quality = body.qualityStatus as CrawlerQualityStatus | null
  const sort = body.sort as RawArticleSort | null
  const sortBy = parseSortColumn(typeof body.sort === 'string' ? body.sort : null)
  return {
    page: 1,
    pageSize: clampPageSize(Number(body.pageSize || '25')),
    sort: sortBy ? 'newest' : sort === 'oldest' || sort === 'published' ? sort : 'newest',
    sortBy,
    order: parseSortOrder(typeof body.order === 'string' ? body.order : null),
    queue: parseQueueTab(typeof body.queue === 'string' ? body.queue : null),
    sourceId: typeof body.source === 'string' ? body.source : typeof body.sourceId === 'string' ? body.sourceId : null,
    country: typeof body.country === 'string' ? body.country : null,
    city: typeof body.city === 'string' ? body.city : null,
    category: typeof body.category === 'string' ? body.category : null,
    status: typeof body.status === 'string' ? body.status : null,
    // same quality values as the list (so «select all matching» never widens the filter)
    qualityStatus:
      quality === 'EXTRACTED' ||
      quality === 'GOOD' ||
      quality === 'LOW_CONFIDENCE' ||
      quality === 'FAILED' ||
      quality === 'TOO_SHORT' ||
      quality === 'PARTIAL' ||
      quality === 'EXTRACTION_FAILED' ||
      quality === 'STALE'
        ? quality
        : null,
    dateFrom: parseDate(body.dateFrom),
    dateTo: parseDate(body.dateTo),
    search: typeof body.search === 'string' ? body.search : null,
    hasImage: parseHasImage(typeof body.hasImage === 'string' ? body.hasImage : null),
    editorialStatus: parseEditorialStatus(typeof body.editorialStatus === 'string' ? body.editorialStatus : null),
  }
}

/**
 * Editor-initiated bulk AI publish from Ham Haberler.
 * Uses newsroom pipeline directly — NOT Ön-AI queue, NOT crawler auto-dispatch.
 * Always returns JSON — never rely on Next/Vercel HTML/plain-text error pages.
 */
export async function POST(request: Request) {
  try {
    const auth = await verifyCmsToken(request, 'news:publish')
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const authz = authorizeEditorAiPublish(auth.role)
    if (!authz.ok) return NextResponse.json({ error: authz.error }, { status: 403 })

    const { isManualEditorAiEnabled } = await import('@/services/crawler/automatedAiPolicy')
    if (!isManualEditorAiEnabled()) {
      return NextResponse.json(
        { error: 'MANUAL_EDITOR_AI_ENABLED=false (Manuel editör AI kapalı)' },
        { status: 403 }
      )
    }

    if (!hasDatabaseUrl()) return NextResponse.json({ error: 'DATABASE_URL missing' }, { status: 503 })

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const store = new DrizzleCrawlerStore()

    let ids: string[] = []
    let requested = 0
    const drainQueued = body.drainQueued === true
    if (drainQueued) {
      const waiting = await store.listEditorAiQueued(AI_PUBLISH_BATCH_CAP)
      ids = waiting.map((row) => row.id)
      requested = ids.length
    } else if (body.matchFilter === true) {
      const listed = await store.listRawArticleIds(
        filterFrom((body.filter as Record<string, unknown>) || body),
        FILTER_MATCH_CAP
      )
      if (listed.total > BULK_ID_CAP) {
        return NextResponse.json({ error: `En fazla ${BULK_ID_CAP} kayıt seçilebilir` }, { status: 400 })
      }
      ids = listed.ids
      requested = listed.total
    } else {
      ids = [
        ...new Set(
          (Array.isArray(body.ids) ? body.ids.map(String) : [])
            .map((id) => id.trim())
            .filter(Boolean)
        ),
      ]
      requested = ids.length
      if (ids.length > BULK_ID_CAP) {
        return NextResponse.json({ error: `En fazla ${BULK_ID_CAP} kayıt seçilebilir` }, { status: 400 })
      }
    }

    if (ids.length > AI_PUBLISH_BATCH_CAP) {
      return NextResponse.json(
        { error: `Tek seferde en fazla ${AI_PUBLISH_BATCH_CAP} haber AI ile yayınlanabilir` },
        { status: 400 }
      )
    }

    if (ids.length === 0) {
      return NextResponse.json({
        requested: 0,
        published: 0,
        drafted: 0,
        skipped: 0,
        failed: 0,
        results: [],
      })
    }

    // UYGUN OLMAYANLAR: silinmiş, yayında ya da şu an yazılan haber için yeni iş açılmaz; nedeni döner.
    const notEligible: AiPublishItemResult[] = []
    if (!drainQueued) {
      const { activeAiWriteIds } = await import('@/services/crawler/editorial/aiWriteJob')
      const running = await activeAiWriteIds()
      const checked = await Promise.all(
        ids.map(async (id) => ({ id, why: running.has(id) ? IN_PROGRESS_TR : aiPublishBlockReasonTr((await store.getRawArticle(id))?.editorialStatus ?? null) }))
      )
      for (const c of checked) if (c.why) notEligible.push({ rawArticleId: c.id, outcome: 'skipped', error: c.why })
      ids = checked.filter((c) => !c.why).map((c) => c.id)
    }

    // Aynı olay yayında mı / seçimde iki kez mi? (son 48 sa ham haberler, Neon) — «allowSameStory» ile geçilir
    let blocked: AiPublishItemResult[] = []
    if (!drainQueued && body.allowSameStory !== true) {
      try {
        const { partitionSameStory } = await import('@/services/news/sameStory.server')
        const part = await partitionSameStory(ids, async (id) => {
          const a = await store.getRawArticle(id)
          return a?.title ? { title: a.title } : null
        })
        ids = part.keep
        blocked = part.blocked
      } catch (err) {
        console.warn('[ai-publish] aynı haber kontrolü yapılamadı:', err instanceof Error ? err.message : err)
      }
    }

    blocked = [...notEligible, ...blocked]
    const waiting = drainQueued || !ids.length ? [] : await store.listEditorAiQueued(AI_PUBLISH_BATCH_CAP)
    const merged = [...new Set([...ids, ...waiting.map((row) => row.id)])].slice(0, AI_PUBLISH_BATCH_CAP)

    // ARKA PLAN YAZIMI: pencere hemen kapanır; her haber bitince Üretimler paneli bildirir.
    if (body.background === true && merged.length) {
      const { startAiWriteJob } = await import('@/services/crawler/editorial/aiWriteJob')
      const job = await startAiWriteJob({ store, ids: merged, by: auth.uid, requestId: typeof body.requestId === 'string' ? body.requestId : null })
      return NextResponse.json({ job, queued: merged.length, requested, blocked }, { status: 202 })
    }
    const result = merged.length
      ? await publishRawArticlesWithAi({ store, ids: merged })
      : { published: 0, drafted: 0, skipped: 0, failed: 0, results: [], crawlerDispatchEnabled: false }
    return NextResponse.json({
      ...result,
      skipped: result.skipped + blocked.length,
      results: [...blocked, ...result.results],
      requested,
    })
  } catch (err) {
    console.error('[ai-publish]', err)
    const message = err instanceof Error ? err.message : 'AI yayın başarısız'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
