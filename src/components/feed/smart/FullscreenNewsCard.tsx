'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { SafeNewsImage } from '@/components/news/SafeNewsImage'
import { Check, ChevronRight, ExternalLink, Heart, Newspaper, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ROUTES } from '@/constants/routes'
import { FollowButton } from '@/components/social/FollowButton'
import { EditorFollowButton } from '@/components/social/EditorFollowButton'
import { SocialActionRail, type FeedReactionId } from '@/components/social/SocialActionRail'
import { FeedDiscoveryRail } from '@/components/feed/smart/FeedDiscoveryRail'
import { SwipeDiscoveryCoach } from '@/components/feed/smart/SwipeDiscoveryCoach'
import { SheetOpenCoach } from '@/components/feed/smart/SheetOpenCoach'
import { isSmartFeedVideoEnabledClient } from '@/lib/feed/featureFlagClient'
import { isPublisherProfileSlug } from '@/lib/publisher/profileSlug'
import { isFollowablePublisherId } from '@/lib/feed/feedIdentity'
import { resolveFeedCardSkin } from '@/lib/feed/feedCardSkins'
import { emphasisWordIndex, feedNewsStyle, feedNewsStylesEnabled } from '@/lib/feed/feedNewsStyle'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { publisherAccentFromId } from '@/lib/feed/publisherAccent'
import { FEED_READER_SURFACE_CLASS, FEED_V2_CHROME_CSS_VARS } from '@/lib/feed/reader/feedChrome'
import { useFeedCardTapGestures } from '@/lib/feed/reader/useFeedCardTapGestures'
import { isNahaberReelVideoUrl, resolveFeedCardVideo } from '@/lib/videoFeed/feedCardVideo'
import { SmartFeedCardVideo } from '@/components/feed/smart/SmartFeedCardVideo'
import type { FeedItemDto } from '@/types/smartFeed'
import {
  feedHeroShape,
  heroRatioCache,
  landscapeCopyGive,
  landscapeHeroHeight,
  portraitHeroHeight,
} from '@/lib/feed/heroShape'

function formatRelativeTime(dateStr?: string | null): string | null {
  if (!dateStr) return null
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime()
    const diffMins = Math.floor(diffMs / 60000)
    if (diffMins < 1) return 'Az önce'
    if (diffMins < 60) return `${diffMins}dk önce`
    const diffHours = Math.floor(diffMins / 60)
    if (diffHours < 24) return `${diffHours} saat önce`
    const diffDays = Math.floor(diffHours / 24)
    return `${diffDays} gün önce`
  } catch {
    return null
  }
}

function categoryLabel(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null
  const map: Record<string, string> = {
    gundem: 'GÜNDEM',
    'son-dakika': 'SON DAKİKA',
    ekonomi: 'EKONOMİ',
    spor: 'SPOR',
    dunya: 'DÜNYA',
    teknoloji: 'TEKNOLOJİ',
    kultur: 'KÜLTÜR',
    saglik: 'SAĞLIK',
    yerel: 'YEREL',
    gastronomi: 'GASTRONOMİ',
    magazin: 'MAGAZİN',
    siyaset: 'SİYASET',
  }
  const key = raw.trim().toLowerCase()
  return map[key] ?? raw.replace(/-/g, ' ').toUpperCase()
}

/** Prefer real profile slug; fall back to id when it is a routable slug. */
function publisherProfileHref(publisher: {
  slug?: string | null
  id?: string | null
}): string | null {
  if (isPublisherProfileSlug(publisher.slug)) {
    return ROUTES.PUBLISHER(publisher.slug!.trim().toLowerCase())
  }
  if (isPublisherProfileSlug(publisher.id)) {
    return ROUTES.PUBLISHER(publisher.id!.trim().toLowerCase())
  }
  return null
}

interface FullscreenNewsCardProps {
  item: FeedItemDto
  isActive: boolean
  debug?: boolean
  liked: boolean
  saved: boolean
  likeCount?: number
  commentCount?: number
  saveCount?: number
  likeLoading?: boolean
  saveLoading?: boolean
  /** 1-based card index for Reels-style progress */
  cardIndex?: number
  /** Total loaded cards (progress denominator) */
  cardTotal?: number
  onToggleLike: () => void
  onReact?: (reaction: FeedReactionId) => void
  onToggleSave: () => void
  onCommentClick: () => void
  onReadClick: () => void
  /** Navigate to this article's category in the existing Feed V2 tab bar. */
  onCategoryClick?: () => void
  onFeedback?: (type: 'hide_article' | 'less_publisher' | 'less_topic') => void
  cardRef?: (node: HTMLElement | null) => void
  reaction?: string | null
  showDiscoveryRail?: boolean
  discoveryCategory?: string | null
  discoveryExcludeIds?: string[]
  /** RIGHT Haberi Aç affordance — visual + tappable open. */
  showSwipeDiscoveryCoach?: boolean
  swipeDiscoverySuppressed?: boolean
  /** Same openReader authority as successful RIGHT swipe. */
  onSwipeAffordanceActivate?: () => void
  /** Feed V3 — upward sheet open affordance. */
  showSheetOpenCoach?: boolean
  onSheetAffordanceActivate?: () => void
  /** When set, DiscoveryRail opens via Feed Reader authority instead of /haber Link. */
  /** City Feed 2 — editor byline on the card; source stays off this surface. */
  bylineMode?: 'publisher' | 'editor'
  /** City mobile: photo fills the viewport; chrome floats on top. */
  fullBleed?: boolean
  onDiscoveryArticleOpen?: (item: {
    articleId: string
    slug: string
    headline: string
    image: string | null
    category: string | null
    publishedAt: string
    publisherName?: string | null
  }) => void
}

/**
 * Top clearance for absolute mode nav only.
 * Publisher lives in the bottom text stack (reference Reels composition).
 */
const MODE_NAV_CLEARANCE = 'pt-2'
/**
 * FEED-UX-2c: full-screen card, media shown WHOLE. The photo / video sits in the space
 * between the category bar and the copy, scaled to fit (object-contain) so nothing is
 * cropped or spills over; a blurred copy of the photo fills the rest of the screen.
 * Copy, Haberi Oku and the publisher sit below the media; the social rail bottom right.
 */
// min height ≈ a full-width 16:9 photo: it never shrinks to a thumbnail when highlights or a
// long summary show (the copy scrolls inside its box instead — never cut)
const HERO_FRAME = 'relative min-h-[26dvh] w-full flex-1 overflow-hidden'
/** Video card: the video layer covers the whole card (Reels); the copy sits on it. */
const VIDEO_FRAME = 'absolute inset-0 z-0 overflow-hidden'
/** Top room for the overlay header + category bar, so the media starts under it. */
const MEDIA_TOP = 'calc(var(--feed-overlay-sat, env(safe-area-inset-top, 0px)) + 6.75rem)'
const CITY_HERO_FRAME = HERO_FRAME

/** Headline / summary are never cut: long text steps down in size instead (no line-clamp). */
export function feedCopySizeClasses(headline: string, summary: string): { headline: string; summary: string } {
  const h = headline.trim().length
  const s = summary.trim().length
  return {
    headline: h > 80 ? 'text-[1.05rem] leading-[1.22]' : h > 60 ? 'text-[1.15rem] leading-[1.22]' : 'text-[1.25rem] leading-[1.2]',
    summary: s > 320 ? 'text-[0.82rem] leading-[1.4]' : s > 220 ? 'text-[0.88rem] leading-[1.42]' : 'text-[0.95rem] leading-[1.45]',
  }
}

/**
 * Copy / action zone sits BELOW the hero frame, not on the photo, so it follows
 * the site theme. `dark:` keeps the approved P17 cinematic values unchanged.
 */
const COPY_TEXT = 'text-white'
const COPY_SUBTLE = 'text-white/75'
const COPY_PILL = 'bg-black/30 ring-1 ring-white/15 backdrop-blur-sm'

export function FullscreenNewsCard({
  item,
  isActive,
  debug,
  liked,
  saved,
  likeCount,
  commentCount,
  saveCount,
  likeLoading,
  saveLoading,
  cardIndex,
  cardTotal,
  onToggleLike,
  onReact,
  onToggleSave,
  onCommentClick,
  onReadClick,
  onCategoryClick,
  cardRef,
  reaction,
  showDiscoveryRail,
  discoveryCategory,
  discoveryExcludeIds,
  showSwipeDiscoveryCoach = false,
  swipeDiscoverySuppressed = false,
  onSwipeAffordanceActivate,
  showSheetOpenCoach = false,
  onSheetAffordanceActivate,
  onDiscoveryArticleOpen,
  bylineMode: _bylineMode = 'editor',
  fullBleed = false,
}: FullscreenNewsCardProps) {
  const [imageError, setImageError] = useState(false)
  // iOS does not start loading="lazy" images inside this snap scroller, and
  // flipping the attribute to eager later does not fetch. Once the card is
  // actually on screen, remount the photo as an eager same-origin request.
  const [heroOnScreen, setHeroOnScreen] = useState(isActive)
  const heroWatchRef = useRef<HTMLElement | null>(null)
  // FEED-UX-3: real photo shape (h / w), measured when the sharp photo loads
  const heroFrameRef = useRef<HTMLDivElement | null>(null)
  const [heroRatio, setHeroRatio] = useState<number | null>(() =>
    item.image ? heroRatioCache.get(item.image) ?? null : null
  )
  const [narrowScreen, setNarrowScreen] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(max-width: 767px)')
    const sync = () => setNarrowScreen(mq.matches)
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])
  const measureHero = useCallback(() => {
    const img = heroFrameRef.current?.querySelector('img')
    if (!img || !img.naturalWidth || !img.naturalHeight) return
    const r = img.naturalHeight / img.naturalWidth
    if (item.image) heroRatioCache.set(item.image, r)
    setHeroRatio(r)
  }, [item.image])
  const [videoError, setVideoError] = useState(false)
  const [logoError, setLogoError] = useState(false)
  const [heartBurst, setHeartBurst] = useState<{ id: number; x: number; y: number } | null>(null)
  const [typedHeadline, setTypedHeadline] = useState(() => item.headline)
  const [typedSummary, setTypedSummary] = useState(() => item.summary ?? '')
  const [headlineDone, setHeadlineDone] = useState(true)
  const [headlineReveal, setHeadlineReveal] = useState(true)
  const [showCursor, setShowCursor] = useState(false)
  const [cursorOn, setCursorOn] = useState<'headline' | 'summary' | null>(null)
  const [motionOk, setMotionOk] = useState(true)
  const [swipeCoachNudgePx, setSwipeCoachNudgePx] = useState(0)

  const likedRef = useRef(liked)
  likedRef.current = liked
  const typeTimerRef = useRef<number | null>(null)

  const videoEnabled = isSmartFeedVideoEnabledClient()
  const playableVideo = resolveFeedCardVideo(item.video)
  const showVideo = Boolean(videoEnabled && playableVideo && isActive && !videoError)
  // FEED-VIDEO-1: a NaHaber reel already shows the headline + summary in the picture, so its
  // card is the video at full height / original size and the copy is not repeated under it.
  const reelCard = Boolean(videoEnabled && playableVideo && !videoError && isNahaberReelVideoUrl(item.video))
  const copySize = feedCopySizeClasses(item.headline || '', item.summary || '')
  const hasValidImage = Boolean(item.image && !imageError)
  const cat = categoryLabel(item.category)
  const timeLabel = formatRelativeTime(item.publishedAt)
  const resolvedLikeCount = typeof likeCount === 'number' ? likeCount : item.socialCounts.likes ?? 0
  const resolvedCommentCount =
    typeof commentCount === 'number' ? commentCount : item.socialCounts.comments ?? 0
  const resolvedSaveCount = typeof saveCount === 'number' ? saveCount : item.socialCounts.saves ?? 0
  const resolvedShareCount = item.socialCounts.shares ?? 0
  const resolvedViewCount = item.socialCounts.views ?? 0
  const progressLabel =
    typeof cardIndex === 'number' && typeof cardTotal === 'number' && cardTotal > 0
      ? `${cardIndex} / ${cardTotal}`
      : null
  const publisherHref = item.publisher ? publisherProfileHref(item.publisher) : null
  const publisherAccent = publisherAccentFromId(item.publisher?.id ?? item.publisher?.slug)
  const skin = resolveFeedCardSkin(item.category, { breaking: item.breaking })
  // HABER TARZLARI (Reels ile aynı kural): Akış · Vurgu (spor/magazin) · Gazete (siyaset/ekonomi/sağlık) · Son dakika
  const newsStyle = feedNewsStylesEnabled() ? feedNewsStyle(item.category, item.breaking) : null
  const placeName = item.citySlug ? TURKISH_PROVINCES.find((p) => p.slug === item.citySlug)?.name ?? null : null
  const headWords = (item.headline || '').split(/\s+/).filter(Boolean)
  const emphasisAt = newsStyle === 'vurgu' ? emphasisWordIndex(headWords) : -1
  void skin.layout
  const isCenter = false
  const playMediaDolly = isActive && motionOk
  const heroEager = isActive || heroOnScreen
  const heroShape = narrowScreen ? feedHeroShape(heroRatio) : 'unknown'
  const portraitHero = heroShape === 'portrait' && hasValidImage && !showVideo
  const landscapeHero = heroShape === 'landscape' && hasValidImage && !showVideo
  useEffect(() => {
    // a cached photo can finish before React attaches onLoad
    if (heroEager) measureHero()
  }, [heroEager, measureHero])

  useEffect(() => {
    if (isActive) setHeroOnScreen(true)
  }, [isActive])

  useEffect(() => {
    if (heroOnScreen) return
    const node = heroWatchRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.45)) {
          setHeroOnScreen(true)
        }
      },
      { threshold: [0.45, 0.75] }
    )
    io.observe(node)
    return () => io.disconnect()
  }, [heroOnScreen, item.articleId])

  useEffect(() => {
    setVideoError(false)
    setImageError(false)
    setHeroOnScreen(isActive)
  }, [item.articleId])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setMotionOk(!mq.matches)
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])

  // FEED-UX-2: headline and summary appear at once and in full (no typewriter).
  useEffect(() => {
    if (typeTimerRef.current != null) {
      window.clearTimeout(typeTimerRef.current)
      typeTimerRef.current = null
    }
    setTypedHeadline(item.headline || '')
    setTypedSummary(item.summary || '')
    setHeadlineDone(true)
    setShowCursor(false)
    setCursorOn(null)
    setHeadlineReveal(true)
  }, [isActive, item.headline, item.summary, item.articleId])


  const triggerDoubleTapLike = useCallback(
    (clientX: number, clientY: number, target: HTMLElement) => {
      const rect = target.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top
      const id = Date.now()
      setHeartBurst({ id, x, y })
      window.setTimeout(() => {
        setHeartBurst((prev) => (prev?.id === id ? null : prev))
      }, 900)
      // Instagram-style: double-tap likes; does not unlike
      if (!likedRef.current) onToggleLike()
    },
    [onToggleLike]
  )

  const tapGestures = useFeedCardTapGestures({
    onSingleTap: onReadClick,
    onDoubleTapLike: triggerDoubleTapLike,
  })

  const publisherBlock = item.publisher ? (
    <>
      {item.publisher.logoUrl && !logoError ? (
        <Image
          src={item.publisher.logoUrl}
          alt={item.publisher.name}
          width={28}
          height={28}
          className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-white/25"
          onError={() => setLogoError(true)}
          unoptimized={
            item.publisher.logoUrl.startsWith('http://') ||
            item.publisher.logoUrl.startsWith('https://')
          }
        />
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-xs font-bold uppercase text-white">
          {item.publisher.name ? item.publisher.name.slice(0, 1) : 'N'}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1">
          <span className={cn("min-w-0 truncate text-[0.88rem] font-bold leading-tight underline-offset-2 group-hover:underline", COPY_TEXT)}>
            {item.publisher.name}
          </span>
          {publisherHref ? (
            <span
              className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-white text-black"
              title="Doğrulanmış"
              aria-label="Doğrulanmış yayıncı"
            >
              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden />
            </span>
          ) : null}
        </span>
        {timeLabel ? (
          <span className={cn("block truncate text-[11px] font-medium leading-tight", COPY_SUBTLE)}>
            {timeLabel}
          </span>
        ) : null}
      </span>
    </>
  ) : null

  return (
    <article
      ref={(node) => {
        heroWatchRef.current = node
        cardRef?.(node)
      }}
      className="relative flex h-[var(--feed-card-h,100dvh)] w-full snap-start snap-always flex-col overflow-hidden bg-black"
      aria-label={item.headline}
      data-article-id={item.articleId}
      data-active={isActive ? 'true' : 'false'}
      data-feed-skin={skin.id}
      data-feed-layout={skin.layout}
      data-feed-news-style={newsStyle ?? 'off'}
      data-testid="smart-feed-card"
      data-feed-v2-nav-safe="1"
      style={
        {
          ['--feed-skin-accent']: skin.accent,
          ['--feed-publisher-accent']: publisherAccent,
          ...FEED_V2_CHROME_CSS_VARS,
          transform:
            swipeCoachNudgePx !== 0
              ? `translate3d(${swipeCoachNudgePx}px, 0, 0)`
              : undefined,
          transition:
            swipeCoachNudgePx !== 0 || motionOk
              ? 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
              : undefined,
        } as CSSProperties
      }
    >
      {/*
        P17 Feed V2 approved visual:
        L1 — full-bleed atmospheric blur (same URL, CSS blur — no extra asset pipeline)
        L2 — dark readability gradients
        L3 — sharp foreground hero lives in chrome (not full-bleed competitor)
      */}
      <div className="pointer-events-none absolute inset-0 bg-black" data-testid="smart-feed-media">
        {hasValidImage && heroEager ? (
          <div className="absolute inset-0" data-testid="smart-feed-bg-blur" aria-hidden>
            <SafeNewsImage
              src={item.image!}
              alt=""
              fill
              className="scale-110 object-cover opacity-90 blur-2xl brightness-[0.62] saturate-[1.1]"
              sizes="64px"
            />
          </div>
        ) : hasValidImage ? (
          <span data-testid="smart-feed-bg-blur" className="sr-only" />
        ) : (
          <div className="relative flex h-full w-full flex-col items-center justify-center select-none bg-gradient-to-br from-neutral-900 via-black to-neutral-950">
            <div className="absolute inset-0 hidden opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:20px_20px] dark:block" />
            <div className="flex flex-col items-center gap-2 opacity-25">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-text)/0.06)] backdrop-blur-sm dark:border-white/10 dark:bg-white/10">
                <Newspaper className="h-8 w-8 text-[rgb(var(--color-text))] dark:text-white" />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-text))] dark:text-white">
                {item.publisher?.name || 'NaHaber'}
              </span>
            </div>
          </div>
        )}

        {portraitHero && heroEager && heroRatio ? (
          // FEED-UX-3: tall photo fills the card from the top, full width, real height
          <div
            className="absolute inset-x-0 top-0 overflow-hidden"
            style={{ height: portraitHeroHeight(heroRatio) }}
            data-testid="smart-feed-portrait-hero"
            aria-hidden
          >
            <SafeNewsImage
              src={item.image!}
              alt=""
              fill
              className="object-cover object-center"
              sizes="(max-width: 768px) 100vw, 44rem"
              priority
            />
          </div>
        ) : null}

        {/* Readability veil — cinematic, not a hard black box */}
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 h-[28%] bg-gradient-to-b from-black/55 via-black/20 to-transparent',
            isCenter && 'from-black/45'
          )}
          aria-hidden
          data-testid="smart-feed-readability-top"
        />
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black to-transparent',
            portraitHero ? 'h-[62%] via-black/75' : 'h-[68%] via-black/88'
          )}
          aria-hidden
          data-testid="smart-feed-readability-bottom"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-black/10"
          aria-hidden
          data-testid="smart-feed-readability-veil"
        />
      </div>

      {skin.liveBar ? (
        <div
          className={cn(
            'absolute inset-x-0 top-0 z-[6] flex h-0 items-center justify-center gap-2 overflow-hidden bg-[color:var(--feed-skin-accent)] text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-white',
            isActive && 'animate-[smart-feed-live-bar_0.45s_ease-out_forwards]'
          )}
          aria-hidden
          data-testid="smart-feed-live-bar"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
          Son Dakika
        </div>
      ) : null}

      <div
        className={cn(
          'z-10 flex min-h-0 flex-1 flex-col',
          'px-0',
          /* Immersive Feed: no MobileNav — only safe-area / home-indicator breath */
          'pb-[var(--feed-v2-bottom-clearance)]',
          MODE_NAV_CLEARANCE,
          FEED_READER_SURFACE_CLASS,
          'feed-v2-card-chrome'
        )}
        data-testid="smart-feed-tap-surface"
        {...tapGestures}
      >
        {showSheetOpenCoach ? (
          <SheetOpenCoach active={isActive} onActivate={onSheetAffordanceActivate} />
        ) : null}

        {/*
          Sharp foreground hero grows to fill leftover viewport (recovered
          black band). Copy + Haberi Oku + publisher stay shrink-wrapped
          at the bottom — do not inflate summary to eat height.
        */}
        <div
          className="flex min-h-0 w-full flex-1 touch-pan-y flex-col pb-2"
          style={{ paddingTop: MEDIA_TOP }}
          data-testid="smart-feed-double-tap-zone"
          data-feed-open-touch-action="pan-y"
          data-feed-hero-flex="1"
        >
          {!showVideo && hasValidImage ? (
            <div
              className={cn(
                fullBleed ? CITY_HERO_FRAME : HERO_FRAME,
                playMediaDolly &&
                  'animate-[smart-feed-media-dolly_2.6s_cubic-bezier(0.16,1,0.3,1)_forwards]'
              )}
              ref={heroFrameRef}
              data-testid="smart-feed-fg-hero"
              data-feed-hero-fit={fullBleed ? undefined : 'contain'}
              data-feed-full-bleed={fullBleed ? '1' : undefined}
              data-feed-hero-shape={heroShape}
              style={{
                ...(fullBleed
                  ? {}
                  : {
                      borderColor:
                        'color-mix(in srgb, var(--feed-skin-accent) 35%, rgba(255,255,255,0.28))',
                    }),
                // FEED-UX-3: a wide photo keeps its real full-width height
                ...(landscapeHero && heroRatio ? { minHeight: landscapeHeroHeight(heroRatio) } : {}),
              }}
            >
              <SafeNewsImage
                key={`fg-${item.articleId}-${heroEager ? 'now' : 'wait'}`}
                src={item.image!}
                alt={item.headline || ''}
                fill
                className={cn('object-contain object-center', portraitHero && 'opacity-0')}
                sizes="(max-width: 768px) 100vw, 44rem"
                priority={heroEager}
                loading={heroEager ? 'eager' : 'lazy'}
                onLoad={measureHero}
                onError={() => setImageError(true)}
              />
              {playableVideo ? (
                <span
                  className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white"
                  data-testid="smart-feed-video-badge"
                >
                  Video
                </span>
              ) : null}
              {showSwipeDiscoveryCoach ? (
                <SwipeDiscoveryCoach
                  active={isActive}
                  articleId={item.articleId}
                  suppressed={swipeDiscoverySuppressed}
                  onCardNudge={setSwipeCoachNudgePx}
                  onAffordanceActivate={onSwipeAffordanceActivate}
                />
              ) : null}
            </div>
          ) : showVideo ? (
            <div
              className={VIDEO_FRAME}
              data-testid="smart-feed-fg-hero"
              data-feed-full-bleed={fullBleed ? '1' : undefined}
              data-feed-video-card={reelCard ? 'reel' : 'video'}
            >
              {/* FEED-UX-2d: Reels — the video at its original size, full screen width, right
                  above the bottom bar; copy, Haberi Oku and the rail sit on it. */}
              <SmartFeedCardVideo
                url={item.video!}
                isActive={isActive}
                poster={reelCard ? null : item.image}
                fit="reels"
                onUnusable={() => setVideoError(true)}
              />
              <div
                className={cn(
                  'pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t to-transparent',
                  reelCard ? 'h-[26%] from-black/85' : 'h-[50%] from-black/90 via-black/55'
                )}
                aria-hidden
                data-testid="smart-feed-video-shade"
              />

              {showSwipeDiscoveryCoach ? (
                <SwipeDiscoveryCoach
                  active={isActive}
                  articleId={item.articleId}
                  suppressed={swipeDiscoverySuppressed}
                  onCardNudge={setSwipeCoachNudgePx}
                  onAffordanceActivate={onSwipeAffordanceActivate}
                />
              ) : null}
            </div>
          ) : (
            /* No image: keep a tap surface without inventing a fake hero */
            <div
              className="relative min-h-[var(--feed-v2-hero-min)] h-full w-full"
              aria-hidden={hasValidImage ? undefined : true}
              data-testid="smart-feed-fg-hero-fallback"
            >
              {showSwipeDiscoveryCoach ? (
                <SwipeDiscoveryCoach
                  active={isActive}
                  articleId={item.articleId}
                  suppressed={swipeDiscoverySuppressed}
                  onCardNudge={setSwipeCoachNudgePx}
                  onAffordanceActivate={onSwipeAffordanceActivate}
                />
              ) : null}
            </div>
          )}
          {heartBurst ? (
            <span
              key={heartBurst.id}
              className="pointer-events-none absolute z-30 animate-[smart-feed-heart-burst_0.85s_ease-out_forwards]"
              style={{ left: heartBurst.x, top: heartBurst.y }}
              data-testid="smart-feed-heart-burst"
            >
              <Heart className="h-20 w-20 fill-rose-500 text-rose-500 drop-shadow-[0_8px_24px_rgba(0,0,0,0.45)]" />
            </span>
          ) : null}

          {/* Social rail sits on the photo's lower edge — same place in Safari and Chrome. */}
          <div
            className="pointer-events-auto absolute right-1.5 z-30 flex flex-col items-center gap-2.5"
            style={{ bottom: 'calc(var(--feed-v2-bottom-clearance, 5rem) + 0.75rem)' }}
            data-testid="smart-feed-social-dock"
            data-no-reader-gesture="1"
          >
            <SocialActionRail
              articleId={item.articleId}
              slug={item.slug}
              title={item.headline}
              summary={item.summary ?? undefined}
              liked={liked}
              saved={saved}
              likeCount={resolvedLikeCount}
              commentCount={resolvedCommentCount}
              saveCount={resolvedSaveCount}
              shareCount={resolvedShareCount}
              viewCount={resolvedViewCount}
              reaction={reaction}
              onToggleLike={onToggleLike}
              onReact={onReact}
              onToggleSave={onToggleSave}
              onCommentClick={onCommentClick}
              likeLoading={likeLoading}
              saveLoading={saveLoading}
              orientation="vertical"
              className="text-white [&_.rounded-full]:!bg-transparent [&_.rounded-full]:!backdrop-blur-none [&_svg]:drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]"
              data-testid="smart-feed-social-rail"
            />
            {progressLabel ? (
              <div
                className="sr-only"
                data-testid="smart-feed-card-progress"
                aria-label={`Kart ${progressLabel}`}
              >
                <span>{progressLabel}</span>
              </div>
            ) : null}
          </div>
        </div>

        {/*
          Copy starts where the hero ends — tight top padding only.
          Haberi Oku + publisher stay outside nested copy scroll.
        */}
        <div
          className={cn(
            'relative z-[2] mt-auto flex w-full shrink-0 flex-col pt-2.5 sm:pt-3',
            /* Keep right pad after full-bleed pl — px-* would wipe the social-rail gutter. */
            'pl-3 pr-[4.25rem] sm:pl-4'
          )}
          data-testid="smart-feed-bottom-chrome"
          data-feed-copy-follows-hero="1"
          data-feed-reel-card={reelCard ? '1' : undefined}
        >
          <div
            className="min-w-0 overflow-y-auto overscroll-y-contain touch-pan-y"
            data-testid="smart-feed-copy-scroll"
            data-feed-nested-scroll="1"
            style={{
              // Full copy is always shown (sizes step down); this cap only guards odd data.
              // what is left after the header, the photo's minimum, the actions and the bar
              // FEED-UX-3: a wide photo at real size takes its room from this box
              maxHeight:
                landscapeHero && heroRatio
                  ? showDiscoveryRail
                    ? `max(6.5rem, calc(74dvh - 33rem - ${landscapeCopyGive(heroRatio)}))`
                    : `max(9rem, calc(74dvh - 17.5rem - ${landscapeCopyGive(heroRatio)}))`
                  : showDiscoveryRail
                    ? 'max(6.5rem, calc(74dvh - 33rem))'
                    : 'max(var(--feed-v2-copy-scroll-max), calc(74dvh - 17.5rem))',
              WebkitOverflowScrolling: 'touch',
            }}
          >
            <div
              className="min-w-0"
              data-testid="smart-feed-copy-preview"
            >
              {newsStyle === 'akis' || newsStyle === 'gazete' ? (
                <p
                  className={cn(
                    'mb-1.5 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]',
                    newsStyle === 'gazete' ? 'font-[NewsCaslon] text-[0.95rem]' : 'text-[0.72rem] font-extrabold uppercase tracking-[0.08em]',
                    reelCard && 'sr-only'
                  )}
                  data-testid="smart-feed-stamp"
                >
                  {[placeName, timeLabel].filter(Boolean).join(' · ')}
                </p>
              ) : null}
              <div className={cn('flex flex-wrap items-center gap-1.5', reelCard && 'sr-only')}>
                {cat ? (
                  <span
                    className={cn(
                      'text-[11px] font-extrabold tracking-[0.06em]',
                      skin.badge === 'ghost'
                        ? 'rounded-md bg-white/20 px-2 py-0.5 text-white'
                        : skin.badge === 'solid'
                          ? 'rounded-md px-2 py-0.5 text-white'
                          : cn('rounded-md px-2 py-0.5', COPY_TEXT),
                      skin.badge === 'solid' && 'bg-[color:var(--feed-skin-accent)]',
                      skin.id === 'spor' && 'rounded-full'
                    )}
                  >
                    {cat}
                  </span>
                ) : null}
                {cat && onCategoryClick ? (
                  <button
                    type="button"
                    onClick={onCategoryClick}
                    data-testid="smart-feed-category-goto"
                    data-no-reader-gesture="1"
                    className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/30 backdrop-blur-sm transition active:scale-[0.98]"
                    aria-label={`${cat} kategorisine git`}
                  >
                    <span className="hidden min-[360px]:inline">Kategoriye Git</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-90" aria-hidden />
                  </button>
                ) : null}
                {item.breaking && skin.id !== 'son-dakika' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white">
                    <Zap className="h-3 w-3" aria-hidden />
                    Son Dakika
                  </span>
                ) : null}
                {item.materialUpdate ? (
                  <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-black">
                    YENİ GELİŞME
                  </span>
                ) : null}
              </div>
              <h2
                className={cn(
                  'wrap-words',
                  COPY_TEXT,
                  'drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]',
                  copySize.headline,
                  newsStyle === 'vurgu'
                    ? 'font-[NewsAnton] font-normal uppercase leading-[1.08] tracking-[0.005em]'
                    : newsStyle === 'gazete'
                      ? 'font-[NewsCaslon] font-bold leading-[1.55] tracking-normal'
                      : newsStyle === 'akis'
                        ? 'font-black tracking-[-0.025em]'
                        : 'font-extrabold tracking-[-0.02em]',
                  'transition-opacity duration-200',
                  headlineReveal ? 'opacity-100' : 'opacity-0',
                  reelCard && 'sr-only'
                )}
                data-testid="smart-feed-headline"
                data-feed-typewriter={showCursor ? '1' : '0'}
                style={{ marginTop: 'var(--feed-v2-gap-cat-headline)' }}
              >
                {newsStyle === 'gazete' ? (
                  <span className="bg-white px-1.5 py-0.5 text-black [box-decoration-break:clone] [-webkit-box-decoration-break:clone]" style={{ textShadow: 'none' }}>
                    {typedHeadline}
                  </span>
                ) : newsStyle === 'vurgu' && emphasisAt >= 0 && typedHeadline === (item.headline || '') ? (
                  headWords.map((w, i) => (
                    <span key={i} className={i === emphasisAt ? 'text-[color:var(--feed-skin-accent)]' : undefined}>
                      {w}
                      {i < headWords.length - 1 ? ' ' : ''}
                    </span>
                  ))
                ) : (
                  typedHeadline
                )}
                <span className="text-transparent" aria-hidden>
                  {(item.headline || '').slice(typedHeadline.length)}
                </span>
                {showCursor && cursorOn === 'headline' ? (
                  <span
                    className="ml-0.5 inline-block h-[0.9em] w-[0.08em] animate-pulse align-[-0.08em]"
                    style={{ background: 'var(--feed-skin-accent)' }}
                    aria-hidden
                  />
                ) : null}
              </h2>
              {item.summary ? (
                <p
                  className={cn(
                    'wrap-words whitespace-pre-wrap transition-opacity duration-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]',
                    // Never cut: no line-clamp; long summaries use a smaller size.
                    copySize.summary,
                    'font-medium text-white/90',
                    headlineDone ? 'opacity-100' : 'opacity-0',
                    reelCard && 'sr-only'
                  )}
                  data-testid="smart-feed-summary"
                  data-feed-typewriter={cursorOn === 'summary' ? '1' : '0'}
                  data-feed-summary-clamp="none"
                  style={{ marginTop: 'var(--feed-v2-gap-headline-summary)' }}
                >
                  {newsStyle === 'gazete' ? (
                    <span className="bg-black/85 px-1.5 py-0.5 leading-[1.7] text-white [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">{typedSummary}</span>
                  ) : (
                    typedSummary
                  )}
                  <span className="text-transparent" aria-hidden>
                    {(item.summary ?? '').slice(typedSummary.length)}
                  </span>
                  {showCursor && cursorOn === 'summary' ? (
                    <span
                      className="ml-0.5 inline-block h-[0.85em] w-[0.08em] animate-pulse align-[-0.08em]"
                      style={{ background: 'var(--feed-skin-accent)' }}
                      aria-hidden
                    />
                  ) : null}
                </p>
              ) : null}
            </div>

            {debug ? (
              <pre className="max-h-24 overflow-auto rounded bg-black/60 p-2 text-[10px] text-green-300">
                {JSON.stringify(
                  {
                    skin: skin.id,
                    layout: skin.layout,
                    reason: item.reason,
                    category: item.category,
                    publisherSlug: item.publisher?.slug,
                    publisherId: item.publisher?.id,
                  },
                  null,
                  0
                )}
              </pre>
            ) : null}
          </div>

          {/* Highlights sit between summary and Haberi Oku — not inside nested copy scroll. */}
          {showDiscoveryRail && isActive ? (
            <div
              className="mt-3 w-full min-w-0 shrink-0"
              data-testid="smart-feed-discovery-slot"
            >
              <FeedDiscoveryRail
                category={discoveryCategory}
                excludeIds={new Set([item.articleId, ...(discoveryExcludeIds ?? [])])}
                onOpenArticle={onDiscoveryArticleOpen}
                onSeeAll={onCategoryClick}
              />
            </div>
          ) : null}

          {/* Protected first-paint action stack — never behind nested copy scroll */}
          <div
            className="flex shrink-0 flex-col"
            data-testid="smart-feed-action-zone"
            data-feed-first-paint-actions="1"
            data-feed-action-token="--feed-v2-action-zone"
            style={{
              paddingTop: showDiscoveryRail
                ? '0.75rem'
                : 'var(--feed-v2-gap-summary-cta)',
              gap: 'var(--feed-v2-gap-cta-publisher)',
            }}
          >
            <button
              type="button"
              data-no-reader-gesture="1"
              data-testid="smart-feed-read-cta"
              onPointerUp={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                e.preventDefault()
                e.stopPropagation()
                onReadClick()
              }}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onReadClick()
              }}
              className="relative z-10 inline-flex h-9 w-auto shrink-0 self-start touch-manipulation appearance-none items-center justify-center gap-0.5 rounded-full pl-4 pr-3 text-[13px] font-extrabold shadow-[0_2px_10px_rgba(0,0,0,0.35)] transition active:scale-[0.97] [-webkit-appearance:none] [-webkit-tap-highlight-color:transparent]"
              /* Inline so Safari cannot paint system gray. */
              style={{ backgroundColor: '#ffffff', color: '#0b1020' }}
            >
              Haberi Oku
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>

            {item.authorName?.trim() ? (
              <div
                className="mb-0.5 flex min-h-12 min-w-0 shrink-0 flex-nowrap items-center gap-1.5 pr-12"
                data-testid="smart-feed-editor-row"
              >
                {item.authorSlug ? (
                  <Link prefetch={false}
                    href={ROUTES.AUTHOR(item.authorSlug)}
                    className={cn("flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-full py-1 pl-1 pr-2.5", COPY_PILL)}
                    data-testid="smart-feed-editor-link"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-xs font-bold uppercase text-white">
                      {item.authorName.slice(0, 1)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[0.88rem] font-bold leading-tight", COPY_TEXT)}>
                        {item.authorName}
                      </span>
                      {timeLabel ? (
                        <span className={cn("block truncate text-[11px] font-medium leading-tight", COPY_SUBTLE)}>
                          {timeLabel}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                ) : (
                  <div className={cn("flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-full py-1 pl-1 pr-2.5", COPY_PILL)}>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-xs font-bold uppercase text-white">
                      {item.authorName.slice(0, 1)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[0.88rem] font-bold leading-tight", COPY_TEXT)}>
                        {item.authorName}
                      </span>
                      {timeLabel ? (
                        <span className={cn("block truncate text-[11px] font-medium leading-tight", COPY_SUBTLE)}>
                          {timeLabel}
                        </span>
                      ) : null}
                    </span>
                  </div>
                )}
                {item.authorId ? <EditorFollowButton authorUid={item.authorId} className="shrink-0" /> : null}
              </div>
            ) : item.publisher ? (
              <div
                className="mb-0.5 flex min-h-12 min-w-0 shrink-0 flex-nowrap items-center gap-1.5 pr-12"
                data-testid="smart-feed-publisher-row"
              >
                {publisherHref ? (
                  <Link prefetch={false}
                    href={publisherHref}
                    className={cn("group flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-full py-1 pl-1 pr-2.5", COPY_PILL)}
                    style={{ boxShadow: `inset 0 0 0 1px ${publisherAccent}55` }}
                    data-testid="smart-feed-publisher-link"
                  >
                    {publisherBlock}
                  </Link>
                ) : (
                  <div
                    className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-full bg-black/30 py-1 pl-1 pr-2.5 backdrop-blur-sm"
                    style={{ boxShadow: `inset 0 0 0 1px ${publisherAccent}55` }}
                  >
                    {publisherBlock}
                  </div>
                )}
                {isFollowablePublisherId(item.publisher.id) ? (
                  <FollowButton
                    publisherId={item.publisher.id}
                    publisherSlug={
                      isPublisherProfileSlug(item.publisher.slug)
                        ? item.publisher.slug
                        : isPublisherProfileSlug(item.publisher.id)
                          ? item.publisher.id
                          : undefined
                    }
                    className="shrink-0"
                    showCount={false}
                    variant="overlay"
                    returnUrl="/feed-v2"
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  )
}
