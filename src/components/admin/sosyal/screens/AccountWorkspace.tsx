'use client'

/**
 * Hesap çalışma alanı — tek hesabın her şeyi: genel bakış, mesajlar, yorumlar, paylaşımlar,
 * takvim, analiz, otomasyon, ayarlar. Etkin hesap her zaman üstte görünür; hızlı değiştirici
 * üst çubukta. Her sekme sunucuya hesap kimliğiyle gider ve sunucu o hesapla sınırlar
 * (mesaj/yorum/paylaşım/analiz/takvim uçları accountId'yi doğrular).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, CalendarClock, CheckCircle2, CircleDashed, ExternalLink, Inbox, KeyRound, MessageSquare, MinusCircle, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { CAPABILITY_LABEL, type CapabilityKey } from '@/lib/social/accounts/capabilityMatrix'
import { AutomationRulesPanel } from '@/components/admin/social/AutomationRulesPanel'
import type { SocialAccountPublic } from '@/lib/social/accounts/types'
import { useStudioData, useStudioQuery, type StudioAccount } from '../data'
import { ACCOUNT_TABS, accountHref, type AccountTab } from '../nav'
import { AccountAvatar, Empty, Loading, NoAccess, PLATFORM, Pill, Section, btnSecondary, card, fmtDate, fmtDateTime, muted } from '../ui'
import { StatePill, provinceName } from './AccountsScreen'
import { InboxView } from './InboxView'
import { CommentsView, PostThumb } from './CommentsView'
import { PostsView } from './PostsView'
import { CalendarView } from './CalendarView'
import { AnalyticsView } from './AnalyticsView'
import { askConfirm } from '@/components/admin/ui/confirm'
import { AccountDetailPanel, type DetailTab } from '@/components/admin/social/accounts/AccountDetailPanel'
import type { ReturnedAccount } from '@/components/social/SocialAccountsManager'
import type { SocialAccountRow, SocialMe } from '@/components/social/socialClient'
import { accountState, confirmDiscard } from '@/lib/social/accounts/accountListView'
import { scopeRows } from '@/components/social/scopeText'
import { RESULT_MESSAGES } from '@/lib/social/accounts/connect/resultMessages'
import { forgetScopeDraft, forgetSettingsReturn, readScopeDraft } from '@/lib/social/accounts/settingsReturn'
import { useLeaveGuard } from '../leaveGuard'
import { useSection } from '../SectionBar'


const CAP_STATE = {
  granted: { t: 'Verildi', Icon: CheckCircle2, tone: 'text-emerald-600 dark:text-emerald-400' },
  missing: { t: 'Eksik', Icon: XCircle, tone: 'text-red-600 dark:text-red-400' },
  unknown: { t: 'Doğrulanmadı', Icon: CircleDashed, tone: 'text-amber-600 dark:text-amber-400' },
  unsupported: { t: 'Platform desteklemiyor', Icon: MinusCircle, tone: 'text-[rgb(var(--color-muted))]' },
} as const

export function AccountWorkspace({ accountId, tab }: { accountId: string; tab: AccountTab }) {
  const { byId, loading } = useStudioData()
  const { can } = useCmsAuth()
  const a = byId.get(accountId)
  // Telefonda sekmeler kayar: açık sekme görünür yere alınır.
  const nav = useRef<HTMLElement>(null)
  const ready = !!a
  useEffect(() => {
    const el = nav.current
    const on = el?.querySelector<HTMLElement>('[aria-current="page"]')
    if (el && on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2
  }, [accountId, tab, ready])
  if (loading) return <Loading />
  if (!a) return <Empty icon={<AlertTriangle />} title="Hesap bulunamadı" text="Bu hesap yok ya da sizin yetkinizde değil." action={<Link className={btnSecondary} href="/admin/sosyal/hesaplar">Hesaplarım’a dön</Link>} />
  const tabs = ACCOUNT_TABS.filter((t) => can(t.need))
  const active = tabs.some((t) => t.id === tab) ? tab : 'genel'
  const work = active === 'mesajlar'
  return (
    <div className={cn('flex min-h-0 min-w-0 flex-col', work && 'flex-1')}>
      <div className="shrink-0 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        <div className="flex min-w-0 items-center gap-3 px-3 pt-3 sm:px-5">
          <AccountAvatar account={a} size={44} />
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-center gap-2">
              <span className="truncate text-[16px] font-bold">{a.displayName}</span>
              <StatePill a={a} />
            </p>
            <p className={cn('truncate text-[12.5px]', muted)}>
              {a.username ? `@${a.username} · ` : ''}
              {PLATFORM[a.platform].label}
              {a.ownership.citySlug ? ` · ${provinceName(a.ownership.citySlug)}` : ''}
            </p>
          </div>
          {a.workload ? (
            <div className="hidden items-center gap-4 text-[12.5px] md:flex">
              <Link href={accountHref(a.id, 'mesajlar')} className="flex items-center gap-1 hover:underline max-lg:min-h-11"><Inbox className="h-4 w-4" aria-hidden /> <b>{a.workload.awaitingMessages}</b> mesaj</Link>
              <Link href={accountHref(a.id, 'yorumlar')} className="flex items-center gap-1 hover:underline max-lg:min-h-11"><MessageSquare className="h-4 w-4" aria-hidden /> <b>{a.workload.awaitingComments}</b> yorum</Link>
              <Link href={accountHref(a.id, 'takvim')} className="flex items-center gap-1 hover:underline max-lg:min-h-11"><CalendarClock className="h-4 w-4" aria-hidden /> <b>{a.workload.scheduled}</b> planlı</Link>
            </div>
          ) : null}
        </div>
        <nav ref={nav} aria-label="Hesap bölümleri" className="mt-2 flex gap-1 overflow-x-auto px-2 sm:px-4 [scrollbar-width:none]">
          {tabs.map((t) => {
            const on = t.id === active
            const n = t.id === 'mesajlar' ? a.workload?.awaitingMessages : t.id === 'yorumlar' ? a.workload?.awaitingComments : t.id === 'takvim' ? a.workload?.scheduled : 0
            return (
              <Link key={t.id} href={accountHref(a.id, t.id)} aria-current={on ? 'page' : undefined} className={cn('relative flex h-10 shrink-0 items-center gap-1.5 px-3 text-[13px] font-semibold', on ? 'text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
                {t.label}
                {n ? <span className="rounded-full bg-[rgb(var(--color-surface))] px-1.5 text-[11px] tabular-nums">{n}</span> : null}
                {on ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded bg-[rgb(var(--color-brand))]" aria-hidden /> : null}
              </Link>
            )
          })}
        </nav>
      </div>
      <div className={cn('min-h-0 min-w-0', work ? 'flex flex-1 overflow-hidden' : '')}>
        {active === 'genel' ? <Overview a={a} /> : null}
        {active === 'mesajlar' ? <InboxView key={a.id} accountId={a.id} /> : null}
        {active === 'yorumlar' ? <CommentsView key={a.id} accountId={a.id} /> : null}
        {active === 'paylasimlar' ? <PostsView key={a.id} account={a} /> : null}
        {active === 'takvim' ? <CalendarView key={a.id} accountId={a.id} /> : null}
        {active === 'analiz' ? <AnalyticsView key={a.id} accountId={a.id} /> : null}
        {active === 'otomasyon' ? <Automation a={a} /> : null}
        {active === 'ayarlar' ? <AccountSettings key={a.id} a={a} /> : null}
      </div>
    </div>
  )
}

type LedgerPost = { id: string; status: string; title: string | null; imageUrl: string | null; permalink: string | null; publishedAt: number | null; updatedAt: number; format: string }
type Plan = { id: string; newsTitle: string; dueAt: number | null; status: string; mode: string }

function Overview({ a }: { a: StudioAccount }) {
  const { central } = useStudioData()
  const posts = useStudioQuery<{ items: LedgerPost[] }>(central ? `/api/admin/social/studio/posts?accountId=${encodeURIComponent(a.id)}` : null)
  const plans = useStudioQuery<{ items: Plan[] }>(`/api/admin/social/scheduled-shares?accountId=${encodeURIComponent(a.id)}`)
  const recent = (posts.data?.items ?? []).slice(0, 6)
  const upcoming = (plans.data?.items ?? []).filter((p) => p.status === 'queued').slice(0, 6)
  const stats = useMemo(() => {
    const l = posts.data?.items ?? []
    const week = Date.now() - 7 * 86_400_000
    return { week: l.filter((p) => p.status === 'succeeded' && (p.publishedAt ?? 0) >= week).length, failed: l.filter((p) => p.status === 'failed').length, uncertain: l.filter((p) => p.status === 'uncertain').length }
  }, [posts.data])
  const miss = a.capabilities.filter((c) => c.state === 'missing')
  return (
    <div className="mx-auto grid w-full max-w-[1400px] gap-4 px-3 py-4 sm:px-5 lg:grid-cols-3">
      {a.publishBlocker || miss.length || a.tokenWarning ? (
        <div className="space-y-2 lg:col-span-3">
          {a.publishBlocker ? <Alert text="Bu hesaba şu an paylaşım yapılamıyor." to={accountHref(a.id, 'ayarlar')} /> : null}
          {a.tokenWarning ? <Alert text={`Bağlantı süresi ${a.tokenExpiresAt ? fmtDate(a.tokenExpiresAt) : 'yakında'} doluyor.`} to={accountHref(a.id, 'ayarlar')} /> : null}
          {miss.length ? <Alert text={`Eksik izin: ${miss.map((c) => CAPABILITY_LABEL[c.key]).join(', ')}`} to={accountHref(a.id, 'ayarlar')} /> : null}
        </div>
      ) : null}
      <PhonePermissions a={a} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-3">
        <Stat label="Son 7 gün paylaşım" v={central ? stats.week : null} />
        <Stat label="Cevap bekleyen mesaj" v={a.workload?.awaitingMessages ?? null} href={accountHref(a.id, 'mesajlar')} />
        <Stat label="Cevap bekleyen yorum" v={a.workload?.awaitingComments ?? null} href={accountHref(a.id, 'yorumlar')} />
        <Stat label="Sorunlu paylaşım" v={central ? stats.failed + stats.uncertain : null} href={accountHref(a.id, 'paylasimlar')} />
      </div>
      <Section title="Son paylaşımlar" className="lg:col-span-2" action={<Link href={accountHref(a.id, 'paylasimlar')} className="text-[12.5px] font-semibold text-[rgb(var(--color-brand))] hover:underline max-lg:inline-flex max-lg:min-h-11 max-lg:min-w-11 max-lg:items-center max-lg:justify-end max-lg:text-[14px]">Tümü</Link>}>
        {!central ? (
          <p className={cn('p-4 text-[13px]', muted)}>Paylaşım geçmişi merkez yöneticilere açıktır.</p>
        ) : posts.loading && !posts.data ? (
          <Loading />
        ) : recent.length === 0 ? (
          <Empty title="Henüz NaHaber’den paylaşım yok" />
        ) : (
          <ul className="divide-y divide-[rgb(var(--color-border))]">
            {recent.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                <PostThumb src={p.imageUrl} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold">{p.title ?? 'Başlığı okunamayan haber'}</p>
                  <p className={cn('text-[12px]', muted)}>{fmtDateTime(p.publishedAt ?? p.updatedAt)}</p>
                </div>
                <Pill tone={p.status === 'succeeded' ? 'ok' : p.status === 'failed' ? 'bad' : 'warn'}>{p.status === 'succeeded' ? 'Yayımlandı' : p.status === 'failed' ? 'Başarısız' : p.status === 'uncertain' ? 'Belirsiz' : 'Gönderiliyor'}</Pill>
                {p.permalink ? <a href={p.permalink} target="_blank" rel="noopener noreferrer" aria-label="Gönderiyi aç" className={muted}><ExternalLink className="h-4 w-4" /></a> : null}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Sıradaki planlar" action={<Link href={accountHref(a.id, 'takvim')} className="text-[12.5px] font-semibold text-[rgb(var(--color-brand))] hover:underline max-lg:inline-flex max-lg:min-h-11 max-lg:min-w-11 max-lg:items-center max-lg:justify-end max-lg:text-[14px]">Takvim</Link>}>
        {plans.loading && !plans.data ? (
          <Loading />
        ) : upcoming.length === 0 ? (
          <Empty title="Bekleyen plan yok" />
        ) : (
          <ul className="divide-y divide-[rgb(var(--color-border))]">
            {upcoming.map((p) => (
              <li key={p.id} className="px-4 py-2.5">
                <p className="truncate text-[13px] font-semibold">{p.newsTitle}</p>
                <p className={cn('text-[12px]', muted)}>{fmtDateTime(p.dueAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

/** Telefonda hesabın ilk bilgisi: kapsamı, biçimleri ve platform izinleri tek yerde. Kapsam yalnız telefonda okunur (masaüstünde ek istek yok). */
function PhonePermissions({ a }: { a: StudioAccount }) {
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const m = window.matchMedia('(max-width: 1023px)')
    const read = () => setPhone(m.matches)
    read()
    m.addEventListener('change', read)
    return () => m.removeEventListener('change', read)
  }, [])
  const rows = useStudioQuery<{ accounts: SocialAccountRow[] }>(phone ? '/api/social/accounts' : null)
  const row = rows.data?.accounts.find((x) => x.id === a.id) ?? null
  const link = cn(btnSecondary, 'min-h-12 w-full justify-center text-[14px]')
  return (
    <section aria-label="Kapsam ve izinler" className={cn(card, 'p-3 lg:hidden')}>
      <h2 className="text-[17px] font-semibold">Kapsam ve izinler</h2>
      <p className={cn('mt-1 text-[14px]', muted)}>{a.ownership.citySlug ? `${provinceName(a.ownership.citySlug)} hesabı` : 'İle bağlı olmayan hesap'}</p>
      {row?.publishScope ? (
        <dl className="mt-2 divide-y divide-[rgb(var(--color-border))]">
          {scopeRows(row.publishScope).map((r) => (
            <div key={r.label} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-1.5 text-[14px]">
              <dt className={cn('shrink-0', muted)}>{r.label}</dt>
              <dd className="ml-auto min-w-0 flex-1 basis-32 max-w-full text-right font-medium">{r.value}</dd>
            </div>
          ))}
        </dl>
      ) : rows.error ? (
        <div className="mt-2 flex items-center justify-between gap-3 text-[14px]"><p>Kapsam okunamadı.</p><button type="button" className={cn(btnSecondary, 'min-h-11')} onClick={() => void rows.reload()}>Yeniden dene</button></div>
      ) : rows.data ? (
        <p className={cn('mt-2 text-[14px]', muted)}>Bu hesabın kayıtlı yayın kapsamı yok ya da sizin yetkinizde değil.</p>
      ) : <p className={cn('mt-2 text-[14px]', muted)}>Kapsam yükleniyor…</p>}
      <h3 className="mt-3 text-[15px] font-semibold">Platformun verdiği izinler</h3>
      <ul className="mt-1 divide-y divide-[rgb(var(--color-border))]">
        {a.capabilities.filter((c) => c.key === 'post' || c.key === 'video' || c.key === 'story').map((c) => {
          const s = CAP_STATE[c.state as keyof typeof CAP_STATE] ?? CAP_STATE.unknown
          return <li key={c.key} className="flex min-h-11 items-center justify-between gap-3 text-[14px]"><span>{CAPABILITY_LABEL[c.key]}</span><span className={cn('flex items-center gap-1.5 font-semibold', s.tone)}><s.Icon className="h-4 w-4" aria-hidden />{s.t}</span></li>
        })}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {row?.canManage && row.publishScope ? <Link href={`${accountHref(a.id, 'ayarlar')}?bolum=kapsam`} className={link}>Kapsamı düzenle</Link> : null}
        <Link href={`${accountHref(a.id, 'ayarlar')}?bolum=yetenekler`} className={link}>İzinleri denetle</Link>
      </div>
      {row && !row.canManage ? <p className={cn('mt-2 text-[13px]', muted)}>Kapsamı yalnız hesabı yönetenler değiştirebilir; burada salt okunur.</p> : null}
    </section>
  )
}

function Alert({ text, to }: { text: string; to: string }) {
  return (
    <Link href={to} className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[13px] font-medium text-amber-900 hover:underline dark:text-amber-200">
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> {text}
    </Link>
  )
}

function Stat({ label, v, href }: { label: string; v: number | null; href?: string }) {
  const body = (
    <>
      <p className={cn('text-[12px] font-semibold', muted)}>{label}</p>
      <p className="mt-1 text-[22px] font-bold leading-7 tabular-nums">{v === null ? <span className={muted} title="Yetkiniz yok ya da okunamadı">—</span> : v}</p>
    </>
  )
  return href ? <Link href={href} className={cn(card, 'block p-3 hover:shadow-md')}>{body}</Link> : <div className={cn(card, 'p-3')}>{body}</div>
}

function Automation({ a }: { a: StudioAccount }) {
  const only = useMemo(() => (x: SocialAccountPublic) => x.id === a.id, [a.id])
  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 py-4 sm:px-5">
      <AutomationRulesPanel ownerFilter={only} />
    </div>
  )
}

const SETTINGS_SECTIONS = { genel: 'general', yetenekler: 'capabilities', kapsam: 'scope', gecmis: 'history' } as const satisfies Record<string, DetailTab>
type SettingsSection = keyof typeof SETTINGS_SECTIONS
const SECTION_IDS = Object.keys(SETTINGS_SECTIONS) as SettingsSection[]

/**
 * Hesabın BÜTÜN ayarları burada yapılır: bağlantı denetimi, duraklatma, yeniden bağlama, ek izinler, yayın kapsamı,
 * bağlantıyı kaldırma. Ekran, eski hesap panelinin kendisidir (AccountDetailPanel): aynı uçlar, aynı onay pencereleri,
 * aynı yetki denetimi. Seçili bölüm adrestedir (`?bolum=`).
 */
function AccountSettings({ a }: { a: StudioAccount }) {
  const { reload: reloadStudio } = useStudioData()
  const rows = useStudioQuery<{ accounts: SocialAccountRow[] }>('/api/social/accounts')
  const me = useStudioQuery<SocialMe>('/api/social/me')
  const [section, setSection] = useSection<SettingsSection>(SECTION_IDS, 'genel')
  const [dirty, setDirty] = useState(false)
  const sp = useSearchParams()
  const router = useRouter()
  // Platform girişinin sonucu bir kez gösterilir; adresten silinir ki yenilemede eski sonuç yeniden görünmesin.
  const code = sp?.get('social') ?? ''
  const [result, setResult] = useState(RESULT_MESSAGES[code])
  useEffect(() => {
    if (!code) return
    setResult(RESULT_MESSAGES[code])
    router.replace(accountHref(a.id, 'ayarlar') + (section === 'genel' ? '' : `?bolum=${section}`), { scroll: false })
  }, [code, a.id, router, section])
  useLeaveGuard(dirty, async () => confirmDiscard(true, (m) => askConfirm(m, { ok: 'Kaydetmeden çık', danger: true })))
  // Yarım bırakılan platform girişinin dönüş kaydı kalmasın.
  useEffect(() => forgetSettingsReturn(), [])
  // Yeni bağlanan hesap: sihirbazda seçilen kapsam «Yayın kapsamı» bölümünde hazır gelir, kaydetmek kullanıcıya kalır.
  const [draft] = useState(() => readScopeDraft<Pick<ReturnedAccount, 'district' | 'prefill'>>(a.id))
  useEffect(() => forgetScopeDraft(), [])

  const row = useMemo(() => {
    const r = rows.data?.accounts.find((x) => x.id === a.id)
    // Yayın engeli stüdyonun kuralından gelir: yalnız video yayımlayan hesaplarda da doğrudur.
    return r ? { ...r, health: { ...r.health, publishBlocker: a.publishBlocker as SocialAccountRow['health']['publishBlocker'] } } : null
  }, [rows.data, a.id, a.publishBlocker])

  const error = rows.error ?? me.error
  if (error) {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-3 py-4 sm:px-5">
        <Empty icon={<AlertTriangle />} title="Hesap ayarları yüklenemedi" text={error} action={<button type="button" className={btnSecondary} onClick={() => void Promise.all([rows.reload(), me.reload()])}>Tekrar dene</button>} />
      </div>
    )
  }
  if (!rows.data || !me.data) return <Loading />
  if (!row) return <Empty icon={<AlertTriangle />} title="Bu hesabın ayarları açılamıyor" text="Hesap kaydı bulunamadı ya da sizin yetkinizde değil." />

  return (
    <div className="mx-auto w-full max-w-[1200px] px-3 py-4 sm:px-5">
      {result ? (
        <p role="status" className={cn('mb-4 rounded-lg px-3 py-2 text-[13px] font-medium', result.ok ? 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-200' : 'bg-amber-500/10 text-amber-900 dark:text-amber-200')}>
          {result.text}
        </p>
      ) : null}
      <AccountDetailPanel
        embedded
        overlay={false}
        account={row}
        state={accountState(row)}
        rules={[]}
        me={me.data}
        initialTab={SETTINGS_SECTIONS[section]}
        returned={section === 'kapsam' ? draft : null}
        aside={<PlatformPermissions a={a} />}
        onTabChange={(t) => setSection(SECTION_IDS.find((k) => SETTINGS_SECTIONS[k] === t) ?? 'genel')}
        onDirtyChange={setDirty}
        onChanged={() => void Promise.all([rows.reload(), reloadStudio()])}
      />
    </div>
  )
}

function PlatformPermissions({ a }: { a: StudioAccount }) {
  return (
    <Section title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4" aria-hidden /> Platform izinleri</span>}>
      <ul className="divide-y divide-[rgb(var(--color-border))]">
        {a.capabilities.map((c) => {
          const s = CAP_STATE[c.state as keyof typeof CAP_STATE] ?? CAP_STATE.unknown
          return (
            <li key={c.key} className="flex items-start gap-3 px-4 py-2.5">
              <s.Icon className={cn('mt-0.5 h-4 w-4 shrink-0', s.tone)} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold">{CAPABILITY_LABEL[c.key as CapabilityKey]}</p>
                {c.state === 'missing' && c.missing.length ? <p className={cn('break-words text-[12px]', muted)}>Gereken izin: {c.missing.join(', ')}</p> : null}
              </div>
              <span className={cn('shrink-0 text-[12.5px] font-semibold', s.tone)}>{s.t}</span>
            </li>
          )
        })}
      </ul>
      <p className={cn('border-t border-[rgb(var(--color-border))] px-4 py-2 text-[12px]', muted)}>«Doğrulanmadı»: izin bilgisi bağlantı anında kaydedilmemiş; hata değildir. Eksik izin, hesap sahibinin yeniden onayıyla verilir (toplu yeniden bağlama yapılmaz).</p>
    </Section>
  )
}

export function AccountWorkspaceGuard({ accountId, tab }: { accountId: string; tab: AccountTab }) {
  const { can } = useCmsAuth()
  if (!can('social:view')) return <NoAccess what="Sosyal Stüdyo" />
  return <AccountWorkspace accountId={accountId} tab={tab} />
}
