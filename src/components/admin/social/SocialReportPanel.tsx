'use client'

/**
 * Analiz ve Raporlar — kurum hesaplarının beğeni, yorum ve görüntülenme raporu.
 * Yalnız platformdan okunmuş sayılar gösterilir; okunmamış ya da izni olmayan sayı «—» olur, 0 yazılmaz.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, ExternalLink, FileText, Loader2, RefreshCw } from 'lucide-react'
import { AdminOsErrorState, AdminOsMetricGrid } from '@/components/admin/os/AdminOsPageShell'
import { PLATFORM_LABEL, socialApi } from '@/components/social/socialClient'
import { accountsCsv, istanbulDay, NO_CITY, REPORT_DAYS, type AccountLine, type ReportDays, type ReportLine, type SocialReport } from '@/lib/social/analytics/report'
import { reportHtml } from '@/lib/social/analytics/print'
import { cn } from '@/lib/utils'
import { formatLabel } from './uncertainLabels'

const card = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4'
const muted = 'text-[rgb(var(--color-muted))]'
const control = 'rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-sm text-[rgb(var(--color-text))]'
const num = 'whitespace-nowrap px-2 py-2 text-right tabular-nums'

const nf = new Intl.NumberFormat('tr-TR')
const n1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 })
const show = (v: number | null | undefined) => (typeof v === 'number' ? nf.format(v) : '—')
const avg = (v: number | null) => (v === null ? '—' : n1.format(v))
const dt = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const dayText = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', weekday: 'short' })

const FIRST_ROWS = 15

type SortKey = 'likes' | 'comments' | 'views' | 'avgLikes' | 'published'
const sortValue = (r: ReportLine, k: SortKey): number => (k === 'avgLikes' ? r.avgLikes : k === 'published' ? r.published : r.sums[k]) ?? -1

export function SocialReportPanel() {
  const [days, setDays] = useState<ReportDays>(7)
  const [platform, setPlatform] = useState('')
  const [city, setCity] = useState('')
  const [sort, setSort] = useState<SortKey>('likes')
  const [showAll, setShowAll] = useState(false)
  const [data, setData] = useState<SocialReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)

  const load = useCallback(async () => {
    const mine = ++seq.current
    setLoading(true)
    const q = new URLSearchParams({ days: String(days), ...(platform ? { platform } : {}), ...(city ? { city } : {}) })
    const r = await socialApi<SocialReport>(`/api/admin/social/analytics?${q}`)
    if (mine !== seq.current) return // süzgeç bu arada değişti
    setLoading(false)
    if (r.ok) {
      setData(r.data)
      setError(null)
    } else {
      setData(null)
      setError(r.status === 401 || r.status === 403 ? 'Bu raporu yalnız merkez hesap yöneticisi görebilir.' : r.error)
    }
  }, [days, platform, city])
  useEffect(() => {
    void load()
  }, [load])

  const rows: AccountLine[] = data ? [...data.accounts].sort((a, b) => sortValue(b, sort) - sortValue(a, sort)) : []

  const download = () => {
    if (!data) return
    const url = URL.createObjectURL(new Blob([accountsCsv(rows)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `nahaber-sosyal-rapor-${istanbulDay(data.generatedAt)}-${data.days}gun.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  /** Ek kütüphane yok: rapor gizli çerçevede açılır, tarayıcının yazdırma penceresinden PDF kaydedilir. */
  const savePdf = () => {
    if (!data) return
    const title = `nahaber-sosyal-rapor-${istanbulDay(data.generatedAt)}-${data.days}gun`
    const cityName = city === NO_CITY ? 'Şehri olmayan hesaplar' : city ? data.cities.find((c) => c.slug === city)?.name ?? city : null
    const scope = [platform ? PLATFORM_LABEL[platform as keyof typeof PLATFORM_LABEL] ?? platform : null, cityName].filter(Boolean).join(' · ') || 'Bütün hesaplar'
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
    const pageTitle = document.title
    frame.onload = () => {
      const w = frame.contentWindow
      if (!w) return
      w.onafterprint = () => {
        document.title = pageTitle
        setTimeout(() => frame.remove(), 500)
      }
      document.title = title // önerilen dosya adı
      w.focus()
      w.print()
    }
    frame.srcdoc = reportHtml(data, { title, rows, scope, platformLabel: (p) => PLATFORM_LABEL[p as keyof typeof PLATFORM_LABEL] ?? p, formatLabel })
    document.body.appendChild(frame)
  }

  const t = data?.total
  const head = (k: SortKey, label: string) => (
    <th className="px-2 py-2 text-right font-semibold" aria-sort={sort === k ? 'descending' : 'none'}>
      <button type="button" onClick={() => setSort(k)} className={cn('whitespace-nowrap hover:underline', sort === k && 'text-[rgb(var(--color-text))] underline')}>{label}</button>
    </th>
  )

  return (
    <div className="space-y-4" aria-busy={loading}>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Dönem" value={days} onChange={(e) => setDays(Number(e.target.value) as ReportDays)} className={control}>
          {REPORT_DAYS.map((d) => <option key={d} value={d}>Son {d} gün</option>)}
        </select>
        <select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)} className={control}>
          <option value="">Bütün platformlar</option>
          {Object.entries(PLATFORM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Şehir" value={city} onChange={(e) => setCity(e.target.value)} className={control}>
          <option value="">Bütün şehirler</option>
          <option value={NO_CITY}>Şehri olmayan hesaplar</option>
          {data?.cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          {city && city !== NO_CITY && !data?.cities.some((c) => c.slug === city) ? <option value={city}>{city}</option> : null}
        </select>
        <button type="button" onClick={() => void load()} disabled={loading} className={cn(control, 'inline-flex items-center gap-1.5')}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />} Yenile
        </button>
        <button type="button" onClick={download} disabled={!rows.length} className={cn(control, 'inline-flex items-center gap-1.5 disabled:opacity-50')}>
          <Download className="h-4 w-4" aria-hidden /> Excel için indir (CSV)
        </button>
        <button type="button" onClick={savePdf} disabled={!data || loading} className={cn(control, 'inline-flex items-center gap-1.5 disabled:opacity-50')}>
          <FileText className="h-4 w-4" aria-hidden /> PDF olarak kaydet
        </button>
      </div>

      {error ? <AdminOsErrorState title="Rapor açılamadı" description={error} onRetry={() => void load()} /> : null}
      {!data && loading ? <p className={cn('text-sm', muted)}>Rapor hazırlanıyor…</p> : null}

      {data && t ? (
        <div className={cn('space-y-4', loading && 'opacity-60')}>
          <AdminOsMetricGrid
            items={[
              { label: 'Paylaşım', value: show(t.published) },
              { label: 'Beğeni', value: show(t.sums.likes) },
              { label: 'Yorum', value: show(t.sums.comments) },
              { label: 'Gönderi başına beğeni', value: avg(t.avgLikes) },
              { label: 'Görüntülenme (izni olan hesaplar)', value: show(t.sums.views) },
              { label: 'Sayısı okunan gönderi', value: `${show(t.measured)} / ${show(t.trackable)}`, tone: t.measured < t.trackable ? 'warn' : 'ok' },
            ]}
          />
          <p className={cn('text-xs', muted)}>
            «—» sayının okunmadığını gösterir, sıfır değildir. Hikâyeler yalnız paylaşım sayısına girer. Instagram görüntülenmeleri için hesaplarda istatistik izni gerekir.
            {data.lastReadAt ? ` Platformdan son okuma: ${dt.format(data.lastReadAt)}.` : ' Bu seçimde henüz okunmuş sayı yok.'} Rapor {dt.format(data.generatedAt)} itibarıyla; en çok 15 dakikada bir yenilenir.
            {data.capped ? ' Dönemde çok fazla kayıt var; yalnız en yeni kayıtlar gösteriliyor.' : ''}
          </p>

          {data.accounts.length === 0 ? (
            <p className={cn(card, 'text-sm')}>Bu seçimde paylaşım yok.</p>
          ) : (
            <>
              <section className={card} aria-labelledby="sr-acc">
                <h2 id="sr-acc" className="mb-2 text-sm font-bold">Hesaplar ({rows.length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className={cn('text-xs', muted)}>
                      <tr>
                        <th className="py-2 pr-2 font-semibold">Hesap</th>
                        <th className="px-2 py-2 font-semibold">Şehir</th>
                        {head('published', 'Paylaşım')}
                        {head('likes', 'Beğeni')}
                        {head('comments', 'Yorum')}
                        {head('views', 'Görüntülenme')}
                        {head('avgLikes', 'Gönderi başına')}
                        <th className="px-2 py-2 text-right font-semibold">Okunan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(showAll ? rows : rows.slice(0, FIRST_ROWS)).map((r) => (
                        <tr key={r.account.id} className="border-t border-[rgb(var(--color-border))]">
                          <td className="py-2 pr-2"><span className="font-semibold">{r.account.name}</span> <span className={cn('text-xs', muted)}>{PLATFORM_LABEL[r.account.platform] ?? r.account.platform}</span></td>
                          <td className="px-2 py-2">{r.account.cityName ?? '—'}</td>
                          <td className={num}>{show(r.published)}</td>
                          <td className={num}>{show(r.sums.likes)}</td>
                          <td className={num}>{show(r.sums.comments)}</td>
                          <td className={num} title={r.sums.views === null && r.account.insightsMissing ? 'Bu hesapta görüntülenme izni yok' : undefined}>
                            {r.sums.views === null && r.account.insightsMissing ? <span className={cn('text-xs', muted)}>izin yok</span> : show(r.sums.views)}
                          </td>
                          <td className={num}>{avg(r.avgLikes)}</td>
                          <td className={num}>{show(r.measured)} / {show(r.trackable)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {rows.length > FIRST_ROWS ? (
                  <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm font-semibold underline">
                    {showAll ? 'İlk 15 hesabı göster' : `Tümünü göster (${rows.length})`}
                  </button>
                ) : null}
              </section>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <section className={cn(card, 'min-w-0')} aria-labelledby="sr-top">
                  <h2 id="sr-top" className="mb-2 text-sm font-bold">En çok etkileşim alan gönderiler</h2>
                  {data.top.length === 0 ? (
                    <p className={cn('text-sm', muted)}>Henüz okunmuş beğeni veya yorum yok.</p>
                  ) : (
                    <ol className="space-y-2">
                      {data.top.map((p) => (
                        <li key={p.id} className="border-t border-[rgb(var(--color-border))] pt-2 text-sm first:border-0 first:pt-0">
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0 break-words font-medium">{p.title ?? 'Başlık okunamadı'}</span>
                            {p.permalink ? (
                              <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs underline">Gönderi <ExternalLink className="h-3 w-3" aria-hidden /></a>
                            ) : null}
                          </div>
                          <div className={cn('mt-0.5 text-xs', muted)}>
                            {p.accountName} · {PLATFORM_LABEL[p.platform] ?? p.platform} {formatLabel(p.format)} · {dt.format(p.publishedAt)} · {show(p.metrics.likes)} beğeni · {show(p.metrics.comments)} yorum
                            {typeof p.metrics.views === 'number' ? ` · ${show(p.metrics.views)} görüntülenme` : ''}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                <section className={cn(card, 'min-w-0')} aria-labelledby="sr-day">
                  <h2 id="sr-day" className="mb-2 text-sm font-bold">Paylaşım gününe göre</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className={cn('text-xs', muted)}>
                        <tr>
                          <th className="py-2 pr-2 font-semibold">Gün</th>
                          <th className="px-2 py-2 text-right font-semibold">Paylaşım</th>
                          <th className="px-2 py-2 text-right font-semibold">Beğeni</th>
                          <th className="px-2 py-2 text-right font-semibold">Yorum</th>
                          <th className="px-2 py-2 text-right font-semibold">Okunan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.daily.map((d) => (
                          <tr key={d.day} className="border-t border-[rgb(var(--color-border))]">
                            <td className="whitespace-nowrap py-2 pr-2">{dayText.format(new Date(`${d.day}T12:00:00+03:00`))}</td>
                            <td className={num}>{show(d.published)}</td>
                            <td className={num}>{show(d.sums.likes)}</td>
                            <td className={num}>{show(d.sums.comments)}</td>
                            <td className={num}>{show(d.measured)} / {show(d.trackable)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
