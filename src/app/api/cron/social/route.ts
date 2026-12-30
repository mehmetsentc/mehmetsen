/**
 * GET|POST /api/cron/social
 *
 * Cron job — her 5 dakikada bir çalışır.
 * Firestore `news` koleksiyonunda citySlug='canakkale' olan ve henüz
 * sosyal medyaya yayınlanmamış haberleri Facebook ve Instagram'da paylaşır.
 *
 * Pipeline:
 *   1. Firestore'dan yayınlanmamış Çanakkale haberlerini çek
 *   2. Gemini ile sosyal medya içeriği üret (manşet, açıklama, hashtag)
 *   3. Sharp ile görsel üzerine manşet overlay'i uygula
 *   4. Firebase Storage'a yükle → public URL al
 *   5. Facebook ve Instagram'a paylaş
 *   6. Firestore'da socialPublished=true olarak işaretle
 *
 * Auth: Authorization: Bearer CRON_SECRET (sorgu parametresi kabul edilmez)
 */
import { testModeAutomationBlock } from '@/lib/social/testEnvironment'
import { publicShareLink } from '@/lib/siteMode'
import { NextResponse } from 'next/server'
import { safeErrorText, sanitizeFreeText } from '@/lib/social/safeLog'
import { singleCoverPayload } from '@/lib/social/imagePolicy'
import { isVerifiedPublish, legacyAccountId } from '@/lib/social/accounts/legacyLock'
import { handoffCovers, readLegacyHandoffs, type LegacyHandoff } from '@/lib/social/automation/handoff'
import { FieldValue } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { isNewsroomAuthorized } from '@/lib/newsroomAuth'
import { publishToFacebook, publishFacebookStory } from '@/lib/social/facebook'
import { publishToInstagram, publishInstagramStory } from '@/lib/social/instagram'
import { publishToTwitter } from '@/lib/social/twitter'
import { publishToThreads } from '@/lib/social/threads'
import { generateSocialContent } from '@/lib/social/aiSocialEditor'
import { storyHistoryOf } from '@/lib/news/storyLinks'
import { clampAtWordBoundary, clampCompleteSentences, overlayHeadlineFromTitle } from '@/lib/social/feedCaption'
import { isGarbledSocialCopy, repairSocialCopyAgainstSource } from '@/lib/social/socialFactualFidelity'

import {
  isOwnContent,
  isSkippableForSocial,
  isSocialFeedComplete,
  isStoryEligible as isStoryEligibleShared,
} from '@/lib/social/publishOneSocial'
import { getCategoryRulesDoc } from '@/lib/social/categoryRulesStore'
import { getAutoShareSettings } from '@/lib/social/autoShareSettingsStore'
import { buildPublicArticleUrl, isPublicShareArticleUrl } from '@/lib/social/articleUrl'
import { isPlaceholderDraftSlug } from '@/lib/newsSlug'
import { ensurePublicNewsSlug } from '@/services/newsDraftService'
import {
  allowsAutoPost,
  allowsAutoStory,
  resolveCategoryRule,
} from '@/lib/social/categoryRules'
import type {
  SocialCronItemResult,
  SocialCronResult,
  SocialPublishPayload,
  SocialPublishResult,
} from '@/lib/social/types'
import { buildSocialImagePayload, materializeBrandedOgForPublish } from '@/lib/social/carouselImages'
import { buildOgSocialUrl, buildOgStoryUrl } from '@/lib/social/ogCacheVersion'


export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const INTER_ITEM_DELAY_MS = 2000
const BATCH_LIMIT = 10

/** Pipeline'ın yazdığı tüm görsel alanlarından ilk dolu olanı al */
function extractImageUrl(data: Record<string, unknown>): string | undefined {
  const candidates = [
    data.thumbnail,       // pipeline birincil alan
    data.coverImageUrl,   // pipeline ikincil alan
    data.imageUrl,
    data.featuredImage,
    data.image,
  ]
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 10) return c.trim()
  }
  return undefined
}

async function resolveArticleUrl(
  id: string,
  data: Record<string, unknown>,
  title: string
): Promise<string | null> {
  let slug = typeof data.slug === 'string' ? data.slug.trim() : ''
  if (!slug || isPlaceholderDraftSlug(slug)) {
    try {
      const db = getAdminFirestore()
      slug = await ensurePublicNewsSlug(db, id, title, slug)
      data.slug = slug
    } catch (err) {
      console.error(`[cron/social] slug upgrade failed ${id}:`, safeErrorText(err))
      return null
    }
  }
  const url = buildPublicArticleUrl(id, data)
  if (!url || !isPublicShareArticleUrl(url)) return null
  return url
}

// Çanakkale ve tüm ilçelerinin slug listesi
const CANAKKALE_SLUGS = new Set([
  'canakkale',
  'biga', 'can', 'yenice', 'bayramic', 'ezine',
  'ayvacik', 'gokceada', 'bozcaada', 'gelibolu', 'eceabat', 'lapseki',
])

/** Dokümanın Çanakkale veya ilçesi haberi olup olmadığını kontrol et */
function isCanakkale(data: Record<string, unknown>): boolean {
  const citySlug     = String(data.citySlug     ?? '').toLowerCase()
  const districtSlug = String(data.districtSlug ?? data.district ?? '').toLowerCase()
  const city         = String(data.city         ?? '').toLowerCase()
  const category     = String(data.category     ?? '').toLowerCase()
  const categoryId   = String(data.categoryId   ?? '').toLowerCase()
  return (
    CANAKKALE_SLUGS.has(citySlug)  ||
    CANAKKALE_SLUGS.has(districtSlug) ||
    city.includes('çanakkale') ||
    city.includes('canakkale') ||
    city.includes('biga') ||
    city.includes('gelibolu') ||
    city.includes('gökçeada') ||
    category   === 'canakkale' ||
    categoryId === 'canakkale'
  )
}

/** Aynı haberin daha önce paylaşılıp paylaşılmadığını çift kontrol et (duplikat önleme) */
async function isAlreadyPublished(
  db: FirebaseFirestore.Firestore,
  newsId: string,
  title: string
): Promise<boolean> {
  // 1. ID ile doğrudan kontrol (birincil) — Threads-only "tamam" sayılmaz
  const doc = await db.collection(Collections.NEWS).doc(newsId).get()
  if (doc.exists && isSocialFeedComplete(doc.data() as Record<string, unknown>)) return true

  // 2. Aynı başlıkla daha önce FB/IG'ye paylaşılmış mı?
  const snap = await db
    .collection(Collections.NEWS)
    .where('socialPublished', '==', true)
    .where('title', '==', title)
    .limit(5)
    .get()

  return snap.docs.some((d) => isSocialFeedComplete(d.data() as Record<string, unknown>))
}

/**
 * Platforms whose legacy Onyeditivi account was explicitly handed off to
 * account-bound automation. Read once per run (one document). Unreadable →
 * treated as handed off (fail closed); the lock re-checks per publish anyway.
 */
async function handedOffLegacyPlatforms(): Promise<{ post: Set<LegacyPlatform>; story: Set<LegacyPlatform> }> {
  const all: LegacyPlatform[] = ['facebook', 'instagram', 'threads']
  const out = { post: new Set<LegacyPlatform>(), story: new Set<LegacyPlatform>() }
  let handoffs: Record<string, LegacyHandoff>
  try {
    handoffs = await readLegacyHandoffs()
  } catch {
    return { post: new Set(all), story: new Set(all) }
  }
  if (Object.keys(handoffs).length === 0) return out
  for (const p of all) {
    const id = await legacyAccountId(p).catch(() => null)
    if (!id) continue
    if (handoffCovers(handoffs[id], 'post')) out.post.add(p)
    if (handoffCovers(handoffs[id], 'story')) out.story.add(p)
  }
  return out
}
type LegacyPlatform = 'facebook' | 'instagram' | 'threads'

async function runSocialCron(): Promise<SocialCronResult & { error?: string }> {
  // Token: BYO (Firestore/env) → global FACEBOOK_PAGE_ACCESS_TOKEN
  const { resolveFacebookCredentials } = await import('@/lib/social/facebookCredentials')
  const fbCreds = await resolveFacebookCredentials()
  if (!fbCreds.accessToken) {
    const msg =
      'Facebook token eksik — Admin’de BYO app bağlayın veya FACEBOOK_PAGE_ACCESS_TOKEN / ONYEDITIVI_FB_PAGE_ACCESS_TOKEN ayarlayın'
    console.error('[cron/social]', safeErrorText(msg))
    return { processed: 0, succeeded: 0, failed: 0, items: [], error: msg }
  }
  console.log(
    `[cron/social] facebook mode=${fbCreds.mode} source=${fbCreds.source} app_id=${fbCreds.appId ?? 'none'}`,
  )

  const db = getAdminFirestore()
  const [categoryRules, autoShare, handedOff] = await Promise.all([
    getCategoryRulesDoc(),
    getAutoShareSettings(),
    handedOffLegacyPlatforms(),
  ])
  if (handedOff.post.size + handedOff.story.size > 0) {
    console.log(`[cron/social] legacy handoff → post: ${[...handedOff.post].join(',') || '-'} story: ${[...handedOff.story].join(',') || '-'}`)
  }
  console.log(
    `[cron/social] autoShare autoPost=${autoShare.autoPost} autoStory=${autoShare.autoStory} autoOnPublish=${autoShare.autoOnPublish} cities=${autoShare.enabledCitySlugs.join(',')}`
  )

  // Post adayları yalnızca autoPost açıksa toplanır (enabledCitySlugs)
  let prioritized: Array<{ id: string; data: () => FirebaseFirestore.DocumentData }> = []
  if (autoShare.autoPost) {
    const citySlugs =
      autoShare.enabledCitySlugs.length > 0 ? autoShare.enabledCitySlugs : ['canakkale']
    const citySet = new Set(citySlugs)

    const chunks: string[][] = []
    for (let i = 0; i < citySlugs.length; i += 10) {
      chunks.push(citySlugs.slice(i, i + 10))
    }

    const snaps = await Promise.all(
      chunks.map((chunk) =>
        db
          .collection(Collections.NEWS)
          .where('citySlug', 'in', chunk)
          .where('status', '==', 'published')
          .orderBy('createdAt', 'desc')
          .limit(BATCH_LIMIT * 5)
          .get()
          .catch((err) => {
            console.warn('[cron/social] citySlug in-query failed:', safeErrorText(err))
            return null
          })
      )
    )

    let snapLegacy: FirebaseFirestore.QuerySnapshot | null = null
    if (citySet.has('canakkale')) {
      snapLegacy = await db
        .collection(Collections.NEWS)
        .where('city', '==', 'Çanakkale')
        .where('status', '==', 'published')
        .orderBy('createdAt', 'desc')
        .limit(BATCH_LIMIT * 5)
        .get()
        .catch((err) => {
          console.warn('[cron/social] legacy Çanakkale city query failed:', safeErrorText(err))
          return null
        })
    }

    const seen = new Set<string>()
    const merged = [
      ...snaps.flatMap((s) => s?.docs ?? []),
      ...(snapLegacy?.docs ?? []),
    ].filter((doc) => {
      if (seen.has(doc.id)) return false
      seen.add(doc.id)
      return true
    })

    const candidates = merged.filter((doc) => {
      const d = doc.data() as Record<string, unknown>
      if (isSocialFeedComplete(d) || d.hasVideo || d.isVideo) return false
      // FB+IG devredildiyse eski yol bir haberi yalnızca bir kez işler (X / Threads için).
      if (handedOff.post.has('facebook') && handedOff.post.has('instagram') && d.socialPublished === true) return false
      const slug = String(d.citySlug ?? '').toLowerCase()
      const inEnabled = citySet.has(slug) || (citySet.has('canakkale') && isCanakkale(d))
      if (!inEnabled) return false
      if (!isOwnContent(d)) return false
      if (isSkippableForSocial(d)) return false
      const catId = typeof d.categoryId === 'string' ? d.categoryId : undefined
      if (!allowsAutoPost(resolveCategoryRule(categoryRules, catId))) return false
      return true
    })

    const withImage = candidates.filter(
      (doc) => !!extractImageUrl(doc.data() as Record<string, unknown>)
    )
    prioritized = withImage
    console.log(
      `[cron/social] cities=${citySlugs.join(',')} candidates=${candidates.length} withImage=${withImage.length}`
    )
  } else {
    console.log('[cron/social] autoPost kapalı — post batch atlandı')
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BÖLÜM 1 — HİKAYELER ÖNCE (güncel + öne çıkan)
  // Post döngüsü zamanı yemesin diye hikayeler önce yayınlanır.
  // publishedAt NUMBER ile filtrele — createdAt Timestamp karşılaştırması 0 sonuç
  // döndürüyordu (tüm news.createdAt number; Timestamp query sessizce boş geliyordu).
  // ═══════════════════════════════════════════════════════════════════════════

  const STORY_BATCH_LIMIT = 5
  const STORY_WINDOW_MS   = 10 * 60 * 60 * 1000  // son 10 saat
  const recentPublishedAt = Date.now() - STORY_WINDOW_MS

  let storySucceeded = 0
  let storyFailed    = 0
  let storyProcessed = 0
  const storyItemLogs: Array<{ newsId: string; title: string; ok: boolean; error?: string }> = []

  if (!autoShare.autoStory) {
    console.log('[cron/social] autoStory kapalı — hikâye batch atlandı')
  } else if (handedOff.story.has('instagram') && handedOff.story.has('facebook')) {
    console.log('[cron/social] FB+IG hesap bazlı otomasyona devredildi — eski hikâye batch atlandı')
  } else try {
    // publishedAt number — draft onayında createdAt eski kalabiliyor
    const storySnap = await db
      .collection(Collections.NEWS)
      .where('status', '==', 'published')
      .where('publishedAt', '>=', recentPublishedAt)
      .orderBy('publishedAt', 'desc')
      .limit(80)
      .get()

    const storyCandidates = storySnap.docs
      .filter(doc => {
        const d = doc.data() as Record<string, unknown>
        if (d.storyPublished === true) return false
        if (!isOwnContent(d)) return false
        if (!extractImageUrl(d)) return false
        const catId = typeof d.categoryId === 'string' ? d.categoryId : undefined
        const rule = resolveCategoryRule(categoryRules, catId)
        // Mevcut gundem/featured + kategori autoStory opt-in / veto
        return allowsAutoStory(rule, isStoryEligibleShared(d))
      })
      .slice(0, STORY_BATCH_LIMIT)

    console.log(
      `[cron/social] Story candidates: ${storyCandidates.length}` +
        ` (window publishedAt>=${new Date(recentPublishedAt).toISOString()}, scanned=${storySnap.size})`
    )

    for (const doc of storyCandidates) {
      storyProcessed++
      const data    = doc.data() as Record<string, unknown>
      const id      = doc.id
      const title   = typeof data.title === 'string' ? data.title : ''
      const spot    = typeof data.spot === 'string' ? data.spot :
                      typeof data.summary === 'string' ? data.summary : ''
      const articleUrl = await resolveArticleUrl(id, data, title)

      if (!articleUrl) {
        console.warn(`[cron/social] Story articleUrl boş / taslak — atlandı: ${id}`)
        storyFailed++
        storyItemLogs.push({ newsId: id, title, ok: false, error: 'articleUrl missing or draft slug' })
        continue
      }

      // AI içerik — headline + storySummary Firestore'a yazılsın (OG route okur)
      let headline = overlayHeadlineFromTitle(title)
      let storySummary = spot
        ? clampCompleteSentences(
            /[.!?…]["'»”’)\]]*$/.test(spot.trim()) ? spot.trim() : `${spot.trim()}.`,
            200,
            232,
          )
        : `${clampAtWordBoundary(title, 120)}.`
      try {
        const ai = await generateSocialContent(
          title,
          spot,
          typeof data.cityName === 'string' ? data.cityName : 'Türkiye',
          storyHistoryOf(data),
        )
        if (ai) {
          headline = ai.headline || headline
          if (ai.storySummary) storySummary = ai.storySummary
        }
      } catch { /* fallback */ }

      // Overlay özeti: DeepSeek / spot. Meta Llama görsele yazılmaz.

      // Overlay: haber başlığı. AI manşet görsele yazılmaz.
      headline = overlayHeadlineFromTitle(title)
      storySummary = repairSocialCopyAgainstSource(storySummary, title, spot)
      if (isGarbledSocialCopy(storySummary)) {
        storySummary = spot
          ? clampCompleteSentences(
              /[.!?…]["'»”’)\]]*$/.test(spot.trim()) ? spot.trim() : `${spot.trim()}.`,
              200,
              232,
            )
          : `${clampAtWordBoundary(title, 120)}.`
      }

      // OG route sosyal alanları okusun diye önce kaydet
      try {
        await db.collection(Collections.NEWS).doc(id).update({
          socialHeadline: headline,
          socialStorySummary: storySummary,
        })
      } catch (err) {
        console.warn(`[cron/social] story AI fields update failed ${id}:`, safeErrorText(err))
      }

      const catId = typeof data.categoryId === 'string' ? data.categoryId : String(data.category || 'gundem')
      const isBreakingNews = data.isBreaking === true || catId === 'son-dakika'

      const storyOgUrl: string = buildOgStoryUrl(id, {
        title,
        socialHeadline: headline,
        socialStorySummary: storySummary,
        imageUrl: extractImageUrl(data),
        categoryId: catId,
        isBreaking: isBreakingNews,
        updatedAt: typeof data.updatedAt === 'number' || typeof data.updatedAt === 'string'
          ? data.updatedAt
          : undefined,
      })
      const coverForStory = extractImageUrl(data) || ''
      const storyImageUrl = await materializeBrandedOgForPublish(
        storyOgUrl,
        id,
        coverForStory,
        'story',
        {
          title: headline || title,
          summary: storySummary,
          categoryId: catId,
          isBreaking: isBreakingNews,
        },
      )
      const storyPayload: SocialPublishPayload = {
        newsId:      id,
        title:       headline,
        description: undefined,
        imageUrl:    storyImageUrl,
        articleUrl: publicShareLink(articleUrl),
      }

      let igStoryResult: SocialPublishResult = { success: false, error: handedOff.story.has('instagram') ? 'handed off' : 'not attempted' }
      if (!handedOff.story.has('instagram')) try {
        igStoryResult = await publishInstagramStory(storyPayload, undefined, { trigger: 'cron' })
        console.log(`[cron/social] IG Story → ${id}: ${igStoryResult.success ? '✓' : safeErrorText(igStoryResult.error ?? '')}`)
      } catch (err) {
        igStoryResult = { success: false, error: safeErrorText(err) }
      }

      await new Promise(r => setTimeout(r, INTER_ITEM_DELAY_MS))

      let fbStoryResult: SocialPublishResult = { success: false, error: handedOff.story.has('facebook') ? 'handed off' : 'not attempted' }
      if (!handedOff.story.has('facebook')) try {
        fbStoryResult = await publishFacebookStory(storyPayload, undefined, { trigger: 'cron' })
        console.log(`[cron/social] FB Story → ${id}: ${fbStoryResult.success ? '✓' : safeErrorText(fbStoryResult.error ?? '')}`)
      } catch (err) {
        fbStoryResult = { success: false, error: safeErrorText(err) }
      }

      if (igStoryResult.success || fbStoryResult.success) {
        try {
          const storyUpdate: Record<string, unknown> = {
            storyPublished:   true,
            storyPublishedAt: FieldValue.serverTimestamp(),
          }
          if (igStoryResult.platformId) storyUpdate.instagramStoryId = igStoryResult.platformId
          if (fbStoryResult.platformId) storyUpdate.facebookStoryId  = fbStoryResult.platformId
          await db.collection(Collections.NEWS).doc(id).update(storyUpdate)
          storySucceeded++
          storyItemLogs.push({ newsId: id, title, ok: true })
        } catch (err) {
          console.error(`[cron/social] Story Firestore update failed for ${id}:`, safeErrorText(err))
          storyFailed++
          storyItemLogs.push({ newsId: id, title, ok: false, error: 'firestore update failed' })
        }
      } else {
        storyFailed++
        storyItemLogs.push({
          newsId: id,
          title,
          ok: false,
          error: `IG: ${igStoryResult.error} | FB: ${fbStoryResult.error}`,
        })
      }

      await new Promise(r => setTimeout(r, INTER_ITEM_DELAY_MS))
    }
  } catch (err) {
    console.error('[cron/social] Story loop error:', safeErrorText(err))
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BÖLÜM 2 — POSTLAR (Çanakkale)
  // ═══════════════════════════════════════════════════════════════════════════

  const finalDocs = prioritized.slice(0, BATCH_LIMIT)
  const results: SocialCronItemResult[] = []
  let succeeded = 0
  let failed = 0

  for (const doc of finalDocs) {
    const data  = doc.data() as Record<string, unknown>
    const id    = doc.id
    const title = typeof data.title === 'string' ? data.title : ''

    // ── Duplikat önleme: çift kontrol ────────────────────────────────────
    const alreadyDone = await isAlreadyPublished(db, id, title)
    if (alreadyDone) {
      console.log(`[cron/social] Duplikat atlandı — ${id}: "${title}"`)
      continue
    }

    // Platform ID varsa yeniden paylaşma (Threads-only partial recovery)
    const hadFb = typeof data.facebookPostId === 'string' && !!data.facebookPostId.trim()
    const hadIg = typeof data.instagramMediaId === 'string' && !!data.instagramMediaId.trim()
    // Devredilen platform eski yoldan hiç çağrılmaz.
    const skipFb = hadFb || handedOff.post.has('facebook')
    const skipIg = hadIg || handedOff.post.has('instagram')
    const skipTw = typeof data.twitterTweetId === 'string' && !!data.twitterTweetId.trim()
    const skipTh = (typeof data.threadsPostId === 'string' && !!data.threadsPostId.trim()) || handedOff.post.has('threads')

    // Spot / özet metin (AI için kısa bağlam)
    const spot: string =
      typeof data.spot        === 'string' ? data.spot        :
      typeof data.summary     === 'string' ? data.summary     :
      typeof data.description === 'string' ? data.description : ''

    // Tam haber metni — HTML strip + 2000 karakter (Instagram limiti ~2200)
    const rawContent: string =
      typeof data.content === 'string' ? data.content :
      typeof data.body    === 'string' ? data.body    : ''

    /** HTML tag ve fazla boşlukları temizle */
    function stripHtml(html: string): string {
      return html
        .replace(/<[^>]+>/g, ' ')          // tag'ları boşlukla değiştir
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/\s{2,}/g, ' ')           // çoklu boşlukları tek'e
        .trim()
    }

    const fullText  = rawContent ? stripHtml(rawContent) : spot
    const bodyText  = fullText.slice(0, 2000)   // Instagram güvenli limit

    const originalImageUrl = extractImageUrl(data)
    const articleUrl       = await resolveArticleUrl(id, data, title)
    if (!articleUrl) {
      console.warn(`[cron/social] public article URL yok / taslak — post atlandı: ${id}`)
      failed++
      results.push({
        newsId: id,
        title,
        facebook: { success: false, error: 'articleUrl missing or draft slug' },
        instagram: { success: false, error: 'articleUrl missing or draft slug' },
        twitter: { success: false, error: 'skipped' },
        threads: { success: false, error: 'skipped' },
        markedDone: false,
      })
      continue
    }
    const cityName         = typeof data.cityName === 'string' ? data.cityName : 'Çanakkale'

    // ── AI İçerik Üretimi — tam metin gönder, 3 paragraflı açıklama al ──
    // AI'a spot değil tam haber içeriğini (bodyText) veriyoruz; bu sayede
    // daha zengin, bilgilendirici ve paragraflı bir açıklama üretiyor.
    const aiContext = bodyText.length > 100 ? bodyText : spot
    let socialContent = await generateSocialContent(title, aiContext, cityName, storyHistoryOf(data))
    if (!socialContent) {
      // Fallback: AI başarısız olursa spot'tan manuel bir caption oluştur
      const fallbackCaption = spot
        ? `📰 ${spot.trim()}`
        : `📰 ${title.trim()}`
      socialContent = {
        headline: overlayHeadlineFromTitle(title),
        storySummary: spot
          ? clampCompleteSentences(
              /[.!?]$/.test(spot.trim()) ? spot.trim() : `${spot.trim()}.`,
              170
            )
          : `${clampAtWordBoundary(title, 120)}.`,
        caption:  fallbackCaption,
        hashtags: ['#NaHaber', '#Çanakkale', '#SonDakika', '#Haber', '#Türkiye'],
        altText:  title,
      }
    }

    // Overlay: haber başlığı. Caption salatası → başlık + spot.
    socialContent.headline = overlayHeadlineFromTitle(title)
    socialContent.caption = repairSocialCopyAgainstSource(
      socialContent.caption,
      title,
      bodyText || spot,
    )
    if (isGarbledSocialCopy(socialContent.caption)) {
      socialContent.caption = spot ? `📰 ${title}\n\n${spot.trim()}` : `📰 ${title}`
    }
    if (socialContent.storySummary) {
      socialContent.storySummary = repairSocialCopyAgainstSource(
        socialContent.storySummary,
        title,
        bodyText || spot,
      )
      if (isGarbledSocialCopy(socialContent.storySummary)) {
        socialContent.storySummary = spot
          ? clampCompleteSentences(
              /[.!?]$/.test(spot.trim()) ? spot.trim() : `${spot.trim()}.`,
              170,
            )
          : `${clampAtWordBoundary(title, 120)}.`
      }
    }

    // OG route Firestore socialHeadline okusun — paylaşmadan önce kaydet
    try {
      await db.collection(Collections.NEWS).doc(id).update({
        socialHeadline: socialContent.headline,
        socialStorySummary: socialContent.storySummary || null,
        socialCaption: socialContent.caption,
        socialHashtags: socialContent.hashtags,
      })
    } catch (err) {
      console.warn(`[cron/social] social fields pre-save failed ${id}:`, safeErrorText(err))
    }

    const catId = typeof data.categoryId === 'string' ? data.categoryId : String(data.category || 'gundem')
    const isBreakingNews = data.isBreaking === true || catId === 'son-dakika'

    // Stable content hash — CDN cache hit unless headline/image changes
    const socialImageUrl: string = buildOgSocialUrl(id, {
      title,
      socialHeadline: socialContent.headline,
      socialStorySummary: socialContent.storySummary,
      imageUrl: originalImageUrl,
      categoryId: catId,
      isBreaking: isBreakingNews,
      updatedAt: typeof data.updatedAt === 'number' || typeof data.updatedAt === 'string'
        ? data.updatedAt
        : undefined,
    })
    console.log(`[cron/social] OG görsel → ${sanitizeFreeText(socialImageUrl, 120)}`)

    const imagePayload = await buildSocialImagePayload(id, socialImageUrl, data, {
      fallbackImageUrl: originalImageUrl,
      context: {
        title: socialContent.headline || title,
        summary: socialContent.storySummary,
        categoryId: catId,
        isBreaking: isBreakingNews,
      },
    })
    if (!imagePayload.imageUrl) {
      console.error(`[cron/social] no publishable image — skip post ${id}`)
      failed++
      results.push({
        newsId: id,
        title,
        facebook: { success: false, error: 'no image' },
        instagram: { success: false, error: 'no image' },
        twitter: { success: false, error: 'skipped' },
        threads: { success: false, error: 'skipped' },
        markedDone: false,
      })
      continue
    }
    if (imagePayload.imageUrl.includes('-raw-')) {
      console.error(
        `[cron/social] WARNING raw cover without manşet overlay — ${id} url=${sanitizeFreeText(imagePayload.imageUrl, 120)}`,
      )
    }

    // Post: TAM manşet + AI özet; URL/hashtag publisher (buildFeedCaption) ekler
    const payload: SocialPublishPayload = {
      newsId:      id,
      title,
      description: socialContent.caption,
      imageUrl:    imagePayload.imageUrl,
      ...(imagePayload.imageUrls ? { imageUrls: imagePayload.imageUrls } : {}),
      articleUrl: publicShareLink(articleUrl),
      hashtags:    socialContent.hashtags,
      cityName,
      citySlug: typeof data.citySlug === 'string' ? data.citySlug : undefined,
    }
    console.log(
      `[cron/social] POST ${imagePayload.mode} — ${id}` +
        (imagePayload.imageUrls ? ` (${imagePayload.imageUrls.length} slides)` : '')
    )

    // ── Facebook ──────────────────────────────────────────────────────────
    let fbResult: SocialPublishResult = {
      success: false,
      error: hadFb ? 'already published' : skipFb ? 'handed off' : 'not attempted',
    }
    if (!skipFb) {
      try {
        fbResult = await publishToFacebook(singleCoverPayload(payload, 'facebook'), undefined, { trigger: 'cron' })
      } catch (err) {
        fbResult = { success: false, error: safeErrorText(err) }
      }
      await new Promise(r => setTimeout(r, INTER_ITEM_DELAY_MS))
    }

    // ── Instagram ─────────────────────────────────────────────────────────
    let igResult: SocialPublishResult = {
      success: false,
      error: hadIg ? 'already published' : skipIg ? 'handed off' : 'not attempted',
    }
    if (!skipIg) {
      try {
        igResult = await publishToInstagram(payload, undefined, { trigger: 'cron' })
      } catch (err) {
        igResult = { success: false, error: safeErrorText(err) }
      }
      await new Promise(r => setTimeout(r, INTER_ITEM_DELAY_MS))
    }

    // ── X (Twitter) ───────────────────────────────────────────────────────
    let twResult: SocialPublishResult = {
      success: false,
      error: skipTw ? 'already published' : 'not attempted',
    }
    if (!skipTw) {
      try {
        twResult = await publishToTwitter(payload)
      } catch (err) {
        twResult = { success: false, error: safeErrorText(err) }
      }
      await new Promise(r => setTimeout(r, INTER_ITEM_DELAY_MS))
    }

    // ── Threads ───────────────────────────────────────────────────────────
    let thResult: SocialPublishResult = {
      success: false,
      error: skipTh ? 'already published' : 'not attempted',
    }
    if (!skipTh) {
      try {
        thResult = await publishToThreads(singleCoverPayload(payload, 'threads'), undefined, { trigger: 'cron' })
        console.log(`[cron/social] Threads → ${id}: ${thResult.success ? '✓' : safeErrorText(thResult.error ?? '')}`)
      } catch (err) {
        thResult = { success: false, error: safeErrorText(err) }
      }
    }

    // ── Firestore güncelle ────────────────────────────────────────────────
    // Ledger "zaten yayımlandı" + doğrulanmış dış kimlik → yeniden yayın yok,
    // yalnızca eksik legacy alanı uzlaştırılır. Kimliksiz sonuç başarı sayılmaz.
    const fbDone = isVerifiedPublish(fbResult)
    const igDone = isVerifiedPublish(igResult)
    const thDone = isVerifiedPublish(thResult)
    const hasFb = hadFb || fbDone
    const hasIg = hadIg || igDone
    // FB ve IG ikisi de devredildiyse eski yolun bu haberle Meta akışı işi bitmiştir (tekrar denenmez).
    const primaryOk = hasFb || hasIg || (handedOff.post.has('facebook') && handedOff.post.has('instagram'))
    const anyNewOk = fbDone || igDone || twResult.success || thDone

    if (anyNewOk || primaryOk) {
      try {
        const update: Record<string, unknown> = {
          socialImageUrl:    imagePayload.imageUrl || socialImageUrl || null,
          socialHeadline:      socialContent.headline,
          socialStorySummary:  socialContent.storySummary,
          socialHashtags:    socialContent.hashtags,
        }
        if (fbDone && fbResult.platformId) update.facebookPostId   = fbResult.platformId
        if (igDone && igResult.platformId) update.instagramMediaId = igResult.platformId
        if (twResult.success && twResult.platformId) update.twitterTweetId = twResult.platformId
        if (thDone && thResult.platformId) update.threadsPostId    = thResult.platformId

        if (primaryOk) {
          update.socialPublished = true
          update.socialPublishedAt = FieldValue.serverTimestamp()
          succeeded++
        } else {
          console.warn(
            `[cron/social] POST partial (TH/X only) — ${id}; socialPublished bırakılmadı (IG/FB retry)`,
          )
          failed++
        }
        await db.collection(Collections.NEWS).doc(id).update(update)
      } catch (err) {
        console.error(`[cron/social] Firestore update failed for ${id}:`, safeErrorText(err))
        failed++
      }
    } else {
      failed++
      console.warn(`[cron/social] Tüm platformlar başarısız — ${id}`)
      console.warn(`  FB: ${safeErrorText(fbResult.error ?? '')}`)
      console.warn(`  IG: ${safeErrorText(igResult.error ?? '')}`)
      console.warn(`  X:  ${safeErrorText(twResult.error ?? '')}`)
      console.warn(`  TH: ${safeErrorText(thResult.error ?? '')}`)
    }

    const markedDone = primaryOk
    results.push({ newsId: id, title, facebook: fbResult, instagram: igResult, twitter: twResult, threads: thResult, markedDone })
    await new Promise(r => setTimeout(r, INTER_ITEM_DELAY_MS))
  }

  return {
    processed: finalDocs.length, succeeded, failed, items: results,
    stories: {
      processed: storyProcessed,
      succeeded: storySucceeded,
      failed: storyFailed,
      items: storyItemLogs,
    },
  }
}

async function handleRequest(request: Request) {
  const testBlock = testModeAutomationBlock()
  if (testBlock) return testBlock
  if (!(await isNewsroomAuthorized(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const result = await runSocialCron()
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    const message = err instanceof Error ? safeErrorText(err) : 'Social cron failed'
    console.error('[cron/social] fatal error:', safeErrorText(err))
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export const GET  = handleRequest
export const POST = handleRequest
