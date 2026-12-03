/**
 * İL AĞI — GET /api/admin/social/network/city?slug=antalya
 * O ilin son yayımlanmış haberleri ve il hesaplarına paylaşılmış olanların işareti (platform + saat).
 * Yalnız oturumdaki kullanıcının görebildiği il hesapları dikkate alınır; token/sır dönmez.
 */
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json } from '@/lib/social/accounts/connect/routeHelpers'
import { listAccountsForActor } from '@/lib/social/accounts/connect/flows'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { getCityNews } from '@/services/cityNewsService.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  const slug = (new URL(request.url).searchParams.get('slug') ?? '').trim().toLowerCase()
  const province = TURKISH_PROVINCES.find((p) => p.slug === slug)
  if (!province) return json({ error: 'Geçersiz il', code: 'invalid_city' }, 400)

  const [news, accounts] = await Promise.all([getCityNews(slug, 30).catch(() => []), listAccountsForActor(auth.actor)])
  const mine = accounts.filter((a) => a.ownership?.citySlug === slug)
  const shared = new Map<string, Array<{ platform: string; at: number }>>()
  if (mine.length) {
    const col = getAdminFirestore().collection(Collections.SOCIAL_PUBLISH_RECORDS)
    const ids = mine.map((a) => a.id)
    for (let i = 0; i < ids.length; i += 10) {
      const snap = await col.where('accountId', 'in', ids.slice(i, i + 10)).limit(300).get()
      for (const d of snap.docs) {
        const r = d.data() as { newsId?: string; platform?: string; updatedAt?: number }
        if (!r.newsId || (d.data() as { status?: string }).status !== 'succeeded') continue
        const list = shared.get(r.newsId) ?? []
        list.push({ platform: String(r.platform ?? ''), at: typeof r.updatedAt === 'number' ? r.updatedAt : 0 })
        shared.set(r.newsId, list)
      }
    }
  }
  return json(
    {
      city: { slug, name: province.name },
      accounts: mine.map((a) => ({ id: a.id, platform: a.platform, name: a.displayName })),
      news: news.slice(0, 30).map((n) => ({
        id: n.id,
        title: n.title,
        url: `/haber/${n.slug}`,
        image: n.imageUrl ?? null,
        category: n.category ?? null,
        publishedAt: n.publishedAt ?? n.createdAt ?? null,
        shared: shared.get(n.id) ?? [],
      })),
    },
    200,
  )
}
