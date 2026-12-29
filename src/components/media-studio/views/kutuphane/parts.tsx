'use client'

/** Kütüphane, şablon ve içe aktarma ekranlarının ortak küçük parçaları (yalnız bu klasörün ekranları kullanır). */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import type { LucideIcon } from 'lucide-react'
import { LayoutGrid, List } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getStudioSession } from '@/media-studio/session'
import { Segmented } from '../../ui'

export interface Place<T extends string> {
  id: T
  label: string
  icon: LucideIcon
  count?: number
  /** Bu satırdan önce gelen grup başlığı. */
  group?: string
}
/** Dosya yöneticisi yan listesi: masaüstünde sütun, dar ekranda açılır liste. */
export function PlaceRail<T extends string>({ label, title, places, value, onChange }: { label: string; title?: string; places: ReadonlyArray<Place<T>>; value: T; onChange: (v: T) => void }) {
  return (
    <aside aria-label={label} className="min-w-0 lg:sticky lg:top-0">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="st-input lg:hidden">
        {places.map((p) => <option key={p.id} value={p.id}>{p.label}{p.count === undefined ? '' : ` (${p.count})`}</option>)}
      </select>
      <nav className="st-panel flex-col gap-1 p-2 max-lg:hidden lg:flex">
        {title ? <h2 className="st-h2 px-3 pb-1 pt-2">{title}</h2> : null}
        {places.map((p) => (
          <div key={p.id} className="contents">
            {p.group ? <p className="px-3 pb-1 pt-3 text-[12px] font-semibold text-[rgb(var(--color-muted))]">{p.group}</p> : null}
            <button type="button" aria-current={value === p.id ? 'true' : undefined} onClick={() => onChange(p.id)} className={cn('flex h-10 w-full min-w-0 items-center gap-3 rounded-lg px-3 text-left text-[14px] font-medium', value === p.id ? 'bg-[rgb(var(--st-info-soft))] font-semibold text-[rgb(var(--st-info))]' : 'text-[rgb(var(--color-body))] hover:bg-[rgb(var(--color-surface))]')}>
              <p.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{p.label}</span>
              {p.count === undefined ? null : <span className="text-[13px] tabular-nums opacity-70">{p.count}</span>}
            </button>
          </div>
        ))}
      </nav>
    </aside>
  )
}

export type ViewMode = 'grid' | 'list'
export function ViewSwitch({ value, onChange }: { value: ViewMode; onChange: (v: ViewMode) => void }) {
  return <Segmented label="Görünüm" className="ml-auto shrink-0" value={value} onChange={onChange} options={[{ id: 'grid', label: <span className="sr-only">Izgara</span>, icon: LayoutGrid }, { id: 'list', label: <span className="sr-only">Liste</span>, icon: List }]} />
}
export function useStoredView(key: string): [ViewMode, (v: ViewMode) => void] {
  const [view, setView] = useState<ViewMode>('grid')
  useEffect(() => {
    try {
      if (localStorage.getItem(key) === 'list') setView('list')
    } catch { /* saklama kapalı */ }
  }, [key])
  return [view, useCallback((v: ViewMode) => {
    setView(v)
    try {
      localStorage.setItem(key, v)
    } catch { /* yok say */ }
  }, [key])]
}

/** Ayrıntı listesi: ad solda, değer sağda. */
export function Facts({ rows }: { rows: ReadonlyArray<readonly [string, ReactNode] | null | false> }) {
  return (
    <dl className="divide-y divide-[rgb(var(--border-subtle))]">
      {rows.filter((r): r is readonly [string, ReactNode] => Boolean(r)).map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-4 py-2.5 text-[14px]">
          <dt className="shrink-0 text-[rgb(var(--color-muted))]">{k}</dt>
          <dd className="min-w-0 break-words text-right font-medium text-[rgb(var(--color-text))] [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Sunucu işlemi: hata kullanıcıya gösterilir, düğme işlem sürerken kilitlenir. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null)
  const lock = useRef(false)
  const run = useCallback(async (key: string, fn: () => Promise<unknown>): Promise<boolean> => {
    if (lock.current) return false
    lock.current = true
    setBusy(key)
    try {
      await fn()
      return true
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : 'İşlem tamamlanamadı'
      // sunucu aynı iletiyi sayfa bildiriminde de döndürür: iki kez gösterilmez
      if (getStudioSession().notice !== msg) toast.error(msg)
      return false
    } finally {
      lock.current = false
      setBusy(null)
    }
  }, [])
  return { busy, run }
}
export const openUrl = (url?: string | null) => void (url && window.open(url, '_blank', 'noopener,noreferrer'))
