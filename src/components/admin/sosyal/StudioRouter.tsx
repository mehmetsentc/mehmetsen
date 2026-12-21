'use client'

/**
 * /admin/sosyal/* — tek giriş. Adres → ekran (nav.ts parseRoute). Bayrak kapalıysa (varsayılan)
 * yeni stüdyo açılmaz ve eski ekranlara yönlendiren kısa bir not görünür.
 */
import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { ShareHistory } from '@/components/social/ShareHistory'
import { StudioDataProvider, handle, useStudioData } from './data'
import { SCREEN_TITLE, BASE, MAIN_NAV, ADMIN_NAV, isSocialStudioV3Enabled, parseRoute, ACCOUNT_TABS, type Route } from './nav'
import { SocialShell } from './SocialShell'
import { Empty, Loading, NoAccess, btnSecondary, card, focus, muted } from './ui'
import { AccountsScreen } from './screens/AccountsScreen'
import { AccountWorkspace } from './screens/AccountWorkspace'
import { InboxView } from './screens/InboxView'
import { CommentsView } from './screens/CommentsView'
import { PostsView } from './screens/PostsView'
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
  const allowed = can(need(route))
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
      return <InboxView />
    case 'comments':
      return <CommentsView />
    case 'posts':
      return <GlobalPosts />
    case 'compose':
      return <ComposeScreen />
    case 'calendar':
      return <CalendarView />
    case 'analytics':
      return <AnalyticsView />
    case 'automation':
      return <AutomationView />
    case 'network':
      return <NetworkView />
    case 'team':
      return <TeamView />
    case 'permissions':
      return <PermissionsView />
    case 'health':
      return <HealthView />
    case 'settings':
      return <SettingsView />
    default:
      return null
  }
}

/** Paylaşımlar (genel): bütün hesapların NaHaber yayın geçmişi; hesap seçilince o hesabın kitaplığı. */
function GlobalPosts() {
  const { accounts, byId, central } = useStudioData()
  const [id, setId] = useState('')
  const a = id ? byId.get(id) : undefined
  return (
    <div>
      <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center gap-2 px-3 pt-4 sm:px-5">
        <label className="flex min-w-0 max-w-full items-center gap-2 text-[13px] font-semibold">
          <span className={muted}>Hesap</span>
          <select value={id} onChange={(e) => setId(e.target.value)} className={cn('h-9 min-w-0 max-w-[280px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
            <option value="">Tüm hesaplar — paylaşım geçmişi</option>
            {(central ? accounts : []).map((x) => (
              <option key={x.id} value={x.id}>
                {handle(x)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {a ? (
        <PostsView key={a.id} account={a} />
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
