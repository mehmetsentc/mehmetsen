'use client'

/**
 * OLAYIN ÖNCEKİ HABERLERİ (10 Ara 2026) — «Haberi Düzenle» penceresinde bu haberin daha önce
 * yayımlanmış aynı olay haberlerini iliştirir. Açılınca aynı il / kategoride benzer haberleri önerir
 * (pipeline'ın gelişme kuralıyla); başlıktan arama da var. «Kaydet» ile:
 *  - haber sayfasında «Olayın gelişmeleri» kutusu,
 *  - eski haberde «Yeni gelişme» bağlantısı (yayındaysa),
 *  - AI editör, sosyal medya editörü ve Reels seslendirmesi olayın geçmişini bilir.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { History, Loader2, Plus, RefreshCw, Search, Sparkles, X } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { RELATED_NEWS_MAX, storyLinkFromPost } from '@/lib/news/relatedNews'
import { formatTrDate, type StoryLink } from '@/lib/news/storyLinks'
import type { Post } from '@/types/post'

export type StoryContext = { title: string; body: string; categoryId?: string; citySlug?: string; publishedAt?: number | null }

const dateOf = (l: StoryLink) => (l.publishedAt ? formatTrDate(l.publishedAt) : '')

export function RelatedNewsPicker({
  selfId,
  value,
  onChange,
  context,
  onRewrite,
  rewriting = false,
}: {
  selfId: string
  value: StoryLink[]
  onChange: (next: StoryLink[]) => void
  /** öneri için bu haberin başlığı, metni, kategorisi / ili */
  context: StoryContext
  /** Geçmiş eklendikten sonra metni AI editörle gelişme haberi olarak yeniden yazdırır (seslendirmeden önce) */
  onRewrite?: () => void
  rewriting?: boolean
}) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Post[]>([])
  const [loading, setLoading] = useState(false)
  const [suggested, setSuggested] = useState<StoryLink[] | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ctxRef = useRef(context)
  ctxRef.current = context

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    const term = q.trim()
    if (term.length < 2) {
      setResults([])
      return
    }
    timer.current = setTimeout(() => {
      setLoading(true)
      fetch(`/api/search?q=${encodeURIComponent(term)}&limit=10`)
        .then((r) => (r.ok ? r.json() : { posts: [] }))
        .then((d: { posts?: Post[] }) => setResults(Array.isArray(d.posts) ? d.posts : []))
        .catch(() => setResults([]))
        .finally(() => setLoading(false))
    }, 300)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [q])

  const suggest = useCallback(async () => {
    const c = ctxRef.current
    if (c.title.trim().length < 8) {
      setSuggested([])
      return
    }
    setSuggesting(true)
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch('/api/admin/news/story-candidates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ selfId, ...c, body: c.body.slice(0, 3000) }),
      })
      const d = res.ok ? ((await res.json()) as { items?: StoryLink[] }) : null
      setSuggested(Array.isArray(d?.items) ? d.items : [])
    } catch {
      setSuggested([])
    } finally {
      setSuggesting(false)
    }
  }, [selfId])

  // pencere açılınca bir kez öner (tek sınırlı sorgu)
  useEffect(() => {
    void suggest()
  }, [suggest])

  const chosen = new Set(value.map((v) => v.id))
  const full = value.length >= RELATED_NEWS_MAX
  const addLink = (l: StoryLink) => {
    if (full || chosen.has(l.id) || l.id === selfId) return
    onChange([...value, l])
  }
  const openSuggestions = (suggested ?? []).filter((s) => !chosen.has(s.id))

  return (
    <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3" data-testid="related-news-picker">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--color-text))]">
        <History className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />
        Olayın önceki haberleri
        <span className="font-normal text-[rgb(var(--color-muted))]">· {value.length}/{RELATED_NEWS_MAX}</span>
      </p>
      <p className="mb-2 text-[11px] leading-snug text-[rgb(var(--color-muted))]">
        Bu haber daha önce yayımladığımız bir olayın gelişmesiyse önceki haberleri ekleyin. Haber sayfasında «Olayın gelişmeleri» kutusu çıkar,
        eski habere «yeni gelişme» bağlantısı yazılır; AI editör, sosyal medya ve video seslendirmesi olayın geçmişini bilir ve eskiyi tekrar anlatmaz.
      </p>

      {value.length > 0 ? (
        <ol className="mb-2 space-y-1.5">
          {value.map((r) => (
            <li key={r.id} className="flex items-center gap-2 rounded-lg bg-[rgb(var(--color-card))] p-1.5">
              <span className="w-[86px] shrink-0 text-[11px] font-semibold tabular-nums text-[rgb(var(--color-muted))]">{dateOf(r) || '—'}</span>
              <span className="line-clamp-2 min-w-0 flex-1 text-xs font-medium text-[rgb(var(--color-text))]">{r.title}</span>
              <button type="button" onClick={() => onChange(value.filter((v) => v.id !== r.id))} className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950" aria-label="Önceki haberden çıkar">
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ol>
      ) : null}

      {value.length > 0 && onRewrite ? (
        <button
          type="button"
          onClick={onRewrite}
          disabled={rewriting}
          data-testid="related-news-rewrite"
          className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-2 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
          title="Başlık, spot ve metin yeni gelişmeyi anlatacak, olay kısa hatırlatılacak biçimde yeniden yazılır. Seslendirme ve video bu metinden üretilir."
        >
          <Sparkles className="h-3.5 w-3.5" />
          {rewriting ? 'AI editör yazıyor…' : 'AI ile gelişme haberi olarak yeniden yaz'}
        </button>
      ) : null}

      <div className="mb-2 rounded-lg border border-dashed border-amber-400/60 bg-amber-50/60 p-2 dark:bg-amber-950/20">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            <Sparkles className="h-3.5 w-3.5" /> Aynı olayla ilgili olabilecek haberler
          </span>
          <button type="button" onClick={() => void suggest()} disabled={suggesting} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:text-amber-300 dark:hover:bg-amber-900/40">
            {suggesting ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Yeniden ara
          </button>
        </div>
        {suggested === null || suggesting ? (
          <p className="text-[11px] text-[rgb(var(--color-muted))]">Aranıyor…</p>
        ) : openSuggestions.length === 0 ? (
          <p className="text-[11px] text-[rgb(var(--color-muted))]">Son 30 günde aynı il / kategoride benzer haber bulunamadı. Gerekirse aşağıdan başlıkla arayın.</p>
        ) : (
          <ul className="space-y-1">
            {openSuggestions.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => addLink(s)} disabled={full} className="flex w-full items-center gap-2 rounded-md p-1 text-left hover:bg-amber-100 disabled:opacity-50 dark:hover:bg-amber-900/40">
                  <span className="w-[86px] shrink-0 text-[11px] tabular-nums text-[rgb(var(--color-muted))]">{dateOf(s)}</span>
                  <span className="line-clamp-2 min-w-0 flex-1 text-xs text-[rgb(var(--color-text))]">{s.title}</span>
                  <Plus className="h-4 w-4 shrink-0 text-amber-700" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
          disabled={full}
          placeholder={full ? `En çok ${RELATED_NEWS_MAX} önceki haber eklenebilir` : 'Önceki haberi başlıktan ara…'}
          className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] py-2 pl-8 pr-8 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))] disabled:opacity-60"
        />
        {loading ? <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-blue-500" /> : null}
      </div>

      {results.length > 0 && !full ? (
        <ul className="mt-2 max-h-56 space-y-1 overflow-auto">
          {results
            .filter((p) => p.id !== selfId)
            .map((p) => {
              const l = storyLinkFromPost({ id: p.id, title: p.title, slug: p.slug, publishedAt: (p as { publishedAt?: unknown }).publishedAt, summary: p.summary })
              const on = chosen.has(p.id)
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => addLink(l)}
                    disabled={on}
                    className="flex w-full items-center gap-2 rounded-lg p-1.5 text-left hover:bg-blue-50 disabled:opacity-50 dark:hover:bg-blue-950"
                  >
                    <span className="w-[86px] shrink-0 text-[11px] tabular-nums text-[rgb(var(--color-muted))]">{dateOf(l)}</span>
                    <span className="line-clamp-2 min-w-0 flex-1 text-xs text-[rgb(var(--color-text))]">{p.title}</span>
                    {on ? <span className="text-[10px] font-semibold text-green-600">Eklendi</span> : <Plus className="h-4 w-4 text-blue-600" />}
                  </button>
                </li>
              )
            })}
        </ul>
      ) : null}
      {!loading && q.trim().length >= 2 && results.length === 0 ? <p className="mt-2 text-[11px] text-[rgb(var(--color-muted))]">Sonuç yok.</p> : null}
    </div>
  )
}
