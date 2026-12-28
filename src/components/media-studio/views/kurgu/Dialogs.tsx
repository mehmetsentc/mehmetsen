'use client'

/** KURGU V2 — kırpma penceresi, dışa aktarma ve paylaşım çekmecesi. İşlemler KurguEditor'dedir. */
import { elapsedText } from '@/lib/edit/editSections'
import type { PointerEvent as RPointerEvent, ReactNode, RefObject } from 'react'
import { Download, Film, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { ASPECT_LABEL, type Crop, type EditAsset, type EditProject, type VideoClip } from '@/lib/edit/editProject'
import { Button, Drawer, IconButton, Note, Pill, Skeleton } from '../../ui'
import { Choice, Range } from './controls'
import type { Draft, ShareAccount, ShareRow } from './shared'
import { NewsContextLink } from '@/components/media-studio/shell/NewsContextLink'

export type CropPreset = 'free' | '9:16' | '1:1' | '16:9' | '4:5'
type Corner = 'nw' | 'ne' | 'sw' | 'se'
export function CropView(p: { asset: EditAsset; clip: VideoClip; crop: Crop; rotate: number; setRotate: (v: number) => void; box: { w: number; h: number }; imgRef: RefObject<HTMLDivElement | null>; onNat: (w: number, h: number) => void; preset: CropPreset; applyPreset: (p: CropPreset) => void; drag: (e: RPointerEvent, m: 'move' | Corner) => void; onReset: () => void; onApply: () => void; onClose: () => void }) {
  const { crop, box, asset } = p
  const a = (Math.abs(p.rotate) * Math.PI) / 180
  const bw = box.w * Math.abs(Math.cos(a)) + box.h * Math.abs(Math.sin(a))
  const bh = box.w * Math.abs(Math.sin(a)) + box.h * Math.abs(Math.cos(a))
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[rgb(9_16_28/0.6)] p-2 sm:p-6" onKeyDown={(e) => e.key === 'Escape' && p.onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Çerçeveyi kırp" className="flex max-h-full w-[720px] max-w-full flex-col overflow-hidden rounded-xl bg-[rgb(var(--color-card))] shadow-2xl">
        <div className="st-panel-head">
          <h2 className="st-h2">Çerçeveyi kırp</h2>
          <IconButton autoFocus icon={X} label="Kapat" onClick={p.onClose} className="-mr-2" />
        </div>
        <div className="st-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div className="flex items-center justify-center overflow-hidden rounded-lg bg-[rgb(var(--st-navy))] p-4" style={{ minHeight: 160 }}>
            <div className="flex shrink-0 items-center justify-center" style={{ width: bw, height: bh }}>
              <div ref={p.imgRef} className="relative shrink-0 touch-none select-none" style={{ width: box.w, height: box.h, transform: `rotate(${p.rotate}deg)` }}>
                {asset.kind === 'video' ? (
                  <video src={`${asset.url}#t=${(p.clip.inMs / 1000).toFixed(2)}`} muted playsInline preload="auto" onLoadedMetadata={(e) => p.onNat(e.currentTarget.videoWidth, e.currentTarget.videoHeight)} className="h-full w-full" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={asset.url} alt="" draggable={false} onLoad={(e) => p.onNat(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)} className="h-full w-full" />
                )}
                <div className="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} onPointerDown={(e) => p.drag(e, 'move')}>
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">{Array.from({ length: 9 }, (_, i) => <span key={i} className="border border-white/25" />)}</div>
                  {(['nw', 'ne', 'sw', 'se'] as const).map((c) => (
                    <span key={c} aria-hidden="true" onPointerDown={(e) => p.drag(e, c)} className={cn('absolute h-5 w-5 rounded-full border-2 border-white bg-[rgb(var(--color-brand))]', c.includes('n') ? '-top-2.5' : '-bottom-2.5', c.includes('w') ? '-left-2.5' : '-right-2.5', c === 'nw' || c === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize')} />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <Choice label="Kırpma oranı" cols={5} value={p.preset} onChange={p.applyPreset} options={[['free', 'Serbest'], ['9:16', '9:16'], ['1:1', '1:1'], ['4:5', '4:5'], ['16:9', '16:9']]} />
          <Range label="Döndürme" value={p.rotate} min={-180} max={180} step={1} unit="°" onChange={(v) => p.setRotate(Math.round(v))} />
        </div>
        <div className="flex justify-end gap-2 border-t border-[rgb(var(--color-border))] p-4">
          <Button variant="ghost" onClick={p.onReset}>Sıfırla</Button>
          <Button variant="primary" onClick={p.onApply}>Uygula</Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-3 border-t border-[rgb(var(--border-subtle))] pt-5 first:border-0 first:pt-0">
    <h3 className="text-[15px] font-semibold text-[rgb(var(--color-text))]">{title}</h3>
    {children}
  </section>
)
export function ExportView(p: { gate?: ReactNode; locked?: boolean; hideProblem?: boolean; project: EditProject; d: Draft; fresh: boolean; problem: string | null; busy: boolean; elapsed: number; newsBusy: boolean; onRender: () => void; onNews: (a: 'apply' | 'restore') => void; onClose: () => void; share: ReactNode }) {
  const r = p.project.render
  const ready = p.fresh && r.outputUrl
  return (
    <Drawer open onClose={p.onClose} title="Dışa aktar" width={460}>
      <div className="flex flex-col gap-5">
        {p.gate ? <Part title="Yayın kontrolü">{p.gate}</Part> : null}
        <Part title="Video dosyası">
          <div className="flex flex-wrap gap-2">
            <Pill>{ASPECT_LABEL[p.d.aspect]}</Pill>
            <Pill>MP4 · 1080p · 30 fps</Pill>
            {p.d.closing ? <Pill>Kapanışlı</Pill> : null}
          </div>
          {p.problem && !p.hideProblem ? <Note tone="warn">{p.problem}</Note> : null}
          {ready ? (
            <>
              <video src={r.outputUrl!} controls playsInline className="max-h-[320px] w-full rounded-lg bg-black" />
              <a href={r.outputUrl!} download target="_blank" rel="noreferrer" className="st-btn st-btn-primary"><Download aria-hidden="true" /> İndir{r.seconds ? ` (${Math.round(r.seconds)} sn)` : ''}</a>
            </>
          ) : (
            <>
              {r.status === 'ready' ? <p className="st-meta">Son üretimden sonra değişiklik yaptınız.</p> : null}
              <Button variant="primary" icon={Film} busy={p.busy} disabled={!!p.problem || p.locked} onClick={p.onRender}>{p.busy ? `Üretiliyor, ${elapsedText(p.elapsed)}` : r.status === 'ready' ? 'Yeniden üret' : 'Videoyu üret'}</Button>
            </>
          )}
          {r.status === 'failed' && !p.busy ? <Note tone="err">Son deneme başarısız: {r.error}</Note> : null}
        </Part>
        {p.project.newsVideo && p.project.linkedNewsId ? (
          <Part title="Haberdeki video">
            <p className="st-text">{p.project.newsApplied ? 'Haber sayfası bu projenin videosunu gösteriyor; orijinali saklı.' : 'Haber şu an kendi orijinal videosunu gösteriyor.'}</p>
            <NewsContextLink newsId={p.project.linkedNewsId} />
            <div className="flex flex-wrap gap-2">
              <Button busy={p.newsBusy} disabled={!p.fresh} onClick={() => p.onNews('apply')}>Habere uygula</Button>
              <Button variant="ghost" disabled={!p.project.newsApplied || p.newsBusy} onClick={() => p.onNews('restore')}>Orijinale dön</Button>
            </div>
          </Part>
        ) : null}
        <Part title="Paylaş">{p.fresh ? p.share : <p className="st-meta">Paylaşmak için önce videoyu üretin.</p>}</Part>
      </div>
    </Drawer>
  )
}

export function ShareView(p: { format: 'reel' | 'video_story'; setFormat: (f: 'reel' | 'video_story') => void; accounts: ShareAccount[] | null; label: (a: ShareAccount) => string; sel: string[]; toggle: (id: string, on: boolean) => void; busy: boolean; confirm: boolean; setConfirm: (v: boolean) => void; onSend: () => void; rows: ShareRow[] }) {
  const tone = { ok: 'ok', failed: 'err', uncertain: 'warn', sending: 'neutral' } as const
  return (
    <div className="flex flex-col gap-3">
      <Choice label="Paylaşım biçimi" cols={2} value={p.format} onChange={p.setFormat} options={[['reel', 'Reels / video'], ['video_story', 'Hikâye']]} />
      {p.accounts === null ? <Skeleton className="h-24" /> : !p.accounts.length ? <p className="st-meta">Bu biçim için bağlı hesap yok.</p> : (
        <ul className="st-scroll flex max-h-72 flex-col overflow-y-auto">
          {p.accounts.map((a) => (
            <li key={a.accountId}>
              <label className={cn('flex min-h-10 items-start gap-3 rounded-lg px-2 py-2 text-[14px] text-[rgb(var(--color-text))]', a.selectable ? 'cursor-pointer hover:bg-[rgb(var(--color-surface))]' : 'opacity-60')}>
                <input type="checkbox" className="st-check mt-0.5" disabled={!a.selectable || p.busy} checked={p.sel.includes(a.accountId)} onChange={(e) => p.toggle(a.accountId, e.target.checked)} />
                <span className="min-w-0">{p.label(a)}{a.reason ? <span className="st-meta block">{a.reason}</span> : null}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {p.confirm ? (
        <Note tone="warn">
          {p.sel.length} hesapta yayımlanacak. Emin misiniz?
          <span className="mt-2 flex gap-2">
            <Button size="sm" variant="primary" onClick={p.onSend}>Evet, paylaş</Button>
            <Button size="sm" onClick={() => p.setConfirm(false)}>Vazgeç</Button>
          </span>
        </Note>
      ) : (
        <Button busy={p.busy} disabled={!p.sel.length} onClick={() => p.setConfirm(true)}>Seçili hesaplarda paylaş</Button>
      )}
      {p.rows.map((r) => (
        <p key={r.accountId} className="flex flex-wrap items-center gap-2 text-[13px] text-[rgb(var(--color-body))]"><span className="min-w-0 flex-1 truncate">{r.label}</span><Pill tone={tone[r.state]} className="h-auto whitespace-normal py-0.5">{r.text}</Pill></p>
      ))}
    </div>
  )
}
