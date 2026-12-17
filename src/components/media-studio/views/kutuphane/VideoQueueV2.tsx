'use client'

/** VİDEO KUYRUĞU — yayın bekleyen videolar. Sorgu ve durum değişiklikleri FirestoreVideoQueueClient'tadır. */
import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'
import { CheckCircle2, Film, Play, Video, XCircle } from 'lucide-react'
import { getCategoryLabel } from '@/lib/newsMapper'
import type { VideoQueueItem } from '@/app/admin/videos/FirestoreVideoQueueClient'
import { Button, Drawer, EmptyState, ErrorState, Pill, Segmented, Skeleton, Thumb, type Tone } from '../../ui'
import { Facts, useAction } from './parts'

const STATUS: Record<string, [string, Tone]> = { published: ['Yayında', 'ok'], pending: ['Bekliyor', 'warn'], queued: ['Kuyrukta', 'info'], rejected: ['Reddedildi', 'neutral'], failed: ['Başarısız', 'err'] }
const when = (ts: number) => (ts ? formatDistanceToNow(new Date(ts), { locale: tr, addSuffix: true }) : '')

export function VideoQueueV2({ videos, loading, failed, filter, filters, setFilter, canPublish, onApprove, onReject }: { videos: VideoQueueItem[]; loading: boolean; failed: boolean; filter: string; filters: ReadonlyArray<{ id: string; label: string }>; setFilter: (v: string) => void; canPublish: boolean; onApprove: (id: string) => Promise<void>; onReject: (id: string) => Promise<void> }) {
  const [openId, setOpen] = useState<string | null>(null)
  const { busy, run } = useAction()
  const v = videos.find((x) => x.id === openId) ?? null
  const state = (x: VideoQueueItem) => STATUS[x.status] ?? [x.status, 'neutral' as Tone]
  return (
    <div>
      <div className="mb-4"><Segmented label="Duruma göre süz" value={filter} onChange={setFilter} options={filters} /></div>
      {loading ? <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[230px]" />)}</div>
        : failed ? <div className="st-panel"><ErrorState title="Kuyruk okunamadı" text="Bağlantınızı ya da yetkinizi kontrol edip sayfayı yenileyin." /></div>
          : !videos.length ? <div className="st-panel"><EmptyState icon={Video} title="Bu kuyrukta video yok" text="Onay bekleyen videolar burada listelenir." action={filter === 'all' ? undefined : <Button size="sm" onClick={() => setFilter('all')}>Tümünü göster</Button>} /></div>
            : (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4 max-sm:grid-cols-1">
                {videos.map((x) => (
                  <li key={x.id} className="min-w-0">
                    <button type="button" onClick={() => setOpen(x.id)} className="st-tile block w-full rounded-xl">
                      <Thumb src={x.thumbnailUrl} icon={Film} className="aspect-video w-full" />
                      <span className="block p-3"><span className="st-h3 line-clamp-2">{x.title || 'Adsız video'}</span><span className="st-meta mt-0.5 block truncate">{[x.source, getCategoryLabel(x.categoryId), when(x.createdAt)].filter(Boolean).join(' · ')}</span><span className="mt-2 block"><Pill tone={state(x)[1]}>{state(x)[0]}</Pill></span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
      <Drawer
        open={Boolean(v)}
        onClose={() => setOpen(null)}
        title="Video"
        footer={v && v.status === 'pending' && canPublish ? (
          <>
            <Button icon={XCircle} busy={busy === 'no'} onClick={() => void run('no', () => onReject(v.id))}>Reddet</Button>
            <Button variant="primary" icon={CheckCircle2} busy={busy === 'ok'} onClick={() => void run('ok', () => onApprove(v.id))}>Yayınla</Button>
          </>
        ) : undefined}
      >
        {v ? (
          <>
            {v.videoUrl ? <video key={v.id} src={v.videoUrl} poster={v.thumbnailUrl} controls playsInline preload="metadata" className="aspect-video w-full rounded-lg bg-black object-contain" /> : <Thumb src={v.thumbnailUrl} icon={Play} className="aspect-video w-full rounded-lg" />}
            <h3 className="st-h2 mt-4 break-words">{v.title || 'Adsız video'}</h3>
            <Facts rows={[['Durum', state(v)[0]], Boolean(v.source) && ['Kaynak', v.source], ['Kategori', getCategoryLabel(v.categoryId)], ['Görüntülenme', v.viewsCount.toLocaleString('tr-TR')], Boolean(v.duration) && ['Süre', `${Math.round(v.duration ?? 0)} sn`], Boolean(v.createdAt) && ['Eklendi', when(v.createdAt)]]} />
          </>
        ) : null}
      </Drawer>
    </div>
  )
}
