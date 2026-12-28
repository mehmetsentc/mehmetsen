'use client'

/**
 * Haberler ekranı yardımcıları (E1):
 *  - Görünüm çipleri: Tümü · Düzeltilmesi gerekenler · Aynı haber var (yalnız yüklenmiş sayfada, ek okuma yok)
 *  - AI öneri kutusu: il / ilçe / kategori önerisi → «Öneriyi uygula» / «Yoksay»
 *  - Toplu atama: seçili haberlere kategori, il, ilçe
 *  - Ayarlar (dişli): kısayollar, öneri kutusu, yoğun görünüm — tarayıcıda hatırlanır
 *  - Klavye kısayolları: j / k gezin, x seç, a onayla, e düzenle, / ara, ? yardım
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, Keyboard, Link2, Loader2, Settings2, Sparkles, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SearchMenu, type SearchOption } from '@/components/admin/ui/SearchMenu'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { PROVINCE_DISTRICTS } from '@/constants/turkishDistricts'
import {
  composeKibrisCategoryId,
  composeYerelCategoryId,
  getAdminCategoryGroups,
  getKibrisSubcategories,
  getKibrisSubcategoryShortLabel,
  getYerelSubcategories,
  getYerelSubcategoryShortLabel,
} from '@/constants/config'
import { getCategoryLabel } from '@/lib/newsMapper'
import { NEWS_PROBLEM_TEXT, type NewsProblemCode } from '@/lib/news/newsProblems'

export type DeskView = 'all' | 'fix' | 'same'
export type DeskSuggestion = { citySlug?: string; city?: string; districtSlug?: string; district?: string; categoryId?: string; reasons: string[] }
/**
 * Gölge editör: «Yoksay» ilçe önerisine ret, «Öneriyi uygula» kabul. Sunucu öğrenir (learnedGeo);
 * aynı ilçe tekrar tekrar reddedilince bir daha önerilmez. Hata akışı etkilemez.
 */
export function sendGeoFeedback(sug: DeskSuggestion | null | undefined, action: 'reject' | 'accept', token: string): void {
  if (!sug?.districtSlug || !token) return
  void fetch('/api/admin/news/suggest/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ districtSlug: sug.districtSlug, action }),
  }).catch(() => undefined)
}

/**
 * «Yoksay»: bu haberde öneriyi kalıcı kapatır (haberin `suggestLock` alanı; tarayıcıdan bağımsız, bütün editörler için).
 * Kategori önerisi yoksayılırsa kategori, il/ilçe önerisi yoksayılırsa konum kilitlenir.
 */
export function lockSuggestion(newsId: string, sug: DeskSuggestion | null | undefined, token: string): void {
  if (!sug || !token) return
  const lock = [...(sug.categoryId ? ['category'] : []), ...(sug.citySlug || sug.districtSlug ? ['geo'] : [])]
  if (!lock.length) return
  void fetch('/api/admin/news/suggest/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ newsId, lock }),
  }).catch(() => undefined)
}

export type DeskSettings = { shortcuts: boolean; suggestions: boolean; compact: boolean }

const SETTINGS_KEY = 'nahaber.newsDesk.settings'
const IGNORE_KEY = 'nahaber.newsDesk.ignoredSuggestions'
const DEFAULT_SETTINGS: DeskSettings = { shortcuts: true, suggestions: true, compact: false }

export function useDeskSettings(): [DeskSettings, (p: Partial<DeskSettings>) => void] {
  const [s, setS] = useState<DeskSettings>(DEFAULT_SETTINGS)
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(SETTINGS_KEY)
      if (v) setS({ ...DEFAULT_SETTINGS, ...(JSON.parse(v) as Partial<DeskSettings>) })
    } catch {
      /* tarayıcı saklamaya izin vermiyor */
    }
  }, [])
  const update = (p: Partial<DeskSettings>) =>
    setS((cur) => {
      const next = { ...cur, ...p }
      try {
        window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
      } catch {
        /* yok say */
      }
      return next
    })
  return [s, update]
}

export function useIgnoredSuggestions(): [Set<string>, (id: string) => void] {
  const [ids, setIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    try {
      // localStorage: sayfa yenilenince de hatırlar (eskiden sessionStorage — oturum kapanınca unutuyordu)
      const v = window.localStorage.getItem(IGNORE_KEY)
      if (v) setIds(new Set(JSON.parse(v) as string[]))
    } catch {
      /* yok say */
    }
  }, [])
  const add = (id: string) =>
    setIds((cur) => {
      const next = new Set(cur)
      next.add(id)
      try {
        window.localStorage.setItem(IGNORE_KEY, JSON.stringify(Array.from(next).slice(-2000)))
      } catch {
        /* yok say */
      }
      return next
    })
  return [ids, add]
}

export function DeskViewChips({ view, onView, fixCount, sameCount }: { view: DeskView; onView: (v: DeskView) => void; fixCount: number; sameCount: number }) {
  // sakin görünüm: dolu renk yok; seçili olan ince renkli çerçeve + yumuşak zemin alır
  const chip = (v: DeskView, label: string, n: number | null, Icon: typeof AlertTriangle, tone: string) => (
    <button
      type="button"
      onClick={() => onView(view === v ? 'all' : v)}
      aria-pressed={view === v}
      className={cn(
        'flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition',
        view === v ? tone : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]'
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
      {n !== null ? <span className="rounded-full bg-slate-500/10 px-1.5 text-[10px] font-semibold tabular-nums">{n}</span> : null}
    </button>
  )
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="news-desk-views">
      {chip('fix', 'Düzeltilmesi gerekenler', fixCount, AlertTriangle, 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300')}
      {chip('same', 'Aynı haber var', sameCount, Link2, 'border-violet-500/50 bg-violet-500/10 text-violet-700 dark:text-violet-300')}
    </div>
  )
}

export function SuggestionBox({
  problems,
  suggestion,
  onApply,
  onIgnore,
}: {
  problems: NewsProblemCode[]
  suggestion: DeskSuggestion | null
  onApply: (s: DeskSuggestion) => Promise<void>
  onIgnore: () => void
}) {
  const [busy, setBusy] = useState(false)
  if (!problems.length && !suggestion) return null
  const parts: string[] = []
  if (suggestion?.city) parts.push(`İl → ${suggestion.city}`)
  if (suggestion?.district) parts.push(`İlçe → ${suggestion.district}`)
  if (suggestion?.categoryId) parts.push(`Kategori → ${getCategoryLabel(suggestion.categoryId) || suggestion.categoryId}`)
  return (
    <div className="mx-4 mb-2 flex flex-wrap items-center gap-2 rounded-r-md border-l-2 border-amber-400 bg-[rgb(var(--color-surface))] px-3 py-1.5 text-[11px] text-[rgb(var(--color-text))] dark:border-amber-500/70" data-testid="news-suggestion">
      {problems.map((p) => (
        <span key={p} className="font-bold text-amber-700 dark:text-amber-300">
          {NEWS_PROBLEM_TEXT[p]}
        </span>
      ))}
      {suggestion ? (
        <>
          <span className="flex items-center gap-1 font-semibold">
            <Sparkles className="h-3 w-3" aria-hidden />
            Öneri: {parts.join(' · ')}
          </span>
          {suggestion.reasons.length ? <span className="text-[rgb(var(--color-muted))]">({suggestion.reasons.join(', ')})</span> : null}
          <span className="ml-auto flex gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await onApply(suggestion)
                } finally {
                  setBusy(false)
                }
              }}
              className="flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 font-bold text-white disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              Öneriyi uygula
            </button>
            <button type="button" onClick={onIgnore} className="flex items-center gap-1 rounded-md border border-[rgb(var(--color-border))] px-2 py-0.5 font-bold hover:bg-[rgb(var(--color-card))]">
              <X className="h-3 w-3" />
              Yoksay
            </button>
          </span>
        </>
      ) : (
        <span className="text-[rgb(var(--color-muted))]">{problems.every((p) => p === 'bilgi_az') ? 'Yayını durdurmaz — Düzenle’den içeriğe ekleyin.' : 'Otomatik öneri yok — satırdaki seçicilerden düzeltin.'}</span>
      )}
    </div>
  )
}

function useCategoryOptions(): SearchOption[] {
  return useMemo(() => {
    const out: SearchOption[] = []
    for (const g of getAdminCategoryGroups()) for (const c of g.categories) out.push({ value: c.id, label: c.parentId ? `↳ ${c.name}` : c.name, group: g.label, indent: !!c.parentId })
    for (const c of getYerelSubcategories()) out.push({ value: composeYerelCategoryId(c.id), label: `Yerel · ${getYerelSubcategoryShortLabel(c)}`, group: 'Yerel alt kategori', keywords: 'yerel' })
    for (const c of getKibrisSubcategories()) out.push({ value: composeKibrisCategoryId(c.id), label: `Kıbrıs · ${getKibrisSubcategoryShortLabel(c)}`, group: 'Kıbrıs alt kategori', keywords: 'kibris kktc' })
    return out
  }, [])
}

/** Seçili haberlere toplu kategori / il / ilçe. İlçe menüsü seçilen ilin (ya da hepsi aynı ildeyse o ilin) ilçeleri. */
export function BulkAssign({
  count,
  commonCitySlug,
  onAssign,
}: {
  count: number
  commonCitySlug: string | null
  onAssign: (p: { categoryId?: string; citySlug?: string; city?: string; districtSlug?: string; district?: string }) => Promise<void>
}) {
  const [open, setOpen] = useState<null | 'cat' | 'city' | 'district'>(null)
  const [busy, setBusy] = useState(false)
  const catRef = useRef<HTMLButtonElement>(null)
  const cityRef = useRef<HTMLButtonElement>(null)
  const distRef = useRef<HTMLButtonElement>(null)
  const catOptions = useCategoryOptions()
  const cityOptions = useMemo<SearchOption[]>(() => [{ value: '', label: 'Ulusal / il yok', keywords: 'ulusal yok' }, ...TURKISH_PROVINCES.map((p) => ({ value: p.slug, label: p.name, keywords: p.slug }))], [])
  const distOptions = useMemo<SearchOption[]>(() => {
    const list = commonCitySlug ? PROVINCE_DISTRICTS[commonCitySlug] ?? [] : []
    return [{ value: '', label: 'İlçe yok (merkez / il geneli)' }, ...list.map((d) => ({ value: d.slug, label: d.name, keywords: d.slug }))]
  }, [commonCitySlug])
  const run = async (p: Parameters<typeof onAssign>[0]) => {
    setOpen(null)
    setBusy(true)
    try {
      await onAssign(p)
    } finally {
      setBusy(false)
    }
  }
  const btn = 'flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-50 disabled:opacity-50 dark:border-blue-800 dark:bg-transparent dark:text-blue-200'
  return (
    <>
      <button ref={catRef} type="button" disabled={busy} onClick={() => setOpen(open === 'cat' ? null : 'cat')} className={btn} title={`${count} habere kategori ata`}>
        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}Kategori ▾
      </button>
      <button ref={cityRef} type="button" disabled={busy} onClick={() => setOpen(open === 'city' ? null : 'city')} className={btn} title={`${count} habere il ata`}>
        İl ▾
      </button>
      <button
        ref={distRef}
        type="button"
        disabled={busy || !commonCitySlug}
        onClick={() => setOpen(open === 'district' ? null : 'district')}
        className={btn}
        title={commonCitySlug ? `${count} habere ilçe ata` : 'İlçe için seçili haberler aynı ilde olmalı'}
      >
        İlçe ▾
      </button>
      <SearchMenu anchorRef={catRef} open={open === 'cat'} onClose={() => setOpen(null)} options={catOptions} onSelect={(o) => void run({ categoryId: o.value })} title="Toplu kategori" placeholder="Kategori ara…" width={280} />
      <SearchMenu
        anchorRef={cityRef}
        open={open === 'city'}
        onClose={() => setOpen(null)}
        options={cityOptions}
        onSelect={(o) => void run({ citySlug: o.value, city: o.value ? o.label : '', districtSlug: '', district: '' })}
        title="Toplu il"
        placeholder="İl ara…"
      />
      <SearchMenu
        anchorRef={distRef}
        open={open === 'district'}
        onClose={() => setOpen(null)}
        options={distOptions}
        onSelect={(o) => void run({ districtSlug: o.value, district: o.value ? o.label : '' })}
        title="Toplu ilçe"
        placeholder="İlçe ara…"
      />
    </>
  )
}

export const DESK_SHORTCUTS: Array<[string, string]> = [
  ['j / k', 'Sonraki / önceki haber'],
  ['x', 'Haberi seç / bırak'],
  ['a', 'Onayla (onay bekleyen)'],
  ['e', 'Düzenle'],
  ['o', 'Önerisi varsa uygula'],
  ['/', 'Aramaya git'],
  ['f', 'Düzeltilmesi gerekenler görünümü'],
  ['Esc', 'Seçimi / görünümü temizle'],
]

export function DeskSettingsButton({ settings, onChange }: { settings: DeskSettings; onChange: (p: Partial<DeskSettings>) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', h)
    return () => window.removeEventListener('mousedown', h)
  }, [open])
  const row = (k: keyof DeskSettings, label: string) => (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1">
      <span>{label}</span>
      <input type="checkbox" checked={settings[k]} onChange={(e) => onChange({ [k]: e.target.checked })} className="h-3.5 w-3.5 accent-[rgb(var(--color-brand))]" />
    </label>
  )
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} title="Haberler ekranı ayarları" aria-label="Haberler ekranı ayarları" className={cn('rounded-lg border border-[rgb(var(--color-border))] p-2 hover:bg-[rgb(var(--color-surface))]', open && 'bg-[rgb(var(--color-surface))]')}>
        <Settings2 className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-50 mt-1 w-72 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3 text-xs text-[rgb(var(--color-text))] shadow-xl">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Görünüm</p>
          {row('suggestions', 'Düzeltme önerilerini göster')}
          {row('compact', 'Sıkı satırlar')}
          {row('shortcuts', 'Klavye kısayolları')}
          <p className="mb-1 mt-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">
            <Keyboard className="h-3 w-3" /> Kısayollar
          </p>
          <ul className="space-y-0.5">
            {DESK_SHORTCUTS.map(([k, d]) => (
              <li key={k} className="flex justify-between gap-2">
                <kbd className="rounded border border-[rgb(var(--color-border))] px-1 font-mono text-[10px]">{k}</kbd>
                <span className="text-[rgb(var(--color-muted))]">{d}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

/** Klavye kısayolları — yazı alanındayken çalışmaz. */
export function useDeskShortcuts(enabled: boolean, h: { next: () => void; prev: () => void; toggle: () => void; approve: () => void; edit: () => void; apply: () => void; search: () => void; fixView: () => void; clear: () => void }) {
  const ref = useRef(h)
  ref.current = h
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (document.querySelector('[role="dialog"]')) return
      const map: Record<string, () => void> = { j: ref.current.next, k: ref.current.prev, x: ref.current.toggle, a: ref.current.approve, e: ref.current.edit, o: ref.current.apply, '/': ref.current.search, f: ref.current.fixView, Escape: ref.current.clear }
      const fn = map[e.key]
      if (!fn) return
      e.preventDefault()
      fn()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}
