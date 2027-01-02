'use client'

import { useEffect, useState } from 'react'
import type { MobileRawArticlesProps } from '@/components/admin/crawler/MobileRawArticles'
import { clusterCategoryLabel } from '@/services/crawler/editorial/eventDesk'
import { RotateCcw } from 'lucide-react'
import { M_CARD, M_PRIMARY, MSheet, MSwitch } from './mobileUi'

export type RawFilterDraft = { queue: string; city: string; category: string; source: string; when: string; hasImage: string; qualityStatus: string }
const EMPTY: RawFilterDraft = { queue: 'active', city: '', category: '', source: '', when: '', hasImage: '', qualityStatus: '' }

/** Taslak süzgeç → adres parametreleri. Zaman seçimi başlangıç tarihine çevrilir. */
export function rawFilterPatch(d: RawFilterDraft, now: Date = new Date()): Record<string, string | null> {
  const from = new Date(now)
  if (d.when === 'today') from.setHours(0, 0, 0, 0)
  else if (d.when === 'hour') from.setTime(now.getTime() - 3_600_000)
  else if (d.when === 'day') from.setTime(now.getTime() - 24 * 3_600_000)
  return {
    queue: d.queue === 'active' ? null : d.queue,
    city: d.city || null,
    category: d.category || null,
    source: d.source || null,
    when: d.when || null,
    dateFrom: d.when ? from.toISOString() : null,
    hasImage: d.hasImage || null,
    qualityStatus: d.qualityStatus || null,
  }
}

const FIELD = 'h-12 w-full min-w-0 rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 text-[rgb(var(--color-text))]'

/** Tek filtre ekranı: seçimler uygulanmadan önce kaç haber kalacağı sunucudan okunur. */
export function MobileRawFilter({ p, countFor, onClose }: { p: MobileRawArticlesProps; countFor: (patch: Record<string, string | null>) => Promise<number | null>; onClose: () => void }) {
  const [d, setD] = useState<RawFilterDraft>({ queue: p.queue, city: p.params.city, category: p.params.category, source: p.params.source, when: p.params.when, hasImage: p.params.hasImage, qualityStatus: p.params.qualityStatus })
  const [count, setCount] = useState<number | null>(null)
  const set = (patch: Partial<RawFilterDraft>) => setD((x) => ({ ...x, ...patch }))
  useEffect(() => {
    let alive = true
    setCount(null)
    const t = window.setTimeout(() => void countFor(rawFilterPatch(d)).then((n) => alive && setCount(n)), 350)
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [d, countFor])

  const select = (label: string, key: 'city' | 'category' | 'source' | 'when' | 'queue', options: Array<{ value: string; label: string }>, all?: string) => (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-[rgb(var(--color-muted))]">{label}</span>
      <select value={d[key]} onChange={(e) => set({ [key]: e.target.value })} className={FIELD}>
        {all ? <option value="">{all}</option> : null}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
  return (
    <MSheet
      title="Ham haber filtreleri"
      full
      onClose={onClose}
      footer={
        <div>
          <button type="button" className={`${M_PRIMARY} w-full`} onClick={() => { p.setParam(rawFilterPatch(d), true); onClose() }}>
            {count === null ? 'Haberleri göster' : `${count.toLocaleString('tr-TR')} haberi göster`}
          </button>
        </div>
      }
    >
      <div className="space-y-3 pt-1">
        {select('İl / bölge', 'city', p.cities.filter((c) => c.city).map((c) => ({ value: c.city as string, label: `${c.city} (${c.articleCount})` })), 'Bütün iller')}
        {select('Kategori', 'category', p.categories.map((c) => ({ value: c.category ?? 'none', label: `${c.category ? clusterCategoryLabel(c.category) || c.category : 'Kategorisiz'} (${c.articleCount})` })), 'Bütün kategoriler')}
        {select('Kaynak', 'source', p.sources.map((s) => ({ value: s.sourceId, label: `${s.sourceName} (${s.articleCount})` })), 'Bütün kaynaklar')}
        {select('Zaman', 'when', [{ value: 'hour', label: 'Son 1 saat' }, { value: 'today', label: 'Bugün' }, { value: 'day', label: 'Son 24 saat' }], 'Bütün zamanlar')}
        <MSwitch label="Yalnız görselli" checked={d.hasImage === 'with'} onChange={(v) => set({ hasImage: v ? 'with' : '' })} />
        <MSwitch label="Yalnız kaynak metni tam" checked={d.qualityStatus === 'GOOD'} onChange={(v) => set({ qualityStatus: v ? 'GOOD' : '' })} />
        {select('Durum', 'queue', p.queues.map((q) => ({ value: q.id, label: `${q.id === 'active' ? 'Daha önce işlenmemiş' : q.label}${q.count == null ? '' : ` (${q.count.toLocaleString('tr-TR')})`}` })))}
        <button type="button" onClick={() => setD(EMPTY)} className={`${M_CARD} flex min-h-14 w-full items-center gap-3 px-3 text-left`}>
          <RotateCcw aria-hidden className="h-5 w-5 text-[rgb(var(--text-link))]" />
          <span><span className="block text-[15px] font-medium">Filtreleri sıfırla</span><span className="block text-[13px] text-[rgb(var(--color-muted))]">Varsayılanlara dön</span></span>
        </button>
        <p role="status" className="text-[17px] font-semibold">{count === null ? 'Eşleşmeler sayılıyor' : `${count.toLocaleString('tr-TR')} eşleşme`}</p>
      </div>
    </MSheet>
  )
}
