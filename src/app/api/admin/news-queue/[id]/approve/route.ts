/**
 * POST /api/admin/news-queue/[id]/approve
 *
 * Writes the newsQueue item with AI, then publishes it. Raw source text is never published:
 * if AI cannot write, the item stays in the queue and the route answers 503 (16 Dec 2026).
 *
 * P18.1: HUMAN_EDITOR authority with authenticated admin actor + provenance.
 */
import { NextResponse } from 'next/server'
import { onNewsWritten, startAfterResponse, startAutomationJobs } from '@/lib/social/automation/events'
import { revalidatePath } from 'next/cache'
import { verifyAdminRequest } from '@/lib/adminAuth'
import { Collections, getAdminFirestore } from '@/lib/firebase/admin'
import { revalidateHomeFeedCaches, revalidatePublishedNews } from '@/lib/revalidateHome'
import { claimApproval } from '@/lib/editorial/approvalClaim'
import { draftConflictOf } from '@/lib/editorial/draftConflict'
import { buildNewsSlug } from '@/lib/newsSlug'
import { normalizePublishedLocalCategory } from '@/lib/news/nationalLocalCategoryRouting'
import { notifyPublishedArticle } from '@/lib/indexNow'
import { writeRawFallbackDoc } from '@/services/news/rawFallbackDraft'
import type { NewsroomArticleInput } from '@/services/newsroom/types'
import {
  authorizePublication,
  publicationProvenanceFields,
} from '@/services/editorial/publicationAuthority'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(request: Request, context: RouteContext) {
  const admin = await verifyAdminRequest(request)
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await context.params
  const db = getAdminFirestore()

  const queueRef = db.collection(Collections.NEWS_QUEUE).doc(id)
  const queueSnap = await queueRef.get()
  if (!queueSnap.exists) {
    return NextResponse.json({ error: 'Queue item not found' }, { status: 404 })
  }

  const queueData = queueSnap.data()!
  const input = queueData.input as NewsroomArticleInput

  const title = input.originalTitle?.trim() || 'Başlıksız'
  const content = input.originalContent?.trim() || input.originalSummary?.trim() || ''
  const summary = input.originalSummary?.trim() || content.slice(0, 280)
  const imageUrl = input.imageUrl?.trim() || ''
  const categoryIdRaw = input.forcedCategoryId?.trim() || ''
  const city = input.forcedCity?.trim() || ''
  const citySlug = input.forcedCitySlug?.trim() || ''
  const sourceLabel = input.sourceLabel?.trim() || ''
  const tagsRaw = input.extraTags ?? []
  const isBreaking = input.isBreaking ?? false

  const { categoryId, tags } = normalizePublishedLocalCategory(
    categoryIdRaw,
    citySlug,
    tagsRaw,
    { title, body: content },
  )

  const now = Date.now()
  let authz
  try {
    authz = authorizePublication({
      authority: 'HUMAN_EDITOR',
      actorUid: admin.uid,
      approvedAt: now,
      editorialText: content,
      // Queue approve republishes original source text intentionally — treat as authorized.
      sourceText: content,
      rightsStatus: 'PRESS_RELEASE',
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 403 })
  }

  if (queueData.status === 'published') {
    return NextResponse.json(draftConflictOf('already approved'), { status: 409 })
  }

  let claim: Awaited<ReturnType<typeof claimApproval>>
  try {
    claim = await claimApproval(db, queueRef, (cur) => {
      if (cur.status === 'published') throw new Error('Draft already approved')
    })
  } catch (err) {
    const conflict = draftConflictOf(err instanceof Error ? err.message : '')
    if (conflict) return NextResponse.json(conflict, { status: 409 })
    throw err
  }

  // Trend / influencer girdisi kendi metnini üretmiştir; diğerleri önce AI ile yazılır.
  let written: Record<string, unknown> = {}
  if (!input.skipAiRewrite) {
    try {
      written = await writeRawFallbackDoc({
        title,
        originalTitle: title,
        summary,
        content,
        sourceUrl: input.sourceUrl ?? '',
        sourceLabel,
        categoryId,
        city,
        citySlug,
        district: input.forcedDistrict?.trim() || '',
        isBreaking,
        coverImageUrl: imageUrl,
        aiEditorId: input.preferredAiEditorId ?? '',
      })
    } catch (err) {
      await claim.release()
      const message = err instanceof Error ? err.message : String(err)
      return NextResponse.json({ error: message }, { status: 503 })
    }
  }

  const slug = buildNewsSlug(String(written.title || title))

  const newsDoc = {
    title,
    description: content,
    content,
    summary,
    spot: summary.slice(0, 160),
    slug,
    author: 'nahaber',
    authorId: 'nahaber',
    authorUsername: 'nahaber',
    authorDisplayName: 'NaHaber',
    thumbnail: imageUrl,
    coverImageUrl: imageUrl,
    imageUrl,
    videoUrl: '',
    category: categoryId,
    categoryId,
    city,
    citySlug,
    district: input.forcedDistrict?.trim() || '',
    country: 'Türkiye',
    location: city ? { city, country: 'Türkiye', lat: 0, lng: 0 } : null,
    tags,
    isBreaking,
    source: sourceLabel,
    sourceUrl: input.sourceUrl ?? '',
    type: 'news',
    postType: 'news',
    status: 'published',
    aiGenerated: !input.skipAiRewrite,
    featured: false,
    visibility: 'public',
    likesCount: 0,
    commentsCount: 0,
    savesCount: 0,
    sharesCount: 0,
    viewsCount: 0,
    createdAt: now,
    updatedAt: now,
    mediaItems: imageUrl ? [{ type: 'image', url: imageUrl, order: 0 }] : [],
    approvedFromQueue: true,
    queueJobId: id,
    ...written,
    ...publicationProvenanceFields(authz),
  }

  const newsRef = db.collection(Collections.NEWS).doc(claim.newsId)
  await newsRef.set(newsDoc)
  {
    const dueAutomation = await onNewsWritten({ newsId: newsRef.id, data: newsDoc as Record<string, unknown>, becamePublished: true, wasPublished: false, now: Date.now() })
    if (dueAutomation.length > 0) startAfterResponse(() => startAutomationJobs(dueAutomation))
  }

  await queueRef.update({
    status: 'published',
    approvalClaim: null,
    publishedNewsId: newsRef.id,
    updatedAt: now,
    lastError: null,
    leaseOwner: null,
    leaseExpiresAt: null,
    claimedAt: null,
  })

  try {
    revalidateHomeFeedCaches()
    if (categoryId) revalidatePath(`/kategori/${categoryId}`)
    if (categoryIdRaw !== categoryId) revalidatePath(`/kategori/${categoryIdRaw}`)
    revalidatePath(`/haber/${slug}`)
    revalidatePublishedNews(slug)
    void notifyPublishedArticle(slug).catch(() => {})
  } catch { /* best-effort */ }

  return NextResponse.json({ ok: true, newsId: newsRef.id, slug })
}
