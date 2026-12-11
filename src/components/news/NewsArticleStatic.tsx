import { Fragment, type ReactNode } from 'react'
import Link from 'next/link'
import { format, isValid } from 'date-fns'
import { tr } from 'date-fns/locale'
import { ChevronRight, Clock, Hash, MapPin, User } from 'lucide-react'
import type { MediaItem, Post } from '@/types/post'
import { ROUTES } from '@/constants/routes'
import { getCategoryLabel } from '@/lib/newsMapper'
import { articleDateModified, getArticleBylineText, getPostCoverAlt, getPostPublicSource, formatPublicSourceLabel, parseYouTubeVideoId } from '@/lib/postUtils'
import { formatTagLabel } from '@/lib/tags'
import { cityCategoryId } from '@/lib/location'
import { parseArticleContent } from '@/lib/articleBodyUtils'
import { filterBodyBlocksForArticleDisplay } from '@/lib/articleBlocksFromAi'
import { planMediaPlacement } from '@/lib/mediaPlacement'
import { ArticleCoverPlay } from '@/components/news/ArticleCoverPlay'
import { reelWatchPath } from '@/lib/seo/reelWatch'
import { isEmbedPlayerUrl } from '@/lib/videoEmbed'
import { SliderImage } from '@/components/widgets/SliderImage'
import { ArticleAuthorBox } from '@/components/news/ArticleAuthorBox'
import { ArticleAudioPlayer } from '@/components/news/ArticleAudioPlayer'
import { ArticleGallery } from '@/components/news/ArticleGallery'
import { ArticleBlocksRenderer } from '@/components/news/ArticleBlocksRenderer'
import type { ArticleLatestLink } from '@/lib/seo/articleLatestLinks'
import { ArticleRelatedLinks } from '@/components/news/ArticleRelatedLinks'
import { ArticleDesktopRail, ArticleInlineRelated } from '@/components/news/ArticleDesktopRail'
import { HaberEndRecommendations } from '@/components/news/HaberEndRecommendations'
import { InfographicBlock } from '@/components/news/InfographicBlock'
import { ArticleStoryTimeline } from '@/components/news/ArticleStoryTimeline'
import { NewsArticleBody, NewsArticleCard, NewsArticlePage } from '@/components/news/NewsArticlePage'
import { NewsletterSignup } from '@/components/newsletter/NewsletterSignup'
import type { ArticleSeoContext } from '@/lib/seo/articleSeoTypes'
import { splitBlocksForMidAd } from '@/lib/publisher/articleAdPlacements'
import {
  PublisherVideoPrerollPlayer,
} from '@/components/publisher/PublisherVideoPrerollPlayer'
import type { PublisherAdViewModel } from '@/components/publisher/PublisherAdRenderer'
import { isPublisherVideoPrerollEnabled } from '@/lib/publisher/selfManagedAdFlags'
import {
  ARTICLE_READER_BODY_CLASS,
  ARTICLE_READER_HEADLINE_CLASS,
  ARTICLE_READER_SHELL_CLASS,
  ARTICLE_READER_SHELL_TESTID,
  ARTICLE_READER_SPOT_CLASS,
} from '@/lib/feed/reader/articleReaderPresentation'

interface NewsArticleStaticProps {
  post: Post
  relatedPosts?: Post[]
  /** SEO-10: fresh story links for the internal-link aside. */
  latestLinks?: ArticleLatestLink[]
  /** Optional SEO internal-link context (publisher / event). Same contract as getArticleSeoContext. */
  seoContext?: ArticleSeoContext | null
  /** P8/P10 article ad slots — never included in JSON-LD. */
  adSlots?: { before?: ReactNode; mid?: ReactNode; after?: ReactNode } | null
  /** P10 video pre-roll creative (null → no preroll). */
  prerollAd?: PublisherAdViewModel | null
}

/** YouTube veya embed / MP4 hero player — optional P10 pre-roll for non-embed MP4. */
function VideoHero({
  item,
  title,
  posterFallback,
  prerollAd,
}: {
  item: MediaItem
  title: string
  posterFallback: string | null
  prerollAd?: PublisherAdViewModel | null
}) {
  const isEmbed = isEmbedPlayerUrl(item.url)
  const prerollEnabled = isPublisherVideoPrerollEnabled()

  if (!isEmbed && prerollEnabled) {
    return (
      <figure className="news-article-hero-block relative">
        <PublisherVideoPrerollPlayer
          contentUrl={item.url}
          contentPoster={item.thumbnailUrl ?? posterFallback}
          contentTitle={title}
          isEmbed={false}
          ad={prerollAd ?? null}
          enabled={prerollEnabled}
        />
        {(item.caption || item.credit) && (
          <figcaption className="border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] py-2 text-xs text-[rgb(var(--color-muted))]">
            {item.caption}
            {item.caption && item.credit && <span className="mx-1">·</span>}
            {item.credit && <span className="font-medium">{item.credit}</span>}
          </figcaption>
        )}
      </figure>
    )
  }

  return (
    <figure className="news-article-hero-block relative">
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-black">
        {isEmbed ? (
          <iframe
            src={item.url.includes('?') ? `${item.url}&playsinline=1` : `${item.url}?rel=0&modestbranding=1&playsinline=1`}
            title={title}
            className="absolute inset-0 h-full w-full border-0"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        ) : (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video
            src={item.url}
            poster={item.thumbnailUrl ?? posterFallback ?? undefined}
            controls
            playsInline
            className="absolute inset-0 h-full w-full object-contain"
          />
        )}
        <span className="pointer-events-none absolute bottom-2 right-2 z-10 rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white/65">
          nahaber.com
        </span>
      </div>
      {(item.caption || item.credit) && (
        <figcaption className="border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] py-2 text-xs text-[rgb(var(--color-muted))]">
          {item.caption}
          {item.caption && item.credit && <span className="mx-1">·</span>}
          {item.credit && <span className="font-medium">{item.credit}</span>}
        </figcaption>
      )}
    </figure>
  )
}

/** Hero görsel — doğal oran, orijinal boyut korunur, platform başına max-height CSS ile kısıtlanır. */
function ImageHero({ item, title }: { item: MediaItem; title: string }) {
  return (
    <figure className="news-article-hero-block relative">
      <div className="news-article-hero">
        <SliderImage
          src={item.url}
          alt={item.alt ?? item.caption ?? title}
          priority
          fit="natural"
        />
        <span className="pointer-events-none absolute bottom-2 right-2 z-10 rounded bg-black/30 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white/70">
          nahaber.com
        </span>
      </div>
      {(item.caption || item.credit) && (
        <figcaption className="py-2 text-xs text-[rgb(var(--color-muted))]">
          {item.caption}
          {item.caption && item.credit && <span className="mx-1">·</span>}
          {item.credit && <span className="font-medium">{item.credit}</span>}
        </figcaption>
      )}
    </figure>
  )
}

/** Paragraf araları için inline görsel — doğal oran, kırpma yok. */
function InlineImage({ item, title }: { item: MediaItem; title: string }) {
  return (
    <figure className="my-7 -mx-4 overflow-hidden sm:mx-0 sm:rounded-xl">
      <div className="w-full overflow-hidden bg-[rgb(var(--color-surface))]">
        <SliderImage src={item.url} alt={item.alt ?? item.caption ?? title} fit="natural" />
      </div>
      {(item.caption || item.credit) && (
        <figcaption className="px-4 py-2 text-[13px] text-[rgb(var(--color-muted))] sm:px-3">
          {item.caption}
          {item.caption && item.credit && <span className="mx-1">·</span>}
          {item.credit && <span className="font-medium">{item.credit}</span>}
        </figcaption>
      )}
    </figure>
  )
}

function sameMediaUrl(a: string, b: string): boolean {
  const left = a.trim()
  const right = b.trim()
  if (!left || !right) return false
  if (left === right) return true
  const idA = parseYouTubeVideoId(left)
  const idB = parseYouTubeVideoId(right)
  return Boolean(idA && idA === idB)
}

function attachedArticleVideo(post: Post): MediaItem | null {
  const fromMedia = post.mediaItems?.find((item) => item.type === 'video' && item.url.trim())
  if (fromMedia) return fromMedia
  const block = post.bodyBlocks?.find((item) => item.type === 'video' && item.url.trim())
  if (!block || block.type !== 'video') return null
  return {
    type: 'video',
    url: block.url.trim(),
    thumbnailUrl: post.coverImageUrl?.trim() || null,
    caption: block.caption?.trim() || null,
  }
}

/** Server-rendered article — crawlable before client JS. */
export function NewsArticleStatic({
  post,
  relatedPosts = [],
  latestLinks = [],
  seoContext = null,
  adSlots = null,
  prerollAd = null,
}: NewsArticleStaticProps) {
  const imageUrl = post.coverImageUrl?.trim() || null
  const categoryLabel = getCategoryLabel(post.categoryId)
  const publishedAt = post.publishedAt ?? post.createdAt
  const modifiedAt = articleDateModified(post)
  const updatedAt = modifiedAt !== publishedAt ? modifiedAt : null
  const formatPublished = (value: string | null | undefined): string => {
    if (!value) return ''
    const date = new Date(value)
    return isValid(date) ? format(date, 'd MMMM yyyy, HH:mm', { locale: tr }) : ''
  }
  const publishedLabel = formatPublished(publishedAt)
  const updatedLabel = formatPublished(updatedAt)
  const bylineName = getArticleBylineText(post)
  const publicSource = getPostPublicSource(post)
  const hasTags = post.tags.length > 0
  const hasCity = Boolean(post.city || post.citySlug)
  const hasBodyBlocks = Boolean(post.bodyBlocks && post.bodyBlocks.length > 0)

  const coverAlt = getPostCoverAlt(post)
  const displayBodyBlocks = hasBodyBlocks
    ? filterBodyBlocksForArticleDisplay(post.bodyBlocks!, {
        title: post.title,
        spot: post.spot,
        summary: post.summary,
        coverImageUrl: post.coverImageUrl ?? undefined,
      })
    : []

  const {
    articleTitle,
    leadText,
    showLead,
    hasHtmlContent,
    sanitizedHtml,
    paragraphs,
    readMinutes,
  } = parseArticleContent(post)

  const attachedVideo = attachedArticleVideo(post)
  const mediaPlacement = planMediaPlacement(post.mediaItems, paragraphs.length)
  const imageHero = mediaPlacement.hero?.type === 'image' ? mediaPlacement.hero : null
  const articleBlocks =
    imageHero && attachedVideo
      ? displayBodyBlocks.filter(
          (block) => block.type !== 'video' || !sameMediaUrl(block.url, attachedVideo.url)
        )
      : displayBodyBlocks

  return (
    <NewsArticlePage
      id="news-article-static"
      articleId={post.id}
      className={ARTICLE_READER_SHELL_CLASS}
      data-testid={ARTICLE_READER_SHELL_TESTID}
    >
      <nav
        aria-label="Breadcrumb"
        className="news-article-breadcrumb mb-3 hidden text-sm text-[color:var(--reader-page-muted)] sm:mb-4 sm:block"
      >
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link prefetch={false} href={ROUTES.FEED} className="hover:text-[color:var(--reader-page-text)]">
              Ana Sayfa
            </Link>
          </li>
          <li aria-hidden className="flex items-center">
            <ChevronRight className="h-3.5 w-3.5" />
          </li>
          {post.categoryId && (
            <>
              <li>
                <Link prefetch={false}
                  href={ROUTES.CATEGORY(post.categoryId)}
                  className="hover:text-[color:var(--reader-page-text)]"
                >
                  {categoryLabel}
                </Link>
              </li>
              <li aria-hidden className="flex items-center">
                <ChevronRight className="h-3.5 w-3.5" />
              </li>
            </>
          )}
          <li className="line-clamp-1 font-medium text-[color:var(--reader-page-text)]" aria-current="page">
            {articleTitle}
          </li>
        </ol>
      </nav>

      <div className="article-desktop-layout">
      <NewsArticleCard className="border-[color:var(--reader-page-edge)] bg-[color:var(--reader-page-elevated)]">
        <header className="news-article-header">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex rounded-full bg-[color:var(--reader-accent)]/15 px-2.5 py-0.5 text-xs font-semibold text-[color:var(--reader-accent)]">
              {categoryLabel}
            </span>
            {post.isBreaking && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white">
                Son Dakika
              </span>
            )}
          </div>

          <h1 className={ARTICLE_READER_HEADLINE_CLASS}>{articleTitle}</h1>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[color:var(--reader-page-muted)]">
            <span className="inline-flex items-center gap-1 font-semibold text-[color:var(--reader-page-text)]">
              <User className="h-3.5 w-3.5" />
              {bylineName}
            </span>
            {publishedLabel && (
              <>
                <span aria-hidden className="text-[color:var(--reader-page-edge)]">·</span>
                <time dateTime={publishedAt ?? ''}>{publishedLabel}</time>
              </>
            )}
            {updatedLabel && (
              <>
                <span aria-hidden className="text-[color:var(--reader-page-edge)]">·</span>
                <time dateTime={updatedAt ?? ''}>Güncellendi: {updatedLabel}</time>
              </>
            )}
            <span aria-hidden className="text-[color:var(--reader-page-edge)]">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {readMinutes} dk okuma
            </span>
            {/* Desktop: ArticleReaderTools portals Dinle + Araçlar here. */}
            <span id="article-desktop-tools" className="article-desktop-tools hidden lg:ml-auto lg:inline-flex" />
          </div>
        </header>

        {/* Görsel + video: görsel kapakta kalır, oynat düğmesi videoyu açar. */}
        {imageHero && attachedVideo ? (
          <ArticleCoverPlay
            image={imageHero}
            video={attachedVideo}
            title={coverAlt}
            prerollAd={prerollAd}
            prerollEnabled={isPublisherVideoPrerollEnabled()}
          />
        ) : mediaPlacement.hero?.type === 'video' ? (
          <VideoHero
            item={mediaPlacement.hero}
            title={post.title}
            posterFallback={imageUrl}
            prerollAd={prerollAd}
          />
        ) : mediaPlacement.hero?.type === 'image' ? (
          <ImageHero item={mediaPlacement.hero} title={coverAlt} />
        ) : null}

        {/* REELS-SEO-1: crawlable link to the reel's watch page (video = main content there). */}
        {post.reelVideoUrl && post.slug ? (
          <p className="mt-3 text-sm" data-testid="article-reel-watch-link">
            <a href={reelWatchPath(post.slug)} className="font-semibold underline">
              ▶ Bu haberin videosunu izle
            </a>
          </p>
        ) : null}

        <NewsArticleBody className={ARTICLE_READER_BODY_CLASS}>
          <ArticleAudioPlayer post={post} />

          {showLead && (
            <p className={`${ARTICLE_READER_SPOT_CLASS} mb-8`}>
              {leadText}
            </p>
          )}

          {/* OLAYIN GELİŞMELERİ: aynı olayın önceki haberleri / yeni gelişmeler */}
          <ArticleStoryTimeline post={post} />

          {adSlots?.before ?? null}

          {post.infographic && post.infographic.stats.length > 0 ? (
            <InfographicBlock
              title={post.infographic.title}
              stats={post.infographic.stats}
              source={formatPublicSourceLabel(post.infographic.source) || undefined}
            />
          ) : null}

          {hasBodyBlocks && articleBlocks.length > 0 && (() => {
            if (!adSlots?.mid) {
              // Desktop "İlgili" box after the third block (hidden < lg),
              // inside the same prose container so mobile rendering is unchanged.
              const relatedAt = articleBlocks.length >= 5 && relatedPosts.length > 0 ? 2 : null
              return (
                <ArticleBlocksRenderer
                  blocks={articleBlocks}
                  title={post.title}
                  longform={post.articleLayout === 'longform'}
                  insertAfter={
                    relatedAt != null
                      ? { index: relatedAt, node: <ArticleInlineRelated posts={relatedPosts} /> }
                      : undefined
                  }
                />
              )
            }
            const { before, after } = splitBlocksForMidAd(articleBlocks)
            return (
              <>
                {before.length > 0 ? (
                  <ArticleBlocksRenderer
                    blocks={before}
                    title={post.title}
                    longform={post.articleLayout === 'longform'}
                  />
                ) : null}
                {adSlots.mid}
                {after.length > 0 ? (
                  <ArticleBlocksRenderer
                    blocks={after}
                    title={post.title}
                    longform={post.articleLayout === 'longform'}
                  />
                ) : null}
              </>
            )
          })()}

          {!hasBodyBlocks && hasHtmlContent && sanitizedHtml && (
            <>
              <div
                className="article-prose news-body prose prose-lg prose-invert max-w-none text-[rgb(var(--color-text))]"
                dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
              />
              {adSlots?.mid ?? null}
            </>
          )}

          {!hasBodyBlocks && !hasHtmlContent && paragraphs.length > 0 && (() => {
            const placement = mediaPlacement
            const midAt = adSlots?.mid ? Math.max(1, Math.floor(paragraphs.length * 0.35)) : null
            return (
              <div className="article-prose news-body space-y-6 text-[17px] leading-[1.85] text-[rgb(var(--color-text))] sm:text-[18px]">
                {paragraphs.map((paragraph, index) => {
                  const inline = placement.inlineAfter.get(index)
                  return (
                    <Fragment key={index}>
                      <p>{paragraph}</p>
                      {inline && <InlineImage item={inline} title={post.title} />}
                      {midAt != null && index === midAt - 1 ? adSlots?.mid : null}
                      {midAt == null && index === 2 && paragraphs.length >= 5 ? (
                        <ArticleInlineRelated posts={relatedPosts} />
                      ) : null}
                    </Fragment>
                  )
                })}
                {placement.trailing.length > 0 && (
                  <div className="mt-2">
                    <ArticleGallery items={placement.trailing} title={post.title} />
                  </div>
                )}
              </div>
            )
          })()}

          {adSlots?.after ?? null}

          {/* HTML content modunda inline yerleştirme zor — paragraflar tek string olarak gelir.
              Bu nedenle ekstra görseller HTML body'nin altında bir galeri olarak gösterilir. */}
          {!hasBodyBlocks && hasHtmlContent && post.mediaItems && post.mediaItems.filter((m, i) => i > 0 && m.type === 'image').length > 0 && (
            <div className="mt-6">
              <ArticleGallery
                items={post.mediaItems.filter((m, i) => i > 0 && m.type === 'image')}
                title={post.title}
              />
            </div>
          )}

          {!showLead && !hasBodyBlocks && !hasHtmlContent && paragraphs.length === 0 && (
            <p className="text-[color:var(--reader-page-muted)]">Bu haber için içerik bulunamadı.</p>
          )}

          <ArticleAuthorBox post={post} />

          <NewsletterSignup source="article" variant="inline" className="mt-6 sm:mt-8" />

          <ArticleRelatedLinks
            post={post}
            context={{
              publisher: seoContext?.publisher ?? null,
              event: seoContext?.event ?? null,
              relatedPosts,
              latestLinks,
            }}
          />

          {/* Kaynak satırı */}
          {(publicSource || post.sourceUrl) && (
            <div className="mt-6 border-t border-[color:var(--reader-page-edge)] pt-4 text-sm text-[color:var(--reader-page-muted)]">
              <span className="font-semibold text-[color:var(--reader-page-text)]">Kaynak: </span>
              {post.sourceUrl ? (
                <a
                  href={post.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="underline hover:text-[color:var(--reader-page-text)]"
                >
                  {publicSource || new URL(post.sourceUrl).hostname.replace(/^www\./, '')}
                </a>
              ) : (
                <span>{publicSource}</span>
              )}
              {publicSource && (
                <>
                  {' · '}
                  <Link prefetch={false}
                    href={ROUTES.SOURCE_PROFILE(publicSource)}
                    className="font-semibold text-[color:var(--reader-accent)] hover:underline"
                  >
                    {publicSource} — tüm haberleri
                  </Link>
                </>
              )}
            </div>
          )}

          {(hasTags || hasCity) && (
            <section aria-label="Etiketler" className="mt-5 sm:mt-6">
              <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[color:var(--reader-page-muted)]">
                Etiketler
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hasCity && post.citySlug && (
                  <Link prefetch={false}
                    href={`${ROUTES.FEED}?category=${encodeURIComponent(cityCategoryId(post.citySlug))}`}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/25"
                  >
                    <MapPin className="h-3 w-3" />
                    {post.city ?? post.citySlug}
                  </Link>
                )}
                {post.tags.map((tag) => (
                  <Link prefetch={false}
                    key={tag}
                    href={ROUTES.TAG(tag)}
                    className="inline-flex items-center gap-1 rounded-full bg-[color:var(--reader-page-bg)] px-2.5 py-1 text-xs font-semibold text-[color:var(--reader-accent)] ring-1 ring-[color:var(--reader-page-edge)]"
                  >
                    <Hash className="h-3 w-3" />
                    {formatTagLabel(tag).slice(1)}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </NewsArticleBody>
      </NewsArticleCard>
      <ArticleDesktopRail latestLinks={latestLinks} relatedPosts={relatedPosts} />
      </div>

      {/* Feed V2–aligned end recommendations (rails → related fallback). */}
      <HaberEndRecommendations
        category={post.categoryId}
        excludeIds={[post.id]}
        relatedPosts={relatedPosts}
      />
    </NewsArticlePage>
  )
}
