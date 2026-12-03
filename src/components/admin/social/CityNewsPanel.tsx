'use client'

/** İL AĞI — haritada tıklanan ilin son haberleri; il hesaplarına paylaşılanlar «Paylaşıldı» etiketli. */
import { useEffect, useState } from 'react'
import { CheckCircle2, ExternalLink, Loader2, X } from 'lucide-react'
import { socialApi } from '@/components/social/socialClient'
import { PLATFORM_LABEL } from '@/components/social/socialClient'

type CityNews = {
  city: { slug: string; name: string }
  accounts: Array<{ id: string; platform: string; name: string }>
  news: Array<{ id: string; title: string; url: string; image: string | null; category: string | null; publishedAt: string | null; shared: Array<{ platform: string; at: number }> }>
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const hm = (ms: number) => (ms ? new Date(ms).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

export function CityNewsPanel({ slug, onClose }: { slug: string; onClose: () => void }) {
  const [data, setData] = useState<CityNews | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [onlyShared, setOnlyShared] = useState(false)
  useEffect(() => {
    setData(null)
    setErr(null)
    void socialApi<CityNews>(`/api/admin/social/network/city?slug=${encodeURIComponent(slug)}`).then((r) => (r.ok ? setData(r.data) : setErr(r.error)))
  }, [slug])
  const list = data ? data.news.filter((n) => !onlyShared || n.shared.length) : []
  const sharedCount = data ? data.news.filter((n) => n.shared.length).length : 0
  return (
    <section className="rounded-xl border border-blue-300 bg-[rgb(var(--color-card))] p-3 dark:border-blue-800">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold">{data?.city.name ?? slug}</h2>
        {data ? (
          <span className="text-xs text-[rgb(var(--color-muted))]">
            {data.news.length} haber · {sharedCount} paylaşıldı · {data.accounts.length ? data.accounts.map((a) => `${PLATFORM_LABEL[a.platform as keyof typeof PLATFORM_LABEL] ?? a.platform}: ${a.name}`).join(', ') : 'bağlı il hesabı yok'}
          </span>
        ) : null}
        <label className="ml-auto flex items-center gap-1 text-xs">
          <input type="checkbox" checked={onlyShared} onChange={(e) => setOnlyShared(e.target.checked)} /> Yalnız paylaşılanlar
        </label>
        <button type="button" onClick={onClose} aria-label="Kapat" className="rounded p-1 hover:bg-[rgb(var(--color-surface))]">
          <X className="h-4 w-4" />
        </button>
      </div>
      {err ? <p className="text-sm text-red-600">{err}</p> : null}
      {!data && !err ? (
        <p className="flex items-center gap-2 text-sm text-[rgb(var(--color-muted))]"><Loader2 className="h-4 w-4 animate-spin" /> Haberler yükleniyor…</p>
      ) : null}
      {data && !list.length ? <p className="text-sm text-[rgb(var(--color-muted))]">{onlyShared ? 'Bu ilde paylaşılan haber yok.' : 'Bu il için yayında haber yok.'}</p> : null}
      <ul className="max-h-[460px] divide-y divide-[rgb(var(--color-border))] overflow-auto">
        {list.map((n) => (
          <li key={n.id} className="flex items-center gap-3 py-2">
            {n.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={n.image} alt="" className="h-12 w-16 shrink-0 rounded-md object-cover" loading="lazy" />
            ) : (
              <span className="h-12 w-16 shrink-0 rounded-md bg-[rgb(var(--color-surface))]" />
            )}
            <div className="min-w-0 flex-1">
              <a href={n.url} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-semibold hover:underline">
                {n.title} <ExternalLink className="inline h-3 w-3 opacity-50" />
              </a>
              <p className="text-[11px] text-[rgb(var(--color-muted))]">{[n.category, when(n.publishedAt)].filter(Boolean).join(' · ')}</p>
            </div>
            {n.shared.length ? (
              <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" title={n.shared.map((s) => `${s.platform} · ${hm(s.at)}`).join('\n')}>
                <CheckCircle2 className="mr-0.5 inline h-3 w-3" />
                Paylaşıldı · {[...new Set(n.shared.map((s) => PLATFORM_LABEL[s.platform as keyof typeof PLATFORM_LABEL] ?? s.platform))].join(', ')}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
