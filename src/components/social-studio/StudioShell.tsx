'use client'

import '@/styles/tokens/admin.css'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLayoutEffect, useState } from 'react'
import { ArrowLeftRight, Building2, LogOut, Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ROLE_LABELS_TR } from '@/lib/social/workspace/permissions'
import { STUDIO_NAV, navFor } from './nav'
import { StudioProvider, useStudio } from './StudioProvider'
import { btn, btnPrimary, card, Empty, Loading, PageHead, fmtDate } from './ui'

const isActive = (path: string, href: string) => (href === '/social-studio' ? path === href : path === href || path.startsWith(`${href}/`))

export function StudioShell({ children }: { children: React.ReactNode }) {
  // Haber sitesinin gazete teması ve üst çubuğu bu panele sızmaz.
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-desktop-header', 'none')
  }, [])
  return (
    <StudioProvider>
      <div className="admin-shell flex min-h-dvh bg-[rgb(var(--color-surface))]" style={{ background: 'rgb(var(--bg-muted))' }}>
        <Frame>{children}</Frame>
      </div>
    </StudioProvider>
  )
}

function Frame({ children }: { children: React.ReactNode }) {
  const { state, error, workspaces, workspace, choose, refresh, email } = useStudio()
  const path = usePathname() ?? '/social-studio'
  const invite = path === '/social-studio/invite'

  if (state === 'loading') return <Centered><Loading label="Çalışma alanlarınız açılıyor" /></Centered>
  if (state === 'signed_out')
    return (
      <Centered>
        <div className={cn(card, 'p-6')}>
          <h1 className="text-xl font-bold">Social Studio</h1>
          <p className="mt-2 text-sm text-[rgb(var(--text-secondary))]">Sosyal medya hesaplarınızı tek yerden yönetmek için NaHaber hesabınızla giriş yapın.</p>
          {/* Davet belirteci adresin # parçasındadır; girişe taşınmaz, kullanıcı bağlantıyı yeniden açar. */}
          <Link className={cn(btnPrimary, 'mt-5 w-full')} href={`/giris?next=${encodeURIComponent(invite ? '/social-studio' : path)}`}>
            Giriş yap
          </Link>
          {invite ? <p className="mt-3 text-sm text-[rgb(var(--text-secondary))]">Giriş yaptıktan sonra davet bağlantısını yeniden açın.</p> : null}
        </div>
      </Centered>
    )
  if (invite) return <Centered>{children}</Centered>
  if (state === 'error')
    return (
      <Centered>
        <Empty icon={Building2} title="Çalışma alanları okunamadı" action={<button className={btn} onClick={() => void refresh()}>Yeniden dene</button>}>
          {error}
        </Empty>
      </Centered>
    )
  if (!workspace)
    return (
      <Centered>
        {workspaces.length === 0 ? (
          <Empty icon={Building2} title="Henüz bir çalışma alanınız yok" action={<SignOut />}>
            {email} adresiyle giriş yaptınız. Bir ekibe katılmak için çalışma alanı yöneticisinden davet bağlantısı isteyin.
          </Empty>
        ) : (
          <div>
            <PageHead title="Çalışma alanı seçin">Hesaplar, medya ve ekip her çalışma alanında ayrıdır.</PageHead>
            <ul className="grid gap-3">
              {workspaces.map((w) => (
                <li key={w.id}>
                  <button type="button" onClick={() => choose(w.id)} className={cn(card, 'flex w-full items-center gap-4 p-4 text-left hover:border-[rgb(var(--border-strong))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--color-brand))]')}>
                    <WorkspaceMark name={w.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{w.name}</span>
                      <span className="block text-sm text-[rgb(var(--text-secondary))]">{ROLE_LABELS_TR[w.role]}</span>
                    </span>
                    {w.isTest ? <TestTag /> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Centered>
    )
  return <Workbench path={path}>{children}</Workbench>
}

function Workbench({ path, children }: { path: string; children: React.ReactNode }) {
  const { workspace, workspaces, leave } = useStudio()
  const [open, setOpen] = useState(false)
  const ws = workspace!
  const nav = navFor(ws.permissions)
  const here = STUDIO_NAV.find((i) => isActive(path, i.href))
  const allowed = !here || nav.includes(here)

  const menu = (
    <nav aria-label="Social Studio" className="flex flex-col gap-0.5 p-3">
      {nav.map((i) => {
        const active = isActive(path, i.href)
        return (
          <Link
            key={i.href}
            href={i.href}
            onClick={() => setOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-10 items-center gap-3 rounded-[10px] px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-white',
              active ? 'bg-white/10 text-white' : 'text-[rgb(var(--admin-sidebar-text))] hover:bg-white/5 hover:text-white',
            )}
          >
            <i.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{i.label}</span>
            {i.state === 'planned' ? <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-medium text-slate-300">Yakında</span> : null}
          </Link>
        )
      })}
    </nav>
  )
  const top = (
    <div className="flex items-center gap-3 px-4 py-4 text-white">
      <WorkspaceMark name={ws.name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold" data-testid="workspace-name">{ws.name}</p>
        <p className="truncate text-xs text-slate-400">{ROLE_LABELS_TR[ws.role]}</p>
      </div>
    </div>
  )
  const bottom = (
    <div className="mt-auto flex flex-col gap-1 border-t border-white/10 p-3">
      {workspaces.length > 1 ? (
        <button type="button" onClick={leave} className="flex min-h-10 items-center gap-3 rounded-[10px] px-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white">
          <ArrowLeftRight className="h-[18px] w-[18px]" aria-hidden /> Çalışma alanını değiştir
        </button>
      ) : null}
      <SignOut dark />
    </div>
  )

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-[280px] shrink-0 flex-col overflow-y-auto bg-[rgb(var(--admin-sidebar))] lg:flex">
        {top}
        {menu}
        {bottom}
      </aside>
      {open ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menü" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
          <div className="flex h-dvh w-[280px] flex-col overflow-y-auto bg-[rgb(var(--admin-sidebar))]">
            <div className="flex items-center">
              <div className="min-w-0 flex-1">{top}</div>
              <button type="button" autoFocus aria-label="Menüyü kapat" onClick={() => setOpen(false)} className="mr-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-white">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            {menu}
            {bottom}
          </div>
          <button type="button" tabIndex={-1} aria-hidden className="flex-1 bg-slate-900/50" onClick={() => setOpen(false)} />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 flex items-center gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 py-1.5 lg:hidden">
          <button type="button" aria-label="Menüyü aç" onClick={() => setOpen(true)} className="inline-flex h-11 w-11 items-center justify-center rounded-lg">
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{ws.name}</span>
        </div>
        {ws.isTest ? (
          <p className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 lg:px-8 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40">
            <TestTag /> {ws.publishOpen ? 'Yayın açık: «Yayınla» dediğiniz içerik bağlı hesaplarda gerçekten paylaşılır.' : 'Bu alandan hiçbir platforma içerik gönderilmez.'}{ws.expiresAt ? ` Erişim bitişi: ${fmtDate(ws.expiresAt)}.` : ''}
          </p>
        ) : null}
        {/* key: alan değişince sayfa durumu (form, süzgeç, açık pencere) sıfırlanır */}
        <main key={ws.id} className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 lg:px-8">
          {allowed ? children : <Empty icon={Building2} title="Bu bölüm rolünüze açık değil">Erişim gerekiyorsa çalışma alanı yöneticinizden rolünüzü değiştirmesini isteyin.</Empty>}
        </main>
      </div>
    </>
  )
}

/** Ortak çıkış: Firebase oturumu + sunucu oturum çerezi (sonraki kullanıcıya kalmaz). */
async function logout() {
  const { authService } = await import('@/services/authService')
  await authService.logout()
}

function SignOut({ dark = false }: { dark?: boolean }) {
  return (
    <button type="button" onClick={() => void logout()} className={dark ? 'flex min-h-10 items-center gap-3 rounded-[10px] px-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white' : btn}>
      <LogOut className="h-[18px] w-[18px]" aria-hidden /> Çıkış yap
    </button>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-[560px] px-4 py-12 sm:py-20">{children}</main>
}
function WorkspaceMark({ name }: { name: string }) {
  return (
    <span aria-hidden className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[rgb(var(--color-brand))] text-sm font-bold text-white">
      {name.trim().slice(0, 2).toLocaleUpperCase('tr-TR')}
    </span>
  )
}
function TestTag() {
  return <span className="rounded bg-amber-200 px-1.5 py-0.5 text-xs font-semibold text-amber-950">Test alanı</span>
}
