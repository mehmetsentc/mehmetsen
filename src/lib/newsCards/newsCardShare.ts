import 'server-only'

/**
 * Haber kartı gönderisi — depoda hazır kartları (news-cards/{haber}/{anahtar}-N.jpg) tek hesaba gönderir.
 * Planlı paylaşımda saatinde çağrılır; Haberler ekranındaki «Kart» paylaşımıyla aynı defter kimliği ve açıklama.
 */
import { publishToTarget } from '@/lib/social/accounts/targetedPublish'
import type { FacebookPublishTarget, InstagramPublishTarget } from '@/lib/social/accounts/targetTypes'
import type { SocialPublishPayload } from '@/lib/social/types'
import { publishToInstagram } from '@/lib/social/instagram'
import { publishToFacebook } from '@/lib/social/facebook'
import { buildReelCaption, reelSeoHashtags } from '@/lib/social/reelPublish'
import { buildPublicArticleUrl } from '@/lib/social/articleUrl'
import { withSocialUtm } from '@/lib/social/utm'
import { loadNewsForCards, storedCards } from './newsCardStore'

export async function publishStoredCards(input: { newsId: string; key: string; platform: 'instagram' | 'facebook'; accountId: string; actorUid: string; trigger: string }): Promise<{ success: boolean; code?: string | null; error?: string | null; platformId?: string | null; ledgerStatus?: string | null }> {
  if (input.platform !== 'instagram' && input.platform !== 'facebook') return { success: false, code: 'unsupported', error: 'Kart gönderisi yalnız Instagram ve Facebook' }
  const n = await loadNewsForCards(input.newsId)
  if (!n) return { success: false, code: 'news_removed', error: 'Haber bulunamadı' }
  if (n.status !== 'published') return { success: false, code: 'not_published', error: 'Haber yayında değil' }
  const urls = await storedCards(input.newsId, input.key)
  if (!urls.length) return { success: false, code: 'no_cards', error: 'Planlanan kart dosyası bulunamadı' }
  if (urls.length > 1 && input.platform === 'facebook') return { success: false, code: 'no_carousel', error: "Facebook'ta kaydırmalı yok" }
  const ledgerId = `card_${input.newsId}_${input.key.slice(0, 12)}`.slice(0, 128)
  const articleUrl = withSocialUtm(buildPublicArticleUrl(input.newsId, n.doc), { platform: input.platform, format: 'post', accountId: input.accountId }) ?? null
  const caption = buildReelCaption(n.doc, articleUrl)
  const payload: SocialPublishPayload = {
    newsId: ledgerId,
    title: n.input.title,
    description: caption,
    exactCaption: caption,
    imageUrl: urls[0]!,
    ...(urls.length > 1 ? { imageUrls: urls, imageMode: 'carousel' as const } : { imageMode: 'single' as const }),
    hashtags: reelSeoHashtags(n.doc),
    aiRewrite: false,
    ...(articleUrl ? { articleUrl } : {}),
  }
  const res = await publishToTarget({
    newsId: ledgerId,
    platform: input.platform,
    format: 'post',
    mode: 'post',
    accountId: input.accountId,
    force: false,
    actorUid: input.actorUid,
    trigger: input.trigger,
    publish: (t) => (input.platform === 'instagram' ? publishToInstagram(payload, t as InstagramPublishTarget) : publishToFacebook(payload, t as FacebookPublishTarget)),
  })
  const r = res as unknown as { success: boolean; code?: string; error?: string; platformId?: string; ledgerStatus?: string }
  return { success: !!r.success, code: r.code ?? null, error: r.error ?? null, platformId: r.platformId ?? null, ledgerStatus: r.ledgerStatus ?? null }
}
