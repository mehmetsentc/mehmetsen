import Link from 'next/link'
import { History } from 'lucide-react'
import type { Post } from '@/types/post'
import { ROUTES } from '@/constants/routes'
import { buildStoryTimeline, formatTrDate } from '@/lib/news/storyLinks'

/**
 * OLAYIN GELİŞMELERİ — aynı olayın haberleri tarih sırasıyla (önceki haberler, bu haber,
 * sonraki gelişmeler). Bağlantı yoksa hiçbir şey çizmez. Sunucu bileşeni, JS yok.
 */
export function ArticleStoryTimeline({ post }: { post: Post }) {
  const items = buildStoryTimeline(
    { id: post.id, title: post.title, slug: post.slug, publishedAt: post.publishedAt },
    post.relatedNews ?? [],
    post.storyDevelopments ?? [],
  )
  if (items.length < 2) return null
  const hasLater = items.some((i) => i.kind === 'later')
  return (
    <aside
      aria-label="Olayın gelişmeleri"
      className="my-8 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5"
      data-testid="article-story-timeline"
    >
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">
        <History className="h-4 w-4" aria-hidden />
        {hasLater ? 'Olayın gelişmeleri · yeni gelişme var' : 'Olayın gelişmeleri'}
      </h2>
      <ol className="relative space-y-3 border-l border-[rgb(var(--color-border))] pl-4">
        {items.map((it) => {
          const date = it.publishedAt ? formatTrDate(it.publishedAt) : ''
          const label = it.kind === 'current' ? 'Bu haber' : it.kind === 'later' ? 'Yeni gelişme' : 'Önceki haber'
          return (
            <li key={it.id} className="relative">
              <span
                aria-hidden
                className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${
                  it.kind === 'current'
                    ? 'bg-[rgb(var(--color-brand))]'
                    : it.kind === 'later'
                      ? 'bg-emerald-500'
                      : 'bg-[rgb(var(--color-muted))]'
                }`}
              />
              <p className="text-xs text-[rgb(var(--color-muted))]">
                {date ? `${date} · ` : ''}
                <span className={it.kind === 'later' ? 'font-semibold text-emerald-600 dark:text-emerald-400' : ''}>{label}</span>
              </p>
              {it.kind === 'current' || !it.slug ? (
                <p className={`text-sm leading-snug ${it.kind === 'current' ? 'font-semibold text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-text))]'}`}>
                  {it.title}
                </p>
              ) : (
                <Link
                  prefetch={false}
                  href={ROUTES.NEWS_DETAIL(it.slug)}
                  className="text-sm font-medium leading-snug text-[rgb(var(--color-brand))] hover:underline"
                >
                  {it.title}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
