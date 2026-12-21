'use client'

/**
 * Faz 01 — Social Studio yönlendirme / durum sayfası iskeleti.
 * Henüz yapılmamış bir ekranı varmış gibi göstermez: durumu yazar ve bugün
 * kullanılabilen gerçek ekranlara (izni olanları) bağlantı verir.
 */
import Link from 'next/link'
import { ArrowRight, Info } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import type { CmsPermission } from '@/types/cms'
import { isAdminRouteAvailable } from '@/lib/admin/routeAvailability'

export type HubLink = { href: string; label: string; description: string; requiredPermissions?: CmsPermission[]; superAdminOnly?: boolean }

export function SocialStudioHub({ status, links, children }: { status?: { tone: 'planned' | 'info'; text: string }; links: HubLink[]; children?: React.ReactNode }) {
  const { can, isSuperAdmin } = useCmsAuth()
  const visible = links.filter((l) => isAdminRouteAvailable(l.href) && (!l.superAdminOnly || isSuperAdmin) && (!l.requiredPermissions || l.requiredPermissions.some((p) => can(p))))
  return (
    <div className="space-y-4">
      {status ? (
        <div
          role="status"
          className={
            status.tone === 'planned'
              ? 'flex gap-2 rounded-xl border border-amber-300/60 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200'
              : 'flex gap-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3 text-sm text-[rgb(var(--color-text))]'
          }
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>{status.text}</p>
        </div>
      ) : null}
      {children}
      {visible.length ? (
        <section>
          <h2 className="mb-2 text-sm font-bold text-[rgb(var(--color-text))]">Bugün kullanılabilen ekranlar</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="group flex h-full flex-col rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 transition-colors hover:border-[rgb(var(--color-brand))]"
                >
                  <span className="flex items-center justify-between text-sm font-semibold text-[rgb(var(--color-text))]">
                    {l.label}
                    <ArrowRight className="h-4 w-4 text-[rgb(var(--color-muted))] group-hover:text-[rgb(var(--color-brand))]" aria-hidden />
                  </span>
                  <span className="mt-1 text-xs text-[rgb(var(--color-muted))]">{l.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
