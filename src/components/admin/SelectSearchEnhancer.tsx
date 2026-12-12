'use client'

/**
 * YAZARAK BUL (Aralık 2026) — admin panelindeki bütün uzun açılır listeler için ortak arama.
 * 12+ seçenekli bir <select> fareyle açılınca ya da odaktayken harf yazılınca yerine arama kutulu liste açılır;
 * yazdıkça anında süzülür (Türkçe harf / büyük-küçük farkı yok), ↑ ↓ ile gezilir, Enter seçer, Esc kapatır.
 * Seçim, listenin kendi değerine yazılıp «change» olayı gönderilir — sayfaların kodu değişmeden çalışır.
 * Dokunmatik cihazlarda telefonun kendi seçicisi kalır. Bir listeyi dışarıda tutmak için: data-no-search.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SELECT_SEARCH_MIN_OPTIONS, filterSelectItems, parseOptionLabel, type SelectSearchItem } from './selectSearch'

type OpenState = { sel: HTMLSelectElement; items: SelectSearchItem[]; value: string; left: number; width: number; top?: number; bottom?: number; maxH: number }

function eligible(el: EventTarget | null): el is HTMLSelectElement {
  if (!(el instanceof HTMLSelectElement)) return false
  if (el.multiple || el.size > 1 || el.disabled) return false
  if (el.closest('[data-no-search]')) return false
  return el.options.length >= SELECT_SEARCH_MIN_OPTIONS
}

function readItems(sel: HTMLSelectElement): SelectSearchItem[] {
  const out: SelectSearchItem[] = []
  for (const child of Array.from(sel.children)) {
    if (child instanceof HTMLOptGroupElement) {
      for (const o of Array.from(child.children)) {
        if (o instanceof HTMLOptionElement) out.push({ value: o.value, ...parseOptionLabel(o.text), group: child.label || null, disabled: o.disabled || child.disabled })
      }
    } else if (child instanceof HTMLOptionElement) {
      out.push({ value: child.value, ...parseOptionLabel(child.text), group: null, disabled: child.disabled })
    }
  }
  return out
}

/** React'in kontrollü listesine değer yazar ve değişikliği bildirir. */
function commitValue(sel: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
  if (setter) setter.call(sel, value)
  else sel.value = value
  sel.dispatchEvent(new Event('input', { bubbles: true }))
  sel.dispatchEvent(new Event('change', { bubbles: true }))
}

export function SelectSearchEnhancer() {
  const [st, setSt] = useState<OpenState | null>(null)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const pop = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const stRef = useRef(st)
  stRef.current = st

  const open = useCallback((sel: HTMLSelectElement, initial = '') => {
    const r = sel.getBoundingClientRect()
    const width = Math.min(440, Math.max(280, r.width))
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left))
    const below = window.innerHeight - r.bottom - 8
    const above = r.top - 8
    const pos = below >= 320 || below >= above ? { top: r.bottom + 4, maxH: Math.max(220, Math.min(520, below)) } : { bottom: window.innerHeight - r.top + 4, maxH: Math.max(220, Math.min(520, above)) }
    const items = readItems(sel)
    setSt({ sel, items, value: sel.value, left, width, ...pos })
    setQ(initial)
    setHi(Math.max(0, initial ? 0 : items.findIndex((i) => i.value === sel.value)))
  }, [])

  const close = useCallback((refocus = true) => {
    const s = stRef.current
    setSt(null)
    if (refocus && s?.sel.isConnected) s.sel.focus({ preventScroll: true })
  }, [])

  // fareyle açma ve odaktayken harf yazma
  useEffect(() => {
    const fine = () => window.matchMedia('(pointer: fine)').matches
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0 || !fine()) return
      const t = e.target
      if (!eligible(t)) return
      e.preventDefault()
      t.focus({ preventScroll: true })
      if (stRef.current?.sel === t) close()
      else open(t)
    }
    const onKey = (e: KeyboardEvent) => {
      if (stRef.current) return
      const t = e.target
      if (!eligible(t) || e.ctrlKey || e.metaKey) return
      const printable = e.key.length === 1 && !e.altKey && e.key !== ' '
      const opener = e.key === 'F4' || (e.altKey && e.key === 'ArrowDown') || e.key === 'Enter'
      if (!printable && !opener) return
      e.preventDefault()
      open(t, printable ? e.key : '')
    }
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open, close])

  // açıkken: dışarı tıklama, kaydırma, yeniden boyutlandırma kapatır
  useEffect(() => {
    if (!st) return
    requestAnimationFrame(() => {
      const i = input.current
      if (!i) return
      i.focus()
      i.setSelectionRange(i.value.length, i.value.length)
    })
    const outside = (e: MouseEvent) => {
      if (pop.current?.contains(e.target as Node) || e.target === st.sel) return
      close(false)
    }
    const scroll = (e: Event) => !(e.target instanceof Node && pop.current?.contains(e.target)) && close(false)
    const resize = () => close(false)
    document.addEventListener('mousedown', outside, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', resize)
    return () => {
      document.removeEventListener('mousedown', outside, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', resize)
    }
  }, [st, close])

  const shown = useMemo(() => (st ? filterSelectItems(st.items, q) : []), [st, q])
  const searching = q.trim().length > 0
  useEffect(() => {
    if (searching) setHi(Math.max(0, shown.findIndex((i) => !i.disabled)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [hi, st])

  if (!st) return null
  const pick = (it: SelectSearchItem | undefined) => {
    if (!it || it.disabled) return
    if (it.value !== st.sel.value) commitValue(st.sel, it.value)
    close()
  }
  const move = (d: 1 | -1) => {
    let i = hi
    for (let k = 0; k < shown.length; k++) {
      i = Math.max(0, Math.min(shown.length - 1, i + d))
      if (!shown[i]?.disabled) break
    }
    setHi(i)
  }

  return createPortal(
    <div
      ref={pop}
      role="dialog"
      aria-label="Listede ara"
      style={{ left: st.left, width: st.width, top: st.top, bottom: st.bottom }}
      className="fixed z-[200] flex flex-col overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] shadow-2xl"
    >
      <label className="relative block border-b border-[rgb(var(--color-border))] p-2">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Yazarak bul (${st.items.length} seçenek)`}
          aria-label="Listede ara"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') (e.preventDefault(), move(1))
            else if (e.key === 'ArrowUp') (e.preventDefault(), move(-1))
            else if (e.key === 'Enter') (e.preventDefault(), pick(shown[hi]))
            else if (e.key === 'Escape') (e.preventDefault(), close())
            else if (e.key === 'Tab') close()
          }}
          className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] py-1.5 pl-8 pr-2 text-sm"
        />
      </label>
      <ul ref={listRef} role="listbox" style={{ maxHeight: st.maxH - 60 }} className="overflow-y-auto py-1">
        {shown.length === 0 ? <li className="px-3 py-4 text-center text-xs text-[rgb(var(--color-muted))]">Eşleşen seçenek yok</li> : null}
        {shown.map((it, i) => {
          const header = it.group && it.group !== shown[i - 1]?.group
          const on = it.value === st.value
          return (
            <li key={`${it.group ?? ''}|${it.value}|${i}`} role="presentation">
              {header ? <div className="px-3 pb-0.5 pt-2 text-[10px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))]">{it.group}</div> : null}
              <button
                type="button"
                role="option"
                aria-selected={on}
                aria-disabled={it.disabled || undefined}
                data-i={i}
                onMouseEnter={() => setHi(i)}
                onClick={() => pick(it)}
                style={{ paddingLeft: 12 + (searching ? 0 : it.depth * 14) }}
                className={cn(
                  'flex w-full items-center gap-2 py-1.5 pr-3 text-left text-[13px]',
                  i === hi && !it.disabled && 'bg-[rgb(var(--color-surface))]',
                  on && 'font-semibold text-[rgb(var(--color-brand))]',
                  it.disabled && 'cursor-not-allowed opacity-45',
                )}
              >
                {it.depth && !searching ? <span className="text-[rgb(var(--color-muted))]">└</span> : null}
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {searching && it.group ? <span className="shrink-0 text-[11px] text-[rgb(var(--color-muted))]">{it.group}</span> : null}
                {on ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
              </button>
            </li>
          )
        })}
      </ul>
      <div className="border-t border-[rgb(var(--color-border))] px-3 py-1 text-[10px] text-[rgb(var(--color-muted))]">Yazdıkça süzülür · ↑ ↓ gez · Enter seç · Esc kapat</div>
    </div>,
    document.body,
  )
}
