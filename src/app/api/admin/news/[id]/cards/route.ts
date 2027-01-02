/**
 * HABER → KART ŞABLONU («Şablona gönder» paneli)
 *   GET  ?template=&aspect=           → önerilen şablon, kart içeriği, eksik içerik uyarısı, paylaşılabilir hesaplar
 *   POST { action:'render', template, aspect, signature, edits? } → kartları çizer, Storage'a koyar → { key, urls }
 *   POST { action:'share', key, accountId }                       → hazır kartları TEK hesaba (Instagram tek / kaydırmalı,
 *        Facebook yalnız tek görsel; format 'story' → tek kartı hikâye olarak; caption → editörün açıklaması) ortak paylaşım kaydı (ledger) üzerinden gönderir; aynı kartlar aynı hesaba iki kez gitmez.
 *   GET  ?job=…                       → paylaşım işinin durumu (yalnız başlatan)
 * Yalnız sosyal hesap yöneticileri; il yöneticisi yalnız yetkili olduğu hesapları görür (listManualTargetAccounts).
 */
import { cardTextWarnings, editedCaption } from '@/lib/newsCards/newsCardText'
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { actorFromCms } from '@/lib/social/accounts/actor'
import { platformImplementsCarousel, publishableKinds } from '@/lib/social/accounts/capabilities'
import { listManualTargetAccounts, manualTargetCheck } from '@/lib/social/accounts/manualTargets'
import { unresolvedCardShare } from '@/lib/social/accounts/cardLedger'
import { publishToTarget } from '@/lib/social/accounts/targetedPublish'
import type { FacebookPublishTarget, InstagramPublishTarget } from '@/lib/social/accounts/targetTypes'
import type { SocialPublishPayload } from '@/lib/social/types'
import { publishInstagramStory, publishToInstagram } from '@/lib/social/instagram'
import { publishFacebookStory, publishToFacebook } from '@/lib/social/facebook'
import { buildReelCaption, reelSeoHashtags } from '@/lib/social/reelPublish'
import { buildPublicArticleUrl } from '@/lib/social/articleUrl'
import { withSocialUtm } from '@/lib/social/utm'
import { isReelJobId, readReelJob, reelJobId, startReelJob } from '@/lib/reels/reelJobs'
import { NEWS_CARD_INFO, NEWS_CARD_TEMPLATES, cardAspectProblem, isCardAspect, isNewsCardTemplate, parseSignature, type CardAspectId } from '@/lib/newsCards/newsCardModel'
import { cardTemplateBlocks, cardsFor, cardsNeedReview, loadNewsForCards, newsOwnImages, renderNewsCardsAndStore, storedCardSet, type NewsForCards } from '@/lib/newsCards/newsCardStore'
import { CARD_THEMES } from '@/lib/newsCards/newsCardDraw'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

type Ctx = { params: Promise<{ id: string }> }
const storyOf = (v: unknown) => v === 'story'

function shareProblem(platform: string, kinds: string[], n: number, story = false): string | null {
  if (story) return !kinds.includes('story') ? 'Bu hesap hikâye desteklemiyor' : n > 1 ? 'Hikâye tek kartla paylaşılır' : null
  if (!kinds.includes('image_post')) return 'Bu hesap görselli gönderi desteklemiyor'
  if (n > 1 && !(platform === 'instagram' && platformImplementsCarousel('instagram') && kinds.includes('carousel_post')))
    return platform === 'facebook' ? "Facebook'ta kaydırmalı yok — tek kartlık şablon seçin" : 'Bu hesap kaydırmalı gönderi desteklemiyor'
  if (n > 10) return 'Kaydırmalı en fazla 10 kare'
  return null
}

/** Hesabın bu haberi, bu biçimde ve bu oranda alıp alamayacağı; kapsam denetimi öbür elle paylaşım uçlarıyla aynıdır. */
async function accountsFor(ctx: Parameters<typeof actorFromCms>[1] & { uid: string }, news: { id: string; data: Record<string, unknown> }, frames: number, story = false, aspect: CardAspectId | null = null) {
  const actor = actorFromCms(ctx.uid, ctx)
  const list = await listManualTargetAccounts(actor)
  const now = Date.now()
  return list
    .filter((a) => (a.platform === 'instagram' || a.platform === 'facebook') && a.status === 'active' && a.connectionMethod !== 'legacy')
    .map((a) => {
      const scope = manualTargetCheck(actor, a, news, [story ? 'story' : 'post'], now)
      const reason = shareProblem(a.platform, publishableKinds(a), frames, story) ?? (aspect ? cardAspectProblem(story ? 'story' : 'post', aspect, a.platform) : null) ?? (scope.ok ? null : scope.reason)
      return { accountId: a.id, platform: a.platform as 'instagram' | 'facebook', displayName: a.displayName, username: a.username ?? null, selectable: !reason, reason }
    })
}

export async function GET(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const url = new URL(request.url)
  const job = url.searchParams.get('job')
  if (job !== null) {
    if (!isReelJobId(job)) return json({ error: 'job geçersiz' }, 400)
    const j = await readReelJob(job)
    if (!j || j.by !== auth.ctx.uid) return json({ error: 'İş bulunamadı' }, 404)
    return json({ job: { jobId: j.jobId, status: j.status, result: j.result, error: j.error, httpStatus: j.httpStatus } })
  }
  const newsId = (await params).id
  const n = await loadNewsForCards(newsId)
  if (!n) return json({ error: 'Haber bulunamadı', code: 'not_found' }, 404)
  const tq = url.searchParams.get('template')
  const r = cardsFor(n, isNewsCardTemplate(tq) ? tq : null)
  const blocks = cardTemplateBlocks(n)
  const frames = r.template === 'saglik-seti' ? Math.min(10, 2 + Math.max(1, r.content.items.length)) : 1
  return json({
    // blocked: şablon bu habere uygun değilse açık nedeni (panel düğmeyi kapatır ve nedeni gösterir)
    templates: NEWS_CARD_TEMPLATES.map((id) => ({ id, label: NEWS_CARD_INFO[id].label, desc: NEWS_CARD_INFO[id].desc, set: NEWS_CARD_INFO[id].set, blocked: blocks[id] })),
    template: r.template,
    suggested: r.suggested,
    content: r.content,
    problem: r.problem,
    textWarnings: cardTextWarnings(r.content),
    blocked: r.blocked,
    sensitive: n.sensitive,
    review: cardsNeedReview(n),
    published: n.status === 'published',
    // Telefon: görsel yalnız haberin kendi görsellerinden seçilir, açıklama paylaşmadan önce düzeltilir
    images: newsOwnImages(n.doc).slice(0, 12),
    caption: buildReelCaption(n.doc, buildPublicArticleUrl(newsId, n.doc)),
    // Telefon: her şablonun küçük resmi bu haberin o şablondaki gerçek içeriğiyle çizilir (ek okuma yok)
    contents: Object.fromEntries(NEWS_CARD_TEMPLATES.filter((id) => !blocks[id]).map((id) => [id, cardsFor(n, id).content])),
    accounts: await accountsFor(auth.ctx, { id: newsId, data: n.doc }, frames, storyOf(url.searchParams.get('format'))),
  })
}

export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const newsId = (await params).id
  const body = await readJsonBody(request)
  const n = await loadNewsForCards(newsId)
  if (!n) return json({ error: 'Haber bulunamadı', code: 'not_found' }, 404)

  if (body.action === 'render') {
    if (!isNewsCardTemplate(body.template)) return json({ error: 'Şablon geçersiz', code: 'invalid' }, 400)
    const aspect = body.aspect === undefined ? '4:5' : body.aspect
    if (!isCardAspect(aspect)) return json({ error: 'Oran geçersiz', code: 'invalid' }, 400)
    const story = storyOf(body.format)
    // Biçimi söyleyen istekte uyumsuz oran hiç çizilmez; söylemeyen masaüstü panelinde hesap başına denetlenir
    const mismatch = body.format === undefined ? null : cardAspectProblem(story ? 'story' : 'post', aspect)
    if (mismatch) return json({ error: mismatch, code: 'format_mismatch' }, 409)
    if (story && NEWS_CARD_INFO[body.template].set) return json({ error: 'Hikâye tek kartla paylaşılır', code: 'format_mismatch' }, 409)
    const theme = (body.edits as { theme?: unknown } | null | undefined)?.theme
    if (theme !== undefined && !(typeof theme === 'string' && Object.hasOwn(CARD_THEMES, theme))) return json({ error: 'Kart stili geçersiz', code: 'invalid' }, 400)
    const r = cardsFor(n, body.template, body.edits)
    // Uygunsuz şablon sunucuda da çizilmez (panel dışından gelen istek dahil).
    if (r.blocked) return json({ error: r.blocked.reason, code: 'template_unfit', suggested: r.suggested }, 409)
    try {
      const out = await renderNewsCardsAndStore(newsId, r.template, r.content, aspect, parseSignature(body.signature))
      return json({ ...out, problem: r.problem, content: r.content, accounts: await accountsFor(auth.ctx, { id: newsId, data: n.doc }, out.urls.length, story, aspect) })
    } catch (err) {
      console.warn('[news-cards] render failed:', err instanceof Error ? err.message : 'unknown')
      return json({ error: 'Kartlar çizilemedi', code: 'render_failed' }, 500)
    }
  }

  if (body.action === 'share') {
    if (n.status !== 'published') return json({ error: 'Haber yayında değil', code: 'not_published' }, 409)
    const key = typeof body.key === 'string' ? body.key : ''
    const { urls, meta } = await storedCardSet(newsId, key)
    // Bilgisi olmayan eski dosyanın oranı ve şablonu doğrulanamaz; yeniden hazırlanması istenir
    if (!urls.length || !meta) return json({ error: 'Önce kartları üretin', code: 'no_cards' }, 409)
    if (body.template !== undefined && body.template !== meta.template) return json({ error: 'Seçili şablon hazır kartla aynı değil; kartı yeniden hazırlayın', code: 'stale' }, 409)
    if (body.digest !== undefined && body.digest !== meta.digest) return json({ error: 'Onayladığınız görsel değişmiş; kartı yeniden hazırlayıp bakın', code: 'stale' }, 409)
    const unfit = cardTemplateBlocks(n)[meta.template]
    if (unfit) return json({ error: unfit, code: 'template_unfit' }, 409)
    const story = storyOf(body.format)
    const format = story ? 'story' : 'post'
    const mismatch = cardAspectProblem(format, meta.aspect, 'facebook')
    if (mismatch) return json({ error: mismatch, code: 'format_mismatch' }, 409)
    const acc = (await accountsFor(auth.ctx, { id: newsId, data: n.doc }, urls.length, story, meta.aspect)).find((a) => a.accountId === body.accountId)
    if (!acc) return json({ error: 'Bu hesap kullanılamaz', code: 'account_unavailable' }, 409)
    if (!acc.selectable) return json({ error: acc.reason, code: 'not_allowed' }, 409)
    const ledgerId = `card_${newsId}_${key.slice(0, 12)}`.slice(0, 128)
    if (await unresolvedCardShare(newsId, acc.accountId, ledgerId)) return json({ error: 'Bu haberin bu hesaba önceki gönderimi sonuçlanmadı ya da belirsiz. Önce platformda kontrol edin.', code: 'uncertain_previous_attempt' }, 409)
    const plainUrl = buildPublicArticleUrl(newsId, n.doc)
    const articleUrl = withSocialUtm(plainUrl, { platform: acc.platform, format, accountId: acc.accountId }) ?? null
    const caption = editedCaption(body.caption, plainUrl, articleUrl) ?? buildReelCaption(n.doc, articleUrl)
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
    const uid = auth.ctx.uid
    const job = await startReelJob({
      jobId: reelJobId(['ncshare', newsId, key, acc.accountId, ...(story ? ['story'] : [])]),
      kind: 'share',
      newsId: ledgerId,
      by: uid,
      run: async () => {
        const res = await publishToTarget({
          newsId: ledgerId,
          platform: acc.platform,
          format,
          mode: format,
          accountId: acc.accountId,
          force: false,
          actorUid: uid,
          trigger: 'studio_cards',
          publish: (t) =>
            acc.platform === 'instagram'
              ? (story ? publishInstagramStory : publishToInstagram)(payload, t as InstagramPublishTarget)
              : (story ? publishFacebookStory : publishToFacebook)(payload, t as FacebookPublishTarget),
        })
        return { result: { result: res, platform: acc.platform, accountId: acc.accountId, format, cards: urls.length }, httpStatus: res.success ? 200 : 502 }
      },
    })
    return json({ job }, 202)
  }
  return json({ error: 'İşlem geçersiz', code: 'invalid' }, 400)
}
