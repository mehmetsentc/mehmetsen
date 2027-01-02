'use client'

/**
 * Sosyal Medya sayfa çerçevesi. ADMIN-SHELL: sol menü, üst çubuk, tema ve «İçerik oluştur» artık yönetim
 * panelinin TEK kabuğundadır (components/admin/shell/AdminShell.tsx); bölümler kabuğun sekme satırındadır.
 * Burada yalnız sayfa başlığı, kısa konum satırı ve hızlı hesap değiştirici kalır.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAdminShellCounts, useAdminShellWork } from '@/components/admin/shell/AdminShell'
import { canLeave } from './leaveGuard'
import { accountHref, accountTabForPath, type ScreenId } from './nav'
import { handle, useStudioData } from './data'
import { AccountAvatar, CountBadge, PLATFORM, focus, muted } from './ui'

function useNavTotals() {
  const { accounts } = useStudioData()
  return useMemo(() => {
    let messages = 0
    let comments = 0
    let known = false
    for (const a of accounts) {
      if (!a.workload) continue
      known = true
      messages += a.workload.awaitingMessages
      comments += a.workload.awaitingComments
    }
    return known ? { messages, comments } : null
  }, [accounts])
}

/** Hızlı hesap değiştirici: ada, kullanıcı adına, ile göre arar; ↑↓ ve Enter ile seçilir. Seçilen hesap adrese yazılır. */
export function AccountSwitcher({ currentId, compact }: { currentId?: string; compact?: boolean }) {
  const { accounts } = useStudioData()
  const router = useRouter()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const cur = currentId ? accounts.find((a) => a.id === currentId) : null
  const fold = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[ç]/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
  const list = useMemo(() => {
    const f = fold(q.trim().replace(/^@/, ''))
    return accounts.filter((a) => !f || fold(`${a.displayName} ${a.username ?? ''} ${a.ownership.citySlug ?? ''} ${PLATFORM[a.platform].label}`).includes(f)).slice(0, 50)
  }, [accounts, q])
  useEffect(() => {
    if (!open) return
    input.current?.focus()
    const off = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [open])
  useEffect(() => setI(0), [q])
  const go = async (id: string) => {
    setOpen(false)
    setQ('')
    if (!(await canLeave())) return
    // Hesap değişir, iş değişmez: aynı sekme (ya da bulunulan genel ekranın hesap karşılığı) açılır.
    router.push(accountHref(id, accountTabForPath(pathname ?? '')))
  }
  return (
    <div ref={box} className="relative min-w-0">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open} className={cn('flex h-9 min-w-0 max-w-[280px] items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px] hover:bg-[rgb(var(--color-surface))]', focus)} title="Hesap değiştir">
        {cur ? <AccountAvatar account={cur} size={24} /> : <Users className={cn('h-4 w-4', muted)} aria-hidden />}
        {!compact ? <span className="min-w-0 truncate font-semibold">{cur ? handle(cur) : 'Hesap seç'}</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] shadow-xl max-sm:fixed max-sm:left-3 max-sm:right-3 max-sm:top-16 max-sm:w-auto">
          <div className="border-b border-[rgb(var(--color-border))] p-2">
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') (e.preventDefault(), setI((x) => Math.min(x + 1, list.length - 1)))
                if (e.key === 'ArrowUp') (e.preventDefault(), setI((x) => Math.max(x - 1, 0)))
                if (e.key === 'Enter' && list[i]) go(list[i].id)
                if (e.key === 'Escape') setOpen(false)
              }}
              placeholder="Hesap, il veya platform ara…"
              aria-label="Hesap ara"
              role="combobox"
              aria-expanded
              aria-controls="ss-switch-list"
              className={cn('h-9 w-full rounded-lg bg-[rgb(var(--color-surface))] px-3 text-[13px]', focus)}
            />
          </div>
          <ul id="ss-switch-list" role="listbox" className="max-h-[60vh] overflow-y-auto p-1">
            {list.length === 0 ? <li className={cn('px-3 py-4 text-[13px]', muted)}>Eşleşen hesap yok.</li> : null}
            {list.map((a, k) => (
              <li key={a.id} role="option" aria-selected={k === i}>
                <button type="button" onMouseEnter={() => setI(k)} onClick={() => go(a.id)} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left', k === i && 'bg-[rgb(var(--color-surface))]')}>
                  <AccountAvatar account={a} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{a.displayName}</span>
                    <span className={cn('block truncate text-[12px]', muted)}>
                      {a.username ? `@${a.username}` : PLATFORM[a.platform].label}
                    </span>
                  </span>
                  {a.workload?.awaitingMessages ? <CountBadge n={a.workload.awaitingMessages} /> : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export function SocialShell({ title, crumbs, accountId, children, work }: { active: ScreenId | 'not_found'; title: string; crumbs?: Array<{ href: string; label: string }>; accountId?: string; children: ReactNode; work?: boolean }) {
  // Çok bölmeli tezgâhlar (gelen kutusu, takvim) kalan yüksekliği doldurur; kabuk bunu bilir.
  useAdminShellWork(Boolean(work))
  // Sekme rozetleri (cevap bekleyen mesaj / yorum) aynı hesap verisinden; veri yoksa rozet çizilmez.
  useAdminShellCounts(useNavTotals())
  return (
    <div data-sosyal="" className={cn('flex min-w-0 flex-col', work && 'min-h-0 flex-1')}>
      <div data-admin-pagehead="" className={cn('flex min-h-[56px] shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-4 py-2 sm:px-6', (accountId || !crumbs?.length) && 'max-lg:hidden')}>
        <div className={cn('min-w-0 flex-1', !crumbs?.length && 'max-lg:hidden')}>
          {crumbs?.length ? (
            <nav aria-label="Konum" className={cn('flex min-w-0 items-center gap-1 text-[12.5px] leading-4', muted)}>
              {crumbs.map((c) => (
                <span key={c.href} className="flex min-w-0 items-center gap-1">
                  <Link href={c.href} className="truncate hover:underline">
                    {c.label}
                  </Link>
                  <span aria-hidden>/</span>
                </span>
              ))}
            </nav>
          ) : null}
          <h1 className="truncate text-xl font-bold leading-7 tracking-tight">{title}</h1>
        </div>
        <div className="ml-auto">
          <AccountSwitcher currentId={accountId} compact={false} />
        </div>
      </div>
      <div className={cn('min-w-0', work && 'flex min-h-0 flex-1 flex-col overflow-hidden')}>{children}</div>
    </div>
  )
}
