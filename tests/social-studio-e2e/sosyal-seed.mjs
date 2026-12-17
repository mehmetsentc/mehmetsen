/**
 * Yeni Sosyal Stüdyo (/admin/sosyal) tarayıcı testi için SENTETİK veri. Yalnız 127.0.0.1 emülatörü.
 * Her ad «TEST» içerir; gerçek hesap, kişi, mesaj ya da yorum yoktur.
 */
import { db } from './studio-seed.mjs'

const now = Date.now()
const H = 3600_000
const IG_ALL = ['instagram_business_basic', 'instagram_business_content_publish', 'instagram_business_manage_messages', 'instagram_business_manage_comments', 'instagram_business_manage_insights']
const IG_BASIC = ['instagram_business_basic', 'instagram_business_content_publish']

export const CENTRAL = [
  // id, ad, kullanıcı adı, il, izinler
  ['instagram_5101', 'TEST Çanakkale Haber', 'test.canakkale', 'canakkale', IG_ALL],
  ['instagram_5102', 'TEST İzmir Haber', 'test.izmir', 'izmir', IG_BASIC],
  ['instagram_5103', 'TEST Uzun Adlı Bir Hesap — Taşma Denemesi İçin Çok Uzun Görünen Ad', 'test.cok.uzun.kullanici.adi.tasma.denemesi', 'van', IG_ALL],
  ['facebook_5201', 'TEST Ankara Sayfası', 'test.ankara', 'ankara', ['pages_manage_posts', 'pages_show_list', 'pages_read_engagement']],
  ['threads_5301', 'TEST Merkez Threads', 'test.merkez', null, ['threads_basic', 'threads_content_publish']],
]
const SUB = { facebook: ['pageId', 'facebook_login'], instagram: ['igUserId', 'instagram_login'], threads: ['threadsUserId', 'threads_oauth'] }

export async function seedSosyal() {
  for (const c of ['socialConversations', 'socialMessages', 'socialComments', 'socialEngagement', 'news'])
    for (const d of (await db.collection(c).get()).docs) await d.ref.delete()
  for (const [id, name, username, city, perms] of CENTRAL) {
    const [platform, externalId] = id.split('_')
    const [key, connectionMethod] = SUB[platform]
    await db.collection('socialAccounts').doc(id).set({
      platform, externalId, [platform]: { [key]: externalId }, displayName: name, username, status: id === 'instagram_5102' ? 'needs_reauth' : 'active', connectionMethod,
      ownership: city ? { citySlug: city, publisherId: null } : { citySlug: null, publisherId: null, central: true },
      tokenExpiresAt: null, tokenExpiryVerified: true, grantedPermissions: perms, permissionsVerifiedAt: now - 2 * H, connectedBy: 'seed', connectedAt: now - 30 * 24 * H, createdAt: now, updatedAt: now,
    })
  }
  // Haberler (görsel adresi bilerek dış alan: test ortamında yüklenmez → «görsel hatası» durumu)
  const news = [
    ['test_news_1', 'TEST Haber: Çanakkale’de yeni sahil yolu açıldı'],
    ['test_news_2', 'TEST Haber: Ankara’da kar yağışı uyarısı'],
    ['test_news_3', 'TEST Haber: Van Gölü kıyısında kuş göçü başladı — uzun başlık taşma denemesi için yazılmış bir cümle'],
  ]
  for (const [id, title] of news)
    await db.collection('news').doc(id).set({ title, slug: id.replaceAll('_', '-'), status: 'published', publishedAt: new Date(now - 5 * H).toISOString(), imageUrl: `https://images.example.invalid/${id}.jpg`, categoryId: 'gundem', createdAt: now })
  // Yayın kaydı + etkileşim
  const ledger = [
    ['test_news_1', 'instagram_5101', 'post', 'succeeded', { likes: 120, comments: 3, views: 2400 }],
    ['test_news_2', 'facebook_5201', 'post', 'succeeded', { likes: 40, comments: 1 }],
    ['test_news_3', 'instagram_5101', 'reel', 'uncertain', null],
    ['test_news_2', 'instagram_5101', 'story', 'failed', null],
  ]
  for (const [newsId, accountId, format, status, metrics] of ledger) {
    const lid = `${newsId}__${accountId}__${format}`
    const platform = accountId.split('_')[0]
    await db.collection('socialPublishRecords').doc(lid).set({ newsId, accountId, platform, format, status, externalPostId: status === 'succeeded' ? `ext_${lid}` : null, permalink: status === 'succeeded' ? `https://www.instagram.com/p/TEST${newsId}/` : null, publishedAt: status === 'succeeded' ? now - 4 * H : null, updatedAt: now - 4 * H, createdAt: now - 4 * H, lastTrigger: 'manual', attempts: 1, errorCode: status === 'failed' ? 'meta_100' : null })
    if (metrics) await db.collection('socialEngagement').doc(newsId).set({ targets: { [lid]: { metrics, state: 'ok', missing: [], permalink: null, fetchedAt: now - H } }, updatedAt: now }, { merge: true })
  }
  // Konuşmalar: iki hesap, ayrı kişiler (izolasyon denetimi için)
  const conv = async (accountId, pid, name, msgs, extra = {}) => {
    const id = `${accountId}__${pid}`
    const last = msgs[msgs.length - 1]
    const lastIn = [...msgs].reverse().find((m) => m[0] === 'in')
    await db.collection('socialConversations').doc(id).set({ conversationId: id, accountId, platform: accountId.split('_')[0], participantId: pid, participantName: name, participantUsername: name.toLowerCase().replaceAll(' ', '.'), profileFetched: true, lastMessageAt: last[2], lastInboundAt: lastIn?.[2] ?? null, lastInboundText: lastIn?.[1] ?? '', preview: last[1], unread: last[0] === 'in' ? 1 : 0, status: 'open', updatedAt: last[2], ...extra })
    let i = 0
    for (const [dir, text, at] of msgs) await db.collection('socialMessages').doc(`${id}__m${i}`).set({ messageId: `${id}__m${i++}`, conversationId: id, accountId, platform: accountId.split('_')[0], direction: dir, text, attachments: dir === 'in' && i === 1 ? ['image'] : [], at, source: dir === 'out' ? 'editor' : 'platform' })
  }
  await conv('instagram_5101', '9001', 'TEST Okur Ayşe', [['in', 'TEST: Sahil yolu ne zaman trafiğe açılacak?', now - 3 * H], ['out', 'TEST cevap: Cuma günü açılacak.', now - 2.5 * H], ['in', 'TEST: Teşekkürler!', now - 2 * H]])
  await conv('instagram_5101', '9002', 'TEST Okur Mehmet', [['in', 'TEST: Haber linki açılmıyor.', now - 50 * H]])
  await conv('instagram_5103', '9003', 'TEST Okur Zeynep', [['in', 'TEST: Van haberi için fotoğraf göndermek istiyorum. Bu mesaj çok uzun bir metindir ve satır kırılmasını denemek için yazılmıştır; arayüz taşmamalı.', now - H]])
  await conv('instagram_5101', '9004', 'TEST Arşiv Kişi', [['in', 'TEST: eski konu', now - 80 * H]], { status: 'archived' })
  // Yorumlar: biri cevaplı, biri gizli
  const com = async (n, accountId, newsId, format, author, text, extra = {}) =>
    db.collection('socialComments').doc(`instagram_c${n}`).set({ commentId: `c${n}`, newsId, ledgerId: `${newsId}__${accountId}__${format}`, platform: accountId.split('_')[0], accountId, author, text, createdAt: now - n * H, fetchedAt: now - n * H, status: 'pending', permalink: null, ...extra })
  await com(1, 'instagram_5101', 'test_news_1', 'post', 'TEST takipçi 1', 'TEST yorum: Harika haber!')
  await com(2, 'instagram_5101', 'test_news_1', 'post', 'TEST takipçi 2', 'TEST yorum: Ne zaman bitecek?', { reply: { status: 'sent', text: 'TEST cevap: Bu ay.', at: now - H, errorCode: null } })
  await com(3, 'instagram_5101', 'test_news_1', 'post', 'TEST takipçi 3', 'TEST yorum: gizlenen', { hidden: true })
  await com(4, 'facebook_5201', 'test_news_2', 'post', 'TEST takipçi 4', 'TEST yorum: Ankara’dan selamlar')
  // Planlı paylaşımlar
  const plan = (n, accountId, newsId, title, dueAt, status = 'queued') =>
    db.collection('smmQueue').doc(`plan__${newsId}__${accountId}__${n}`).set({ kind: 'scheduled_share', newsId, newsTitle: title, accountId, platform: accountId.split('_')[0], format: 'post', payload: { mode: 'post' }, scheduledAt: dueAt, autoDueAt: status === 'queued' ? dueAt : null, status, attempts: 0, createdAt: now, updatedAt: now, history: [] })
  await plan(1, 'instagram_5101', 'test_news_2', 'TEST Plan: Kar uyarısı paylaşımı', now + 26 * H)
  await plan(2, 'facebook_5201', 'test_news_1', 'TEST Plan: Sahil yolu', now + 50 * H)
  await plan(3, 'instagram_5103', 'test_news_3', 'TEST Plan: Kuş göçü (başarısız)', now - 5 * H, 'failed')
}
