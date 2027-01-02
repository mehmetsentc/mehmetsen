'use client'

/**
 * /admin/sosyal/* — tek giriş. Adres → ekran (nav.ts parseRoute). Bayrak kapalıysa (varsayılan)
 * yeni stüdyo açılmaz ve eski ekranlara yönlendiren kısa bir not görünür.
 */
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { ShareHistory } from '@/components/social/ShareHistory'
import { StudioDataProvider, handle, useStudioData } from './data'
import { SCREEN_TITLE, BASE, MAIN_NAV, ADMIN_NAV, isSocialStudioV3Enabled, parseRoute, ACCOUNT_TABS, type Route } from './nav'
import { SocialShell } from './SocialShell'
import { useAccountParam } from './useAccountParam'
import { SectionBar, SectionBody, useSection } from './SectionBar'
import { AccountReports } from '@/components/admin/social/AccountReports'
import { AgentPanel } from '@/components/admin/social/AgentPanel'
import { ProvinceNetworkPanel } from '@/components/admin/social/ProvinceNetworkPanel'
import { SocialCommentsModeration } from '@/components/admin/social/SocialCommentsModeration'
import { SocialHealthDetail } from '@/components/admin/social/SocialHealthDetail'
import { SocialInboxPanel } from '@/components/admin/social/inbox/SocialInboxPanel'
import { SocialPlacesPanel } from '@/components/admin/social/SocialPlacesPanel'
import { SocialReportPanel } from '@/components/admin/social/SocialReportPanel'
import { AutomationRulesPanel } from '@/components/admin/social/AutomationRulesPanel'
import type { SocialAccountPublic } from '@/lib/social/accounts/types'
import { Empty, Loading, NoAccess, Segmented, btnSecondary, card, focus, muted } from './ui'
import { AccountsScreen } from './screens/AccountsScreen'
import { AccountWorkspace } from './screens/AccountWorkspace'
import { InboxView } from './screens/InboxView'
import { CommentsView } from './screens/CommentsView'
import { PostsView } from './screens/PostsView'
import { UncertainView } from './screens/UncertainView'
import { CalendarView } from './screens/CalendarView'
import { AnalyticsView } from './screens/AnalyticsView'
import { ComposeScreen } from './screens/ComposeScreen'
import { AutomationView, HealthView, NetworkView, OverviewScreen, PermissionsView, SettingsView, TeamView } from './screens/Management'

export function StudioRouter() {
  const params = useParams<{ path?: string[] }>()
  const route = parseRoute(params?.path)
  const { can, loading } = useCmsAuth()
  if (!isSocialStudioV3Enabled())
    return (
      <Empty
        title="Yeni Sosyal Stüdyo bu ortamda kapalı"
        text="Sosyal medya ekranlarının bugünkü hâli çalışmaya devam ediyor."
        action={<Link href="/admin/social/overview" className={btnSecondary}>Sosyal Medya ekranlarına git</Link>}
      />
    )
  if (loading) return <Loading />
  if (!can('social:view')) return <NoAccess what="Sosyal Stüdyo" />
  return (
    <StudioDataProvider>
      <Suspense fallback={<Loading />}>
        <Screen route={route} />
      </Suspense>
    </StudioDataProvider>
  )
}

function need(route: Route) {
  if (route.screen === 'not_found' || route.screen === 'account') return 'social:view' as const
  return [...MAIN_NAV, ...ADMIN_NAV].find((n) => n.id === route.screen)?.need ?? ('social:view' as const)
}

function Screen({ route }: { route: Route }) {
  const { can } = useCmsAuth()
  const { byId } = useStudioData()
  if (route.screen === 'not_found')
    return (
      <SocialShell active="not_found" title="Sayfa bulunamadı">
        <Empty title="Bu adreste bir ekran yok" action={<Link href={BASE} className={btnSecondary}>Genel Bakış</Link>} />
      </SocialShell>
    )
  // Hesap raporlarını (yalnız kendi görebildiği hesaplar; sunucu süzer) merkez yönetici olmayan ekip de okur.
  const allowed = can(need(route)) || (route.screen === 'analytics' && can('social:view'))
  if (route.screen === 'account') {
    const a = byId.get(route.accountId!)
    const tab = ACCOUNT_TABS.find((t) => t.id === route.tab)
    return (
      <SocialShell active="account" title={a ? handle(a) : 'Hesap'} crumbs={[{ href: `${BASE}/hesaplar`, label: 'Hesaplarım' }]} accountId={route.accountId} work={route.tab === 'mesajlar'}>
        {tab && !can(tab.need) ? <NoAccess what={tab.label} /> : <AccountWorkspace accountId={route.accountId!} tab={route.tab!} />}
      </SocialShell>
    )
  }
  const work = route.screen === 'inbox' || route.screen === 'calendar'
  return (
    <SocialShell active={route.screen} title={SCREEN_TITLE[route.screen]} work={work}>
      {!allowed ? <NoAccess what={SCREEN_TITLE[route.screen]} /> : <Body screen={route.screen} />}
    </SocialShell>
  )
}

function Body({ screen }: { screen: Exclude<Route, { screen: 'not_found' }>['screen'] }) {
  switch (screen) {
    case 'overview':
      return <OverviewScreen />
    case 'accounts':
      return <AccountsScreen />
    case 'inbox':
      return <InboxScreen />
    case 'comments':
      return <CommentsScreen />
    case 'posts':
      return <GlobalPosts />
    case 'compose':
      return <ComposeScreen />
    case 'calendar':
      return <CalendarView />
    case 'analytics':
      return <GlobalAnalytics />
    case 'automation':
      return <GlobalAutomation />
    case 'network':
      return <NetworkScreen />
    case 'team':
      return <TeamView />
    case 'permissions':
      return <PermissionsView />
    case 'health':
      return <HealthScreen />
    case 'settings':
      return <SettingsView />
    default:
      return null
  }
}

// ── Bölümlü ekranlar: eski panellerin işlevi yeni ekranın içinde (bileşen aynı, uç aynı, yetki aynı) ──

/** Telefonda yorum ve mesajlar tek sekme satırındadır; üçüncü seçenek o ekranın kendi aracıdır. */
function PhoneInboxTabs({ on, tool, toolOn, setTool }: { on: 'yorumlar' | 'mesajlar'; tool: string; toolOn: boolean; setTool: (v: boolean) => void }) {
  const tab = (active: boolean) => cn('inline-flex min-h-11 shrink-0 items-center rounded-xl px-4 text-[14px]', active ? 'bg-[rgb(var(--color-brand))] font-semibold text-white' : 'bg-[rgb(var(--color-surface))]', focus)
  const main = (id: typeof on, label: string, href: string) => (id === on ? <button type="button" aria-pressed={!toolOn} onClick={() => setTool(false)} className={tab(!toolOn)}>{label}</button> : <Link href={href} className={tab(false)}>{label}</Link>)
  return (
    <div role="group" aria-label="Gelen kutusu" className="flex shrink-0 gap-2 overflow-x-auto px-3 pt-3 lg:hidden">
      {main('yorumlar', 'Yorumlar', `${BASE}/yorumlar`)}
      {main('mesajlar', 'Mesajlar', `${BASE}/gelen-kutusu`)}
      <button type="button" aria-pressed={toolOn} onClick={() => setTool(true)} className={tab(toolOn)}>{tool}</button>
    </div>
  )
}

function InboxScreen() {
  const [s, setS] = useSection(['mesajlar', 'otomatik-cevap'] as const, 'mesajlar')
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PhoneInboxTabs on="mesajlar" tool="Otomatik cevap" toolOn={s === 'otomatik-cevap'} setTool={(v) => setS(v ? 'otomatik-cevap' : 'mesajlar')} />
      <div className="max-lg:hidden"><SectionBar value={s} onChange={setS} options={[{ id: 'mesajlar', label: 'Mesajlar' }, { id: 'otomatik-cevap', label: 'Otomatik cevap ve taslaklar' }]} /></div>
      {s === 'mesajlar' ? (
        <div className="mt-3 flex min-h-0 min-w-0 flex-1 flex-col border-t border-[rgb(var(--color-border))]">
          <InboxView />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SectionBody>
            <SocialInboxPanel initialTab="settings" />
          </SectionBody>
        </div>
      )}
    </div>
  )
}

function CommentsScreen() {
  const [s, setS] = useSection(['yorumlar', 'toplu-onay'] as const, 'yorumlar')
  return (
    <div>
      <PhoneInboxTabs on="yorumlar" tool="Toplu onay" toolOn={s === 'toplu-onay'} setTool={(v) => setS(v ? 'toplu-onay' : 'yorumlar')} />
      <div className="max-lg:hidden"><SectionBar value={s} onChange={setS} options={[{ id: 'yorumlar', label: 'Yorumlar' }, { id: 'toplu-onay', label: 'Toplu onay' }]} /></div>
      {s === 'yorumlar' ? (
        <CommentsView />
      ) : (
        <SectionBody>
          <SocialCommentsModeration />
        </SectionBody>
      )}
    </div>
  )
}

function NetworkScreen() {
  const { can } = useCmsAuth()
  const manager = can('system:settings')
  const [s, setS] = useSection(['hesaplar', 'harita', 'konumlar'] as const, 'hesaplar')
  return (
    <div>
      <SectionBar value={s} onChange={setS} options={[{ id: 'hesaplar', label: 'Bölgelere göre' }, { id: 'harita', label: 'Harita ve kurallar' }, ...(manager ? [{ id: 'konumlar' as const, label: 'Konum etiketleri' }] : [])]} />
      {s === 'hesaplar' ? (
        <NetworkView />
      ) : (
        <SectionBody>{s === 'harita' ? <ProvinceNetworkPanel /> : manager ? <SocialPlacesPanel /> : <NoAccess what="Konum etiketleri" />}</SectionBody>
      )}
    </div>
  )
}

function HealthScreen() {
  const [s, setS] = useSection(['ozet', 'uyum'] as const, 'ozet')
  return (
    <div>
      <SectionBar value={s} onChange={setS} options={[{ id: 'ozet', label: 'Özet' }, { id: 'uyum', label: 'İşçi ve uyum ayrıntısı' }]} />
      {s === 'ozet' ? (
        <HealthView />
      ) : (
        <SectionBody>
          <SocialHealthDetail />
        </SectionBody>
      )}
    </div>
  )
}

/** Genel ekranlarda hesap süzgeci: seçim adreste (`?hesap=`) durur, ekranlar arasında taşınır. */
function AccountScopeBar({ id, onChange, children }: { id: string; onChange: (id: string) => void; children?: ReactNode }) {
  const { accounts, loading } = useStudioData()
  return (
    <div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-2 px-3 pt-4 sm:px-5" data-account-scope>
      <label className="flex min-w-0 max-w-full items-center gap-2 text-[13px] font-semibold">
        <span className={muted}>Hesap</span>
        <select value={accounts.some((a) => a.id === id) ? id : ''} onChange={(e) => onChange(e.target.value)} className={cn('h-9 min-w-0 max-w-[280px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
          <option value="">{loading ? 'Tüm hesaplar (yükleniyor…)' : 'Tüm hesaplar'}</option>
          {accounts.map((x) => (
            <option key={x.id} value={x.id}>{handle(x)}</option>
          ))}
        </select>
      </label>
      {children}
    </div>
  )
}

function GlobalAnalytics() {
  const [id, setId] = useAccountParam()
  const { byId } = useStudioData()
  const { can } = useCmsAuth()
  const manager = can('system:settings')
  const [picked, setS] = useSection(['ozet', 'raporlar'] as const, 'ozet')
  const s = manager ? picked : 'raporlar'
  const a = id ? byId.get(id) : undefined
  return (
    <div>
      {manager ? <SectionBar value={s} onChange={setS} options={[{ id: 'ozet', label: 'Analiz' }, { id: 'raporlar', label: 'Raporlar (CSV / PDF)' }]} /> : null}
      {s === 'ozet' ? (
        <>
          <AccountScopeBar id={id} onChange={setId} />
          <AnalyticsView key={a?.id ?? 'all'} accountId={a?.id} />
        </>
      ) : (
        <SectionBody>
          {manager ? <SocialReportPanel /> : null}
          <AccountReports />
        </SectionBody>
      )}
    </div>
  )
}

function GlobalAutomation() {
  const { can } = useCmsAuth()
  const [s, setS] = useSection(['kurallar', 'vekil-editor'] as const, 'kurallar')
  if (!can('system:settings')) return <AutomationView />
  return (
    <div>
      <SectionBar value={s} onChange={setS} options={[{ id: 'kurallar', label: 'Kurallar' }, { id: 'vekil-editor', label: 'Vekil Editör (gölge)' }]} />
      {s === 'kurallar' ? (
        <AutomationRules />
      ) : (
        <SectionBody>
          <AgentPanel />
        </SectionBody>
      )}
    </div>
  )
}

function AutomationRules() {
  const [id, setId] = useAccountParam()
  const { byId } = useStudioData()
  const a = id ? byId.get(id) : undefined
  const only = useMemo(() => (a ? (x: SocialAccountPublic) => x.id === a.id : undefined), [a])
  if (!a) {
    return (
      <div>
        <AccountScopeBar id={id} onChange={setId} />
        <AutomationView />
      </div>
    )
  }
  return (
    <div>
      <AccountScopeBar id={id} onChange={setId}>
        <span className={cn('text-[12.5px]', muted)}>Yalnız bu hesabın kuralları gösteriliyor.</span>
      </AccountScopeBar>
      <div className="mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-5">
        <AutomationRulesPanel key={a.id} ownerFilter={only} />
      </div>
    </div>
  )
}

/** Paylaşımlar (genel): bütün hesapların NaHaber yayın geçmişi; hesap seçilince o hesabın kitaplığı. */
function GlobalPosts() {
  const { accounts, byId, central } = useStudioData()
  const router = useRouter()
  const sp = useSearchParams()
  // Süzgeç adreste durur: yenileme, geri / ileri ve yeni sekme aynı görünümü açar (?durum=belirsiz&hesap=…).
  const uncertain = sp.get('durum') === 'belirsiz'
  const id = sp.get('hesap') ?? ''
  const a = id ? byId.get(id) : undefined
  const go = (next: { durum?: string | null; hesap?: string | null }) => {
    const q = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(next)) v ? q.set(k, v) : q.delete(k)
    const str = q.toString()
    router.replace(str ? `?${str}` : '?', { scroll: false })
  }
  return (
    <div>
      <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center gap-2 px-3 pt-4 sm:px-5">
        {central ? (
          <Segmented<'gecmis' | 'belirsiz'>
            label="Görünüm"
            value={uncertain ? 'belirsiz' : 'gecmis'}
            onChange={(v) => go({ durum: v === 'belirsiz' ? 'belirsiz' : null })}
            options={[{ id: 'gecmis', label: 'Paylaşımlar' }, { id: 'belirsiz', label: 'Sonucu belirsiz' }]}
          />
        ) : null}
        <label className="flex min-w-0 max-w-full items-center gap-2 text-[13px] font-semibold">
          <span className={muted}>Hesap</span>
          <select value={id} onChange={(e) => go({ hesap: e.target.value || null })} className={cn('h-9 min-w-0 max-w-[280px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
            <option value="">{uncertain ? 'Tüm hesaplar' : 'Tüm hesaplar — paylaşım geçmişi'}</option>
            {accounts.map((x) => (
              <option key={x.id} value={x.id}>
                {handle(x)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {uncertain && central ? (
        <UncertainView accountId={id || undefined} />
      ) : a && central ? (
        <PostsView key={a.id} account={a} />
      ) : a ? (
        // Merkez yönetici olmayan kullanıcı: hesabın gönderi kitaplığı kapalıdır, ama kendi hesabının NaHaber
        // paylaşım geçmişini görebilir (aynı bileşen, aynı uç; ek sorgu yok).
        <div className="mx-auto w-full max-w-[1400px] px-3 py-4 sm:px-5">
          <div className={cn(card, 'min-w-0 p-3 sm:p-4')}>
            <ShareHistory key={a.id} accountFilter={(x) => x.id === a.id} />
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[1400px] px-3 py-4 sm:px-5">
          <div className={cn(card, 'min-w-0 p-3 sm:p-4')}>
            <ShareHistory />
          </div>
        </div>
      )}
    </div>
  )
}
