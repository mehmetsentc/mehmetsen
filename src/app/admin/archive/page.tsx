'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'
import { Button } from '@/components/ui/Button'
import { ADMIN_FIELD } from '@/components/admin/ui/AdminTabs'
import { adminArchiveService, type AdminArchiveItem } from '@/services/adminArchiveService'
import { matchesText, patchQuery } from '@/lib/admin/urlFilters'
import { ARCHIVE_RANGES, archiveRange, archiveRangeLabel, archivedSince, type ArchiveRangeId } from '@/lib/admin/archiveRange'
import { cn } from '@/lib/utils'
import type { QueryDocumentSnapshot } from 'firebase/firestore'

/** Okuma hatasının editöre gösterilecek nedeni (bilinmiyorsa null). */
function archiveErrorReason(err: unknown): string | null {
  const code = String((err as { code?: unknown } | null)?.code ?? '')
  if (code === 'permission-denied') return 'Bu arşivi görme yetkiniz yok.'
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'Sunucuya ulaşılamadı. Bağlantınızı denetleyip yeniden deneyin.'
  // Servisin zaman aşımı iletisi başlıkla aynı; yinelemeyelim.
  if (err instanceof Error && err.message && err.message !== 'Arşiv yüklenemedi') return err.message
  return null
}

type LoadError = { reason: string | null; more: boolean }

/** Süzgeç adres çubuğuna yazılır; öbür parametreler korunur, değişiklik yoksa hiçbir şey yazılmaz. */
function writeArchiveQuery(patch: Record<string, string>) {
  const current = new URLSearchParams(window.location.search).toString()
  const next = patchQuery(current, patch)
  if (next === current) return
  try {
    window.history.replaceState(null, '', next ? `${window.location.pathname}?${next}` : window.location.pathname)
  } catch {
    // adres çubuğu güncellenemedi; süzme yine çalışır
  }
}

function ArchiveList() {
  const searchParams = useSearchParams()
  const [items, setItems] = useState<AdminArchiveItem[]>([])
  const [loading, setLoading] = useState(true)
  // İlk sayfa en az bir kez okundu mu? Okunamadıysa «kayıt yok» denmez.
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<LoadError | null>(null)
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null)
  const [hasMore, setHasMore] = useState(false)
  // Yüklenen kayıtlarda süzme; sorgu URL'de `?q=` olarak tutulur.
  const [q, setQ] = useState(() => searchParams.get('q') ?? '')
  // Arşivlenme tarihi aralığı sorguya girer (`?gun=7|30|90`); etiket ile sınır aynı kaynaktan.
  const [range, setRange] = useState<ArchiveRangeId>(() => archiveRange(searchParams.get('gun')))
  // Aralık hızla değişirse eski aralığın geç gelen yanıtı listeye yazılmaz.
  const runRef = useRef(0)

  const load = useCallback(
    async (reset = true) => {
      const run = ++runRef.current
      setLoading(true)
      setError(null)
      try {
        const result = await adminArchiveService.list(reset ? undefined : lastDoc ?? undefined, archivedSince(range, Date.now()))
        if (run !== runRef.current) return
        setItems((prev) => (reset ? result.items : [...prev, ...result.items]))
        setLastDoc(result.lastDoc)
        setHasMore(result.hasMore)
        setLoaded(true)
      } catch (err) {
        if (run !== runRef.current) return
        console.error(err)
        setError({ reason: archiveErrorReason(err), more: !reset })
      } finally {
        if (run === runRef.current) setLoading(false)
      }
    },
    [lastDoc, range]
  )

  useEffect(() => {
    setLastDoc(null)
    setItems([])
    setLoaded(false)
    setHasMore(false)
    load(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range])

  // Arama metni kısa gecikmeyle (her tuşta adres değişmez) ve kutudan çıkınca URL'ye yazılır.
  useEffect(() => {
    const t = setTimeout(() => writeArchiveQuery({ q: q.trim() }), 300)
    return () => clearTimeout(t)
  }, [q])

  const query = q.trim()
  const visible = useMemo(() => (query ? items.filter((i) => matchesText(query, i.title, i.source)) : items), [items, query])
  const firstLoadFailed = !loaded && !!error
  const countText = loaded
    ? `${items.length} kayıt yüklendi${hasMore ? ', devamı var' : ''}`
    : firstLoadFailed
      ? 'kayıtlar okunamadı'
      : 'yükleniyor…'

  return (
    <AdminOsPageShell title="Haber Arşivi" subtitle={`RSS arşivi · ${archiveRangeLabel(range)} — akışta otomatik yayımlanmaz (${countText})`}>

      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="admin-archive-range">Arşivlenme tarihi</label>
        <select
          id="admin-archive-range"
          value={range}
          onChange={(e) => {
            const next = archiveRange(e.target.value)
            setRange(next)
            writeArchiveQuery({ gun: next === 'tum' ? '' : next })
          }}
          className={cn(ADMIN_FIELD, 'w-auto')}
        >
          {ARCHIVE_RANGES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <label className="sr-only" htmlFor="admin-archive-q">Yüklenen kayıtlarda ara</label>
        <input
          id="admin-archive-q"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => writeArchiveQuery({ q: q.trim() })}
          placeholder="Yüklenen kayıtlarda ara (başlık, kaynak)"
          className={cn(ADMIN_FIELD, 'w-full sm:w-80')}
        />
        {query && loaded ? (
          <span className="text-xs text-[rgb(var(--color-text-muted))]">
            Yüklenen {items.length} kayıttan {visible.length} tanesi eşleşti
          </span>
        ) : null}
        {query ? (
          <Link href={`/admin/news?q=${encodeURIComponent(query)}`} className="text-sm font-medium text-brand-600 hover:underline">
            Haberlerde ara
          </Link>
        ) : null}
      </div>

      {firstLoadFailed ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-center text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
          <p className="font-semibold">Arşiv okunamadı</p>
          {error?.reason ? <p className="mt-1 text-xs">{error.reason}</p> : null}
          <div className="mt-3 flex justify-center">
            <Button variant="secondary" onClick={() => load(true)}>
              Yeniden dene
            </Button>
          </div>
        </div>
      ) : (
      <div className="overflow-x-auto rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        <table className="min-w-full divide-y divide-[rgb(var(--color-border))] text-sm">
          <thead className="bg-[rgb(var(--color-surface-elevated))]">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Başlık</th>
              <th className="hidden px-4 py-3 text-left font-medium md:table-cell">Kategori</th>
              <th className="hidden px-4 py-3 text-left font-medium lg:table-cell">Şehir</th>
              <th className="hidden px-4 py-3 text-left font-medium sm:table-cell">Kaynak</th>
              <th className="px-4 py-3 text-right font-medium">Güven</th>
              <th className="hidden px-4 py-3 text-right font-medium lg:table-cell">Kaynak tarihi</th>
              <th className="px-4 py-3 text-right font-medium">Arşivlenme</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--color-border))]">
            {!loaded ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[rgb(var(--color-text-muted))]">
                  Yükleniyor…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[rgb(var(--color-text-muted))]">
                  {range === 'tum' ? 'Henüz arşiv kaydı yok. Arşivleme çalıştığında kayıtlar burada görünür.' : `${archiveRangeLabel(range)} içinde arşiv kaydı yok. «Tüm arşiv»i seçerek daha eskilere bakabilirsiniz.`}
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[rgb(var(--color-text-muted))]">
                  Yüklenen {items.length} kayıtta «{query}» ile eşleşen yok.
                  {hasMore ? ' Daha eski kayıtlar için aşağıdan «Daha fazla»ya basın.' : ''}
                </td>
              </tr>
            ) : (
              visible.map((item) => (
                <tr key={item.id} className="hover:bg-[rgb(var(--color-surface-elevated))]/50">
                  <td className="max-w-xs px-4 py-3">
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-brand-600 hover:underline"
                    >
                      {item.title}
                    </a>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[rgb(var(--color-text-muted))]">
                      {item.summary}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">{item.categoryId || '—'}</td>
                  <td className="hidden px-4 py-3 lg:table-cell">{item.city || '—'}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">{item.source}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{item.confidenceScore}</td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-right text-xs text-[rgb(var(--color-text-muted))] lg:table-cell">
                    {item.publishedAt ? new Date(item.publishedAt).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' }) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-[rgb(var(--color-text-muted))]">
                    {item.archivedAt
                      ? formatDistanceToNow(item.archivedAt, { addSuffix: true, locale: tr })
                      : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}

      {loaded && error?.more ? (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
          <span>
            <b>Devamı okunamadı.</b>
            {error.reason ? ` ${error.reason}` : ''} Yüklenen {items.length} kayıt duruyor.
          </span>
          <Button variant="secondary" onClick={() => load(false)}>
            Yeniden dene
          </Button>
        </div>
      ) : null}

      {loaded && hasMore && !error?.more && (
        <div className="flex justify-center">
          <Button variant="secondary" disabled={loading} onClick={() => load(false)}>
            {loading ? 'Yükleniyor…' : 'Daha fazla'}
          </Button>
        </div>
      )}
    </AdminOsPageShell>
  )
}

export default function AdminArchivePage() {
  // useSearchParams için Suspense sınırı
  return (
    <Suspense fallback={null}>
      <ArchiveList />
    </Suspense>
  )
}
