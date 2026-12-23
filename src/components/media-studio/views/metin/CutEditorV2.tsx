'use client'

/** VİDEO KES VE BÖL — tam ekran editör: oynatıcı · parça ayarları · zaman çizelgesi. İşlemler VideoCutEditor'dadır. */
import type { MouseEvent, RefObject } from 'react'
import { Copy, Download, Film, Loader2, Pause, Play, Plus, Save, Scissors, SkipBack, SkipForward, Trash2, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SharePanel } from '@/components/admin/social/MediaProjectStudio'
import { CLIP_FRAMES, clipSeconds, type ClipFrame, type ClipOptions, type MediaClip, type MediaProject } from '@/lib/media/mediaProject'
import { Button, EmptyState, Field, IconButton, Note, OverflowMenu, Pill, Segmented, Toggle, type Tone } from '../../ui'
import { Workbench } from '../../ui/Workbench'
import { AskDialog, EditorFrame, EditorTitle, Fold, StagePanel, type Ask } from './parts'
import { newsEditHref } from '@/components/media-studio/shell/NewsContextLink'

const FRAME: Record<ClipFrame, string> = { vertical: 'Dikey 9:16', square: 'Kare 1:1', portrait45: 'Gönderi 4:5', landscape: 'Yatay 16:9', original: 'Orijinal oran' }
const STATUS: Record<MediaClip['status'], [string, Tone]> = { draft: ['Taslak', 'neutral'], ready: ['Hazır', 'ok'], failed: ['Hata', 'err'] }

export interface CutEditorCtl {
  d: MediaProject | null
  loadError: string | null
  saved: MediaProject | null
  dirty: boolean
  busy: string | null
  clip: MediaClip | null
  sel: string | null
  select: (c: MediaClip) => void
  problem: string | null
  estimateMb: number
  setTitle: (v: string) => void
  patchClip: (fn: (c: MediaClip) => MediaClip) => void
  setOpt: (p: Partial<ClipOptions>) => void
  nowMs: number
  durationMs: number | null
  playing: boolean
  vRef: RefObject<HTMLVideoElement | null>
  onTime: (s: number) => void
  onMeta: (s: number) => void
  onPlaying: (v: boolean) => void
  seek: (ms: number) => void
  togglePlay: () => void
  showOut: boolean
  setShowOut: (v: boolean) => void
  right: 'part' | 'share'
  setRight: (v: 'part' | 'share') => void
  markIn: number | null
  cancelMark: () => void
  addPart: () => void
  setStart: () => void
  setEnd: () => void
  split: () => void
  markCut: () => void
  removeCut: (i: number) => void
  duplicate: () => void
  removePart: () => void
  save: () => void
  render: (ids: string[]) => void
  exit: () => void
  onExit: () => void
  applyNews: () => void
  restoreNews: () => void
  barRef: RefObject<HTMLDivElement | null>
  onBar: (e: MouseEvent<HTMLDivElement>) => void
  ticks: number[]
  pct: (ms: number) => string
  t: (ms: number) => string
  ask: Ask | null
  setAsk: (a: Ask | null) => void
}

export function CutEditorV2(c: CutEditorCtl) {
  const { d, clip, busy, dirty, t } = c
  if (!d)
    return (
      <EditorFrame label="Video kes ve böl" header={<EditorTitle value="" onChange={() => undefined} label="Video kes ve böl" onBack={c.onExit} backLabel="Geri" status={null} />}>
        <div className="st-panel flex h-full items-center justify-center">
          {c.loadError ? <EmptyState icon={Film} title="Video açılamadı" text={c.loadError} /> : <p role="status" className="flex items-center gap-3"><Loader2 className="h-5 w-5 animate-spin text-[rgb(var(--color-brand))]" aria-hidden="true" /> Video açılıyor…</p>}
        </div>
      </EditorFrame>
    )
  const rendering = busy?.startsWith('render') ?? false
  const ready = clip?.status === 'ready' && !dirty
  const pending = d.clips.filter((x) => x.status !== 'ready')
  const out = c.showOut && clip?.outputUrl
  const header = (
    <>
      <EditorTitle value={d.title} onChange={c.setTitle} label="Proje adı" onBack={c.exit} backLabel="Video kes ve böl listesine dön" status={dirty ? <Pill tone="warn">Kaydedilmedi</Pill> : <Pill tone="ok">Kaydedildi</Pill>} />
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
        {dirty ? <Button icon={Save} busy={busy === 'save'} disabled={Boolean(busy)} onClick={c.save}>Kaydet</Button> : null}
        {ready ? (
          <Button variant="primary" onClick={() => c.setRight('share')}>Paylaş</Button>
        ) : (
          <Button variant="primary" icon={Film} busy={rendering} disabled={!clip || Boolean(busy) || Boolean(c.problem)} title={c.problem ?? undefined} onClick={() => clip && c.render([clip.id])}>Bu parçayı üret</Button>
        )}
        <OverflowMenu
          items={[
            pending.length && !busy ? { label: `Hazır olmayan ${pending.length} parçayı üret`, icon: Film, onSelect: () => c.render(pending.map((x) => x.id)) } : null,
            clip?.outputUrl && !dirty ? { label: 'MP4 indir', icon: Download, onSelect: () => void window.open(clip.outputUrl!, '_blank', 'noopener') } : null,
            clip ? { label: 'Parçayı kopyala', icon: Copy, onSelect: c.duplicate } : null,
            clip ? { label: 'Parçayı sil', icon: Trash2, onSelect: c.removePart } : null,
          ]}
        />
      </div>
    </>
  )
  const notices = (
    <>
      {rendering ? (
        <div role="status" className="flex min-h-11 shrink-0 items-center gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 text-[13px]">
          <Loader2 className="h-4 w-4 animate-spin text-[rgb(var(--color-brand))]" aria-hidden="true" /> {d.clips.find((x) => `render:${x.id}` === busy)?.name} üretiliyor. Uzun parçalar birkaç dakika sürebilir.
        </div>
      ) : null}
      {d.sourceKind === 'news' && d.linkedNewsId ? (
        <div className="mx-3 mt-3 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-[rgb(var(--st-info-soft))] px-4 py-2 text-[13px]">
          <p className="min-w-0 flex-1 basis-[260px]">
            <a href={newsEditHref(d.linkedNewsId)} target="_blank" rel="noreferrer" className="font-semibold underline">Haberin</a> kendi videosu.{' '}
            {d.newsApplied ? <>Haberde şu an <b>{d.clips.find((x) => x.id === d.newsApplied?.clipId)?.name ?? 'düzenlenmiş parça'}</b> gösteriliyor.</> : 'Haberde şu an orijinal video gösteriliyor.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {d.newsApplied ? <Button size="sm" icon={Undo2} disabled={Boolean(busy)} onClick={c.restoreNews}>Orijinale dön</Button> : null}
            <Button size="sm" busy={busy === 'news'} disabled={!ready || Boolean(busy)} title={ready ? undefined : 'Önce bu parçayı üretin'} onClick={c.applyNews}>Seçili parçayı habere uygula</Button>
          </div>
        </div>
      ) : null}
    </>
  )
  const player = (
    <StagePanel
      head={
        <>
          {clip?.outputUrl ? <Segmented label="Gösterilen video" value={c.showOut ? 'out' : 'src'} onChange={(v) => c.setShowOut(v === 'out')} options={[{ id: 'src', label: 'Kaynak' }, { id: 'out', label: 'Üretilen' }]} /> : <h2 className="st-h3">Kaynak video</h2>}
          {out ? null : (
            <div className="ml-auto flex items-center">
              <span className="mr-2 text-[13px] tabular-nums text-[rgb(var(--color-muted))]">{t(c.nowMs)} / {c.durationMs ? t(c.durationMs) : '—'}</span>
              <IconButton icon={SkipBack} label="1 saniye geri" onClick={() => c.seek(c.nowMs - 1000)} />
              <button type="button" aria-label="0,1 saniye geri" onClick={() => c.seek(c.nowMs - 100)} className="st-icon-btn text-[13px] font-semibold">−0,1</button>
              <IconButton icon={c.playing ? Pause : Play} label={c.playing ? 'Durdur' : 'Oynat'} onClick={c.togglePlay} />
              <button type="button" aria-label="0,1 saniye ileri" onClick={() => c.seek(c.nowMs + 100)} className="st-icon-btn text-[13px] font-semibold">+0,1</button>
              <IconButton icon={SkipForward} label="1 saniye ileri" onClick={() => c.seek(c.nowMs + 1000)} />
            </div>
          )}
        </>
      }
    >
      <div className="relative h-full overflow-hidden rounded-lg bg-black" data-preview-frame="">
        {out ? (
          <video key={clip!.outputUrl!} src={clip!.outputUrl!} controls playsInline className="absolute inset-0 h-full w-full object-contain" />
        ) : d.sourceUrl ? (
          <video ref={c.vRef} src={d.sourceUrl} preload="metadata" playsInline onClick={c.togglePlay} onTimeUpdate={(e) => c.onTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => c.onMeta(e.currentTarget.duration)} onPlay={() => c.onPlaying(true)} onPause={() => c.onPlaying(false)} className="absolute inset-0 h-full w-full object-contain" />
        ) : (
          <p className="absolute inset-0 flex items-center justify-center text-[14px] text-white/80">Kaynak video önizlenemiyor.</p>
        )}
      </div>
    </StagePanel>
  )
  return (
    <EditorFrame label="Video kes ve böl" header={header} notices={notices} timeline={<CutTimeline {...c} d={d} />}>
      <Workbench
        id="kes-bol"
        center={{ title: 'Video', content: player }}
        right={{
          title: c.right === 'share' && clip ? 'Paylaş' : clip?.name ?? 'Parça',
          size: [380, 320, 520],
          actions: c.right === 'share' && clip ? <Button size="sm" onClick={() => c.setRight('part')}>Parça ayarları</Button> : undefined,
          content: !clip ? (
            <EmptyState compact icon={Scissors} title="Parça seçilmedi" text="Çizelgeden bir parça seçin ya da yeni parça ekleyin." />
          ) : c.right === 'share' && c.saved ? (
            <div className="p-4"><SharePanel project={c.saved} clip={c.saved.clips.find((x) => x.id === clip.id) ?? clip} /></div>
          ) : (
            <PartSettings {...c} d={d} clip={clip} />
          ),
        }}
      />
      <AskDialog ask={c.ask} onClose={() => c.setAsk(null)} />
    </EditorFrame>
  )
}

function PartSettings({ d, clip, t, ...c }: Omit<CutEditorCtl, 'd' | 'clip'> & { d: MediaProject; clip: MediaClip }) {
  const o = clip.options
  const crop = o.fit === 'crop'
  const at = (label: string, ms: number) => (
    <div className="flex items-center justify-between gap-3"><dt>{label}</dt><dd><button type="button" onClick={() => c.seek(ms)} title="Bu ana git" className="min-h-8 font-semibold tabular-nums hover:underline">{t(ms)}</button></dd></div>
  )
  return (
    <div className="space-y-4 px-4 pt-4">
      {clip.status === 'failed' && clip.error ? <Note tone="err">Son üretim tamamlanamadı: {clip.error}</Note> : null}
      {c.problem ? <Note tone="warn">{c.problem}</Note> : null}
      <Field label="Parça adı"><input value={clip.name} maxLength={80} onChange={(e) => c.patchClip((x) => ({ ...x, name: e.target.value }))} className="st-input" /></Field>
      <dl className="text-[14px]">
        {at('Başlangıç', clip.startMs)}
        {at('Bitiş', clip.endMs)}
        {(clip.cuts ?? []).map((x, i) => (
          <div key={i} className="flex items-center justify-between gap-3"><dt>Çıkarılan {t(x.startMs)} – {t(x.endMs)}</dt><dd><IconButton icon={Undo2} label="Çıkarmayı geri al" onClick={() => c.removeCut(i)} /></dd></div>
        ))}
        <div className="flex min-h-8 items-center justify-between gap-3"><dt>Süre</dt><dd className="font-semibold tabular-nums">{t(clipSeconds(clip) * 1000)}{o.outro !== false ? <span className="font-normal text-[rgb(var(--color-muted))]"> + 2,6 sn kapanış</span> : null}</dd></div>
      </dl>
      <Field label="Biçim">
        <select value={o.frame} onChange={(e) => c.setOpt({ frame: e.target.value as ClipFrame, ...(e.target.value === 'original' ? { fit: undefined, showTitle: false, showLogo: false, showSource: false } : {}) })} className="st-input">
          {CLIP_FRAMES.map((f) => <option key={f} value={f}>{FRAME[f]}</option>)}
        </select>
      </Field>
      {o.frame !== 'original' ? (
        <div>
          <span className="st-label">Sığdırma</span>
          <Segmented label="Sığdırma" value={crop ? 'crop' : 'blur'} onChange={(v) => c.setOpt(v === 'crop' ? { fit: 'crop', showTitle: false, showLogo: false, showSource: false } : { fit: undefined, cropX: undefined, cropY: undefined })} options={[{ id: 'blur', label: 'Bulanık kenar' }, { id: 'crop', label: 'Kırp ve doldur' }]} className="flex w-full [&>button]:flex-1 [&>button]:justify-center" />
        </div>
      ) : null}
      {crop && o.frame !== 'original' ? (
        <div className="grid grid-cols-2 gap-4">
          <Field label={`Yatay kadraj: ${Math.round((o.cropX ?? 0.5) * 100)}`}><input type="range" min={0} max={1} step={0.05} value={o.cropX ?? 0.5} onChange={(e) => c.setOpt({ cropX: Number(e.target.value) })} className="st-range" /></Field>
          <Field label={`Dikey kadraj: ${Math.round((o.cropY ?? 0.5) * 100)}`}><input type="range" min={0} max={1} step={0.05} value={o.cropY ?? 0.5} onChange={(e) => c.setOpt({ cropY: Number(e.target.value) })} className="st-range" /></Field>
        </div>
      ) : null}
      {o.frame === 'vertical' && !crop ? (
        <div>
          <Toggle label="Başlık bandı" checked={o.showTitle} onChange={(v) => c.setOpt({ showTitle: v })} />
          {o.showTitle ? <input value={clip.title} maxLength={140} aria-label="Videonun üstündeki başlık" placeholder="Videonun üstündeki başlık" onChange={(e) => c.patchClip((x) => ({ ...x, title: e.target.value }))} className="st-input my-1" /> : null}
          <Toggle label="NaHaber logosu" checked={o.showLogo} onChange={(v) => c.setOpt({ showLogo: v })} />
          <Toggle label="Kaynak etiketi" checked={o.showSource} onChange={(v) => c.setOpt({ showSource: v })} />
        </div>
      ) : null}
      <Fold title="Ses, kalite ve dosya boyutu" hint={`~${c.estimateMb.toFixed(0)} MB`}>
        <Toggle label="Sesi kapat" checked={o.mute} onChange={(v) => c.setOpt({ mute: v })} />
        {d.sourceKind === 'news' ? <div><Toggle label="nahaber.com kapanış kartı" checked={o.outro !== false} onChange={(v) => c.setOpt({ outro: v ? undefined : false })} /><p className="st-meta">Haber sayfası için kapatın, sosyal medya için açın.</p></div> : null}
        <div><span className="st-label">Kalite</span><Segmented label="Kalite" value={o.quality === '720' ? '720' : 'auto'} onChange={(v) => c.setOpt({ quality: v === '720' ? '720' : undefined })} options={[{ id: 'auto', label: '1080p' }, { id: '720', label: '720p' }]} /></div>
        <Field label="Dosya boyutu sınırı">
          <select value={o.maxMb ?? ''} onChange={(e) => c.setOpt({ maxMb: e.target.value ? Number(e.target.value) : null })} className="st-input">
            <option value="">Sınır yok</option>
            {[10, 25, 50, 100, 200].map((m) => <option key={m} value={m}>En fazla {m} MB</option>)}
          </select>
        </Field>
      </Fold>
    </div>
  )
}

function CutTimeline({ d, t, ...c }: Omit<CutEditorCtl, 'd'> & { d: MediaProject }) {
  const has = Boolean(c.clip)
  const rows = Math.max(1, d.clips.length)
  return (
    <>
      <div className="st-scroll flex min-h-11 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[rgb(var(--border-subtle))] px-3 [&>*]:shrink-0">
        <Button size="sm" icon={Plus} onClick={c.addPart}>Parça</Button>
        <Button size="sm" icon={Scissors} disabled={!has} onClick={c.split} title="Seçili parçayı oynatma çizgisinden ikiye böl">Böl</Button>
        <Button size="sm" disabled={!has} onClick={c.setStart} title="Seçili parçanın başını oynatma çizgisine al">Başlangıcı buraya al</Button>
        <Button size="sm" disabled={!has} onClick={c.setEnd} title="Seçili parçanın sonunu oynatma çizgisine al">Bitişi buraya al</Button>
        <Button size="sm" disabled={!has} aria-pressed={c.markIn !== null} onClick={c.markCut} title="Aralığın başında bir kez, sonunda bir kez daha basın">{c.markIn === null ? 'Ortadan çıkar' : `Buraya kadar çıkar (baş ${t(c.markIn)})`}</Button>
        {c.markIn !== null ? <Button size="sm" variant="ghost" onClick={c.cancelMark}>Vazgeç</Button> : null}
      </div>
      <div className="st-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-3">
        <div className="relative h-6 text-[12px] leading-6 tabular-nums text-[rgb(var(--color-muted))]">
          {c.ticks.map((ms, i) => <span key={ms} className={cn('absolute', i ? '-translate-x-1/2' : '', i % 2 && 'max-sm:hidden')} style={{ left: c.pct(ms) }}>{t(ms).replace(/\.\d$/, '')}</span>)}
        </div>
        <div
          ref={c.barRef}
          onClick={c.onBar}
          tabIndex={0}
          onKeyDown={(e) => {
            const k = e.key === 'ArrowRight' ? 1000 : e.key === 'ArrowLeft' ? -1000 : 0
            if (k && e.target === e.currentTarget) (e.preventDefault(), c.seek(c.nowMs + k))
          }}
          role="slider"
          aria-label="Oynatma çizgisi"
          aria-valuemin={0}
          aria-valuemax={c.durationMs ?? 1}
          aria-valuenow={c.nowMs}
          aria-valuetext={t(c.nowMs)}
          className="relative cursor-pointer rounded-lg bg-[rgb(var(--color-surface))]"
          style={{ height: rows * 36 + 8, minHeight: 80 }}
        >
          {d.clips.map((x, i) => {
            const on = x.id === c.sel
            const len = x.endMs - x.startMs
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={on}
                title={`${x.name}, ${t(x.startMs)} – ${t(x.endMs)}`}
                onClick={(e) => (e.stopPropagation(), c.select(x))}
                className={cn('absolute h-8 overflow-hidden rounded-md border text-left text-[12px] font-semibold', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))] text-[rgb(var(--st-brand-ink))]' : 'border-[rgb(var(--border-strong))] bg-[rgb(var(--color-card))]')}
                style={{ left: c.pct(x.startMs), width: `calc(${c.pct(x.endMs)} - ${c.pct(x.startMs)})`, top: 4 + i * 36 }}
              >
                {(x.cuts ?? []).map((k, n) => (
                  <span key={n} aria-hidden="true" className="absolute inset-y-0 bg-[repeating-linear-gradient(45deg,rgb(var(--border-strong))_0,rgb(var(--border-strong))_3px,transparent_3px,transparent_7px)]" style={{ left: `${((k.startMs - x.startMs) / len) * 100}%`, width: `${((k.endMs - k.startMs) / len) * 100}%` }} />
                ))}
                <span className="relative block truncate px-2 leading-[30px]">{x.name} · {t(clipSeconds(x) * 1000)} · {STATUS[x.status][0]}</span>
              </button>
            )
          })}
          {c.markIn !== null ? <span aria-hidden="true" className="absolute inset-y-0 z-10 w-0.5 bg-[rgb(var(--st-warn))]" style={{ left: c.pct(c.markIn) }} /> : null}
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-[rgb(var(--color-text))]" style={{ left: c.pct(c.nowMs) }} />
        </div>
      </div>
    </>
  )
}
