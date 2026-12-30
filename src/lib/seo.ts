import type { Metadata } from 'next'
import { isPublicSiteClosed } from '@/lib/siteMode'
import { failsAiQualityGate, gateWordCount } from '@/lib/seo/aiQualityGate'
import type { Post } from '@/types/post'
import type { NewsItem } from '@/types/newsItem'
import {
  articleDateModified,
  getPrimaryVideo,
  getPostCoverAlt,
  getArticleBylineName,
} from '@/lib/postUtils'
import { publicAuthorUrl, resolvePublicAuthorIdentity } from '@/lib/seo/publicAuthorIdentity'
import { getCategoryLabel } from '@/lib/newsMapper'
import { DEFAULT_CATEGORIES, getParentCategory } from '@/constants/config'
import { ROUTES } from '@/constants/routes'
import { newsItemDetailHref } from '@/lib/newsItemUtils'
import { articleBlocksToPlainText } from '@/lib/articleBlocks'
import { isPlaceholderDraftSlug } from '@/lib/newsSlug'

const LOCALHOST_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i

/** Canonical production origin — apex nahaber.com redirects here via Vercel DNS. */
export const CANONICAL_PRODUCTION_URL = 'https://www.nahaber.com'

function isDisposableDeployUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return host.endsWith('.vercel.app') || host === 'localhost' || host === '127.0.0.1'
  } catch {
    return true
  }
}

export function isLocalhostOrigin(url: string): boolean {
  try {
    return LOCALHOST_ORIGIN.test(new URL(url).origin)
  } catch {
    return false
  }
}

/** Public base URL for share links, sitemaps, and OG tags. */
export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()?.replace(/\/$/, '')

  if (process.env.VERCEL_ENV === 'production') {
    if (!configured || isDisposableDeployUrl(configured)) {
      return CANONICAL_PRODUCTION_URL
    }
    return configured
  }

  if (configured && !isDisposableDeployUrl(configured)) {
    return configured
  }

  if (typeof window !== 'undefined') {
    return window.location.origin.replace(/\/$/, '')
  }

  return 'http://localhost:3000'
}

/** Notify search engines that sitemaps were updated (best-effort). */
export async function pingSitemaps(siteUrl: string = getSiteUrl()): Promise<void> {
  if (isPublicSiteClosed()) return
  const targets = [
    `${siteUrl}/sitemap.xml`,
    `${siteUrl}/news-sitemap.xml`,
    `${siteUrl}/images-sitemap.xml`,
  ]
  await Promise.allSettled(
    targets.map(async (sitemap) => {
      const encoded = encodeURIComponent(sitemap)
      await Promise.allSettled([
        fetch(`https://www.bing.com/ping?sitemap=${encoded}`, {
          signal: AbortSignal.timeout(10_000),
        }),
        fetch(`https://webmaster.yandex.com/ping?sitemap=${encoded}`, {
          signal: AbortSignal.timeout(10_000),
        }),
      ])
    })
  )
}

export function buildPostSharePath(post: Pick<Post, 'id'> & { slug?: string }): string {
  const slug = post.slug?.trim()
  if (slug && slug !== post.id && !isPlaceholderDraftSlug(slug)) {
    return ROUTES.NEWS_DETAIL(slug)
  }
  return ROUTES.POST_DETAIL(post.id)
}

export function buildPostShareUrl(
  postOrId: string | (Pick<Post, 'id'> & { slug?: string }),
  origin?: string
): string {
  const base = (origin ?? getSiteUrl()).replace(/\/$/, '')
  if (typeof postOrId === 'string') {
    return `${base}${ROUTES.POST_DETAIL(postOrId)}`
  }
  return `${base}${buildPostSharePath(postOrId)}`
}

export function buildShareText(title: string, excerpt?: string): string {
  const trimmedTitle = title.trim()
  const trimmedExcerpt = excerpt?.trim()
  if (!trimmedExcerpt || trimmedExcerpt === trimmedTitle) return trimmedTitle
  return `${trimmedTitle}\n\n${trimmedExcerpt}`
}

/**
 * Consumer Facebook share. Always use sharer.php?u= — dialog/share needs a
 * configured app_id + allowed domain, otherwise Facebook opens but the article
 * never lands in the composer. Do not append quote/text: long quotes disable
 * "İleri" on current Facebook builds.
 */
export function buildFacebookShareUrl(shareUrl: string, _shareText?: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`
}

/** Build a dynamic OG image URL for category/collection pages via /api/og. */
export function buildCategoryOgUrl(title: string, category?: string): string {
  const siteUrl = getSiteUrl()
  const params = new URLSearchParams({ title: title.slice(0, 100) })
  if (category) params.set('category', category)
  return `${siteUrl}/api/og?${params.toString()}`
}

function toAbsoluteShareImage(image: string): string {
  if (image.startsWith('http://') || image.startsWith('https://')) return image
  return `${getSiteUrl()}${image.startsWith('/') ? image : `/${image}`}`
}

export function getPostShareImage(post: Post): string | undefined {
  const video = getPrimaryVideo(post)
  const image =
    post.coverImageUrl?.trim() ||
    video?.thumbnailUrl?.trim() ||
    post.mediaItems?.find((item) => item.type === 'image')?.url?.trim() ||
    null

  if (!image) return undefined
  return toAbsoluteShareImage(image)
}

function estimateWordCount(post: Post): number {
  const blockText = post.bodyBlocks?.length ? articleBlocksToPlainText(post.bodyBlocks) : ''
  const text = [post.title, post.summary, blockText || post.content].filter(Boolean).join(' ')
  return text.trim().split(/\s+/).filter(Boolean).length
}

/** schema.org NewsArticle JSON-LD for news detail pages. */
export function buildNewsArticleJsonLd(post: Post): Record<string, unknown> {
  const siteName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || 'NaHaber'
  const siteUrl = getSiteUrl()
  const url = buildPostShareUrl(post)
  const image = getPostShareImage(post)
  const coverAlt = getPostCoverAlt(post)
  const datePublished = post.publishedAt || post.createdAt
  const dateModified = articleDateModified(post)
  const description =
    post.summary?.trim() ||
    post.content?.trim().slice(0, 300) ||
    `${post.title} — ${siteName}`
  const articleSection = getCategoryLabel(post.categoryId)

  // Derive a plain-text articleBody (strip HTML tags, cap at 5000 chars)
  const rawContent =
    (post.bodyBlocks?.length ? articleBlocksToPlainText(post.bodyBlocks) : '') ||
    post.content?.trim() ||
    ''
  const articleBody = rawContent.replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 5000)

  const identity = resolvePublicAuthorIdentity(post)
  // AI personas are not people: structured data names the newsroom as author.
  const author = identity.aiDisclosure
    ? { '@type': 'Organization', name: siteName, url: siteUrl }
    : {
        '@type': identity.type,
        name: identity.name,
        url: publicAuthorUrl(identity, siteUrl),
      }

  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: post.title.trim() || siteName,
    description,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished,
    dateModified,
    inLanguage: 'tr-TR',
    isAccessibleForFree: true,
    wordCount: estimateWordCount(post),
    articleSection,
    ...(articleBody ? { articleBody } : {}),
    author,
    publisher: {
      '@type': 'NewsMediaOrganization',
      name: siteName,
      url: siteUrl,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/brand/nahaber-logo.png`,
        width: 512,
        height: 512,
      },
    },
    ...(image
      ? {
          image: {
            '@type': 'ImageObject',
            url: image,
            width: 1200,
            height: 630,
            ...(coverAlt ? { caption: coverAlt } : {}),
          },
        }
      : {}),
    ...(post.tags?.length ? { keywords: post.tags.join(', ') } : {}),
    ...(post.city ? { contentLocation: { '@type': 'Place', name: post.city } } : {}),
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['#news-article-static h1', '#news-article-static .news-lead'],
    },
  }
}

/** schema.org VideoObject JSON-LD for video-enabled news detail pages. */
export function buildVideoObjectJsonLd(post: Post): Record<string, unknown> | null {
  const video = getPrimaryVideo(post)
  if (!video?.url) return null

  const siteName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || 'NaHaber'
  const siteUrl = getSiteUrl()
  const url = buildPostShareUrl(post)
  const thumbnailUrl = (video.thumbnailUrl?.trim() || getPostShareImage(post) || '').trim()
  const datePublished = post.publishedAt || post.createdAt
  const dateModified = articleDateModified(post)
  const description =
    post.summary?.trim() ||
    post.seoDescription?.trim() ||
    post.content?.trim().slice(0, 280) ||
    post.title
  // ARTICLE-VIDEO-1: no `duration` — it used the article's reading time (a 14 s clip
  // was declared PT4M). The property is optional; a wrong value is worse than none.

  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: post.title,
    description,
    ...(thumbnailUrl ? { thumbnailUrl: [thumbnailUrl] } : {}),
    uploadDate: datePublished,
    dateModified,
    contentUrl: video.url,
    embedUrl: `${siteUrl}${ROUTES.REELS_VIDEO(post.id)}`,
    mainEntityOfPage: url,
    publisher: {
      '@type': 'NewsMediaOrganization',
      name: siteName,
      url: siteUrl,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/brand/nahaber-logo.png`,
        width: 512,
        height: 512,
      },
    },
  }
}

/** schema.org CollectionPage + ItemList for homepage feed SEO. */
export function buildFeedPageJsonLd(
  headlines: NewsItem[],
  siteUrl: string = getSiteUrl()
): Record<string, unknown> {
  const siteName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || 'NaHaber'
  const feedUrl = `${siteUrl}${ROUTES.FEED}`

  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${siteName} — Türkiye Gündem ve Son Dakika Haberleri`,
    description:
      'Gündem, 3. sayfa, spor, dünya, siyaset, ekonomi, turizm, gezi, teknoloji, bilim, otomotiv, kültür ve magazin haberleri.',
    url: feedUrl,
    inLanguage: 'tr-TR',
    isPartOf: {
      '@type': 'WebSite',
      name: siteName,
      url: siteUrl,
    },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: headlines.slice(0, 12).map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${siteUrl}${newsItemDetailHref(item)}`,
        name: item.title,
      })),
    },
  }
}

/** schema.org BreadcrumbList JSON-LD for news detail pages. */
export function buildNewsBreadcrumbJsonLd(post: Post): Record<string, unknown> {
  const siteName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || 'NaHaber'
  const base = getSiteUrl()
  const articleUrl = buildPostShareUrl(post)
  const items: Array<{ '@type': 'ListItem'; position: number; name: string; item?: string }> = [
    { '@type': 'ListItem', position: 1, name: siteName, item: base },
    { '@type': 'ListItem', position: 2, name: 'Haberler', item: `${base}${ROUTES.FEED}` },
  ]

  if (post.categoryId) {
    const catDef = DEFAULT_CATEGORIES.find((c) => c.id === post.categoryId)
    const catSlug = catDef?.slug ?? post.categoryId

    const parentCat = catDef?.parentId ? getParentCategory(post.categoryId) : null
    if (parentCat) {
      items.push({
        '@type': 'ListItem',
        position: 3,
        name: getCategoryLabel(parentCat.id),
        item: `${base}${ROUTES.CATEGORY(parentCat.slug ?? parentCat.id)}`,
      })
      items.push({
        '@type': 'ListItem',
        position: 4,
        name: getCategoryLabel(post.categoryId),
        item: `${base}${ROUTES.CATEGORY(catSlug)}`,
      })
    } else {
      items.push({
        '@type': 'ListItem',
        position: 3,
        name: getCategoryLabel(post.categoryId),
        item: `${base}${ROUTES.CATEGORY(catSlug)}`,
      })
    }
  }

  items.push({
    '@type': 'ListItem',
    position: items.length + 1,
    name: post.title.trim() || 'Haber',
    item: articleUrl,
  })

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  }
}

/**
 * Legacy hard-noindex signals applied by `buildPostMetadata` on top of the
 * public-read robots policy. Exported so sitemaps apply the exact same rule
 * instead of keeping a second copy.
 */
export function hasForcedNoindexSignals(
  post: Pick<Post, 'visibility'> & { seoNoindex?: boolean | null; publisherType?: string | null }
): boolean {
  return (
    post.seoNoindex === true ||
    post.publisherType === 'INTERNAL_TEST' ||
    post.visibility === 'private'
  )
}

export function buildPostMetadata(
  post: Post,
  opts?: {
    /** P18.3 — when set, overrides default index/follow robots. */
    robotsOverride?: { index: boolean; follow: boolean }
    /**
     * P18.3 — LEGACY_QUARANTINED keeps self-canonical with noindex.
     * Only omit when explicitly required (NOT_PUBLIC should not reach here).
     */
    omitCanonical?: boolean
  }
): Metadata {
  const url = buildPostShareUrl(post)
  const siteUrl = getSiteUrl()
  const siteName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || 'NaHaber'
  // Prefer AI-generated SEO fields when available
  const title = (post.seoTitle?.trim() || post.title.trim() || siteName).slice(0, 70)
  const description = (
    post.seoDescription?.trim() ||
    post.summary?.trim() ||
    post.content?.trim().slice(0, 200) ||
    `${title} — ${siteName}'de oku.`
  ).slice(0, 165)
  const coverImage = getPostShareImage(post)
  const coverAlt = getPostCoverAlt(post)
  const section = getCategoryLabel(post.categoryId)

  // Build dynamic OG image URL — use cover if available, fallback to generated card
  const ogParams = new URLSearchParams({ title: title.slice(0, 100) })
  if (section) ogParams.set('category', section)
  if (coverImage) ogParams.set('image', coverImage)
  const generatedOgUrl = `${siteUrl}/api/og?${ogParams.toString()}`
  // Prefer real cover image for OG (richer), generated card as guaranteed fallback
  const image = coverImage || generatedOgUrl

  const datePublished = post.publishedAt || post.createdAt
  const dateModified = articleDateModified(post)

  const seoKeywords: string[] | undefined = (post as Post & { seoKeywords?: string[] }).seoKeywords
  const keywords = [
    ...(seoKeywords?.length ? seoKeywords : []),
    ...(post.tags?.length ? post.tags : []),
  ].filter(Boolean)

  const legacyForceNoindex = hasForcedNoindexSignals(post)
  // SEO-11: weak AI rewrites → noindex but keep follow (links still pass).
  const qualityNoindex = failsAiQualityGate({ ...post, seoWordCount: gateWordCount(post) })
  const index = (opts?.robotsOverride
    ? opts.robotsOverride.index && !legacyForceNoindex
    : !legacyForceNoindex) && !qualityNoindex
  const follow = opts?.robotsOverride
    ? legacyForceNoindex
      ? false
      : opts.robotsOverride.follow
    : !legacyForceNoindex
  const emitCanonical = opts?.omitCanonical !== true

  return {
    title,
    description,
    ...(keywords.length ? { keywords: keywords.join(', ') } : {}),
    robots: index
      ? { index: true, follow: true }
      : { index: false, follow, googleBot: { index: false, follow } },
    authors: [{ name: getArticleBylineName(post) }],
    alternates: emitCanonical
      ? {
          canonical: url,
        }
      : {},
    openGraph: {
      type: 'article',
      locale: 'tr_TR',
      url,
      title,
      description,
      siteName,
      publishedTime: datePublished,
      modifiedTime: dateModified,
      authors: [getArticleBylineName(post)],
      section,
      ...(post.tags?.length ? { tags: post.tags } : {}),
      ...(image
        ? {
            images: [
              {
                url: image,
                secureUrl: image.startsWith('https://') ? image : undefined,
                width: 1200,
                height: 630,
                alt: coverAlt,
                type: 'image/jpeg',
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      site: '@nahabercom',
      creator: '@nahabercom',
      title,
      description,
      ...(image ? { images: [{ url: image, alt: coverAlt }] } : {}),
    },
    other: {
      'article:published_time': datePublished,
      'article:modified_time': dateModified,
      ...(section ? { 'article:section': section } : {}),
      ...(post.tags?.length ? { 'article:tag': post.tags.join(',') } : {}),
      'twitter:image:alt': coverAlt,
      'twitter:label1': 'Okuma Süresi',
      'twitter:data1': `${Math.max(1, post.readingTimeMinutes ?? 1)} dk`,
    },
  }
}
