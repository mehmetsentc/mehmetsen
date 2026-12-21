'use client'

/**
 * UI-OS-1 — ortak çalışma alanı seçici (NaHaber Newsroom OS).
 * CMS, Medya Stüdyosu (V2 kabuk) ve Sosyal Stüdyo (V3 kabuk) kenar çubuklarının en üstünde aynı
 * marka satırı + aynı 7 çalışma alanı listesi. Yalnız gezinme: rota, yetki ve bayrak değişmez.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity, Bot, Building2, Check, ChevronsUpDown, Clapperboard, Newspaper, Settings2, Share2, type LucideIcon,
} from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { cn } from '@/lib/utils'
import { isSocialStudioV3Enabled } from '@/components/admin/sosyal/nav'
import { visibleWorkspaces, workspaceForPath, workspaceHome, type WorkspaceId } from '@/lib/admin/workspaces'

export const WORKSPACE_ICONS: Record<WorkspaceId, LucideIcon> = {
  operasyon: Activity,
  haber: Newspaper,
  medya: Clapperboard,
  sosyal: Share2,
  kaynak: Bot,
  organizasyon: Building2,
  sistem: Settings2,
}

function BrandMark() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/nahaber-tile-96.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-[10px] ring-1 ring-white/15" />
  )
}

/**
 * @param rail  ikon çubuğu (daraltılmış menü): yalnız logo; tıklayınca liste yine açılır
 */
export function WorkspaceSwitcher({ rail = false, className, onNavigate }: { rail?: boolean; className?: string; onNavigate?: () => void }) {
  const pathname = usePathname() ?? ''
  const { can } = useCmsAuth()
  const current = workspaceForPath(pathname)
  const list = visibleWorkspaces(can)
  const socialV3 = isSocialStudioV3Enabled()
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const width = 320
    setPos({ top: Math.round(r.bottom + 6), left: Math.round(Math.min(r.left, window.innerWidth - width - 8)) })
  }, [])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btn.current?.focus()
      }
    }
    window.addEventListener('mousedown', off)
    window.addEventListener('keydown', key)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('mousedown', off)
      window.removeEventListener('keydown', key)
      window.removeEventListener('resize', place)
    }
  }, [open, place])

  // Sayfa değişince kapanır
  useEffect(() => setOpen(false), [pathname])

  // Açılınca ilk seçenek odaklanır (klavye ile kullanım)
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>('[aria-current="true"], a')?.focus()
  }, [open, pos])

  const onPanelKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('a') ?? [])
    const i = items.indexOf(document.activeElement as HTMLElement)
    const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length
    items[next]?.focus()
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        data-workspace-switcher=""
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={rail ? `NaHaber · ${current?.label ?? 'Yönetim'} — çalışma alanı değiştir` : 'Çalışma alanı değiştir'}
        className={cn(
          'group flex w-full min-w-0 items-center gap-3 rounded-xl text-left text-white transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60',
          rail ? 'justify-center p-1' : 'p-1.5 pr-2',
          className,
        )}
      >
        <BrandMark />
        {rail ? (
          <span className="sr-only">Çalışma alanı: {current?.label ?? 'Yönetim'}</span>
        ) : (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[15px] font-extrabold tracking-[-0.01em]">
                <span className="text-[rgb(var(--color-brand))]">Na</span>Haber
              </span>
              <span className="block truncate text-[11.5px] font-semibold text-white/65">{current?.label ?? 'Newsroom OS'}</span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-white/45 group-hover:text-white/80" aria-hidden />
          </>
        )}
      </button>
      {open && pos && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panel}
              id={menuId}
              role="menu"
              aria-label="Çalışma alanları"
              onKeyDown={onPanelKey}
              style={{ top: pos.top, left: pos.left }}
              className="fixed z-[120] w-[320px] max-w-[calc(100vw-16px)] overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-1.5 text-[rgb(var(--color-text))] shadow-2xl"
            >
              <p className="px-3 pb-1.5 pt-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[rgb(var(--color-muted))]">NaHaber Newsroom OS</p>
              {list.map((w) => {
                const Icon = WORKSPACE_ICONS[w.id]
                const on = current?.id === w.id
                return (
                  <Link
                    key={w.id}
                    href={workspaceHome(w, { socialV3 })}
                    role="menuitem"
                    aria-current={on ? 'true' : undefined}
                    onClick={() => {
                      setOpen(false)
                      onNavigate?.()
                    }}
                    className={cn(
                      'flex items-start gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors hover:bg-[rgb(var(--color-surface))] focus-visible:bg-[rgb(var(--color-surface))] focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-brand))]/50',
                      on && 'bg-[rgb(var(--color-brand))]/[0.08]',
                    )}
                  >
                    <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', on ? 'bg-[rgb(var(--color-brand))] text-white' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]')}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-semibold leading-5">{w.label}</span>
                      <span className="block text-[12px] leading-4 text-[rgb(var(--color-muted))]">{w.description}</span>
                    </span>
                    {on ? <Check className="mt-1 h-4 w-4 shrink-0 text-[rgb(var(--color-brand))]" aria-label="Şu anki çalışma alanı" /> : null}
                  </Link>
                )
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
