'use client'

/** VİDEO KES VE BÖL — proje listesi. Liste ve haber videosu açma VideoCutHome'dadır. */
import { Loader2, Plus, Scissors } from 'lucide-react'
import { NewProject } from '@/components/admin/social/MediaProjectStudio'
import type { MediaProject } from '@/lib/media/mediaProject'
import { StudioActions } from '../../shell/StudioActions'
import { STUDIO_CONTENT } from '../../shell/layout'
import { Button, Drawer, EmptyState, ErrorState, Pill, Skeleton, Thumb } from '../../ui'
import { clock } from './parts'

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4'
export function CutHomeV2(c: { projects: MediaProject[] | null; loadError: string | null; retry: () => void; newsBusy: boolean; creating: boolean; setCreating: (v: boolean) => void; onOpen: (id: string) => void }) {
  return (
    <div className={STUDIO_CONTENT}>
      <StudioActions><Button variant="primary" icon={Plus} onClick={() => c.setCreating(true)}>Yeni video</Button></StudioActions>
      {c.newsBusy ? (
        <div role="status" className="flex items-center justify-center gap-3 py-16"><Loader2 className="h-5 w-5 animate-spin text-[rgb(var(--color-brand))]" aria-hidden="true" /> Haberin videosu açılıyor…</div>
      ) : c.projects === null ? (
        <div className={GRID}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[214px]" />)}</div>
      ) : c.loadError ? (
        <ErrorState title="Videolar yüklenemedi" text={c.loadError} onRetry={c.retry} />
      ) : !c.projects.length ? (
        <EmptyState icon={Scissors} title="Henüz video yok" text="Uzun bir videoyu yükleyin ya da kütüphaneden seçin; kısaltın, bölün, ortasından parça çıkarın." action={<Button icon={Plus} onClick={() => c.setCreating(true)}>Yeni video</Button>} />
      ) : (
        <ul className={GRID}>
          {c.projects.map((p) => {
            const ready = p.clips.filter((x) => x.status === 'ready').length
            return (
              <li key={p.id}>
                <button type="button" onClick={() => c.onOpen(p.id)} className="st-tile flex h-full w-full flex-col text-left">
                  <Thumb src={p.posterUrl} icon={Scissors} className="h-36 w-full">
                    {p.durationMs ? <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 text-[12px] font-semibold leading-5 tabular-nums text-white">{clock(p.durationMs / 1000)}</span> : null}
                  </Thumb>
                  <span className="flex flex-1 flex-col gap-2 p-3">
                    <span className="line-clamp-2 text-[14px] font-semibold leading-5">{p.title}</span>
                    <span className="mt-auto"><Pill tone={ready && ready === p.clips.length ? 'ok' : 'neutral'}>{p.clips.length ? `${p.clips.length} parçadan ${ready} hazır` : 'Parça yok'}</Pill></span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <Drawer open={c.creating} onClose={() => c.setCreating(false)} title="Yeni video" width={520}>
        <p className="st-meta mb-4">Video en fazla 200 MB, üretilen her parça en fazla 3 dakika olabilir.</p>
        <NewProject onCreated={(p) => (c.setCreating(false), c.onOpen(p.id))} onCancel={() => c.setCreating(false)} />
      </Drawer>
    </div>
  )
}
