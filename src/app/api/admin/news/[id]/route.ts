import { NextResponse } from 'next/server'
import { after } from 'next/server'
import { revalidatePath } from 'next/cache'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { contentScopeOf, isScopeRestricted } from '@/lib/cms/rbacScope'
import { denyIfMissingStaffRights, denyIfOutsideStaffScope, staffScopeForbidden } from '@/lib/cms/staffScopeHttp'
import { requiredRightsForUpdate } from '@/lib/cms/staffRights'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { FieldValue } from 'firebase-admin/firestore'
import { hasPermission } from '@/types/cms'
import { sanitizeGroundingSources, type GroundingSource } from '@/lib/ai/liveResearch'
import { humanEditClearsRawFallback } from '@/services/news/rawFallbackDraft'
import { newsDraftService } from '@/services/newsDraftService'
import { isUgcDraft } from '@/lib/editorial/ugcPublicationBoundary'
import { getScopedAdminDoc } from '@/lib/cms/scopedAdminDocs'
import { buildEditorMediaItems, sanitizeAdditionalImages, uniqueVideoUrls } from '@/lib/adminNewsMedia'
import { notifyPublishedArticle } from '@/lib/indexNow'
import { isCanakkaleArticle, isStoryEligible, publishOneSocial } from '@/lib/social/publishOneSocial'
import { onNewsWritten, startAfterResponse, startAutomationJobs, startAutomationJobsForNews } from '@/lib/social/automation/events'
import { revalidateHomeFeedCaches, revalidatePublishedNews } from '@/lib/revalidateHome'
import {
  authorizePublication,
  publicationProvenanceFields,
} from '@/services/editorial/publicationAuthority'
import {
  articleBlocksToPlainText,
  sanitizeArticleBlocks,
  type ArticleBlock,
} from '@/lib/articleBlocks'
import { getAiEditorById } from '@/lib/ai/editorial/aiEditorService'
import { authorFieldsFromEditor } from '@/lib/ai/editorial/editorRouter'
import { demoteExcessFeaturedPins } from '@/lib/featuredPins'
import { HOME_FEATURED_LIMIT } from '@/types/newsItem'
import { ROUTES } from '@/constants/routes'
import { isPlaceholderDraftSlug, needsPublicSlug } from '@/lib/newsSlug'
import { allocateUniqueSlug } from '@/services/newsDraftService'
import {
  applyCanonicalArticleGeoWrite,
  canonicalArticleGeoToPersistFields,
  geoPatchTouchesIdentity,
  type CanonicalArticleGeoPatch,
} from '@/lib/geo/canonicalArticleGeoWrite'
import {
  persistableDistributionFields,
  resolveDistributionFields,
} from '@/lib/news/distributionMeta'
import { recordAiFieldCorrections } from '@/lib/ai/feedback/aiFieldCorrections'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Build geo PATCH from body — only keys that were actually sent. */
function extractGeoPatch(body: UpdatePayload): CanonicalArticleGeoPatch {
  const patch: CanonicalArticleGeoPatch = {}
  if (Object.prototype.hasOwnProperty.call(body, 'city')) patch.city = body.city ?? ''
  if (Object.prototype.hasOwnProperty.call(body, 'citySlug')) patch.citySlug = body.citySlug ?? ''
  if (Object.prototype.hasOwnProperty.call(body, 'district')) patch.district = body.district ?? ''
  if (Object.prototype.hasOwnProperty.call(body, 'districtSlug')) {
    patch.districtSlug = body.districtSlug ?? ''
  }
  if (Object.prototype.hasOwnProperty.call(body, 'location')) {
    patch.location = body.location ?? null
  }
  if (Object.prototype.hasOwnProperty.call(body, 'country')) patch.country = body.country ?? ''
  if (Object.prototype.hasOwnProperty.call(body, 'countrySlug')) {
    patch.countrySlug = body.countrySlug ?? ''
  }
  return patch
}

/**
 * Atomic canonical geo: if any geo identity field is in the PATCH, recompute and
 * validate the complete state. Headline-only saves omit geo keys and leave
 * geography untouched. Used for published news AND drafts: the draft branch once
 * skipped it, so an il chosen before approval was lost while the save said "ok".
 * Returns an error message when the il/ilçe pair is invalid.
 */
function applyGeoPatch(
  update: Record<string, unknown>,
  body: UpdatePayload,
  prev: Record<string, unknown> | undefined
): string | null {
  const geoPatch = extractGeoPatch(body)
  if (!geoPatchTouchesIdentity(geoPatch)) return null
  const result = applyCanonicalArticleGeoWrite(
    {
      city: (prev?.city as string) ?? '',
      citySlug: (prev?.citySlug as string) ?? '',
      district: (prev?.district as string) ?? '',
      districtSlug: (prev?.districtSlug as string) ?? '',
      locality: (prev?.locality as string) ?? '',
      canonicalGeoId: (prev?.canonicalGeoId as string) ?? null,
      geoResolutionLevel: (prev?.geoResolutionLevel as string) ?? null,
      geoResolutionSource: (prev?.geoResolutionSource as string) ?? null,
      location: (prev?.location as {
        city?: string
        district?: string
        country: string
        lat: number
        lng: number
      }) ?? null,
      country: (prev?.country as string) ?? 'Türkiye',
      countrySlug: (prev?.countrySlug as string) ?? '',
    },
    geoPatch,
    { rejectInvalidCompound: true, editorialGeoLocked: true }
  )
  if (!result.ok) return result.error
  if (result.changed) Object.assign(update, canonicalArticleGeoToPersistFields(result.state))
  return null
}

import { relatedNewsUpdate, removedLinks, sanitizeRelatedNews } from '@/lib/news/relatedNews'
import { sanitizeVideoTrim } from '@/lib/media/videoTrim'
import { linkStoryDevelopments, unlinkStoryDevelopments } from '@/services/news/storyDevelopments'

type RouteContext = { params: Promise<{ id: string }> }

interface UpdatePayload {
  title?: string
  slug?: string
  summary?: string
  content?: string
  spot?: string
  seoTitle?: string
  seoDescription?: string
  seoKeywords?: string[]
  categoryId?: string
  countryCategoryId?: string
  status?: string
  isBreaking?: boolean
  /** Homepage featured slider — national “Genelde öne çıkan” */
  featured?: boolean
  /** City-page carousel only — “Yerelde öne çıkan” */
  localFeatured?: boolean
  tags?: string[]
  /** OLAYIN ÖNCEKİ HABERLERİ (10 Ara): editörün iliştirdiği önceki haberler (StoryLink) */
  relatedNews?: unknown[]
  citySlug?: string
  city?: string
  districtSlug?: string
  district?: string
  countrySlug?: string
  country?: string
  location?: { city?: string; district?: string; country: string; lat: number; lng: number }
  thumbnail?: string
  imageCaption?: string
  videoUrl?: string
  /** ÇOKLU VİDEO (27 Ara 2026): sıralı video adresleri (ilk = ana video); verilirse videoUrl yerine geçer */
  videoUrls?: string[]
  /** ÇOKLU VİDEO: reelde fotoğraflar video sahnelerinin arasına girsin mi (varsayılan kapalı) */
  reelMixPhotos?: boolean
  /** HABER VİDEOSU KIRPMA: { startMs, endMs } ya da null (kırpma yok) */
  videoTrim?: unknown
  additionalImages?: Array<{ url: string; caption?: string; alt?: string; filename?: string }>
  socialHeadline?: string
  socialStorySummary?: string
  socialCaption?: string
  pushTitle?: string
  pushText?: string
  imageAlt?: string
  imageFilename?: string
  videoAlt?: string
  videoFilename?: string
  readingTimeMinutes?: number
  bodyBlocks?: ArticleBlock[]
  articleLayout?: 'standard' | 'longform'
  articleFormat?: 'standard' | 'column' | 'analysis'
  /** AI persona override — null/'' clears persona authorship */
  aiEditorId?: string | null
  /** Explicit live-blog mode for /canli/[slug] */
  isLiveBlog?: boolean
  liveUpdates?: Array<{ id?: string; content?: string; timestamp?: string | number; author?: string }>
  aiResearchSources?: GroundingSource[]
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) out[key] = value
  }
  return out
}

function buildUpdatePayload(body: UpdatePayload, authUid: string): Record<string, unknown> {
  const update: Record<string, unknown> = {
    updatedAt: Date.now(),
    manuallyEdited: true,
    manualEditedBy: authUid,
    manualEditedAt: FieldValue.serverTimestamp(),
  }

  if (body.title?.trim()) update.title = body.title.trim()
  if (body.slug?.trim()) {
    const slug = body.slug.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
    if (slug) update.slug = slug
  }
  if (body.summary?.trim()) update.summary = body.summary.trim()
  if (body.content?.trim()) {
    const text = body.content.trim()
    update.content = text
    update.description = text
    update.htmlContent = FieldValue.delete()
  }
  if (Array.isArray(body.bodyBlocks)) {
    const bodyBlocks = sanitizeArticleBlocks(body.bodyBlocks)
    update.bodyBlocks = bodyBlocks
    const plainText = articleBlocksToPlainText(bodyBlocks)
    if (plainText) {
      update.content = plainText
      update.description = plainText
      update.htmlContent = FieldValue.delete()
    }
  }
  if (body.articleLayout === 'standard' || body.articleLayout === 'longform') {
    update.articleLayout = body.articleLayout
  }
  if (
    body.articleFormat === 'standard' ||
    body.articleFormat === 'column' ||
    body.articleFormat === 'analysis'
  ) {
    update.articleFormat = body.articleFormat
  }
  if (body.spot?.trim()) update.spot = body.spot.trim()
  if (body.seoTitle?.trim()) update.seoTitle = body.seoTitle.trim()
  if (body.seoDescription?.trim()) update.seoDescription = body.seoDescription.trim()
  if (Array.isArray(body.seoKeywords)) {
    update.seoKeywords = body.seoKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean)
  }
  if (Array.isArray(body.aiResearchSources)) {
    update.aiResearchSources = sanitizeGroundingSources(body.aiResearchSources)
  }
  if (body.categoryId?.trim()) {
    const categoryId = body.categoryId.trim()
    update.categoryId = categoryId
    // Keep the legacy `category` mirror in sync so home-pool bucketing (which reads
    // `category`) and category listing queries (which read `categoryId`) agree.
    update.category = categoryId
    update.countryCategoryId =
      categoryId === 'dunya' ? (body.countryCategoryId?.trim() ?? '') : ''
  }
  if (typeof body.isBreaking === 'boolean') update.isBreaking = body.isBreaking
  if (typeof body.featured === 'boolean') {
    update.featured = body.featured
    // Keep live-feed / editor-pick consumers in sync
    update.isEditorPick = body.featured
    // Numeric epoch ms — survives cache JSON + sorts with orderBy featuredAt
    if (body.featured) {
      update.featuredAt = Date.now()
      // Öne Çıkan only appears on the homepage for published news.
      // Pending/draft pins were silently invisible on the live site.
      if (body.status?.trim() !== 'archived' && body.status?.trim() !== 'banned') {
        update.status = 'published'
        if (body.status == null || body.status === 'pending' || body.status === 'draft') {
          // ensure caller path also treats this as publish
        }
      }
    } else {
      update.featuredAt = FieldValue.delete()
    }
  }
  if (typeof body.localFeatured === 'boolean') {
    update.localFeatured = body.localFeatured
    if (body.localFeatured) {
      update.localFeaturedAt = Date.now()
      if (body.status?.trim() !== 'archived' && body.status?.trim() !== 'banned') {
        update.status = 'published'
      }
    } else {
      update.localFeaturedAt = FieldValue.delete()
    }
  }
  if (body.status?.trim()) {
    // Featured force-publish wins over an explicit pending/draft status in the same save.
    if (
      !(
        (body.featured === true || body.localFeatured === true) &&
        (body.status.trim() === 'pending' || body.status.trim() === 'draft')
      )
    ) {
      update.status = body.status.trim()
    }
  }
  if (Array.isArray(body.tags)) update.tags = body.tags
  // Geo identity fields are applied atomically via applyCanonicalArticleGeoWrite
  // in PUT after loading the existing document (omit vs clear + no stale geoId).
  if (body.thumbnail?.trim()) {
    const thumb = body.thumbnail.trim()
    update.thumbnail = thumb
    update.coverImageUrl = thumb
    update.imageUrl = thumb
  }
  if (body.imageCaption != null) {
    update.imageCaption = body.imageCaption.trim()
  }
  if (
    body.socialHeadline != null ||
    body.socialStorySummary != null ||
    body.socialCaption != null ||
    body.pushTitle != null ||
    body.pushText != null ||
    body.imageAlt != null ||
    body.imageFilename != null ||
    body.videoAlt != null ||
    body.videoFilename != null ||
    body.readingTimeMinutes != null
  ) {
    Object.assign(
      update,
      persistableDistributionFields(
        resolveDistributionFields({
          parsed: {
            socialHeadline: body.socialHeadline,
            socialStorySummary: body.socialStorySummary,
            socialCaption: body.socialCaption,
            pushTitle: body.pushTitle,
            pushText: body.pushText,
            imageAlt: body.imageAlt,
            imageFilename: body.imageFilename,
            videoAlt: body.videoAlt,
            videoFilename: body.videoFilename,
            readingTimeMinutes: body.readingTimeMinutes,
          },
          title: body.title?.trim() || '',
          spot: body.spot,
          summary: body.summary,
          content: body.content,
          imageUrls: body.thumbnail?.trim() ? [body.thumbnail.trim()] : [],
          videoUrls: editorVideoUrls(body),
        })
      )
    )
  }
  if (Array.isArray(body.additionalImages) || body.thumbnail?.trim() || body.videoUrl?.trim() || Array.isArray(body.videoUrls)) {
    if (Array.isArray(body.additionalImages)) {
      update.additionalImages = sanitizeAdditionalImages(body.additionalImages)
    }
    // ÇOKLU VİDEO: ilk video eski `videoUrl` alanına da yazılır (site ve eski akışlar için)
    if (Array.isArray(body.videoUrls)) update.videoUrl = editorVideoUrls(body)[0] ?? ''
    update.mediaItems = buildEditorMediaItems({
      thumbnail: body.thumbnail,
      thumbnailCaption: body.imageCaption,
      thumbnailAlt: body.imageAlt,
      videoUrls: editorVideoUrls(body),
      videoAlt: body.videoAlt,
      additionalImages: Array.isArray(body.additionalImages)
        ? sanitizeAdditionalImages(body.additionalImages)
        : [],
    })
  }

  if (typeof body.reelMixPhotos === 'boolean') {
    update.reelMixPhotos = body.reelMixPhotos ? true : FieldValue.delete()
  }
  if (typeof body.isLiveBlog === 'boolean') {
    update.isLiveBlog = body.isLiveBlog
  }
  if (Array.isArray(body.liveUpdates)) {
    update.liveUpdates = body.liveUpdates
      .map((u, index) => {
        const row: Record<string, unknown> = {
          id: (u.id?.trim() || `u-${index + 1}`).slice(0, 64),
          content: (u.content ?? '').trim().slice(0, 4000),
          timestamp: u.timestamp ?? Date.now(),
        }
        const author = (u.author ?? '').trim().slice(0, 120)
        if (author) row.author = author
        return row
      })
      .filter((u) => String(u.content ?? '').length > 0)
      .slice(0, 200)
  }

  return stripUndefined(update)
}

function applyBreakingToggle(
  update: Record<string, unknown>,
  body: UpdatePayload,
  prevData: Record<string, unknown> | undefined
) {
  if (body.isBreaking === true) {
    const prevOriginalCat = prevData?.originalCategoryId as string | undefined
    const prevCat = prevData?.categoryId as string | undefined
    if (!prevOriginalCat && prevCat && prevCat !== 'son-dakika') {
      update.originalCategoryId = prevCat
    }
    update.breakingSetAt = FieldValue.serverTimestamp()
  } else if (body.isBreaking === false) {
    const originalCat = prevData?.originalCategoryId as string | undefined
    if (originalCat) {
      if (!update.categoryId) update.categoryId = originalCat
      update.originalCategoryId = FieldValue.delete()
    }
    update.breakingScore = 30
  }
}

function revalidateNewsPaths(
  prevData: Record<string, unknown> | undefined,
  body: UpdatePayload
) {
  try {
    const oldCategoryId = prevData?.categoryId as string | undefined
    const newCategoryId = body.categoryId?.trim()
    revalidateHomeFeedCaches()
    revalidatePath('/kategori/son-dakika')
    if (oldCategoryId) revalidatePath(`/kategori/${oldCategoryId}`)
    if (newCategoryId && newCategoryId !== oldCategoryId) revalidatePath(`/kategori/${newCategoryId}`)
    const slug = (body.slug?.trim() || (prevData?.slug as string | undefined))?.trim()
    if (slug) {
      revalidatePath(`/haber/${slug}`)
      revalidatePublishedNews(slug)
    }
    const previousSlug = (prevData?.slug as string | undefined)?.trim()
    if (body.slug?.trim() && body.slug.trim() !== previousSlug) {
      revalidatePath(`/haber/${body.slug.trim()}`)
      revalidatePublishedNews(body.slug.trim())
    }
    if (previousSlug && previousSlug !== slug) revalidatePublishedNews(previousSlug)
    for (const tag of [...(prevData?.tags as string[] | undefined) ?? [], ...(body.tags ?? [])]) {
      if (tag?.trim()) revalidatePath(ROUTES.TAG(tag))
    }
  } catch {
    /* best-effort */
  }
}

async function notifyIfPublished(
  prevData: Record<string, unknown> | undefined,
  body: UpdatePayload
) {
  const wasPublished = prevData?.status === 'published'
  const isPublished = body.status === 'published' || wasPublished
  if (!isPublished) return

  const slug = (body.slug?.trim() || (prevData?.slug as string | undefined))?.trim()
  if (slug) {
    void notifyPublishedArticle(slug).catch(() => {})
  }
}

async function syncPostsMirror(id: string, update: Record<string, unknown>) {
  try {
    const db = getAdminFirestore()
    const postsRef = db.collection(Collections.POSTS).doc(id)
    const postsSnap = await postsRef.get()
    if (postsSnap.exists) await postsRef.update(update)
  } catch (err) {
    console.warn('[admin/news PUT] posts mirror sync skipped:', err)
  }
}

/**
 * GET /api/admin/news/[id] — Phase 2: editor screen load for scoped editors
 * (no client Firestore access to newsDrafts). Scope-checked; unscoped staff allowed.
 */
export async function GET(request: Request, context: RouteContext) {
  const auth = await verifyCmsToken(request, 'news:read', { scopeAware: true })
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await context.params
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  const result = await getScopedAdminDoc(auth.scope, id)
  if (result.status !== 200) {
    return result.status === 403
      ? staffScopeForbidden()
      : NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  return NextResponse.json(result.doc)
}

/** ÇOKLU VİDEO: gövdedeki sıralı video adresleri (yoksa tek videoUrl). */
function editorVideoUrls(body: Pick<UpdatePayload, 'videoUrl' | 'videoUrls'>): string[] {
  return uniqueVideoUrls(Array.isArray(body.videoUrls) ? body.videoUrls : body.videoUrl?.trim() ? [body.videoUrl.trim()] : [])
}

/** PUT /api/admin/news/[id] — manually update a news article */
export async function PUT(request: Request, context: RouteContext) {
  const auth = await verifyCmsToken(request, 'news:edit', { scopeAware: true })
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const scoped = isScopeRestricted(auth.scope)

  const { id } = await context.params
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  let body: UpdatePayload
  try {
    body = await request.json() as UpdatePayload
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  // Scoped staff: national homepage pin (Öne Çıkan) is a global surface.
  if (scoped && body.featured === true) return staffScopeForbidden()
  // Phase 2: scoped editors publish under their own byline, never an AI persona.
  if (scoped && typeof body.aiEditorId === 'string' && body.aiEditorId.trim()) return staffScopeForbidden()
  if (body.status?.trim() === 'published' && !hasPermission(auth.role, 'news:publish')) {
    // Allow editors to publish when pinning Öne Çıkan (otherwise pin is invisible live).
    if (!(body.featured === true || body.localFeatured === true)) {
      return NextResponse.json(
        { error: 'Bu hesabın doğrudan yayınlama yetkisi yok; haber incelemeye gönderilmeli' },
        { status: 403 }
      )
    }
  }

  try {
    const update = buildUpdatePayload(body, auth.uid)
    const pickedLinks = Array.isArray(body.relatedNews) ? sanitizeRelatedNews(body.relatedNews, id) : null
    if (pickedLinks) Object.assign(update, relatedNewsUpdate(pickedLinks))
    if ('videoTrim' in body) {
      const trim = sanitizeVideoTrim(body.videoTrim)
      update.videoTrim = trim ?? FieldValue.delete()
    }

    if ('aiEditorId' in body) {
      const selectedId = typeof body.aiEditorId === 'string' ? body.aiEditorId.trim() : ''
      if (selectedId) {
        const aiEditor = await getAiEditorById(selectedId)
        if (!aiEditor || aiEditor.status === 'archived') {
          return NextResponse.json({ error: 'Geçersiz AI editör' }, { status: 400 })
        }
        Object.assign(update, authorFieldsFromEditor(aiEditor))
      } else {
        const dbUsers = getAdminFirestore()
        const userSnap = await dbUsers.collection(Collections.USERS).doc(auth.uid).get()
        const userData = userSnap.data()
        const authorUsername = (userData?.username as string | undefined)?.trim() || 'nahaber'
        update.aiEditorId = FieldValue.delete()
        update.authorId = auth.uid
        update.authorUsername = authorUsername
        update.authorDisplayName =
          (userData?.displayName as string | undefined)?.trim() || authorUsername
        update.author = authorUsername
        update.authorPhotoURL = (userData?.photoURL as string | undefined) ?? null
      }
    }

    const db = getAdminFirestore()

    const newsRef = db.collection(Collections.NEWS).doc(id)
    const newsSnap = await newsRef.get()
    if (newsSnap.exists) {
      const prevData = newsSnap.data()
      const deniedBefore = denyIfOutsideStaffScope(auth, contentScopeOf(prevData))
      if (deniedBefore) return deniedBefore

      const geoError = applyGeoPatch(update, body, prevData)
      if (geoError) return NextResponse.json({ error: geoError }, { status: 400 })

      applyBreakingToggle(update, body, prevData)

      // Authorize the resulting canonical state too: a scoped editor cannot move an
      // article out of (or into) their province/category by editing geo/category.
      const deniedAfter = denyIfOutsideStaffScope(auth, contentScopeOf({ ...prevData, ...update }))
      if (deniedAfter) return deniedAfter
      // Phase 2D: every right the edit needs, on the section before AND after the edit.
      const rightDenied = denyIfMissingStaffRights(
        auth,
        requiredRightsForUpdate(body as unknown as Record<string, unknown>, prevData),
        contentScopeOf(prevData),
        contentScopeOf({ ...prevData, ...update })
      )
      if (rightDenied) return rightDenied

      // Guarantee published articles always carry a numeric `publishedAt`. Category
      // and home listings order by `publishedAt`, and Firestore's orderBy silently
      // DROPS documents missing that field — the root cause of "published article
      // not showing in its category". Only backfill when it's actually missing, so
      // we never bump the sort position of an already-dated article.
      const willBePublished =
        update.status === 'published' ||
        (body.status?.trim() || prevData?.status) === 'published' ||
        body.featured === true ||
        body.localFeatured === true
      const existingPublishedAt = prevData?.publishedAt
      const hasValidPublishedAt =
        typeof existingPublishedAt === 'number' ||
        (existingPublishedAt != null && typeof existingPublishedAt === 'object')
      if (willBePublished && !hasValidPublishedAt && update.publishedAt == null) {
        update.publishedAt = Date.now()
      }

      // Featured pin must have numeric featuredAt for homepage orderBy.
      if (body.featured === true && update.featuredAt == null) {
        update.featuredAt = Date.now()
      }
      if (body.localFeatured === true && update.localFeaturedAt == null) {
        update.localFeaturedAt = Date.now()
      }
      if (body.localFeatured === true) {
        const city = String(update.citySlug ?? prevData?.citySlug ?? '').trim()
        if (!city) {
          return NextResponse.json(
            { error: 'Yerelde öne çıkan için önce il seçin' },
            { status: 400 }
          )
        }
      }

      // P18.1: first transition into public published requires HUMAN_EDITOR authority.
      const prevStatus = String(prevData?.status || '').trim()
      const becomingPublished =
        willBePublished && prevStatus !== 'published' && update.status === 'published'
      if (becomingPublished) {
        try {
          const authz = authorizePublication({
            authority: 'HUMAN_EDITOR',
            actorUid: auth.uid,
            approvedAt: Date.now(),
            editorialText: String(
              update.description || update.content || prevData?.description || prevData?.content || ''
            ),
            sourceText: String(prevData?.originalContent || prevData?.sourceBodyText || ''),
            rightsStatus: prevData?.rightsStatus ?? null,
            rightsBasis: prevData?.rightsBasis ?? null,
          })
          Object.assign(update, publicationProvenanceFields(authz))
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          return NextResponse.json({ error: message }, { status: 403 })
        }
      }

      // Published articles must not keep CMS draft placeholders (`taslak-*`)
      // or the Firestore id that crawler drafts start with as their slug.
      if (willBePublished) {
        const nextSlug =
          (typeof update.slug === 'string' && update.slug.trim()) ||
          (typeof body.slug === 'string' && body.slug.trim()) ||
          (typeof prevData?.slug === 'string' ? prevData.slug.trim() : '')
        const wasPublished = String(prevData?.status || '') === 'published'
        // Id-shaped slugs are replaced only on first publication; live URLs are never renamed.
        if (!nextSlug || isPlaceholderDraftSlug(nextSlug) || (!wasPublished && needsPublicSlug(nextSlug, id))) {
          const title =
            (typeof update.title === 'string' && update.title.trim()) ||
            (typeof body.title === 'string' && body.title.trim()) ||
            (typeof prevData?.title === 'string' ? prevData.title : 'haber')
          update.slug = await allocateUniqueSlug(db, title, id, id)
        }
      }

      // AI ÖNERİ KİLİDİ: editör kategoriyi / konumu değiştirdiyse (elle, toplu ya da öneriyi uygulayarak)
      // Haberler ekranı o alan için bir daha öneri göstermez.
      {
        const now = Date.now()
        if (typeof update.categoryId === 'string' && update.categoryId !== prevData?.categoryId) update['suggestLock.category'] = now
        const geoChanged = (['citySlug', 'districtSlug'] as const).some((k) => typeof update[k] === 'string' && update[k] !== ((prevData?.[k] as string | undefined) ?? ''))
        if (geoChanged) update['suggestLock.geo'] = now
      }

      await newsRef.update(update)

      // OLAYIN GELİŞMELERİ (10 Ara): elle iliştirilen önceki haberlere «yeni gelişme» bağlantısı;
      // listeden çıkarılanlardan bağlantı silinir. Yalnız yayındaki haberde (taslak eski habere yazılmaz).
      if (pickedLinks) {
        const merged = { ...(prevData ?? {}), ...update } as Record<string, unknown>
        const gone = removedLinks(prevData?.relatedNews, pickedLinks)
        if (gone.length) await unlinkStoryDevelopments(db, id, gone)
        if (pickedLinks.length && String(merged.status ?? '') === 'published') await linkStoryDevelopments(db, id, merged)
      }

      // GÖREV 43: AI haberinde il / ilçe / kategori düzeltmesi → ölçüm + öğrenme kaydı
      await recordAiFieldCorrections(db, {
        newsId: id,
        prev: prevData as Record<string, unknown> | undefined,
        update: update as Record<string, unknown>,
        uid: auth.uid,
      })

      // Hesap bazlı otomasyon: iş kaydı yanıt dönmeden kalıcı yazılır (yayın olayı kaydı);
      // after() yalnızca hemen başlatır — kaybolursa 5 dakikalık çalışan işler.
      {
        const merged = { ...(prevData ?? {}), ...update } as Record<string, unknown>
        const prevStatusForAuto = String(prevData?.status || '')
        const dueAutomation = await onNewsWritten({
          newsId: id,
          data: merged,
          becamePublished: prevStatusForAuto !== 'published' && String(merged.status ?? '') === 'published',
          wasPublished: prevStatusForAuto === 'published',
          now: Date.now(),
        })
        if (dueAutomation.length > 0) startAfterResponse(() => startAutomationJobs(dueAutomation))
      }
      const rssGuid = String(prevData?.rssGuid || '').trim()
      if (rssGuid.startsWith('raw_')) {
        const nextStatus = String(update.status || body.status || prevData?.status || 'draft')
        void import('@/services/crawler/editorial/newsLink').then(({ syncCrawlerEditorial }) =>
          syncCrawlerEditorial({ rawArticleId: rssGuid, newsId: id, status: nextStatus }).catch(() => {})
        )
      }

      if (body.featured === true) {
        try {
          await demoteExcessFeaturedPins(db, {
            keepId: id,
            limit: HOME_FEATURED_LIMIT,
          })
        } catch (trimErr) {
          console.warn('[admin/news PUT] featured trim skipped:', trimErr)
        }
      }

      if (prevData?.status === 'published' || body.status === 'published' || body.featured === true || body.localFeatured === true) {
        await syncPostsMirror(id, update)
      }

      revalidateNewsPaths(prevData, body)
      void notifyIfPublished(prevData, body)

      // ── Anında sosyal paylaşım ──────────────────────────────────────────────
      // POST    → Çanakkale (ilk yayın)
      // HİKAYE → Gündem / Öne çıkan — ilk yayın VEYA sonradan featured/gündem
      const justPublished = prevData?.status !== 'published' && body.status === 'published'
      const newlyFeatured =
        prevData?.status === 'published' &&
        body.featured === true &&
        prevData?.featured !== true
      const newlyGundem =
        prevData?.status === 'published' &&
        body.categoryId?.trim().toLowerCase() === 'gundem' &&
        String(prevData?.categoryId ?? prevData?.category ?? '').toLowerCase() !== 'gundem' &&
        prevData?.storyPublished !== true

      if (justPublished || newlyFeatured || newlyGundem) {
        const mergedData = { ...prevData, ...update }
        if (isCanakkaleArticle(mergedData) || isStoryEligible(mergedData)) {
          after(() => publishOneSocial(id))
        }
      }

      return NextResponse.json({ ok: true, collection: 'news' })
    }

    const draftRef = db.collection(Collections.NEWS_DRAFTS).doc(id)
    const draftSnap = await draftRef.get()
    if (draftSnap.exists) {
      const draftUpdate = { ...update }
      delete draftUpdate.status
      const draftGeoError = applyGeoPatch(draftUpdate as Record<string, unknown>, body, draftSnap.data())
      if (draftGeoError) return NextResponse.json({ error: draftGeoError }, { status: 400 })
      // Metni insan değiştirdiyse onayda AI üzerine yazmaz.
      if (humanEditClearsRawFallback(draftSnap.data(), draftUpdate as Record<string, unknown>)) {
        ;(draftUpdate as Record<string, unknown>).aiFallback = false
      }

      const draftDenied = denyIfOutsideStaffScope(
        auth,
        contentScopeOf(draftSnap.data()),
        contentScopeOf({ ...draftSnap.data(), ...draftUpdate })
      )
      if (draftDenied) return draftDenied
      const draftRightDenied = denyIfMissingStaffRights(
        auth,
        requiredRightsForUpdate(body as unknown as Record<string, unknown>, draftSnap.data()),
        contentScopeOf(draftSnap.data()),
        contentScopeOf({ ...draftSnap.data(), ...draftUpdate })
      )
      if (draftRightDenied) return draftRightDenied

      // GÖREV 43: Onay bekleyen AI taslağında konum/kategori düzeltmesi
      await recordAiFieldCorrections(db, {
        newsId: id,
        prev: draftSnap.data() as Record<string, unknown> | undefined,
        update: draftUpdate as Record<string, unknown>,
        uid: auth.uid,
      })

      // Öne Çıkan → otomatik yayına al (UI status=published gönderir; featured da yeterli)
      const shouldPublish =
        body.status === 'published' || body.featured === true || body.localFeatured === true

      if (shouldPublish) {
        if (body.featured === true) {
          draftUpdate.featured = true
          draftUpdate.isEditorPick = true
          if (draftUpdate.featuredAt == null) draftUpdate.featuredAt = Date.now()
        }
        if (body.localFeatured === true) {
          const city = String(draftUpdate.citySlug ?? draftSnap.data()?.citySlug ?? '').trim()
          if (!city) {
            return NextResponse.json(
              { error: 'Yerelde öne çıkan için önce il seçin' },
              { status: 400 }
            )
          }
          draftUpdate.localFeatured = true
          if (draftUpdate.localFeaturedAt == null) draftUpdate.localFeaturedAt = Date.now()
        }
        if (Object.keys(draftUpdate).length > 0) {
          await draftRef.update(draftUpdate)
        }
        const result = await newsDraftService.approveDraft(id, { uid: auth.uid })
        // UGC is normalized at approval (stored placement stripped). An explicit
        // Öne Çıkan action in THIS human request is re-applied to the canonical doc.
        if (
          isUgcDraft(draftSnap.data()) &&
          result.newsId &&
          (body.featured === true || body.localFeatured === true)
        ) {
          const pinnedAt = Date.now()
          await db.collection(Collections.NEWS).doc(result.newsId).update({
            ...(body.featured === true
              ? { featured: true, isEditorPick: true, featuredAt: pinnedAt }
              : {}),
            ...(body.localFeatured === true
              ? { localFeatured: true, localFeaturedAt: pinnedAt }
              : {}),
          })
        }
        if (body.featured === true && result.newsId) {
          try {
            await demoteExcessFeaturedPins(db, {
              keepId: result.newsId,
              limit: HOME_FEATURED_LIMIT,
            })
          } catch (trimErr) {
            console.warn('[admin/news PUT] featured trim skipped:', trimErr)
          }
        }
        revalidateNewsPaths(draftSnap.data(), body)
        void notifyIfPublished(draftSnap.data(), body)
        // Draft onaylandığında da anında paylaş (post veya hikaye)
        const draftData = { ...draftSnap.data(), ...draftUpdate }
        if (isCanakkaleArticle(draftData) || isStoryEligible(draftData)) {
          after(() => publishOneSocial(result.newsId))
        }
        // Otomasyon işleri approveDraft içinde kalıcı yazıldı; burada yalnızca hemen başlatılır.
        if (result.newsId) startAfterResponse(() => startAutomationJobsForNews(result.newsId))
        return NextResponse.json({ ok: true, collection: 'newsDrafts', ...result })
      }

      if (body.status === 'archived') {
        draftUpdate.draftStatus = 'rejected'
      }

      await draftRef.update(draftUpdate)
      return NextResponse.json({ ok: true, collection: 'newsDrafts' })
    }

    const postsRef = db.collection(Collections.POSTS).doc(id)
    const postsSnap = await postsRef.get()
    if (postsSnap.exists) {
      // Legacy posts carry no reliable geo/category identity → never for scoped staff.
      if (scoped) return staffScopeForbidden()
      // Homepage Öne Çıkan reads `news` only — mirror pin fields when the CMS
      // hit a posts-only document (legacy / user post ids).
      if (body.featured === true) {
        const newsTwin = db.collection(Collections.NEWS).doc(id)
        const twinSnap = await newsTwin.get()
        if (twinSnap.exists) {
          await newsTwin.update(update)
          try {
            await demoteExcessFeaturedPins(db, {
              keepId: id,
              limit: HOME_FEATURED_LIMIT,
            })
          } catch (trimErr) {
            console.warn('[admin/news PUT] featured trim skipped:', trimErr)
          }
        }
      }
      await postsRef.update(update)
      revalidateNewsPaths(postsSnap.data(), body)
      return NextResponse.json({ ok: true, collection: 'posts' })
    }

    return NextResponse.json({ error: 'Article not found' }, { status: 404 })
  } catch (err) {
    console.error('[admin/news PUT]', err)
    const message = err instanceof Error ? err.message : 'Update failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/** DELETE /api/admin/news/[id] — archive (soft) or permanently delete an article */
export async function DELETE(request: Request, context: RouteContext) {
  const auth = await verifyCmsToken(request, 'news:edit', { scopeAware: true })
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const scoped = isScopeRestricted(auth.scope)

  const { id } = await context.params
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const url = new URL(request.url)
  const permanent = url.searchParams.get('permanent') === 'true'
  // Irreversible hard delete stays with unscoped staff; scoped staff may archive.
  if (scoped && permanent) return staffScopeForbidden()

  try {
    const db = getAdminFirestore()
    const newsRef = db.collection(Collections.NEWS).doc(id)
    const newsSnap = await newsRef.get()

    let categoryId: string | undefined
    let collection = 'news'

    let slug: string | undefined
    if (newsSnap.exists) {
      const deniedNews = denyIfOutsideStaffScope(auth, contentScopeOf(newsSnap.data()))
      if (deniedNews) return deniedNews
      const noPublish = denyIfMissingStaffRights(auth, ['publish'], contentScopeOf(newsSnap.data()))
      if (noPublish) return noPublish
      categoryId = newsSnap.data()?.categoryId as string | undefined
      slug = newsSnap.data()?.slug as string | undefined
      if (permanent) {
        await newsRef.delete()
        try { await db.collection(Collections.POSTS).doc(id).delete() } catch { /* ok */ }
        await onNewsWritten({ newsId: id, data: null, becamePublished: false, wasPublished: newsSnap.data()?.status === 'published', now: Date.now() })
      } else {
        const softDeleteUpdate = {
          status: 'archived',
          isBreaking: false,
          breakingScore: 0,
          publishedAt: null,
          updatedAt: FieldValue.serverTimestamp(),
          moderationNote: 'Admin tarafından kaldırıldı',
        }
        await newsRef.update(softDeleteUpdate)
        try { await db.collection(Collections.POSTS).doc(id).update(softDeleteUpdate) } catch { /* ok */ }
        await onNewsWritten({ newsId: id, data: { ...newsSnap.data(), status: 'archived', publishedAt: null }, becamePublished: false, wasPublished: newsSnap.data()?.status === 'published', now: Date.now() })
      }
    } else {
      const draftRef = db.collection(Collections.NEWS_DRAFTS).doc(id)
      const draftSnap = await draftRef.get()
      if (!draftSnap.exists) return NextResponse.json({ error: 'Article not found' }, { status: 404 })
      const deniedDraft = denyIfOutsideStaffScope(auth, contentScopeOf(draftSnap.data()))
      if (deniedDraft) return deniedDraft
      const noPublishDraft = denyIfMissingStaffRights(auth, ['publish'], contentScopeOf(draftSnap.data()))
      if (noPublishDraft) return noPublishDraft
      categoryId = draftSnap.data()?.categoryId as string | undefined
      collection = 'newsDrafts'
      await draftRef.delete()
    }

    try {
      revalidateHomeFeedCaches()
      revalidatePath('/kategori/son-dakika')
      if (categoryId) revalidatePath(`/kategori/${categoryId}`)
      if (slug) revalidatePath(`/haber/${slug}`)
      revalidatePublishedNews(slug)
    } catch { /* best-effort */ }

    return NextResponse.json({ ok: true, collection, permanent })
  } catch (err) {
    console.error('[admin/news DELETE]', err)
    const message = err instanceof Error ? err.message : 'Delete failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
