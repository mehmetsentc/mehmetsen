'use client'

/**
 * Analizler — NaHaber’den yapılan paylaşımların platformdan okunan sayıları.
 * Veri: /api/admin/social/analytics (sunucuda hesap/platform/il süzgeci). Okunamayan sayı «—»
 * gösterilir, asla 0 değil. Kaynak ve son okuma zamanı her zaman görünür. Takipçi sayısı ve hesap
 * erişimi (reach) bu rapor kaynağında yok: bu sınır ekranda açıkça yazılır.
 */
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, BarChart3, ExternalLink, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SocialReport, ReportDays, AccountLine } from '@/lib/social/analytics/report'
import { useStudioData, useStudioQuery, type Platform } from '../data'
import { accountHref } from '../nav'
import { AccountAvatar, Empty, ErrorBox, NoAccess, Num, PLATFORM, PLATFORMS, PlatformBadge, Section, Segmented, Skeleton, SourceNote, btnGhost, card, focus, fmtDate, muted } from '../ui'

type Metric = 'views' | 'likes' | 'comments' | 'shares' | 'saves'
const METRIC: Record<Metric, string> = { views: 'Görüntülenme', likes: 'Beğeni', comments: 'Yorum', shares: 'Paylaşım', saves: 'Kaydetme' }
const FORMAT: Record<string, string> = { post: 'Gönderi', reel: 'Reels', story: 'Hikâye', video: 'Video', video_story: 'Video hikâye', text: 'Metin' }

export function AnalyticsView({ accountId }: { accountId?: string }) {
  const { central, byId } = useStudioData()
  const [days, setDays] = useState<ReportDays>(7)
  const [platform, setPlatform] = useState<'' | Platform>('')
  const [city, setCity] = useState('')
  const [metric, setMetric] = useState<Metric>('likes')
  const [sort, setSort] = useState<Metric | 'published'>('published')
  const qs = new URLSearchParams({ days: String(days) })
  if (accountId) qs.set('accountId', accountId)
  else {
    if (platform) qs.set('platform', platform)
    if (city) qs.set('city', city)
  }
  const q = useStudioQuery<SocialReport>(central ? `/api/admin/social/analytics?${qs}` : null)
  const r = q.data
  const max = useMemo(() => Math.max(1, ...(r?.daily ?? []).map((d) => d.sums[metric] ?? 0)), [r, metric])
  const rows = useMemo(() => {
    const l = [...(r?.accounts ?? [])]
    const v = (a: AccountLine) => (sort === 'published' ? a.published : (a.sums[sort] ?? -1))
    return l.sort((a, b) => v(b) - v(a))
  }, [r, sort])
  const insightsMissing = (r?.accounts ?? []).filter((a) => a.account.insightsMissing).length

  if (!central) return <NoAccess what="Analizler" />
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4 px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={String(days) as '7' | '14' | '30'} onChange={(v) => setDays(Number(v) as ReportDays)} label="Dönem" options={[{ id: '7', label: 'Son 7 gün' }, { id: '14', label: '14 gün' }, { id: '30', label: '30 gün' }]} />
        {!accountId ? (
          <>
            <select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value as '' | Platform)} className={cn('h-9 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
              <option value="">Tüm platformlar</option>
              {(r?.platforms ?? PLATFORMS).map((p) => (
                <option key={p} value={p}>
                  {PLATFORM[p as Platform]?.label ?? p}
                </option>
              ))}
            </select>
            <select aria-label="İl" value={city} onChange={(e) => setCity(e.target.value)} className={cn('h-9 max-w-[180px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
              <option value="">Tüm iller</option>
              {(r?.cities ?? []).map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <button type="button" onClick={() => void q.reload()} className={cn(btnGhost, 'ml-auto')} aria-label="Raporu yenile">
          <RefreshCw className={cn('h-4 w-4', q.loading && 'animate-spin')} aria-hidden /> Yenile
        </button>
      </div>

      {q.loading && !r ? (
        <div className={card}><Skeleton rows={6} /></div>
      ) : q.error ? (
        <ErrorBox error={q.error} status={q.status} onRetry={() => void q.reload()} />
      ) : !r ? null : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Kpi label="Yayımlanan" v={r.total.published} sub={`${r.total.measured}/${r.total.trackable} ölçüldü`} />
            {(Object.keys(METRIC) as Metric[]).map((k) => (
              <Kpi key={k} label={METRIC[k]} v={r.total.sums[k]} />
            ))}
          </div>
          {insightsMissing ? (
            <p className="flex gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[12.5px] text-amber-900 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {insightsMissing} hesapta istatistik izni verilmemiş; bu hesapların görüntülenme sayıları «—» görünür (Platform İzinleri ekranına bakın).
            </p>
          ) : null}

          <Section title="Günlük gidiş" id="an-daily" action={<Segmented size="sm" value={metric} onChange={setMetric} label="Ölçü" options={(Object.keys(METRIC) as Metric[]).map((k) => ({ id: k, label: METRIC[k] }))} />}>
            {r.daily.every((d) => d.sums[metric] === null) ? (
              <Empty icon={<BarChart3 />} title={`Bu dönemde ${METRIC[metric].toLocaleLowerCase('tr-TR')} sayısı okunmadı`} />
            ) : (
              <div className="flex h-48 items-stretch gap-1 overflow-x-auto px-4 pb-2 pt-4" role="img" aria-label={`Günlük ${METRIC[metric]}`}>
                {r.daily.map((d) => {
                  const v = d.sums[metric]
                  return (
                    <div key={d.day} className="flex min-w-[18px] flex-1 flex-col items-center gap-1" title={`${d.day}: ${v === null ? 'okunmadı' : v.toLocaleString('tr-TR')}`}>
                      <div className="flex w-full flex-1 items-end">
                        <div className={cn('w-full rounded-t', v === null ? 'h-1 bg-[rgb(var(--color-border))]' : 'bg-[rgb(var(--color-brand))]')} style={v === null ? undefined : { height: `${Math.max(2, (v / max) * 100)}%` }} />
                      </div>
                      <span className={cn('text-[10px] tabular-nums', muted)}>{d.day.slice(8)}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </Section>

          {!accountId ? (
            <Section title="Hesap karşılaştırması" id="an-accounts">
              {rows.length === 0 ? (
                <Empty title="Bu dönemde paylaşım yapılmadı" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-[13px]">
                    <thead>
                      <tr className={cn('border-b border-[rgb(var(--color-border))] text-left text-[11.5px] uppercase', muted)}>
                        <th className="px-4 py-2 font-semibold">Hesap</th>
                        {(['published', ...Object.keys(METRIC)] as Array<Metric | 'published'>).map((k) => (
                          <th key={k} className="px-2 py-2 text-right font-semibold">
                            <button type="button" onClick={() => setSort(k)} className={cn('uppercase hover:underline', sort === k && 'text-[rgb(var(--color-text))]')} aria-pressed={sort === k}>
                              {k === 'published' ? 'Paylaşım' : METRIC[k]}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[rgb(var(--color-border)/0.7)]">
                      {rows.map((a) => {
                        const acc = byId.get(a.account.id)
                        return (
                          <tr key={a.account.id}>
                            <td className="px-4 py-2">
                              <Link href={accountHref(a.account.id, 'analiz')} className="flex min-w-0 items-center gap-2 hover:underline">
                                {acc ? <AccountAvatar account={acc} size={26} /> : <PlatformBadge p={a.account.platform} />}
                                <span className="truncate font-semibold">{a.account.name}</span>
                                {a.account.insightsMissing ? <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label="İstatistik izni eksik" /> : null}
                              </Link>
                            </td>
                            <td className="px-2 py-2 text-right tabular-nums">{a.published}</td>
                            {(Object.keys(METRIC) as Metric[]).map((k) => (
                              <td key={k} className="px-2 py-2 text-right">
                                <Num v={a.sums[k]} />
                              </td>
                            ))}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {r.idle.length ? <p className={cn('border-t border-[rgb(var(--color-border))] px-4 py-2 text-[12px]', muted)}>Bu dönemde paylaşım yapılmayan bağlı hesap: {r.idle.length}</p> : null}
            </Section>
          ) : null}

          <Section title="En iyi paylaşımlar" id="an-top">
            {r.top.length === 0 ? (
              <Empty title="Sayısı okunan paylaşım yok" />
            ) : (
              <ol className="divide-y divide-[rgb(var(--color-border)/0.7)]">
                {r.top.map((t, k) => (
                  <li key={t.id} className="flex min-w-0 flex-wrap items-center gap-3 px-4 py-2.5 sm:flex-nowrap">
                    <span className={cn('w-5 text-[13px] font-bold tabular-nums', muted)}>{k + 1}</span>
                    <PlatformBadge p={t.platform} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold">{t.title ?? 'Başlığı okunamayan haber'}</p>
                      <p className={cn('truncate text-[12px]', muted)}>
                        {t.accountName} · {FORMAT[t.format] ?? t.format} · {fmtDate(t.publishedAt)}
                      </p>
                    </div>
                    <div className="flex gap-3 text-[12.5px]">
                      <span title="Görüntülenme"><Num v={t.metrics.views} /> gör.</span>
                      <span title="Beğeni"><Num v={t.metrics.likes} /> beğ.</span>
                      <span title="Yorum"><Num v={t.metrics.comments} /> yor.</span>
                    </div>
                    {t.permalink ? (
                      <a href={t.permalink} target="_blank" rel="noopener noreferrer" className={cn(btnGhost, 'h-8 w-8 px-0')} aria-label="Gönderiyi aç">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Section>
          <div className="space-y-1">
            <SourceNote source="platformlardan okunan gönderi sayıları (NaHaber’den yapılan paylaşımlar)" at={r.lastReadAt} />
            <p className={cn('text-[12px]', muted)}>Takipçi sayısı ve hesap erişimi (reach) bu rapora henüz alınmıyor; olmayan değerler gösterilmez.{r.capped ? ' Dönemde çok kayıt var; rapor en yeni kayıtları kapsar.' : ''}</p>
          </div>
        </>
      )}
    </div>
  )
}

function Kpi({ label, v, sub }: { label: string; v: number | null; sub?: string }) {
  return (
    <div className={cn(card, 'p-3')}>
      <p className={cn('text-[12px] font-semibold', muted)}>{label}</p>
      <p className="mt-1 text-[22px] font-bold leading-7">
        <Num v={v} />
      </p>
      {sub ? <p className={cn('text-[11.5px]', muted)}>{sub}</p> : null}
    </div>
  )
}
