'use client'

import { useCallback, useEffect, useState } from 'react'
import { Copy, Search } from 'lucide-react'
import toast from 'react-hot-toast'
import { adminApiFetch } from '@/lib/cms/staffScopeClient'
import { GUIDE_CITIES, type GuideCitySlug } from '@/lib/cityGuide/cityGuide'
import { cn } from '@/lib/utils'

export const FIELD = 'h-10 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-sm text-[rgb(var(--color-text))]'
export const CARD = 'rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4'

export function useGuideData<T>(kind: 'pharmacies' | 'jobs', city: GuideCitySlug) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null })
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    let live = true
    setState({ data: null, error: null })
    adminApiFetch(`/api/admin/city-guide/${kind}?city=${city}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.error || 'Liste alınamadı')
        if (live) setState({ data: json as T, error: null })
      })
      .catch((e) => live && setState({ data: null, error: e instanceof Error ? e.message : 'Liste alınamadı' }))
    return () => {
      live = false
    }
  }, [kind, city, turn])
  return { ...state, reload: useCallback(() => setTurn((n) => n + 1), []) }
}

export function CopyButton({ text, label }: { text: () => string; label: string }) {
  const copy = () =>
    navigator.clipboard.writeText(text()).then(
      () => toast.success('Metin kopyalandı'),
      () => toast.error('Metin kopyalanamadı'),
    )
  return (
    <button type="button" onClick={() => void copy()} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] px-3 text-sm font-semibold text-[rgb(var(--color-text))]">
      <Copy aria-hidden="true" className="h-4 w-4" /> {label}
    </button>
  )
}

export function GuideFilters(p: {
  city: GuideCitySlug
  onCity: (c: GuideCitySlug) => void
  query: string
  onQuery: (q: string) => void
  placeholder: string
  district: string
  onDistrict: (d: string) => void
  districts: Array<{ value: string; label: string }>
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="İl" className="flex gap-2">
        {GUIDE_CITIES.map((c) => (
          <button
            key={c.slug}
            type="button"
            aria-pressed={p.city === c.slug}
            onClick={() => p.onCity(c.slug)}
            className={cn('h-10 rounded-xl px-4 text-sm font-semibold', p.city === c.slug ? 'bg-[rgb(var(--color-brand))] text-white' : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-text))]')}
          >
            {c.name}
          </button>
        ))}
      </div>
      <select aria-label="İlçe" value={p.district} onChange={(e) => p.onDistrict(e.target.value)} className={FIELD}>
        <option value="">Bütün ilçeler</option>
        {p.districts.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
      </select>
      <label className="relative min-w-[200px] flex-1">
        <span className="sr-only">Ara</span>
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[rgb(var(--color-muted))]" />
        <input type="search" value={p.query} onChange={(e) => p.onQuery(e.target.value)} placeholder={p.placeholder} className={cn(FIELD, 'w-full pl-9')} />
      </label>
      {p.children}
    </div>
  )
}

export function GuideLoading() {
  return <p role="status" className="py-12 text-center text-sm text-[rgb(var(--color-muted))]">Yükleniyor…</p>
}
