'use client'

/**
 * Sosyal Medya › Paylaşımlar › «Sonucu belirsiz» — liste + GÜVENLİ DOĞRULAMA.
 *
 * Kaynak: yayın defterindeki açık kayıtlar (`GET /api/admin/social/publish-records`, en yeni 50 + toplam).
 * «Platformda doğrula» mevcut `…/publish-records/:id/check` ucunu çağırır: platformu yalnız OKUR, sonucu yerel
 * yayın defterine YAZAR: bulursa «yayınlandı», yayınlanmadığı kanıtlanırsa «başarısız» diye kapatır, kanıt yoksa açık bırakır. Bu ekrandan hiçbir yayın yeniden GÖNDERİLMEZ;
 * yeniden gönderme yalnız insan onaylı eski ekranda («Elle karar») kalır. Her doğrulama işlem günlüğüne yazılır.
 */
import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ExternalLink, Loader2, RefreshCw, SearchCheck, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatLabel, platformLabel } from '@/components/admin/social/uncertainLabels'
import { filterUncertain, uncertainCheckResult, uncertainCheckSupport, uncertainCountLabel, uncertainNewsId, uncertainReason, type UncertainCheckResult, type UncertainRecord } from '@/lib/social/uncertainView'
import { studioCall, useStudioQuery } from '../data'
import { accountHref } from '../nav'
import { Empty, ErrorBox, PLATFORMS, PlatformBadge, Skeleton, SourceNote, btnGhost, btnSecondary, card, fmtAgo, fmtDateTime, focus, muted } from '../ui'

type Payload = { records: UncertainRecord[]; total?: number; totalCapped?: boolean }

export function UncertainView({ accountId }: { accountId?: string }) {
  const q = useStudioQuery<Payload>('/api/admin/social/publish-records')
  const [platform, setPlatform] = useState('')
  const all = q.data?.records ?? []
  const rows = useMemo(() => filterUncertain(all, { platform: platform || undefined, accountId: accountId || undefined }), [all, platform, accountId])
  const platforms = useMemo(() => PLATFORMS.filter((p) => all.some((r) => r.platform === p)), [all])
  const [busy, setBusy] = useState<string | null>(null)
  const [results, setResults] = useState<Record<string, UncertainCheckResult>>({})
  const reload = q.reload

  /** Tek kaydı platformdan OKUYARAK doğrular. Gönderim yok; aynı anda tek istek. */
  const check = useCallback(async (r: UncertainRecord) => {
    if (busy) return
    setBusy(r.id)
    const res = await studioCall<{ state?: string; message?: string; permalink?: string | null }>(`/api/admin/social/publish-records/${encodeURIComponent(r.id)}/check`, {
      method: 'POST',
      body: JSON.stringify({ attemptId: r.attemptId }),
    })
    const out = uncertainCheckResult(res.ok ? { ok: true, ...res.data } : { ok: false, status: res.status, error: res.error })
    setResults((m) => ({ ...m, [r.id]: out }))
    setBusy(null)
    if (out.settled) void reload()
  }, [busy, reload])
  const settled = Object.entries(results).filter(([id, v]) => v.settled && !all.some((r) => r.id === id))

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-3 px-3 py-4 sm:px-5">
      <div role="note" className="flex gap-2 rounded-lg bg-amber-500/10 px-3 py-2.5 text-[13px] leading-5 text-amber-900 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>
          <strong>Bu yayınlar kendiliğinden yeniden gönderilmez.</strong> Platformda yayımlanmış olabilirler. «Platformda doğrula» hesabı yalnız okur, sonucu buradaki kayda yazar: gönderi bulunursa kayıt
          «yayınlandı», yayımlanmadığı kanıtlanırsa «başarısız» diye kapanır; kanıt yoksa açık kalır. Bu ekrandan yeniden gönderim yapılmaz.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-[13px] font-semibold">
          <span className={muted}>Platform</span>
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} className={cn('h-9 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
            <option value="">Tümü</option>
            {platforms.map((p) => <option key={p} value={p}>{platformLabel(p)}</option>)}
          </select>
        </label>
        <p className={cn('text-[13px]', muted)} role="status" data-uncertain-count>
          {q.data ? uncertainCountLabel(all.length, q.data.total, q.data.totalCapped) : q.loading ? 'Okunuyor…' : '—'}
          {q.data && (platform || accountId) ? ` · süzgeçle ${rows.length}` : ''}
        </p>
        <span className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => void q.reload()} className={cn(btnGhost, 'h-9')} aria-label="Listeyi yenile">
            <RefreshCw className="h-4 w-4" aria-hidden /> Yenile
          </button>
          <Link href="/admin/social/uncertain" className={btnSecondary} title="Yeniden gönderme yalnız burada, platformda baktığınızı onaylayarak yapılır">Elle karar ekranı</Link>
        </span>
      </div>

      {settled.length ? (
        <ul className="space-y-1.5" aria-label="Netleşen kayıtlar" data-uncertain-settled>
          {settled.map(([id, v]) => (
            <li key={id} role="status" className={cn('rounded-lg px-3 py-2 text-[13px]', v.tone === 'error' ? 'bg-red-500/10 text-red-800 dark:text-red-200' : 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-200')}>
              {v.text}
              {v.permalink ? <a href={v.permalink} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold underline">Gönderiyi aç</a> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {q.loading && !q.data ? (
        <div className={card}><Skeleton rows={6} /></div>
      ) : q.error ? (
        <ErrorBox error={q.error} status={q.status} onRetry={() => void q.reload()} />
      ) : rows.length === 0 ? (
        <div className={card}>
          <Empty
            icon={<AlertTriangle />}
            title={all.length ? 'Bu süzgeçte belirsiz yayın yok' : 'Sonucu belirsiz yayın yok'}
            text={all.length ? 'Süzgeci kaldırınca diğer kayıtlar görünür.' : 'Yayın defterinde operatör kararı bekleyen kayıt bulunmuyor.'}
          />
        </div>
      ) : (
        <div className={cn(card, 'overflow-x-auto')}>
          <table className="w-full min-w-[900px] text-left text-[13px]">
            <thead className={cn('border-b border-[rgb(var(--color-border))] text-[12px] font-semibold', muted)}>
              <tr>
                <th scope="col" className="px-3 py-2.5">Haber</th>
                <th scope="col" className="px-3 py-2.5">Hesap</th>
                <th scope="col" className="px-3 py-2.5">Tür</th>
                <th scope="col" className="px-3 py-2.5">Neden belirsiz</th>
                <th scope="col" className="px-3 py-2.5">Son deneme</th>
                <th scope="col" className="px-3 py-2.5"><span className="sr-only">İşlemler</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgb(var(--color-border))]">
              {rows.map((r) => {
                const news = uncertainNewsId(r.newsId)
                const support = uncertainCheckSupport(r)
                const result = results[r.id]
                return (
                  <tr key={r.id} data-uncertain-row>
                    <td className="max-w-[360px] px-3 py-2.5">
                      {/* Başlık yoksa kimlik başlık gibi sunulmaz: açıkça «başlık okunamadı» denir. */}
                      <p className="line-clamp-2 font-semibold">{r.newsTitle || 'Haber başlığı okunamadı'}</p>
                      {!r.newsTitle ? <p className={cn('truncate text-[12px]', muted)}>Kayıt: {r.newsId}</p> : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-2">
                        <PlatformBadge p={r.platform} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{r.accountLabel || 'Hesap adı okunamadı'}</span>
                          {r.isLegacyAccount ? <span className={cn('block text-[12px]', muted)}>Eski bağlantı</span> : null}
                        </span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">{formatLabel(r.format)}</td>
                    <td className="px-3 py-2.5">
                      {uncertainReason(r)}
                      <span className={cn('block text-[12px]', muted)}>{r.attempts} deneme</span>
                      {result ? (
                        <span role="status" data-uncertain-result={result.tone} className={cn('mt-1 block max-w-[320px] whitespace-normal text-[12px] font-medium', result.tone === 'error' ? 'text-red-700 dark:text-red-300' : result.tone === 'warn' ? 'text-amber-800 dark:text-amber-200' : 'text-emerald-800 dark:text-emerald-200')}>
                          {result.text}
                        </span>
                      ) : !support.ok ? (
                        <span className={cn('mt-1 block max-w-[320px] whitespace-normal text-[12px]', muted)}>{support.reason}</span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5" title={fmtDateTime(r.updatedAt)}>{fmtAgo(r.updatedAt)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {support.ok ? (
                        <button type="button" onClick={() => void check(r)} disabled={busy !== null} data-uncertain-check className={cn(btnSecondary, 'h-8 px-2.5 disabled:opacity-50')} title="Hesabı platformdan okur; hiçbir şey göndermez">
                          {busy === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <SearchCheck className="h-3.5 w-3.5" aria-hidden />}
                          {busy === r.id ? 'Okunuyor…' : 'Platformda doğrula'}
                        </button>
                      ) : null}
                      {r.accountId && !r.isLegacyAccount ? <Link href={accountHref(r.accountId, 'paylasimlar')} className={cn(btnGhost, 'h-8 px-2')}>Hesap</Link> : null}
                      {news ? <Link href={`/admin/news/${encodeURIComponent(news)}/edit`} className={cn(btnGhost, 'h-8 px-2')}>Haber <ExternalLink className="h-3.5 w-3.5" aria-hidden /></Link> : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <SourceNote source="Yayın defteri (açık kayıtlar) · doğrulama platformu yalnız okur, sonucu deftere yazar" at={q.at} />
    </div>
  )
}
