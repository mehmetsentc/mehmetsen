'use client'

/**
 * Daraltılmış (72 px) yan menünün ipuçları. Menü kendi içinde kaydığı ve taştığı yeri kestiği için
 * ipucu sayfaya sabit konumla çizilir; fareyle gecikmesiz, klavye odağında da görünür, Esc ile kapanır.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/** V2 kabuğunda `data-tip`, kapalıyken tarayıcının kendi `title` ipucu (eski davranış). */
export const railTip = (label: string, tips: boolean, title = label): { 'data-tip': string } | { title: string } => (tips ? { 'data-tip': label } : { title })

/** Geniş menüde etiketler zaten görünür; ipucu yalnız dar şeritte çıkar. */
const NARROW = 100

export function RailTooltips() {
  const anchor = useRef<HTMLSpanElement>(null)
  const [tip, setTip] = useState<{ label: string; x: number; y: number } | null>(null)
  useEffect(() => {
    const aside = anchor.current?.closest('aside')
    if (!aside) return
    const show = (e: Event) => {
      if (e instanceof PointerEvent && e.pointerType === 'touch') return
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tip]')
      const box = aside.getBoundingClientRect()
      if (!el || box.width > NARROW) return setTip(null)
      if (e.type === 'focusin' && !el.matches(':focus-visible')) return
      const r = el.getBoundingClientRect()
      setTip({ label: el.dataset.tip ?? '', x: box.right + 8, y: r.top + r.height / 2 })
    }
    const hide = () => setTip(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide()
    }
    aside.addEventListener('pointerover', show)
    aside.addEventListener('focusin', show)
    aside.addEventListener('pointerleave', hide)
    aside.addEventListener('focusout', hide)
    aside.addEventListener('click', hide)
    aside.addEventListener('scroll', hide, true)
    window.addEventListener('keydown', onKey)
    return () => {
      aside.removeEventListener('pointerover', show)
      aside.removeEventListener('focusin', show)
      aside.removeEventListener('pointerleave', hide)
      aside.removeEventListener('focusout', hide)
      aside.removeEventListener('click', hide)
      aside.removeEventListener('scroll', hide, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  return (
    <>
      <span ref={anchor} hidden />
      {tip
        ? createPortal(
            // öğenin erişilebilir adı zaten etiketidir; ipucu ekran okuyucuda yinelenmez
            <div aria-hidden="true" data-rail-tip="" style={{ left: tip.x, top: tip.y }} className="pointer-events-none fixed z-[70] -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-[rgb(var(--admin-sidebar))] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg">
              {tip.label}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
