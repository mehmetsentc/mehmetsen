/**
 * REELS-1 — publish the rendered news reel to ONE explicit Instagram / Facebook
 * account through the shared ledger (publishToTarget). Entry point for
 * publishOneSocial(mode: 'reel'): automation jobs and the Reels studio.
 */
import { videoLengthProblem } from '@/lib/reels/originalOverlayRules'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { buildPublicArticleUrl } from './articleUrl'
import { withSocialUtm } from './utm'
import { publishToTarget } from './accounts/targetedPublish'
import type { FacebookPublishTarget, InstagramPublishTarget, ThreadsPublishTarget, YouTubePublishTarget } from './accounts/targetTypes'
import { publishYouTubeShort } from './youtubeShorts'
import type { PublishOneSocialOptions, PublishOneSocialResult } from './publishOneSocial'
import { publishFacebookReel, publishFacebookVideoStory, publishInstagramMediaCarousel, publishInstagramReel, publishInstagramVideoStory, publishThreadsVideo } from './reelAdapters'
import { safeErrorText } from './safeLog'
import { buildSeoDescription, buildSeoHashtags, socialLocationFromDoc, type SocialLocation } from './socialSeo'
import { resolveFacebookPlaceId } from './placeResolver'
import { FACEBOOK_GRAPH_BASE } from './graphConfig'
import { getCategoryLabel } from '@/lib/newsMapper'
import { DRAINING_TEXT, isDraining, watchShutdown } from './publishDrain'

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

/** SOCIAL-SEO-1: the story's 5 discovery hashtags (city, district, category, topics). */
export function reelSeoHashtags(d: Record<string, unknown>, loc: SocialLocation = socialLocationFromDoc(d)): string[] {
  return buildSeoHashtags({
    location: loc,
    categoryLabel: (str(d.categoryId) ? getCategoryLabel(str(d.categoryId)) : '') || str(d.categoryName) || str(d.category),
    tags: d.tags,
    keywords: d.seoKeywords,
    breaking: d.isBreaking === true,
  })
}

/** Body text of the story (for the longer description). */
function storyBody(d: Record<string, unknown>): string {
  const raw = str(d.content) || str(d.description)
  return raw.replace(/<[^>]+>/g, ' ').replace(/[#*_`>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2500)
}

/** Caption: headline, a longer search-friendly description with «📍 place», link, 5 SEO hashtags. */
export function buildReelCaption(d: Record<string, unknown>, articleUrl: string | null): string {
  const title = str(d.title)
  const loc = socialLocationFromDoc(d)
  const desc = buildSeoDescription({ title, spot: str(d.spot) || str(d.summary), body: storyBody(d), location: loc, maxChars: 900 })
  const tags = reelSeoHashtags(d, loc)
  return [title, desc, articleUrl ? `Haberin tamamı: ${articleUrl}` : '', tags.join(' ')].filter(Boolean).join('\n\n').slice(0, 2200)
}

/** NaHaber dışı imzalı video: NaHaber bağlantısı / etiketi yok; özel imzada ad ve @kullanıcı. */
export function buildSignedReelCaption(d: Record<string, unknown>, sig: { mode: string; name?: string; handle?: string }): string {
  const title = str(d.title)
  const loc = socialLocationFromDoc(d)
  const desc = buildSeoDescription({ title, spot: str(d.spot) || str(d.summary), body: storyBody(d), location: loc, maxChars: 900 })
  const by = sig.mode === 'custom' ? [sig.name?.trim(), sig.handle?.trim() ? `@${sig.handle.trim().replace(/^@/, '')}` : ''].filter(Boolean).join(' · ') : ''
  const tags = reelSeoHashtags(d, loc).filter((t) => !/nahaber/i.test(t))
  return [title, desc, by, tags.join(' ')].filter(Boolean).join('\n\n').slice(0, 2200)
}

/** YouTube Short metadata: headline as title; summary, article link and hashtags as description. */
export function buildYouTubeShortMeta(
  d: Record<string, unknown>,
  articleUrl: string | null,
): { title: string; description: string; tags: string[]; location?: { latitude: number; longitude: number; description?: string } } {
  const title = str(d.title)
  const loc = socialLocationFromDoc(d)
  const summary = buildSeoDescription({ title, spot: str(d.spot) || str(d.summary), body: storyBody(d), location: loc, maxChars: 1500 })
  const seo = reelSeoHashtags(d, loc)
  const category = str(d.categoryName) || str(d.category)
  const hashtags = ['#Shorts', ...seo]
  return {
    title,
    description: [summary, articleUrl ? `Haberin tamamı: ${articleUrl}` : '', hashtags.join(' ')].filter(Boolean).join('\n\n'),
    tags: [...seo.map((t) => t.slice(1)), 'haber', 'NaHaber', ...(loc.city ? [loc.city] : []), ...(loc.district ? [loc.district] : []), ...(category ? [category] : [])],
    ...(loc.lat != null && loc.lng != null ? { location: { latitude: loc.lat, longitude: loc.lng, description: loc.label ?? undefined } } : {}),
  }
}

/** Threads video text (≤ 500): headline, article link, up to 3 hashtags — the link is never cut off. */
export function buildThreadsVideoText(d: Record<string, unknown>, articleUrl: string | null): string {
  const title = str(d.title)
  const tags = reelSeoHashtags(d).slice(0, 3).join(' ')
  const link = articleUrl ? `Haberin tamamı: ${articleUrl}` : ''
  const room = 500 - link.length - tags.length - 4
  const head = title.length > room ? `${title.slice(0, Math.max(0, room - 1)).trim()}…` : title
  return [head, link, tags].filter(Boolean).join('\n\n')
}

/** SOCIAL-UTM-1: per-platform tagged link (canonical stays the clean /haber URL). */
export const reelArticleUrl = (newsId: string, d: Record<string, unknown>, platform: 'instagram' | 'facebook' | 'threads' | 'youtube', format: 'reel' | 'video_story', accountId: string): string | null =>
  withSocialUtm(buildPublicArticleUrl(newsId, d), { platform, format, accountId }) ?? null

/** Video hazırlandıktan sonra paylaşım için gereken en az süre (yükleme + platform işlemesi). */
export const REEL_PUBLISH_MIN_MS = 4 * 60_000

export async function publishReelOne(newsId: string, options: PublishOneSocialOptions): Promise<PublishOneSocialResult> {
  watchShutdown()
  const format = options.mode === 'video_story' ? 'video_story' : 'reel'
  const skip = (reason: string): PublishOneSocialResult => ({ ok: false, newsId, skipped: true, reason })
  const entries = Object.entries(options.targets ?? {}).filter(([, v]) => !!v) as Array<[string, string]>
  if (entries.length !== 1) return skip('Video yalnızca tek bir hedef hesaba paylaşılır')
  const [platform, accountId] = entries[0]!
  if (platform !== 'instagram' && platform !== 'facebook' && platform !== 'youtube' && platform !== 'threads') return skip('Video yalnızca Instagram, Facebook, Threads ve YouTube hesaplarında')
  if ((platform === 'youtube' || platform === 'threads') && format !== 'reel') return skip(platform === 'youtube' ? 'YouTube yalnızca Shorts (reel) biçimini destekler' : 'Threads video hikâyesi desteklemez')
  if (!options.actorUid) return skip('Reels paylaşımı için yetkili kullanıcı gerekli')

  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
  if (!snap.exists) return skip('Haber bulunamadı')
  const d = snap.data() as Record<string, unknown>
  if (str(d.status) !== 'published') return skip('Haber yayında değil')

  let videoUrl: string
  let coverUrl: string | null = null
  let seconds: number | null = null
  // KAYITLI VİDEO (Kaydedilenler): reelVideos/{newsId} kaydındaki MP4 olduğu gibi paylaşılır — üretim yok
  if (options.reelTemplate === 'kayitli') {
    const rec = await getAdminFirestore().collection('reelVideos').doc(newsId).get()
    const url = rec.exists ? str(rec.get('url')) : ''
    if (!url) return skip('Bu haberin kayıtlı videosu yok — önce Reels Stüdyosu\'nda video üretin.')
    videoUrl = url
    coverUrl = str(rec.get('coverUrl')) || null
    seconds = Number(rec.get('seconds')) || null
  } else try {
    const { buildReelForNews } = await import('@/lib/reels/reelService')
    const built = await buildReelForNews(newsId, { by: options.actorUid, ...(options.reelDeadlineAt ? { deadlineAt: options.reelDeadlineAt } : {}), ...(options.reelSignature ? { signature: options.reelSignature } : {}), ...(options.reelLang ? { lang: options.reelLang } : {}), ...(options.reelTemplate ? { template: options.reelTemplate } : {}), ...(options.reelMusic ? { musicChoice: options.reelMusic } : {}), ...(options.reelVoiceText ? { voiceText: options.reelVoiceText } : {}) })
    videoUrl = built.url
    coverUrl = built.coverUrl ?? null
    seconds = built.seconds ?? null
  } catch (err) {
    // Includes the TTS free-tier guard: no reel, nothing published, no ledger claim.
    return skip(`Reels videosu üretilemedi: ${safeErrorText(err).slice(0, 200)}`)
  }

  // SÜRE SINIRI: orijinal uzunluktaki video platform sınırını aşıyorsa hiç başlatılmaz, neden söylenir
  const tooLong = videoLengthProblem(platform, format, seconds)
  if (tooLong) return skip(tooLong)

  // ÇİZİM SIRASI: Instagram/Facebook videoyu işlerken ~1-3 dk bekletir. Süre yetmeyecekse kap açılmaz
  // (yarım kalan iş 800 s'de öldürülüp «zaman aşımı» oluyordu). Video kaydedildi; yeniden paylaşım hemen gider.
  if (options.reelDeadlineAt && options.reelDeadlineAt - Date.now() < REEL_PUBLISH_MIN_MS) {
    return skip('Video hazırlandı ama bu denemede paylaşım süresi doldu. «Paylaş»a yeniden basın: hazır video kullanılır, hemen gider.')
  }

  const articleUrl = reelArticleUrl(newsId, d, platform, format, accountId)
  const signed = !!options.reelSignature && options.reelSignature.mode !== 'nahaber'
  let caption = signed ? buildSignedReelCaption(d, options.reelSignature!) : buildReelCaption(d, articleUrl)
  // YABANCI DİL: açıklama da o dilde (çevrilemezse paylaşım yapılmaz — Türkçe açıklamalı yabancı video gitmesin)
  if (options.reelLang) {
    const { isReelLang, translateCaption } = await import('@/lib/reels/reelTranslate')
    if (isReelLang(options.reelLang)) {
      try {
        caption = await translateCaption(options.reelLang, caption)
      } catch (err) {
        return skip(`Açıklama çevrilemedi: ${safeErrorText(err).slice(0, 160)}`)
      }
    }
  }
  // K80: sistem kapanırken kilit alınmaz; hazır video sonraki denemede kullanılır.
  if (isDraining()) return skip(DRAINING_TEXT)
  const res = await publishToTarget({
    newsId,
    platform,
    format,
    mode: format,
    accountId,
    force: options.ledgerForce ?? options.force ?? false,
    acknowledgeUncertainRecordId: options.acknowledgeUncertainRecordId ?? null,
    acknowledgeUncertainAttemptId: options.acknowledgeUncertainAttemptId ?? null,
    actorUid: options.actorUid,
    trigger: options.trigger ?? (options.automation ? 'automation' : 'studio'),
    publish: async (t, attempt) => {
      // YouTube'da yükleme ile yayın tek çağrıdır; ayrı «gönderiliyor» adımı yoktur.
      if (platform !== 'youtube' && !(await attempt.note({ publishSentAt: null }).catch(() => false))) return { success: false, error: 'Yayın kaydı yazılamadı; gönderilmedi' }
      return platform === 'threads'
        ? publishThreadsVideo({ newsId, videoUrl, caption: buildThreadsVideoText(d, articleUrl) }, t as ThreadsPublishTarget, attempt)
        : platform === 'youtube'
        ? publishYouTubeShort({ newsId, videoUrl, ...buildYouTubeShortMeta(d, articleUrl) }, t as YouTubePublishTarget)
        : format === 'video_story'
        ? platform === 'instagram'
          ? publishInstagramVideoStory({ newsId, videoUrl, caption }, t as InstagramPublishTarget, attempt)
          : publishFacebookVideoStory({ newsId, videoUrl, caption }, t as FacebookPublishTarget, attempt)
        : platform === 'instagram'
          ? (async () => {
              const ig = t as InstagramPublishTarget
              const locationId = await resolveFacebookPlaceId(
                socialLocationFromDoc(d),
                ig.apiBase === FACEBOOK_GRAPH_BASE ? ig.accessToken : null,
              )
              return publishInstagramReel({ newsId, videoUrl, caption, coverUrl, locationId }, ig, attempt)
            })()
          : publishFacebookReel({ newsId, videoUrl, caption }, t as FacebookPublishTarget, attempt)
    },
  })
  return {
    ok: res.success,
    newsId,
    skipped: false,
    title: str(d.title).slice(0, 120),
    reel: { attempted: true, [platform]: res, videoUrl },
  }
}

/**
 * KAYDIRMALI VİDEO GÖNDERİ (18 Ara 2026): haberin videoları (kendi sesleri, NaHaber filigranı) tek bir
 * Instagram kaydırmalı gönderide. Yalnız Instagram (Facebook / Threads API'si videolu kaydırmalı gönderi
 * yayınlamaz). Defterde «gönderi» biçimidir: aynı habere aynı hesapta ikinci akış gönderisi açılmaz.
 */
export async function publishVideoCarouselOne(newsId: string, options: PublishOneSocialOptions): Promise<PublishOneSocialResult> {
  watchShutdown()
  const skip = (reason: string): PublishOneSocialResult => ({ ok: false, newsId, skipped: true, reason })
  const entries = Object.entries(options.targets ?? {}).filter(([, v]) => !!v) as Array<[string, string]>
  if (entries.length !== 1) return skip('Kaydırmalı video gönderi yalnızca tek bir hedef hesaba paylaşılır')
  const [platform, accountId] = entries[0]!
  if (platform !== 'instagram') return skip('Kaydırmalı video gönderi yalnızca Instagram hesaplarında')
  if (!options.actorUid) return skip('Paylaşım için yetkili kullanıcı gerekli')
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
  if (!snap.exists) return skip('Haber bulunamadı')
  const d = snap.data() as Record<string, unknown>
  if (str(d.status) !== 'published') return skip('Haber yayında değil')
  let slides: Array<{ kind: 'video' | 'image'; url: string }>
  try {
    const { buildVideoCarouselForNews } = await import('@/lib/reels/reelService')
    slides = (await buildVideoCarouselForNews(newsId, { by: options.actorUid, ...(options.reelSignature ? { signature: options.reelSignature } : {}) })).slides
  } catch (err) {
    return skip(`Kaydırmalı video hazırlanamadı: ${safeErrorText(err).slice(0, 200)}`)
  }
  if (options.reelDeadlineAt && options.reelDeadlineAt - Date.now() < REEL_PUBLISH_MIN_MS) {
    return skip('Kareler hazırlandı ama bu denemede paylaşım süresi doldu. «Paylaş»a yeniden basın: hazır kareler kullanılır.')
  }
  const articleUrl = withSocialUtm(buildPublicArticleUrl(newsId, d), { platform, format: 'post', accountId }) ?? null
  const signed = !!options.reelSignature && options.reelSignature.mode !== 'nahaber'
  const caption = signed ? buildSignedReelCaption(d, options.reelSignature!) : buildReelCaption(d, articleUrl)
  const res = await publishToTarget({
    newsId,
    platform,
    format: 'post',
    mode: 'post',
    accountId,
    force: options.ledgerForce ?? options.force ?? false,
    acknowledgeUncertainRecordId: options.acknowledgeUncertainRecordId ?? null,
    acknowledgeUncertainAttemptId: options.acknowledgeUncertainAttemptId ?? null,
    actorUid: options.actorUid,
    trigger: options.trigger ?? 'studio',
    publish: async (t, attempt) => {
      const ig = t as InstagramPublishTarget
      if (!(await attempt.note({ publishSentAt: null }).catch(() => false))) return { success: false, error: 'Yayın kaydı yazılamadı; gönderilmedi' }
      const locationId = await resolveFacebookPlaceId(socialLocationFromDoc(d), ig.apiBase === FACEBOOK_GRAPH_BASE ? ig.accessToken : null)
      return publishInstagramMediaCarousel({ newsId, slides, caption, locationId }, ig, attempt)
    },
  })
  return { ok: res.success, newsId, skipped: false, title: str(d.title).slice(0, 120), reel: { attempted: true, [platform]: res, videoUrl: slides[0]!.url } }
}
