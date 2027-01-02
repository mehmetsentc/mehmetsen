/**
 * PLANLI PAYLAŞIM
 *   GET   /api/admin/social/scheduled-shares[?accountId=] → kullanıcının paylaşabildiği hesaplardaki planlar (bekleyen + son sonuçlar)
 *   POST  { newsId, mode, dueAt, accountIds[], cardKey?, cardFrames?, caption? } → planla (hesap başına bir iş)
 *   PATCH { id, cancel: true } | { id, dueAt } → iptal / saat değiştir
 * Yetki: elle paylaşımla aynı (il yöneticisi yalnız kendi hesapları). Video ve kart istemcide planlama anında hazırlanır.
 */
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json, readJsonBody } from '@/lib/social/accounts/connect/routeHelpers'
import { listManualTargetAccounts, manualTargetsForNews } from '@/lib/social/accounts/manualTargets'
import { createScheduledShares, listScheduledShares, updateScheduledShare } from '@/lib/social/scheduledShares'
import { SCHEDULED_MODES, type ScheduledMode } from '@/lib/social/scheduledShareModel'
import { storedCardSet, type StoredCardSet } from '@/lib/newsCards/newsCardStore'
import { CARD_PLATFORM_REASON, cardAspectProblem } from '@/lib/newsCards/newsCardModel'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NEWS_RE = /^[A-Za-z0-9_-]{4,128}$/

export async function GET(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  const [jobs, accounts] = await Promise.all([listScheduledShares(), listManualTargetAccounts(auth.actor)])
  // Social Studio account workspace: ?accountId= narrows the list on the server.
  const only = new URL(request.url).searchParams.get('accountId')
  const mine = new Map(accounts.filter((a) => !only || a.id === only).map((a) => [a.id, a]))
  const since = Date.now() - 14 * 24 * 3600_000
  const items = jobs
    .filter((j) => mine.has(j.accountId) && ((j.scheduledAt ?? 0) >= since || j.status === 'queued' || j.status === 'processing'))
    .map((j) => {
      const a = mine.get(j.accountId)!
      return {
        id: j.id,
        newsId: j.newsId,
        newsTitle: j.newsTitle,
        mode: (j.payload?.mode as ScheduledMode) ?? j.format,
        platform: j.platform,
        accountId: j.accountId,
        accountName: a.username ? `${a.displayName} (@${a.username})` : a.displayName,
        dueAt: j.scheduledAt,
        status: j.status,
        error: j.errorMessage,
        externalPostId: j.externalPostId,
        updatedAt: j.updatedAt,
      }
    })
    .sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
  return json({ items })
}

/** Saati gelince kesin reddedilecek hedef planlanmaz; neden hemen söylenir. */
function cardTargetProblem(platform: string, mode: ScheduledMode, cards: StoredCardSet): string | null {
  if (platform !== 'instagram' && platform !== 'facebook') return CARD_PLATFORM_REASON
  if (cards.urls.length > 1 && (platform === 'facebook' || mode === 'story')) return 'Bu hesap birden çok kareli kartı almıyor'
  return cards.meta ? cardAspectProblem(mode === 'story' ? 'story' : 'post', cards.meta.aspect, platform) : null
}

export async function POST(request: Request) {
  const auth = await requireActor(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const newsId = typeof body.newsId === 'string' ? body.newsId.trim() : ''
  const mode = SCHEDULED_MODES.includes(body.mode as ScheduledMode) ? (body.mode as ScheduledMode) : null
  const ids = Array.isArray(body.accountIds) ? [...new Set(body.accountIds.filter((x): x is string => typeof x === 'string'))].slice(0, 30) : []
  const cardKey = typeof body.cardKey === 'string' && /^[a-f0-9]{20}$/.test(body.cardKey) ? body.cardKey : null
  if (!NEWS_RE.test(newsId) || !mode || !ids.length) return json({ error: 'Haber, biçim ve en az bir hesap gerekli', code: 'invalid' }, 400)
  if (mode === 'post' && !cardKey) return json({ error: 'Gönderi planı için kart önce üretilmeli', code: 'invalid' }, 400)
  const cards = cardKey ? await storedCardSet(newsId, cardKey) : null
  if (cards && !cards.urls.length) return json({ error: 'Kart dosyası bulunamadı; kartı yeniden hazırlayın', code: 'no_cards' }, 409)
  const r = await manualTargetsForNews(auth.actor, newsId, [mode], Date.now())
  if (!r.ok) return json({ error: r.code, code: r.code }, r.status)
  const opts = new Map(r.options.map((o) => [o.accountId, o]))
  const targets = []
  const rejected: Array<{ accountId: string; reason: string }> = []
  for (const id of ids) {
    const o = opts.get(id)
    if (!o) rejected.push({ accountId: id, reason: 'Bu hesap bu haber için kullanılamaz' })
    else if (!o.selectable) rejected.push({ accountId: id, reason: o.reason ?? 'Hesap seçilemez' })
    else if (cards && cardTargetProblem(o.platform, mode, cards)) rejected.push({ accountId: id, reason: cardTargetProblem(o.platform, mode, cards)! })
    else targets.push({ platform: o.platform, accountId: o.accountId, accountName: o.username ? `${o.displayName} (@${o.username})` : o.displayName })
  }
  if (!targets.length) return json({ error: rejected[0]?.reason ?? 'Uygun hesap yok', code: 'no_targets', rejected }, 409)
  const news = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
  try {
    const res = await createScheduledShares({
      uid: auth.actor.uid,
      newsId,
      newsTitle: String(news.get('title') ?? ''),
      mode,
      dueAt: Number(body.dueAt),
      targets,
      cardKey,
      cardFrames: cards ? Math.min(10, cards.urls.length) : 1,
      caption: typeof body.caption === 'string' ? body.caption.trim().slice(0, 2200) || null : null,
      now: Date.now(),
    })
    return json({ ...res, rejected: [...rejected, ...res.rejected] })
  } catch (e) {
    return json({ error: (e as Error).message, code: 'invalid' }, 400)
  }
}

export async function PATCH(request: Request) {
  const auth = await requireActor(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const id = typeof body.id === 'string' ? body.id : ''
  if (!/^plan__[A-Za-z0-9_-]{4,300}$/.test(id)) return json({ error: 'Plan bulunamadı', code: 'not_found' }, 404)
  const accounts = await listManualTargetAccounts(auth.actor)
  const doc = await getAdminFirestore().collection(Collections.SMM_QUEUE).doc(id).get()
  if (!doc.exists || !accounts.some((a) => a.id === doc.get('accountId'))) return json({ error: 'Plan bulunamadı', code: 'not_found' }, 404)
  const r = await updateScheduledShare(auth.actor.uid, id, body.cancel === true ? { cancel: true } : { dueAt: Number(body.dueAt) }, Date.now())
  return r.ok ? json({ ok: true }) : json({ error: r.message, code: 'rejected' }, 409)
}
