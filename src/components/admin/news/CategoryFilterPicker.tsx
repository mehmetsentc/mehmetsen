'use client'

/**
 * Haberler · kategori filtresi — aranabilir seçici (bütün ana ve alt kategoriler, gruplu, girintili).
 * Yazdıkça süzülür (Türkçe harf / büyük-küçük farkı yok); ↑ ↓ ile gezilir, Enter seçer, Esc kapatır.
 * Ana kategori «(tümü)» = alt kategorileriyle birlikte; alt kategori = yalnız o kategori.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Filter, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CategoryFilterGroup } from '@/lib/news/adminCategoryTree'

const fold = (t: string) => t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

type Row = { id: string; label: string; depth: number; group: string; parent: string | null; all: boolean }

export function CategoryFilterPicker(props: {
  value: string
  onChange: (id: string) => void
  groups: CategoryFilterGroup[]
  hasChildren: (id: string) => boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = []
    for (const g of props.groups) {
      const stack: string[] = []
      for (const o of g.options) {
        stack.length = o.depth
        out.push({ id: o.id, label: o.label, depth: o.depth, group: g.label, parent: o.depth ? stack[o.depth - 1] ?? null : null, all: !o.depth && props.hasChildren(o.id) })
        stack[o.depth] = o.label
      }
    }
    return out
  }, [props.groups, props.hasChildren])

  const words = fold(q).split(/\s+/).filter(Boolean)
  const shown = useMemo(() => {
    const base: Array<Row | { id: ''; label: string; depth: 0; group: ''; parent: null; all: false }> = [{ id: '', label: 'Tüm kategoriler', depth: 0, group: '', parent: null, all: false }]
    if (!words.length) return [...base, ...rows]
    return rows.filter((r) => {
      const hay = fold(`${r.label} ${r.parent ?? ''} ${r.group}`)
      return words.every((w) => hay.includes(w))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q])

  const current = rows.find((r) => r.id === props.value)
  const label = current ? `${current.label}${current.all ? ' (tümü)' : ''}` : 'Tüm kategoriler'

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])
  useEffect(() => {
    if (!open) return
    setQ('')
    const i = shown.findIndex((r) => r.id === props.value)
    setHi(Math.max(0, i))
    requestAnimationFrame(() => input.current?.focus())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  useEffect(() => setHi(0), [q])
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [hi, open])

  const pick = (id: string) => {
    props.onChange(id)
    setOpen(false)
  }

  return (
    <div ref={root} className={cn('relative', props.className)}>
      <button
        type="button"
        id="admin-news-category"
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Kategori (ana kategori seçilirse alt kategorileri de listelenir)"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-9 max-w-[260px] items-center gap-2 rounded-lg border bg-[rgb(var(--color-bg))] pl-2.5 pr-2 text-sm font-medium',
          props.value ? 'border-slate-400/60' : 'border-[rgb(var(--color-border))]',
        )}
      >
        <Filter className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--color-muted))]" />
        <span className="truncate">{label}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--color-muted))]" />
      </button>
      {props.value ? (
        <button type="button" aria-label="Kategori filtresini kaldır" onClick={() => props.onChange('')} className="absolute -right-2 -top-2 rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-0.5 text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
          <X className="h-3 w-3" />
        </button>
      ) : null}
      {open ? (
        <div className="absolute right-0 top-[calc(100%+4px)] z-50 w-[320px] overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] shadow-xl">
          <label className="relative block border-b border-[rgb(var(--color-border))] p-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Kategori ara — ör. asayiş, futbol, yerel sağlık"
              aria-label="Kategori ara"
              aria-controls="admin-news-category-list"
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') (e.preventDefault(), setHi((h) => Math.min(shown.length - 1, h + 1)))
                else if (e.key === 'ArrowUp') (e.preventDefault(), setHi((h) => Math.max(0, h - 1)))
                else if (e.key === 'Enter') (e.preventDefault(), shown[hi] && pick(shown[hi]!.id))
                else if (e.key === 'Escape') setOpen(false)
              }}
              className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] py-1.5 pl-8 pr-2 text-sm"
            />
          </label>
          <ul ref={listRef} id="admin-news-category-list" role="listbox" aria-label="Kategoriler" className="max-h-[60vh] overflow-y-auto py-1">
            {shown.length === 0 ? <li className="px-3 py-4 text-center text-xs text-[rgb(var(--color-muted))]">Eşleşen kategori yok</li> : null}
            {shown.map((r, i) => {
              const prev = shown[i - 1]
              const header = !words.length && r.group && r.group !== prev?.group
              const on = r.id === props.value
              return (
                <li key={r.id || 'all'} role="presentation">
                  {header ? <div className="px-3 pb-0.5 pt-2 text-[10px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))]">{r.group}</div> : null}
                  <button
                    type="button"
                    role="option"
                    aria-selected={on}
                    data-i={i}
                    onMouseEnter={() => setHi(i)}
                    onClick={() => pick(r.id)}
                    style={{ paddingLeft: 12 + (words.length ? 0 : r.depth * 16) }}
                    className={cn('flex w-full items-center gap-2 py-1.5 pr-3 text-left text-[13px]', i === hi && 'bg-[rgb(var(--color-surface))]', on && 'font-semibold text-[rgb(var(--color-brand))]')}
                  >
                    {r.depth && !words.length ? <span className="text-[rgb(var(--color-muted))]">└</span> : null}
                    <span className="min-w-0 flex-1 truncate">
                      {r.label}
                      {r.all ? <span className="text-[rgb(var(--color-muted))]"> (tümü)</span> : null}
                      {words.length && r.parent ? <span className="text-[11px] text-[rgb(var(--color-muted))]"> · {r.parent}</span> : null}
                    </span>
                    {on ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
