'use client'

import Link from 'next/link'
import { FileText, Zap, Bot, X, Sparkles, Inbox, Clapperboard, Film, Upload } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useMobileAdmin } from './MobileAdminContext'
import { isAdminRouteAvailable } from '@/lib/admin/routeAvailability'

/** MOBILE-ADMIN-1: one create entry, same names everywhere (home shortcuts use these too). */
export const CREATE_OPTIONS = [
  {
    href: '/admin/news/create',
    label: 'Hızlı haber',
    desc: 'Fotoğraf, başlık, metin — 3 adımda',
    icon: Sparkles,
    perm: 'news:create' as const,
  },
  {
    href: '/admin/news/create?mode=breaking',
    label: 'Son dakika',
    desc: 'Son dakika bandında yayınlanır',
    icon: Zap,
    perm: 'news:create' as const,
    accent: true,
  },
  {
    href: '/admin/ai/news',
    label: 'AI ile taslak',
    desc: 'AI Haber Asistanı taslağı hazırlar',
    icon: Bot,
    perm: 'ai:use' as const,
  },
  {
    href: '/admin/news/create?full=1',
    label: 'Tam editör',
    desc: 'Tüm alanlar (SEO, galeri, video) — büyük ekranda rahat',
    icon: FileText,
    perm: 'news:create' as const,
  },
]

/**
 * «+» düğmesi Instagram'daki gibi: haber ve video tek menüde. Video seçenekleri büyük kare kutucuklar,
 * haber seçenekleri altta liste. Her seçenek tek dokunuşla ilgili ekrana gider.
 */
export const VIDEO_CREATE_OPTIONS = [
  { href: '/admin/media-studio/reels', label: 'Hızlı Reels', desc: 'Haberden tek dokunuşla', icon: Clapperboard, perm: 'social:view' as const },
  { href: '/admin/video?start=news', label: 'Haberden video', desc: 'Anlatımlı haber videosu', icon: Film, perm: 'social:view' as const },
  { href: '/admin/video?olustur=cihaz', label: 'Kendi videon', desc: 'Telefondan yükle', icon: Upload, perm: 'social:view' as const },
  { href: '/admin/crawler/raw-articles', label: 'Ham haberden', desc: 'Seç, AI ile yaz', icon: Inbox, perm: 'news:read' as const },
]

export function MobileCreateSheet() {
  const { createOpen, closeCreate } = useMobileAdmin()
  const { can } = useCmsAuth()

  if (!createOpen) return null

  const visible = CREATE_OPTIONS.filter((o) => can(o.perm) && isAdminRouteAvailable(o.href))
  const tiles = VIDEO_CREATE_OPTIONS.filter((o) => can(o.perm) && isAdminRouteAvailable(o.href))

  return (
    <div className="fixed inset-0 z-[60] lg:hidden">
      <button type="button" className="absolute inset-0 bg-black/45" aria-label="Kapat" onClick={closeCreate} />
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] shadow-2xl"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        role="dialog"
        aria-label="Oluştur"
      >
        <div className="flex justify-center pt-2">
          <span className="h-1 w-10 rounded-full bg-[rgb(var(--color-border))]" />
        </div>
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <h2 className="text-base font-bold text-[rgb(var(--color-text))]">Oluştur</h2>
          <button
            type="button"
            onClick={closeCreate}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[rgb(var(--color-muted))]"
            aria-label="Kapat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {tiles.length ? (
          <div className="grid grid-cols-4 gap-2 px-3 pb-3">
            {tiles.map((t) => {
              const Icon = t.icon
              return (
                <Link key={t.href} href={t.href} onClick={closeCreate} className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl bg-[rgb(var(--color-surface))] px-1 py-3 text-center active:scale-[0.97]">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[rgb(var(--color-card))] text-[rgb(var(--color-brand))] shadow-sm">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="w-full truncate text-[12px] font-bold text-[rgb(var(--color-text))]">{t.label}</span>
                  <span className="line-clamp-2 w-full text-[10px] leading-tight text-[rgb(var(--color-muted))]">{t.desc}</span>
                </Link>
              )
            })}
          </div>
        ) : null}
        <p className="px-4 pb-1 text-[11px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))]">Haber</p>
        <div className="max-h-[50dvh] space-y-1 overflow-y-auto px-3 pb-3">
          {visible.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-[rgb(var(--color-muted))]">
              Haber oluşturma yetkiniz yok.
            </p>
          ) : (
            visible.map((opt) => {
              const Icon = opt.icon
              return (
                <Link
                  key={opt.href + opt.label}
                  href={opt.href}
                  onClick={closeCreate}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-[rgb(var(--color-surface))] active:bg-[rgb(var(--color-surface))]"
                >
                  <span
                    className={
                      opt.accent
                        ? 'flex h-11 w-11 items-center justify-center rounded-xl bg-[rgb(var(--color-brand))]/10 text-[rgb(var(--color-brand))]'
                        : 'flex h-11 w-11 items-center justify-center rounded-xl bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]'
                    }
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[rgb(var(--color-text))]">{opt.label}</span>
                    <span className="block text-xs text-[rgb(var(--color-muted))]">{opt.desc}</span>
                  </span>
                </Link>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
