'use client'

import * as React from 'react'
import { usePathname } from 'next/navigation'
import { Toaster, toast as sonnerToast, type ExternalToast } from 'sonner'
import { useTheme } from '@/store/themeContext'
import { UI_OS_FIXTURE } from '@/lib/dev/uiOsFixture'

// UI-OS-1: yalnız yerel görsel test fikstüründe bildirim konumunu ölçmek için (production derlemesinde ölü kod)
if ((process.env.NODE_ENV === 'development' && UI_OS_FIXTURE) && typeof window !== 'undefined') {
  ;(window as unknown as { __uiosToast?: typeof sonnerToast }).__uiosToast = sonnerToast
}

/**
 * Sonner’s default close control sits *outside* the toast via translate(-35%).
 * Our toast classes use `rounded-*` + `backdrop-blur`, which creates a filter
 * containing block that clips overflow hit-testing — the X stays visible but
 * clicks fall through to the page underneath. Keep the control inside the toast.
 */
const CLOSE_BUTTON_INSIDE_STYLE = {
  ['--toast-close-button-start' as string]: 'unset',
  ['--toast-close-button-end' as string]: '6px',
  ['--toast-close-button-transform' as string]: 'translateY(6px)',
} as React.CSSProperties

/**
 * Sonner’s swipe handler only skips when `event.target.tagName === 'BUTTON'`.
 * Clicks on the SVG/line inside the X start swipe + pointer capture, and the
 * button onClick often never fires. Intercept those presses and click the
 * real button instead.
 */
function handleToastPointerDownCapture(event: React.PointerEvent) {
  const target = event.target
  if (!(target instanceof Element)) return
  if (target.tagName === 'BUTTON') return

  const closeBtn = target.closest('[data-close-button]')
  if (!(closeBtn instanceof HTMLButtonElement)) return

  event.stopPropagation()
  event.preventDefault()
  closeBtn.click()
}

/**
 * Toast — NaHaber 2026
 * `sonner` üzerinde ince bir wrapper. NaHaber tasarım dilini taşır
 * (token'lardan renkler + Inter font + Apple-tarzı kayma).
 *
 * Mevcut `react-hot-toast` çağrıları kademeli olarak `toast` API'sine
 * geçirilecek; ikisi bir süre yan yana çalışabilir.
 */
/**
 * Yönetim panelinde bildirimler ortadan değil, sağ kenardan kayarak gelir ve sağa kayıp
 * kaybolur (üst çubuğun altında, içeriği kapatmadan). Sonner yalnız dikey kaydırır; yatay
 * kayma `--y` değişkeni ezilerek yapılır.
 */
const ADMIN_SLIDE_CSS = `
/* UI-OS-1: «Üretimler» paneli sağ altta açıkken bildirimler panelin soluna geçer, paneli kapatmaz. */
@media (min-width:1024px){html[data-job-panel=open] .na-toast-slide-right[data-sonner-toaster]{--offset-right:372px !important}}
.na-toast-slide-right [data-sonner-toast][data-mounted=false]{--y:translateX(calc(100% + 32px));opacity:0}
.na-toast-slide-right [data-sonner-toast][data-removed=true][data-front=true][data-swipe-out=false],
.na-toast-slide-right [data-sonner-toast][data-removed=true][data-front=false][data-swipe-out=false][data-expanded=true],
.na-toast-slide-right [data-sonner-toast][data-removed=true][data-front=false][data-swipe-out=false][data-expanded=false]{--y:translateX(calc(100% + 32px));opacity:0;transition:transform .2s ease-in,opacity .2s ease-in}
`

export function ToastViewport() {
  const { resolvedTheme } = useTheme()
  const admin = usePathname()?.startsWith('/admin') ?? false
  return (
    <div onPointerDownCapture={handleToastPointerDownCapture}>
      {admin ? <style>{ADMIN_SLIDE_CSS}</style> : null}
      <Toaster
        // UI-OS-1: yönetimde bildirimler sağ altta, «N üretim sürüyor» düğmesinin üstünde yığılır;
        // sağ üstte sayfa araç çubuğunu, filtreleri ve arama kutusunu kapatıyordu (ekran kaydı 0:36, 1:30).
        position={admin ? 'bottom-right' : 'top-center'}
        visibleToasts={admin ? 3 : undefined}
        richColors
        closeButton
        theme={resolvedTheme === 'light' ? 'light' : 'dark'}
        offset={admin ? { bottom: 64, right: 16 } : 16}
        mobileOffset={admin ? { bottom: 'calc(8.5rem + env(safe-area-inset-bottom, 0px))' } : undefined}
        duration={4000}
        style={CLOSE_BUTTON_INSIDE_STYLE}
        className={admin ? 'pointer-events-auto na-toast-slide-right' : 'pointer-events-auto'}
        toastOptions={{
          classNames: {
            toast:
              'rounded-2xl border border-border bg-bg-card text-text-primary shadow-lg pointer-events-auto',
            title: 'font-semibold tracking-tight',
            description: 'text-text-tertiary text-sm',
            actionButton: 'bg-brand-500 text-white',
            cancelButton: 'bg-bg-subtle text-text-secondary',
            closeButton:
              "pointer-events-auto z-20 text-text-tertiary hover:text-text-primary max-lg:before:absolute max-lg:before:-inset-3 max-lg:before:content-['']",
          },
        }}
      />
    </div>
  )
}

interface NaToastOptions {
  description?: React.ReactNode
  action?: { label: string; onClick: () => void }
  cancel?: { label: string; onClick?: () => void }
  duration?: number
  id?: string | number
}

function withCommon(opts?: NaToastOptions): ExternalToast | undefined {
  if (!opts) return undefined
  return {
    id: opts.id,
    duration: opts.duration,
    description: opts.description,
    action: opts.action
      ? { label: opts.action.label, onClick: () => opts.action!.onClick() }
      : undefined,
    cancel: opts.cancel
      ? { label: opts.cancel.label, onClick: () => opts.cancel!.onClick?.() }
      : undefined,
  }
}

export const toast = {
  /** Düz bilgi tostu */
  show: (message: React.ReactNode, opts?: NaToastOptions) =>
    sonnerToast(message as string, withCommon(opts)),
  /** Yeşil — başarı */
  success: (message: React.ReactNode, opts?: NaToastOptions) =>
    sonnerToast.success(message as string, withCommon(opts)),
  /** Sarı — uyarı */
  warning: (message: React.ReactNode, opts?: NaToastOptions) =>
    sonnerToast.warning(message as string, withCommon(opts)),
  /** Kırmızı — hata */
  error: (message: React.ReactNode, opts?: NaToastOptions) =>
    sonnerToast.error(message as string, withCommon(opts)),
  /** Mavi — bilgi */
  info: (message: React.ReactNode, opts?: NaToastOptions) =>
    sonnerToast.info(message as string, withCommon(opts)),
  /** Async işlem — promise hayatı boyunca tost */
  promise: <T,>(
    promise: Promise<T>,
    msgs: { loading: string; success: string | ((d: T) => string); error: string | ((e: unknown) => string) }
  ) => sonnerToast.promise(promise, msgs),
  /** Belli bir id'li tostu kapat */
  dismiss: (id?: string | number) => sonnerToast.dismiss(id),
}
