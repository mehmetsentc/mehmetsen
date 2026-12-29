'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { AnchoredMenu } from './AnchoredMenu'

export type SearchOption = {
  value: string
  label: string
  /** Başlık altında gruplanır (ör. «Genel», «Yerel alt kategori»). */
  group?: string
  /** Aramada da eşleşen ek kelimeler (ör. il için bölge, kategori için üst kategori). */
  keywords?: string
  indent?: boolean
}

/** Türkçe karakter ve büyük/küçük harf farkı olmadan karşılaştırma: «asayis» = «Asayiş», «IZMIR» = «İzmir». */
export function foldSearch(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
}

/**
 * Arama kutulu açılır menü: açılınca imleç aramada; ↑/↓ gez, Enter seç, Esc kapat.
 * Sonuçlar önce baştan eşleşenler, sonra içinde geçenler.
 */
export function SearchMenu({
  anchorRef,
  open,
  onClose,
  options,
  value,
  onSelect,
  placeholder = 'Ara…',
  width = 240,
  maxHeight = 340,
  align = 'left',
  title = 'Seçin',
}: {
  anchorRef: React.RefObject<HTMLElement | null>
  open: boolean
  onClose: () => void
  options: SearchOption[]
  value?: string | null
  onSelect: (o: SearchOption) => void
  placeholder?: string
  width?: number
  maxHeight?: number
  align?: 'left' | 'right'
  title?: string
}) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setQ('')
    setActive(0)
    const t = setTimeout(() => inputRef.current?.focus(), 30)
    return () => clearTimeout(t)
  }, [open])

  const shown = useMemo(() => {
    const f = foldSearch(q)
    if (!f) return options
    const starts: SearchOption[] = []
    const contains: SearchOption[] = []
    for (const o of options) {
      const label = foldSearch(o.label.replace(/^↳\s*/, ''))
      const hay = `${label} ${foldSearch(o.keywords ?? '')}`
      if (label.startsWith(f) || label.split(/[\s·/-]+/).some((w) => w.startsWith(f))) starts.push(o)
      else if (hay.includes(f)) contains.push(o)
    }
    return [...starts, ...contains]
  }, [options, q])

  useEffect(() => setActive(0), [q])
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const pick = (o: SearchOption | undefined) => {
    if (!o) return
    onSelect(o)
    onClose()
  }

  const grouped = !q.trim()
  let lastGroup: string | undefined

  return (
    <AnchoredMenu anchorRef={anchorRef} open={open} onClose={onClose} align={align} width={width} maxHeight={maxHeight} role="listbox" title={title} className="p-0">
      <div className="sticky top-0 z-10 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 focus-within:ring-1 focus-within:ring-[rgb(var(--color-brand))]">
          <Search className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--color-muted))]" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActive((i) => Math.min(shown.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                pick(shown[active])
              } else if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              }
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            className="w-full bg-transparent text-xs text-[rgb(var(--color-text))] outline-none placeholder:text-[rgb(var(--color-muted))]"
          />
        </div>
      </div>
      <div ref={listRef} className="p-1.5">
        {shown.length === 0 && <p className="px-2 py-3 text-center text-xs text-[rgb(var(--color-muted))]">Sonuç yok</p>}
        {shown.map((o, i) => {
          const header = grouped && o.group && o.group !== lastGroup ? o.group : null
          lastGroup = o.group
          return (
            <div key={`${o.group ?? ''}:${o.value}`}>
              {header && <p className="px-2 pb-1 pt-2 text-[9px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))] first:pt-0.5">{header}</p>}
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                data-i={i}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o)}
                className={cn(
                  'block w-full rounded-lg px-2 py-1.5 text-left text-xs',
                  i === active && 'bg-[rgb(var(--color-surface))]',
                  o.value === value && 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
                  grouped && o.indent && 'pl-4'
                )}
              >
                {o.label}
                {!grouped && o.group && <span className="ml-1.5 text-[10px] font-normal text-[rgb(var(--color-muted))]">· {o.group}</span>}
              </button>
            </div>
          )
        })}
      </div>
    </AnchoredMenu>
  )
}
