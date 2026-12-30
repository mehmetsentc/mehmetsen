'use client'

/** Stok arşivi: kaynağı seç, ara, Medya Merkezi projesine ekle. Dosya kendi depomuza kopyalanır. */
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Film, Images, Search } from 'lucide-react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import type { StockItem, StockQuery } from '@/lib/apiCenter/adapters/mediaKit'
import { Button, Drawer, EmptyState, ErrorState, Segmented, Skeleton } from '../../ui'

export function StockDrawer({ open, onClose, sources }: { open: boolean; onClose: () => void; sources: Array<{ id: string; name: string }> }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [picked, setSource] = useState('')
  // Arşiv listesi pencere kurulduktan sonra gelir; seçim yoksa ilk bağlı arşiv kullanılır.
  const source = picked || (sources[0]?.id ?? '')
  const [kind, setKind] = useState<StockQuery['kind']>('image')
  const [orientation, setOrientation] = useState<StockQuery['orientation']>('all')
  const [items, setItems] = useState<StockItem[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const search = async (next: Partial<Pick<StockQuery, 'kind' | 'orientation' | 'source'>> = {}) => {
    if (q.trim().length < 2) return
    setBusy('ara')
    setError(null)
    const r = await reelsCall<{ items: StockItem[] }>('POST', '/api/admin/ai-studio', { action: 'stock-search', q, kind, orientation, source, ...next })
    setBusy(null)
    if (r.ok) setItems(r.data.items)
    else setError(r.error)
  }
  const add = async (i: StockItem) => {
    setBusy(i.id)
    setError(null)
    const r = await reelsCall<{ projectId: string }>('POST', '/api/admin/ai-studio', { action: 'stock-add', kind: i.kind, id: i.id, source })
    setBusy(null)
    if (r.ok) router.push(`/admin/video?e=${r.data.projectId}`)
    else setError(r.error)
  }
  return (
    <Drawer open={open} onClose={onClose} title="Stok arşivi" width={640}>
      <form className="mb-3 flex gap-2" onSubmit={(e) => (e.preventDefault(), void search())}>
        <input aria-label="Arşivde ara" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} placeholder="Örnek: deniz feneri" className="st-input min-w-0 flex-1" />
        <Button type="submit" variant="primary" icon={Search} busy={busy === 'ara'} disabled={!!busy || q.trim().length < 2}>Ara</Button>
      </form>
      <div className="mb-4 flex flex-wrap gap-3">
        {sources.length > 1 ? <Segmented label="Arşiv" value={source} onChange={(v) => { const only = v === 'wikimedia-commons' ? { kind: 'image' as const } : {}; setSource(v); if (only.kind) setKind(only.kind); setItems(null); void search({ source: v, ...only }) }} options={sources.map((s) => ({ id: s.id, label: s.name }))} /> : null}
        {source === 'wikimedia-commons' ? null : <Segmented label="Tür" value={kind} onChange={(v) => (setKind(v), setItems(null), void search({ kind: v }))} options={[{ id: 'image', label: 'Fotoğraf' }, { id: 'video', label: 'Video' }]} />}
        <Segmented label="Yön" value={orientation} onChange={(v) => (setOrientation(v), void search({ orientation: v }))} options={[{ id: 'all', label: 'Hepsi' }, { id: 'vertical', label: 'Dikey' }, { id: 'horizontal', label: 'Yatay' }]} />
      </div>
      {error ? <ErrorState compact text={error} onRetry={() => void search()} /> : null}
      {busy === 'ara' ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-36" />)}</div> : !items ? (
        error ? null : <EmptyState compact icon={Images} title="Fotoğraf ve video arayın" text="Seçtiğiniz dosya yeni bir Medya Merkezi projesine eklenir." />
      ) : !items.length ? <EmptyState compact icon={Images} title="Sonuç yok" text="Daha genel bir sözcük deneyin." /> : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((i) => (
            <li key={i.id} className="st-tile p-2">
              <a href={i.pageUrl} target="_blank" rel="noopener noreferrer" className="relative block aspect-[4/3] overflow-hidden rounded-md bg-[rgb(var(--st-navy))]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.previewUrl ? <img src={i.previewUrl} alt={i.tags} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Film className="m-auto h-6 w-6 text-white" aria-hidden="true" />}
                {i.duration ? <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-[11px] text-white">{i.duration} sn</span> : null}
              </a>
              <p className="st-meta my-1.5"><span className="block truncate">{i.author}</span>{i.licenseUrl ? <a href={i.licenseUrl} target="_blank" rel="noopener noreferrer" className="st-link block truncate">{i.license}</a> : <span className="block truncate">{i.license}</span>}</p>
              <Button size="sm" className="w-full" busy={busy === i.id} disabled={!!busy} onClick={() => void add(i)}>Projeye ekle</Button>
            </li>
          ))}
        </ul>
      )}
      <p className="st-meta mt-4">Yayında eser sahibinin adını ve lisansını gösterin. Bilgi, dosyayla birlikte projeye kaydedilir.</p>
    </Drawer>
  )
}
