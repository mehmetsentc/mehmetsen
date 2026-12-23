'use client'

/**
 * Genel Bakış ve Yönetim ekranları. Hepsi mevcut uçlardan gerçek veri okur; yeni servis yoktur.
 *  - Genel Bakış: hesap listesi (tek istek) + sağlık özeti (belirsiz yayın sayısı) + takvim.
 *  - Platform İzinleri: hesap × izin tablosu, kaydedilmiş izin bilgisinden (yeniden bağlama yok).
 *  - İl ve Marka Ağı: hesapların il/bölge dağılımı.
 *  - Sistem Sağlığı: /api/admin/social/health (salt okuma).
 *  - Ekip ve Ayarlar: mevcut rol tablosu ve ayar ekranları (SocialStudioHub).
 *  - Otomasyonlar: mevcut kural paneli.
 */
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CalendarClock, CheckCircle2, CircleDashed, Inbox, MessageSquare, MinusCircle, RefreshCw, ShieldAlert, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { CAPABILITY_LABEL, type CapabilityKey } from '@/lib/social/accounts/capabilityMatrix'
import { needsAction } from '@/lib/social/accounts/accountListView'
import type { SocialHealthReport } from '@/lib/social/health/report'
import { CMS_ROLE_LABELS, CMS_STAFF_ROLES, ROLE_PERMISSIONS } from '@/types/cms'
import { TURKEY_REGIONS, regionOf } from '@/constants/turkeyRegions'
import { AutomationRulesPanel } from '@/components/admin/social/AutomationRulesPanel'
import { SocialStudioHub } from '@/components/admin/social/SocialStudioHub'
import { WorkspaceCenter } from '@/components/admin/social/workspace/WorkspaceCenter'
import { handle, useStudioData, useStudioQuery, type Platform, type StudioAccount } from '../data'
import { BASE, accountHref } from '../nav'
import { AccountAvatar, Empty, ErrorBox, NoAccess, PLATFORM, PLATFORMS, PlatformBadge, Pill, Section, Segmented, Skeleton, SourceNote, btnGhost, card, fmtDateTime, muted } from '../ui'
import { StatePill, provinceName, stateOf } from './AccountsScreen'
import { useRouter, useSearchParams } from 'next/navigation'

// ── Genel Bakış ──────────────────────────────────────────────────────────────

type Plan = { id: string; newsTitle: string; dueAt: number | null; status: string; accountId: string; platform: Platform }

export function OverviewScreen() {
  const { accounts, loading, central, workloadAt, reload, error: accountsError } = useStudioData()
  const health = useStudioQuery<SocialHealthReport>(central ? '/api/admin/social/health' : null)
  const plans = useStudioQuery<{ items: Plan[] }>('/api/admin/social/scheduled-shares')
  const sum = useMemo(() => {
    let msg = 0
    let com = 0
    let unread = 0
    for (const a of accounts) if (a.workload) ((msg += a.workload.awaitingMessages), (com += a.workload.awaitingComments), (unread += a.workload.unreadMessages))
    const attention = accounts.filter((a) => needsAction(stateOf(a)))
    const missing = accounts.filter((a) => a.capabilities.some((c) => c.state === 'missing'))
    const byPlatform = PLATFORMS.map((p) => ({ p, n: accounts.filter((a) => a.platform === p).length, ok: accounts.filter((a) => a.platform === p && stateOf(a) === 'ready').length })).filter((x) => x.n)
    return { msg, com, unread, attention, missing, byPlatform }
  }, [accounts])
  const upcoming = (plans.data?.items ?? []).filter((p) => p.status === 'queued').slice(0, 8)
  const problems = (plans.data?.items ?? []).filter((p) => p.status === 'failed' || p.status === 'uncertain').slice(0, 5)
  const uncertain = health.data?.publishing.uncertain ?? null
  const busiest = useMemo(() => [...accounts].filter((a) => a.workload && a.workload.awaitingMessages + a.workload.awaitingComments > 0).sort((x, y) => y.workload!.awaitingMessages + y.workload!.awaitingComments - (x.workload!.awaitingMessages + x.workload!.awaitingComments)).slice(0, 8), [accounts])

  if (loading) return <div className="p-4"><Skeleton rows={8} /></div>
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-4 px-3 py-4 sm:px-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {/* UI-OS-1: hesap listesi okunamadıysa «0 bağlı / 0 işlem gereken» değil «—» (veri yok ≠ sıfır) */}
        <Tile label="Bağlı hesap" v={accountsError ? null : accounts.length} href={`${BASE}/hesaplar`} />
        <Tile label="İşlem gereken hesap" v={accountsError ? null : sum.attention.length} href={`${BASE}/hesaplar?durum=attention`} warn />
        <Tile label="Cevap bekleyen mesaj" v={central ? sum.msg : null} href={`${BASE}/gelen-kutusu`} warn />
        <Tile label="Cevap bekleyen yorum" v={central ? sum.com : null} href={`${BASE}/yorumlar`} warn />
        <Tile label="Bekleyen plan" v={plans.data ? (plans.data.items.filter((p) => p.status === 'queued').length) : null} href={`${BASE}/takvim`} />
        <Tile label="Belirsiz yayın" v={central ? uncertain : null} href={`${BASE}/paylasimlar?durum=belirsiz`} warn />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Dikkat isteyenler" className="lg:col-span-2" action={<button type="button" onClick={() => (void reload(), void health.reload(), void plans.reload())} className={cn(btnGhost, 'h-8')} aria-label="Yenile"><RefreshCw className="h-4 w-4" aria-hidden /></button>}>
          <ul className="divide-y divide-[rgb(var(--color-border))]">
            {uncertain ? <AlertRow icon={<ShieldAlert className="h-4 w-4 text-amber-600" />} text={`${uncertain} paylaşımın sonucu belirsiz — listeyi açın, platformda kontrol edin (kendiliğinden yeniden gönderilmez).`} href={`${BASE}/paylasimlar?durum=belirsiz`} /> : null}
            {sum.attention.slice(0, 6).map((a) => (
              <AlertRow key={a.id} account={a} text={a.publishBlocker ? 'Paylaşım yapılamıyor' : a.tokenWarning ? 'Bağlantı süresi doluyor' : 'İşlem gerekli'} href={accountHref(a.id, 'ayarlar')} />
            ))}
            {problems.map((p) => (
              <AlertRow key={p.id} icon={<XCircle className="h-4 w-4 text-red-600" />} text={`Planlı paylaşım ${p.status === 'failed' ? 'başarısız' : 'belirsiz'}: ${p.newsTitle}`} href={`${BASE}/takvim`} />
            ))}
            {sum.missing.length ? <AlertRow icon={<AlertTriangle className="h-4 w-4 text-amber-600" />} text={`${sum.missing.length} hesapta eksik platform izni var.`} href={`${BASE}/izinler`} /> : null}
            {/* UI-OS-1: kaynak okunamadıysa «acil iş yok» denmez (veri yok ≠ sorun yok) */}
            {accountsError || plans.error ? (
              <li className="flex items-center gap-2 px-4 py-3 text-[13px]" role="status">
                <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden /> {accountsError ? 'Hesap durumu okunamadı' : 'Planlı paylaşımlar okunamadı'} — liste eksik olabilir.
              </li>
            ) : !uncertain && !sum.attention.length && !problems.length && !sum.missing.length ? (
              <li className="flex items-center gap-2 px-4 py-3 text-[13px]">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden /> Acil iş görünmüyor.
              </li>
            ) : null}
          </ul>
        </Section>
        <Section title="Platformlar">
          <ul className="divide-y divide-[rgb(var(--color-border))]">
            {sum.byPlatform.map(({ p, n, ok }) => (
              <li key={p}>
                <Link href={`${BASE}/hesaplar?p=${p}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[rgb(var(--color-surface))]">
                  <PlatformBadge p={p} />
                  <span className="flex-1 text-[13.5px] font-semibold">{PLATFORM[p].label}</span>
                  <span className={cn('text-[12.5px] tabular-nums', muted)}>{ok}/{n} hazır</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="En çok bekleyen hesaplar">
          {!central ? (
            <p className={cn('p-4 text-[13px]', muted)}>Mesaj ve yorum sayıları merkez yöneticilere açıktır.</p>
          ) : busiest.length === 0 ? (
            <Empty title="Cevap bekleyen mesaj ya da yorum yok" />
          ) : (
            <ul className="divide-y divide-[rgb(var(--color-border))]">
              {busiest.map((a) => (
                <li key={a.id}>
                  <Link href={accountHref(a.id, a.workload!.awaitingMessages ? 'mesajlar' : 'yorumlar')} className="flex items-center gap-3 px-4 py-2 hover:bg-[rgb(var(--color-surface))]">
                    <AccountAvatar account={a} size={30} />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{handle(a)}</span>
                    <span className="flex items-center gap-1 text-[12.5px]"><Inbox className="h-3.5 w-3.5" aria-hidden /> {a.workload!.awaitingMessages}</span>
                    <span className="flex items-center gap-1 text-[12.5px]"><MessageSquare className="h-3.5 w-3.5" aria-hidden /> {a.workload!.awaitingComments}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Sıradaki planlı paylaşımlar" action={<Link href={`${BASE}/takvim`} className="text-[12.5px] font-semibold text-[rgb(var(--color-brand))] hover:underline">Takvim</Link>}>
          {plans.loading && !plans.data ? (
            <Skeleton rows={4} />
          ) : plans.error ? (
            <Empty icon={<AlertTriangle />} title="Planlar okunamadı" />
          ) : upcoming.length === 0 ? (
            <Empty icon={<CalendarClock />} title="Bekleyen plan yok" />
          ) : (
            <ul className="divide-y divide-[rgb(var(--color-border))]">
              {upcoming.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2">
                  <PlatformBadge p={p.platform} className="h-4 w-4 ring-0" />
                  <span className="min-w-0 flex-1 truncate text-[13px]">{p.newsTitle}</span>
                  <span className={cn('shrink-0 text-[12px] tabular-nums', muted)}>{fmtDateTime(p.dueAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <SourceNote source="NaHaber hesap kayıtları ve gelen kutusu (sayaçlar 90 sn önbellekli)" at={workloadAt} />
    </div>
  )
}

function Tile({ label, v, href, warn }: { label: string; v: number | null; href: string; warn?: boolean }) {
  const hot = warn && !!v
  return (
    <Link href={href} className={cn(card, 'group relative block overflow-hidden p-3 transition-shadow hover:shadow-md', hot && 'shadow-[inset_3px_0_0_rgb(var(--color-brand))]')}>
      <p className={cn('text-[12px] font-semibold', muted)}>{label}</p>
      <p className={cn('mt-1 text-[24px] font-bold leading-8 tabular-nums', hot ? 'text-[rgb(var(--color-brand))]' : '')}>{v === null ? <span className={muted} title="Yetkiniz yok ya da okunamadı">—</span> : v}</p>
    </Link>
  )
}

function AlertRow({ account, icon, text, href }: { account?: StudioAccount; icon?: React.ReactNode; text: string; href: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[rgb(var(--color-surface))]">
        {account ? <AccountAvatar account={account} size={28} /> : <span className="flex h-7 w-7 items-center justify-center">{icon}</span>}
        <span className="min-w-0 flex-1 text-[13px]">
          {account ? <b className="mr-1">{handle(account)}</b> : null}
          {text}
        </span>
        {account ? <StatePill a={account} /> : null}
      </Link>
    </li>
  )
}

// ── Platform İzinleri ───────────────────────────────────────────────────────

/**
 * İzin durumları birbirinden ikon + metin + renkle ayrılır (renk körü dostu: renk tek başına anlam taşımaz).
 *  - Verildi: hesap sahibi izni vermiş.
 *  - Eksik: platform destekliyor ama izin verilmemiş → hesap sahibinin yeniden yetkilendirmesi gerekir.
 *  - Doğrulanmadı: eski bağlantı; izin listesi kaydedilmemiş → işlem denenir, hata dürüstçe raporlanır.
 *  - Desteklenmiyor: platformun resmî API'si bu özelliği sunmuyor → izinle açılamaz.
 */
const CAP_ICON = {
  granted: { Icon: CheckCircle2, cls: 'text-emerald-700 dark:text-emerald-300', cell: '', t: 'Verildi', short: 'Var', d: 'Hesap sahibi izni vermiş.' },
  missing: { Icon: XCircle, cls: 'text-red-700 dark:text-red-300', cell: 'bg-red-500/[0.07]', t: 'Eksik', short: 'Eksik', d: 'Platform destekliyor ama izin verilmemiş. Hesap sahibinin yeniden yetkilendirmesi gerekir.' },
  unknown: { Icon: CircleDashed, cls: 'text-amber-800 dark:text-amber-300', cell: 'bg-amber-500/[0.07]', t: 'Doğrulanmadı', short: 'Doğrulanmadı', d: 'Eski bağlantı; izin listesi kaydedilmemiş. İşlem denenir, hata olursa açıkça bildirilir.' },
  unsupported: { Icon: MinusCircle, cls: 'text-[rgb(var(--color-muted))]', cell: '', t: 'Desteklenmiyor', short: 'Yok', d: 'Platformun resmî API’si bu özelliği sunmuyor; izinle açılamaz.' },
} as const
type CapState = keyof typeof CAP_ICON
const CAP_KEYS: CapabilityKey[] = ['post', 'story', 'video', 'comments_read', 'comments_reply', 'messages', 'insights']
const CAP_DESC: Record<CapabilityKey, string> = {
  post: 'Akışa görsel / kart',
  story: '24 saatlik hikâye',
  video: 'Reels / kısa video',
  comments_read: 'Yorumları toplama',
  comments_reply: 'Herkese açık cevap',
  messages: 'DM okuma ve cevap',
  insights: 'Erişim, görüntülenme',
}
const capState = (a: StudioAccount, k: CapabilityKey): CapState => (a.capabilities.find((c) => c.key === k)?.state ?? 'unknown') as CapState

export function PermissionsView() {
  const { accounts, loading, generatedAt } = useStudioData()
  const [p, setP] = useState<'' | Platform>('')
  const [only, setOnly] = useState<'' | CapabilityKey>('')
  const [st, setSt] = useState<'' | 'missing' | 'unknown'>('')
  const list = useMemo(
    () =>
      accounts.filter(
        (a) =>
          (!p || a.platform === p) &&
          (!only || capState(a, only) === (st || 'missing')) &&
          (!st || a.capabilities.some((c) => c.state === st)),
      ),
    [accounts, p, only, st],
  )
  const summary = useMemo(() => {
    const has = (s: string) => accounts.filter((a) => a.capabilities.some((c) => c.state === s)).length
    return { total: accounts.length, missing: has('missing'), unknown: has('unknown'), full: accounts.filter((a) => a.capabilities.every((c) => c.state === 'granted' || c.state === 'unsupported')).length }
  }, [accounts])
  const colCounts = useMemo(() => Object.fromEntries(CAP_KEYS.map((k) => [k, { missing: list.filter((a) => capState(a, k) === 'missing').length, unknown: list.filter((a) => capState(a, k) === 'unknown').length }])) as Record<CapabilityKey, { missing: number; unknown: number }>, [list])
  if (loading) return <div className="p-4"><Skeleton rows={8} /></div>
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-4 px-3 py-4 sm:px-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SumTile label="İzinleri tam" n={summary.full} of={summary.total} state="granted" active={false} onClick={() => setSt('')} />
        <SumTile label="Eksik izni olan" n={summary.missing} of={summary.total} state="missing" active={st === 'missing'} onClick={() => setSt(st === 'missing' ? '' : 'missing')} />
        <SumTile label="Doğrulanmamış izni olan" n={summary.unknown} of={summary.total} state="unknown" active={st === 'unknown'} onClick={() => setSt(st === 'unknown' ? '' : 'unknown')} />
        <div className={cn(card, 'p-3')}>
          <p className={cn('flex items-center gap-1.5 text-[12px] font-semibold', muted)}>
            <MinusCircle className="h-3.5 w-3.5" aria-hidden /> Desteklenmeyen
          </p>
          <p className="mt-1 text-[12.5px] leading-5">Platform API’si sunmuyor; eksik sayılmaz.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={p} onChange={setP} label="Platform" options={[{ id: '' as const, label: 'Tümü' }, ...PLATFORMS.filter((x) => accounts.some((a) => a.platform === x)).map((x) => ({ id: x, label: PLATFORM[x].label }))]} />
        <select aria-label="İzne göre süz" value={only} onChange={(e) => setOnly(e.target.value as '' | CapabilityKey)} className="h-9 max-w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]">
          <option value="">Bütün izinler</option>
          {CAP_KEYS.map((k) => (
            <option key={k} value={k}>
              «{CAPABILITY_LABEL[k]}» {st === 'unknown' ? 'doğrulanmamış' : 'eksik'} olanlar
            </option>
          ))}
        </select>
        {st || only || p ? (
          <button type="button" onClick={() => (setSt(''), setOnly(''), setP(''))} className={cn(btnGhost, 'h-8 text-[12.5px] text-[rgb(var(--color-brand))]')}>
            Süzgeçleri temizle
          </button>
        ) : null}
        <span className={cn('ml-auto text-[12px]', muted)}>{list.length} hesap</span>
      </div>

      {/* Lejant: üç «olumsuz» durumun anlamı ayrı ayrı */}
      <ul className="grid grid-cols-2 gap-2 xl:grid-cols-4" aria-label="İzin durumlarının anlamı">
        {(Object.keys(CAP_ICON) as CapState[]).map((k) => {
          const s = CAP_ICON[k]
          return (
            <li key={k} className={cn(card, 'flex gap-2 p-2.5 text-[12px] leading-[17px]')}>
              <s.Icon className={cn('mt-0.5 h-4 w-4 shrink-0', s.cls)} aria-hidden />
              <span>
                <b className={s.cls}>{s.t}</b>
                <span className={cn('block max-sm:hidden', muted)}>{s.d}</span>
              </span>
            </li>
          )
        })}
      </ul>

      {/* Tablo: başlık satırı ve hesap sütunu yapışkan; kaydırma yalnız tablo kutusunda */}
      <div className={cn(card, 'relative max-h-[min(72vh,760px)] overflow-auto overscroll-contain')}>
        <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr className="text-left align-bottom">
              <th scope="col" className="sticky left-0 top-0 z-30 w-[160px] min-w-[160px] sm:w-auto sm:min-w-[240px] border-b border-r border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-2.5 text-[11.5px] font-bold uppercase tracking-wide">
                Hesap
              </th>
              {CAP_KEYS.map((k) => (
                <th key={k} scope="col" className="sticky top-0 z-20 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 py-2.5 text-center">
                  <span className="block text-[12px] font-bold leading-4">{CAPABILITY_LABEL[k]}</span>
                  <span className={cn('block text-[11px] font-normal leading-4', muted)}>{CAP_DESC[k]}</span>
                  {colCounts[k].missing || colCounts[k].unknown ? (
                    <span className="mt-1 flex justify-center gap-2 text-[11px] font-semibold tabular-nums">
                      {colCounts[k].missing ? <span className={CAP_ICON.missing.cls}>✕ {colCounts[k].missing}</span> : null}
                      {colCounts[k].unknown ? <span className={CAP_ICON.unknown.cls}>◌ {colCounts[k].unknown}</span> : null}
                    </span>
                  ) : null}
                </th>
              ))}
              <th scope="col" className={cn('sticky top-0 z-20 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2.5 text-[11.5px] font-bold uppercase tracking-wide')}>Son doğrulama</th>
            </tr>
          </thead>
          <tbody>
            {list.map((a) => {
              const bad = a.capabilities.some((c) => c.state === 'missing')
              return (
                <tr key={a.id} className="group">
                  <th scope="row" className={cn('sticky left-0 z-10 max-w-[160px] border-b border-r border-[rgb(var(--color-border)/0.7)] bg-[rgb(var(--color-card))] px-3 py-2 sm:max-w-none sm:px-4 text-left font-normal group-hover:bg-[rgb(var(--color-surface))]', bad && 'shadow-[inset_3px_0_0_rgb(var(--color-brand))]')}>
                    <Link href={accountHref(a.id, 'ayarlar')} className="flex min-w-0 items-center gap-2.5 hover:underline">
                      <span className="max-sm:hidden"><AccountAvatar account={a} size={28} /></span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{handle(a)}</span>
                        <span className={cn('block truncate text-[11.5px]', muted)}>
                          {PLATFORM[a.platform].label}
                          {a.ownership.citySlug ? ` · ${provinceName(a.ownership.citySlug)}` : a.ownerKind === 'central' ? ' · Merkez' : ''}
                        </span>
                      </span>
                    </Link>
                  </th>
                  {CAP_KEYS.map((k) => {
                    const c = a.capabilities.find((x) => x.key === k)
                    const s = CAP_ICON[capState(a, k)] ?? CAP_ICON.unknown
                    return (
                      <td key={k} className={cn('border-b border-[rgb(var(--color-border)/0.7)] px-2 py-2 text-center group-hover:bg-[rgb(var(--color-surface)/0.6)]', s.cell)} title={`${CAPABILITY_LABEL[k]}: ${s.t}${c?.missing.length ? ` — gereken izin: ${c.missing.join(', ')}` : ''}`}>
                        <span className={cn('inline-flex items-center gap-1 text-[12px] font-semibold', s.cls, capState(a, k) === 'unsupported' && 'font-normal')}>
                          <s.Icon className="h-4 w-4 shrink-0" aria-hidden />
                          <span>{s.short}</span>
                        </span>
                      </td>
                    )
                  })}
                  <td className={cn('whitespace-nowrap border-b border-[rgb(var(--color-border)/0.7)] px-3 py-2 text-[12px] group-hover:bg-[rgb(var(--color-surface)/0.6)]', muted)}>{fmtDateTime(a.permissionsVerifiedAt)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {list.length === 0 ? <Empty title="Süzgeçlere uyan hesap yok" /> : null}
      </div>
      <p className={cn('text-[12px]', muted)}>İzinler bağlantı anında kaydedilen bilgiden okunur; bu ekran hiçbir hesabı yeniden bağlamaz ve Meta App Review’deki izinleri değiştirmez. Eksik izin, hesap sahibinin tek tek onayıyla verilir.</p>
      <SourceNote source="NaHaber hesap kayıtları" at={generatedAt} />
    </div>
  )
}

function SumTile({ label, n, of, state, active, onClick }: { label: string; n: number; of: number; state: CapState; active: boolean; onClick: () => void }) {
  const s = CAP_ICON[state]
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cn(card, 'p-3 text-left transition-shadow hover:shadow-md', active && 'ring-2 ring-[rgb(var(--color-brand)/0.5)]')}>
      <p className={cn('flex items-center gap-1.5 text-[12px] font-semibold', muted)}>
        <s.Icon className={cn('h-3.5 w-3.5', s.cls)} aria-hidden /> {label}
      </p>
      <p className="mt-1 text-[22px] font-bold leading-7 tabular-nums">
        <span className={n && state !== 'granted' ? s.cls : undefined}>{n}</span>
        <span className={cn('text-[13px] font-semibold', muted)}> / {of} hesap</span>
      </p>
    </button>
  )
}

// ── İl ve Marka Ağı ─────────────────────────────────────────────────────────

export function NetworkView() {
  const { accounts, loading } = useStudioData()
  const byCity = useMemo(() => {
    const m = new Map<string, StudioAccount[]>()
    for (const a of accounts) {
      const c = a.ownership.citySlug ?? (a.scope?.geo.kind === 'provinces' && a.scope.geo.citySlugs?.length === 1 ? a.scope.geo.citySlugs[0] : null)
      const k = c ?? '__merkez'
      const l = m.get(k)
      if (l) l.push(a)
      else m.set(k, [a])
    }
    return m
  }, [accounts])
  if (loading) return <div className="p-4"><Skeleton rows={8} /></div>
  const central = byCity.get('__merkez') ?? []
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-4 px-3 py-4 sm:px-5">
      {central.length ? <CityCard name="Merkez ve ulusal hesaplar" list={central} /> : null}
      {TURKEY_REGIONS.map((r) => {
        const cities = [...byCity.keys()].filter((c) => c !== '__merkez' && regionOf(c) === r.id).sort((x, y) => provinceName(x).localeCompare(provinceName(y), 'tr'))
        if (!cities.length) return null
        return (
          <section key={r.id}>
            <h2 className="mb-2 text-[14px] font-bold">{r.name} <span className={cn('font-normal', muted)}>· {cities.length} il</span></h2>
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))]">
              {cities.map((c) => (
                <CityCard key={c} name={provinceName(c)} list={byCity.get(c)!} />
              ))}
            </div>
          </section>
        )
      })}
      <p className={cn('text-[12px]', muted)}>Ayrıntılı harita ve il ekipleri: <Link href="/admin/social/network" className="underline">eski İl Ağı ekranı</Link>.</p>
    </div>
  )
}

function CityCard({ name, list }: { name: string; list: StudioAccount[] }) {
  return (
    <div className={cn(card, 'p-3')}>
      <p className="mb-2 flex items-center gap-2 text-[13.5px] font-bold">
        <span className="flex-1 truncate">{name}</span>
        <span className={cn('text-[12px] font-normal', muted)}>{list.length} hesap</span>
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {list.map((a) => (
          <li key={a.id}>
            <Link href={accountHref(a.id)} title={`${handle(a)} · ${PLATFORM[a.platform].label}`} className="block rounded-full">
              <AccountAvatar account={a} size={30} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ── Sistem Sağlığı ──────────────────────────────────────────────────────────

const ST: Record<string, ['ok' | 'warn' | 'bad' | 'neutral', string]> = {
  PRODUCTION: ['ok', 'Production'], SANDBOX: ['warn', 'Sandbox'], DEVELOPMENT: ['warn', 'Geliştirme'], UNKNOWN: ['neutral', 'Bilinmiyor'],
  APPROVED: ['ok', 'Onaylı'], NOT_SUBMITTED: ['warn', 'Gönderilmedi'], NOT_REQUIRED: ['neutral', 'Gerekmez'], IN_REVIEW: ['info' as 'neutral', 'İncelemede'],
  ADVANCED: ['ok', 'Advanced'], STANDARD_ONLY: ['warn', 'Yalnız Standard'], NOT_APPLICABLE: ['neutral', 'Uygulanmaz'],
  AVAILABLE: ['ok', 'Açık'], NOT_AVAILABLE: ['warn', 'Kapalı'], REQUIRED: ['warn', 'Gerekli'],
  PASS: ['ok', 'Doğrulandı'], FAIL: ['bad', 'Başarısız'], NOT_TESTED: ['neutral', 'Test edilmedi'], NOT_CONFIGURED: ['bad', 'Ayarlı değil'],
}
const S = ({ v }: { v: string }) => {
  const [tone, t] = ST[v] ?? ['neutral', v]
  return <Pill tone={tone} title={v}>{t}</Pill>
}

export function HealthView() {
  const { central } = useStudioData()
  const q = useStudioQuery<SocialHealthReport>(central ? '/api/admin/social/health' : null)
  if (!central) return <NoAccess what="Sistem Sağlığı" />
  const d = q.data
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4 px-3 py-4 sm:px-5">
      <div className="flex items-center gap-2">
        <SourceNote source="sunucu sağlık özeti (salt okuma, isteğe bağlı)" at={d?.generatedAt} />
        <button type="button" onClick={() => void q.reload()} className={cn(btnGhost, 'ml-auto')}>
          <RefreshCw className={cn('h-4 w-4', q.loading && 'animate-spin')} aria-hidden /> Yenile
        </button>
      </div>
      {q.loading && !d ? (
        <div className={card}><Skeleton rows={6} /></div>
      ) : q.error ? (
        <ErrorBox error={q.error} status={q.status} onRetry={() => void q.reload()} />
      ) : d ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Mini label="Belirsiz yayın" v={d.publishing.uncertain === null ? '—' : `${d.publishing.uncertain}${d.publishing.uncertainCapped ? '+' : ''}`} />
            <Mini label="Arka plan işçisi son tur" v={d.worker?.lastRunAt ? fmtDateTime(d.worker.lastRunAt) : '—'} sub={d.worker?.ageMinutes != null ? `${d.worker.ageMinutes} dk önce` : undefined} />
            <Mini label="Webhook doğrulama" v={d.webhook.verifyTokenConfigured ? 'Tanımlı' : 'Tanımsız'} sub={`${d.webhook.signatureSecrets} imza anahtarı tanımlı`} />
            <Mini label="Gelen kutusu AI" v={d.inboxAi.dm ? 'DM: açık' : 'DM: kapalı'} sub={`Yorum: ${d.inboxAi.comments === 'off' ? 'kapalı' : d.inboxAi.comments === 'manual' ? 'elle' : 'tümü'}`} />
          </div>
          <Section title="Platformlar">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-[13px]">
                <thead>
                  <tr className={cn('border-b border-[rgb(var(--color-border))] text-left text-[11px] uppercase', muted)}>
                    <th className="px-4 py-2">Platform</th><th className="px-2 py-2">OAuth</th><th className="px-2 py-2">Ortam</th><th className="px-2 py-2">App Review</th><th className="px-2 py-2">Erişim düzeyi</th><th className="px-2 py-2">Genel bağlantı</th><th className="px-2 py-2">Yayın</th><th className="px-2 py-2">Webhook</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgb(var(--color-border)/0.7)]">
                  {d.platforms.map((p) => (
                    <tr key={p.platform}>
                      <td className="px-4 py-2"><span className="flex items-center gap-2 font-semibold"><PlatformBadge p={p.platform} className="h-4 w-4 ring-0" /> {p.label}</span></td>
                      <td className="px-2 py-2"><Pill tone={p.oauthConfigured ? 'ok' : 'bad'}>{p.oauthConfigured ? 'Ayarlı' : 'Ayarsız'}</Pill></td>
                      <td className="px-2 py-2"><S v={p.environment} /></td>
                      <td className="px-2 py-2"><S v={p.appReview} /></td>
                      <td className="px-2 py-2"><S v={p.advancedAccess} /></td>
                      <td className="px-2 py-2"><S v={p.publicOnboarding} /></td>
                      <td className="px-2 py-2"><S v={p.publishingVerification} /></td>
                      <td className="px-2 py-2"><S v={p.webhookVerification} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={cn('border-t border-[rgb(var(--color-border))] px-4 py-2 text-[12px]', muted)}>Published, Business Verification, App Review ve Advanced Access ayrı durumlardır; biri diğerinin kanıtı sayılmaz.</p>
          </Section>
          {d.accounts ? (
            <Section title="Hesap durumları (platform bazında)">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead>
                    <tr className={cn('border-b border-[rgb(var(--color-border))] text-left text-[11px] uppercase', muted)}>
                      <th className="px-4 py-2">Platform</th><th className="px-2 py-2 text-right">Toplam</th><th className="px-2 py-2 text-right">Etkin</th><th className="px-2 py-2 text-right">Yeniden bağlanmalı</th><th className="px-2 py-2 text-right">Duraklatılmış</th><th className="px-2 py-2 text-right">Kapalı</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgb(var(--color-border)/0.7)] tabular-nums">
                    {Object.entries(d.accounts.byPlatform).filter(([, r]) => r.total).map(([p, r]) => (
                      <tr key={p}>
                        <td className="px-4 py-2 font-semibold">{PLATFORM[p as Platform]?.label ?? p}</td>
                        <td className="px-2 py-2 text-right">{r.total}</td><td className="px-2 py-2 text-right">{r.active}</td><td className="px-2 py-2 text-right">{r.needsReauth}</td><td className="px-2 py-2 text-right">{r.paused}</td><td className="px-2 py-2 text-right">{r.disabled}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          ) : null}
          <p className={cn('text-[12px]', muted)}>Ayrıntılı uyum (veri silme bildirimleri) ve işçi sayaçları: <Link href="/admin/social/health" className="underline">eski Sağlık ekranı</Link>.</p>
        </>
      ) : null}
    </div>
  )
}

function Mini({ label, v, sub }: { label: string; v: string; sub?: string }) {
  return (
    <div className={cn(card, 'p-3')}>
      <p className={cn('text-[12px] font-semibold', muted)}>{label}</p>
      <p className="mt-1 truncate text-[16px] font-bold">{v}</p>
      {sub ? <p className={cn('text-[11.5px]', muted)}>{sub}</p> : null}
    </div>
  )
}

// ── Ekip, Ayarlar, Otomasyon ────────────────────────────────────────────────

const TEAM_COLS: Array<{ perm: 'social:view' | 'system:settings'; label: string }> = [
  { perm: 'social:view', label: 'Sosyal ekranları görür' },
  { perm: 'system:settings', label: 'Mesaj, yorum, otomasyon, hesap yönetimi' },
]

export function TeamView() {
  // Bölüm adreste durur (?bolum=calisma-alanlari): eski «Çalışma Alanları» bağlantısı doğru sekmeye iner.
  const router = useRouter()
  const sp = useSearchParams()
  const tab: 'roles' | 'workspaces' = sp?.get('bolum') === 'calisma-alanlari' ? 'workspaces' : 'roles'
  const setTab = (t: 'roles' | 'workspaces') => {
    const q = new URLSearchParams(sp?.toString() ?? '')
    if (t === 'workspaces') q.set('bolum', 'calisma-alanlari')
    else q.delete('bolum')
    const str = q.toString()
    router.replace(str ? `?${str}` : '?', { scroll: false })
  }
  return (
    <div className="mx-auto w-full max-w-[1300px] space-y-4 px-3 py-4 sm:px-5">
      <Segmented value={tab} onChange={setTab} label="Bölüm" options={[{ id: 'roles', label: 'Kurum rolleri' }, { id: 'workspaces', label: 'Müşteri çalışma alanları' }]} />
      {tab === 'roles' ? (
        <SocialStudioHub
          status={{ tone: 'info', text: 'Yetkiler CMS rollerinden gelir (tablo canlı rol tanımlarından üretilir). Bütün işlemler sunucuda yeniden denetlenir; menüde gizlemek güvenlik sayılmaz.' }}
          links={[
            { href: '/admin/users', label: 'Kullanıcılar ve roller', description: 'CMS kullanıcılarına rol atama', requiredPermissions: ['users:read', 'roles:manage'] },
            { href: '/admin/ekip', label: 'İl ekipleri', description: 'İl / kategori kapsamlı personel', requiredPermissions: ['users:assign_role'] },
          ]}
        >
          <div className={cn(card, 'overflow-x-auto')}>
            <table className="w-full min-w-[520px] text-[13px]">
              <thead>
                <tr className={cn('border-b border-[rgb(var(--color-border))] text-left text-[11px] uppercase', muted)}>
                  <th className="px-4 py-2">Rol</th>
                  {TEAM_COLS.map((c) => <th key={c.perm} className="px-4 py-2">{c.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgb(var(--color-border)/0.7)]">
                {CMS_STAFF_ROLES.map((role) => (
                  <tr key={role}>
                    <td className="px-4 py-2 font-semibold">{CMS_ROLE_LABELS[role]}</td>
                    {TEAM_COLS.map((c) => {
                      const has = role === 'super_admin' || ROLE_PERMISSIONS[role].includes(c.perm)
                      return <td key={c.perm} className="px-4 py-2">{has ? <span className="font-semibold text-emerald-600">Evet</span> : <span className={muted}>Hayır</span>}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SocialStudioHub>
      ) : (
        <WorkspaceCenter />
      )}
    </div>
  )
}

export function SettingsView() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-3 py-4 sm:px-5">
      <SocialStudioHub
        status={{ tone: 'info', text: 'Ayar değerleri kendi ekranlarında değiştirilir; bu sayfa hepsini tek yerde toplar. Tema seçimi üst çubuktaki düğmededir (Açık / Koyu / Sistem).' }}
        links={[
          { href: '/admin/social/accounts', label: 'Hesap bağlantıları ve yayın kapsamı', description: 'Hesap bağla / yeniden bağla, il-kategori kapsamı, biçimler', requiredPermissions: ['social:view'] },
          { href: `${BASE}/otomasyonlar`, label: 'Otomasyon kuralları', description: 'Kural başına tetik, limit', requiredPermissions: ['system:settings'] },
          { href: '/admin/social/inbox', label: 'Otomatik cevap ayarları', description: 'Gelen kutusu otomatik cevap ve AI taslak tercihleri (onaysız açılmaz)', requiredPermissions: ['system:settings'] },
          { href: '/admin/social/sound', label: 'İl ses ve renk profilleri', description: 'Video üretiminde il başına renk, ses ve müzik', requiredPermissions: ['system:settings'] },
          { href: '/admin/social/places', label: 'Konum etiketleri', description: 'IG/FB konum eşleme', requiredPermissions: ['system:settings'] },
          { href: '/admin/media-studio/reels/ayarlar', label: 'Seslendirme Stüdyosu', description: 'Ses, müzik ve görünüm ayarları, müzik deposu, ses kotaları', requiredPermissions: ['social:view'] },
          { href: '/admin/social', label: 'Paylaşım Masası gelişmiş ayarları', description: 'Eski yol otomasyon anahtarları ve Facebook uygulaması', requiredPermissions: ['system:settings'] },
          { href: '/admin/settings', label: 'Global Ayarlar', description: 'Site geneli ayarlar', requiredPermissions: ['system:settings'] },
        ]}
      />
    </div>
  )
}

export function AutomationView() {
  const { can } = useCmsAuth()
  if (!can('system:settings')) return <NoAccess what="Otomasyonlar" />
  return (
    <div className="mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-5">
      <AutomationRulesPanel />
    </div>
  )
}
