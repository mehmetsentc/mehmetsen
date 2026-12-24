'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Plus, Inbox, Zap } from 'lucide-react'
import { WORKSPACE_SHORT, adminNavTree } from '@/lib/admin/adminNav'
import { adminNavFlags } from '@/components/admin/shell/navFlags'
import { WORKSPACE_ICONS } from '@/components/admin/shell/workspaceIcons'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/utils'
import type { CmsPermission } from '@/types/cms'

interface CommandItem {
  id: string
  label: string
  hint?: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  keywords?: string
  requiredPermissions?: CmsPermission[]
  group: string
}

/** Menüde sekmesi olmayan, doğrudan işlem başlatan komutlar. Sayfalar menü tanımından gelir (aşağıda). */
const ACTIONS: CommandItem[] = [
  { id: 'new', label: 'Yeni haber oluştur', href: ROUTES.ADMIN.NEWS_CREATE, icon: Plus, group: 'İşlem', keywords: 'yaz create ekle', requiredPermissions: ['news:create'] },
  { id: 'quick', label: 'Hızlı haber', href: '/admin/quick', icon: Zap, group: 'İşlem', keywords: 'son dakika hizli', requiredPermissions: ['news:create'] },
  { id: 'raw', label: 'Ham haberler', href: '/admin/crawler/raw-articles', icon: Inbox, group: 'İşlem', keywords: 'crawler kaynak toplama ham', requiredPermissions: ['news:read'] },
]

interface AdminCommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function AdminCommandPalette({ open, onOpenChange }: AdminCommandPaletteProps) {
  const router = useRouter()
  const { can, isSuperAdmin } = useCmsAuth()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  // ADMIN-SHELL: sayfa listesi menünün TEK tanımından (lib/admin/adminNav.ts) üretilir; ayrı bir liste tutulmaz.
  const items = useMemo(() => {
    const pages: CommandItem[] = adminNavTree(adminNavFlags(), { can, isSuperAdmin }).flatMap((e) =>
      e.tabs.map((t) => ({ id: `${e.workspace.id}:${t.id}`, label: t.label, href: t.href, icon: WORKSPACE_ICONS[e.workspace.id], group: WORKSPACE_SHORT[e.workspace.id], keywords: e.workspace.label })),
    )
    const allowed = [...ACTIONS.filter((c) => !c.requiredPermissions || c.requiredPermissions.some((p) => can(p))), ...pages]
    // Türkçe harf katlama: «gorev» → «Görev», «api» → «API» (tr-TR küçültme I'yı ı yapar; ikisi de i'ye iner).
    const fold = (v: string) =>
      v.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/\u0307/g, '')
    const q = fold(query.trim())
    if (!q) return allowed
    return allowed.filter((c) => fold(`${c.label} ${c.hint ?? ''} ${c.keywords ?? ''} ${c.group}`).includes(q))
  }, [can, isSuperAdmin, query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const t = window.setTimeout(() => inputRef.current?.focus(), 20)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    setActive(0)
  }, [query])

  const run = useCallback(
    (item: CommandItem) => {
      onOpenChange(false)
      router.push(item.href)
    },
    [onOpenChange, router]
  )

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onOpenChange(false)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActive((i) => Math.min(i + 1, Math.max(items.length - 1, 0)))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((i) => Math.max(i - 1, 0))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const item = items[active]
        if (item) run(item)
        else if (query.trim()) {
          onOpenChange(false)
          router.push(`${ROUTES.ADMIN.NEWS}?q=${encodeURIComponent(query.trim())}`)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, items, active, run, onOpenChange, query, router])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[200] flex items-start justify-center bg-black/40 px-4 pt-[12vh] backdrop-blur-[2px]">
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Kapat"
        onClick={() => onOpenChange(false)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Komut paleti"
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-[rgb(var(--color-border))] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Haber, sayfa veya komut ara…"
            className="min-w-0 flex-1 bg-transparent text-sm text-[rgb(var(--color-text))] outline-none placeholder:text-[rgb(var(--color-muted))]"
          />
          <kbd className="hidden rounded border border-[rgb(var(--color-border))] px-1.5 py-0.5 text-[10px] font-semibold text-[rgb(var(--color-muted))] sm:inline">
            ESC
          </kbd>
        </div>

        <div className="max-h-[min(420px,55vh)] overflow-y-auto py-2">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[rgb(var(--color-muted))]">
              {query.trim() ? (
                <>
                  Komut bulunamadı.
                  <button
                    type="button"
                    className="mt-3 block w-full text-sm font-semibold text-[rgb(var(--color-brand))]"
                    onClick={() => {
                      onOpenChange(false)
                      router.push(`${ROUTES.ADMIN.NEWS}?q=${encodeURIComponent(query.trim())}`)
                    }}
                  >
                    “{query.trim()}” için haberlerde ara →
                  </button>
                </>
              ) : (
                'Kullanılabilir komut yok'
              )}
            </div>
          ) : (
            items.map((item, index) => {
              const Icon = item.icon
              const selected = index === active
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => run(item)}
                  className={cn(
                    'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors',
                    selected
                      ? 'bg-[rgb(var(--color-brand))]/10 text-[rgb(var(--color-text))]'
                      : 'text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      selected ? 'text-[rgb(var(--color-brand))]' : 'text-[rgb(var(--color-muted))]'
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.label}</span>
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
                    {item.group}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-[rgb(var(--color-border))] px-4 py-2 text-[10px] text-[rgb(var(--color-muted))]">
          <span>↑↓ gezin</span>
          <span>↵ aç</span>
          <span className="ml-auto">NaHaber Newsroom</span>
        </div>
      </div>
    </div>
  )
}

/** Global ⌘K / Ctrl+K listener for admin shell */
export function useAdminCommandHotkey(onOpen: () => void) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onOpen])
}
