'use client'

/**
 * Medya projesi — V2 görünümü: projeler · önizleme ve aralık · bölüm ayarları.
 * Kayıt, üretim ve silme MediaProjectStudio'dadır (`c`). Tek ana düğme alt çubuktadır; paylaşım ayrı onay adımıdır.
 */
import { useEffect, useState, type RefObject } from 'react'
import { ArrowLeft, Clapperboard, Copy, Download, Film, FolderOpen, Play, Plus, Save, Scissors, Send, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { NewProject, SharePanel } from '@/components/admin/social/MediaProjectStudio'
import { CLIP_MIN_MS, MAX_CLIPS, PLATFORM_LIMITS, PLATFORM_NAME, PRESET_SECONDS, RIGHTS_TEXT, clipSeconds, type ClipFrame, type ClipOptions, type MediaClip, type MediaProject, type MediaSharePlatform, type RightsKind } from '@/lib/media/mediaProject'
import { Button, Drawer, EmptyState, ErrorState, Field, IconButton, Note, OverflowMenu, Pill, PreviewStage, Segmented, Skeleton, Thumb, Toggle } from '../../ui'
import { Workbench, type Pane } from '../../ui/Workbench'
import { AskDialog, type Ask } from '../metin/parts'
import { JobProgress, useRunningJob } from './JobProgress'
import { RightsV2 } from './MediaPartsV2'
import { Group } from './parts'

export interface MediaProjectCtl {
  projects: MediaProject[] | null
  error: string | null
  reload: () => void
  project: MediaProject | null
  draft: MediaProject | null
  setDraft: (p: MediaProject) => void
  open: (p: MediaProject) => void
  creating: boolean
  setCreating: (v: boolean) => void
  clip: MediaClip | null
  setClipId: (id: string | null) => void
  setClip: (patch: Partial<MediaClip>) => void
  setOpt: (patch: Partial<ClipOptions>) => void
  setRange: (startMs: number, endMs: number) => void
  addClip: () => void
  copyClip: (c: MediaClip) => void
  deleteClip: (id: string) => void
  durMs: number | null
  now: number
  setNow: (ms: number) => void
  setMediaDur: (ms: number) => void
  videoRef: RefObject<HTMLVideoElement | null>
  dirty: boolean
  ready: boolean
  busy: string | null
  save: () => void
  render: () => void
  remove: () => void
}
const time = (ms: number) => {
  const s = Math.max(0, ms) / 1000
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`
}
const secs = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} sn`
const RATIO: Record<Exclude<ClipFrame, 'original'>, number> = { vertical: 9 / 16, square: 1, portrait45: 4 / 5, landscape: 16 / 9 }
const LOOKS = [{ id: 'vertical', label: 'Dikey 9:16' }, { id: 'original', label: 'Orijinal' }] as const
const isReady = (c: MediaProjectCtl, id: string) => c.project?.clips.find((x) => x.id === id)?.status === 'ready' && !c.dirty

/* ── Sol: projeler ── */
function Projects({ c, onPick }: { c: MediaProjectCtl; onPick: (p: MediaProject) => void }) {
  if (c.projects === null) return <div aria-busy="true" className="space-y-3 p-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
  if (c.error && !c.projects.length) return <ErrorState compact title="Projeler açılamadı" text={c.error} onRetry={c.reload} />
  if (!c.projects.length) return <EmptyState compact icon={FolderOpen} title="Henüz proje yok" />
  return (
    <ul aria-label="Medya projeleri" className="space-y-1 p-2">
      {c.projects.map((p) => {
        const on = c.project?.id === p.id
        const done = p.clips.filter((x) => x.status === 'ready').length
        return (
          <li key={p.id}>
            <button type="button" aria-pressed={on} disabled={!!c.busy} onClick={() => onPick(p)} className={cn('flex w-full items-center gap-3 rounded-lg border p-2 text-left', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-transparent hover:bg-[rgb(var(--color-surface))]')}>
              <Thumb src={p.posterUrl} icon={Film} className="h-14 w-[68px] shrink-0 rounded-md" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[14px] font-semibold leading-[19px]">{p.title}</span>
                <span className="mt-0.5 block truncate text-[12px] text-[rgb(var(--text-secondary))]">{p.clips.length} bölüm · {done} hazır</span>
                {p.rights.kind === 'found_online' ? <span className="block text-[12px] text-[rgb(var(--st-warn))]">Paylaşım izni yok</span> : null}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/* ── Orta: önizleme ve aralık ── */
function Frame({ c, clip, d }: { c: MediaProjectCtl; clip: MediaClip; d: MediaProject }) {
  const o = clip.options
  const [own, setOwn] = useState(16 / 9)
  const framed = o.frame !== 'original'
  const crop = framed && o.fit === 'crop'
  const source = d.rights.kind !== 'owned' ? d.rights.sourceName : null
  const tick = () => {
    const v = c.videoRef.current
    if (!v) return
    const ms = v.currentTime * 1000
    c.setNow(ms)
    if (ms >= clip.endMs || ms < clip.startMs - 500) v.currentTime = clip.startMs / 1000
  }
  return (
    <PreviewStage ratio={o.frame === 'original' ? own : RATIO[o.frame]}>
      <div className="absolute inset-0 [container-type:inline-size]">
        {framed && !crop && d.posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.posterUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-xl" />
        ) : null}
        {d.sourceUrl ? (
          <video
            key={d.id}
            ref={c.videoRef}
            src={d.sourceUrl}
            poster={d.posterUrl ?? undefined}
            controls
            playsInline
            muted={o.mute}
            aria-label="Kaynak video"
            onTimeUpdate={tick}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget
              if (Number.isFinite(v.duration)) c.setMediaDur(Math.round(v.duration * 1000))
              if (v.videoWidth && v.videoHeight) setOwn(v.videoWidth / v.videoHeight)
            }}
            className={cn('absolute inset-0 h-full w-full', crop ? 'object-cover' : 'object-contain')}
            style={crop ? { objectPosition: `${(o.cropX ?? 0.5) * 100}% ${(o.cropY ?? 0.5) * 100}%` } : undefined}
          />
        ) : (
          <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-[14px] text-white">Videonun önizleme adresi yok; bölüm yine de üretilebilir.</p>
        )}
        {framed && o.showLogo ? <span className="pointer-events-none absolute left-[4.5%] top-[5%] rounded bg-[#dc2626] px-[2.4cqw] py-[0.8cqw] text-[4cqw] font-black leading-none text-white">NaHaber</span> : null}
        {framed && o.showSource && source ? <span className="pointer-events-none absolute right-[4.5%] top-[5%] max-w-[60%] truncate rounded bg-[#071530]/75 px-[2.4cqw] py-[0.8cqw] text-[3.8cqw] leading-tight text-white">Kaynak: {source}</span> : null}
        {framed && o.showTitle && clip.title ? <p className="pointer-events-none absolute inset-x-[4.5%] bottom-[22%] rounded-[1.5cqw] border-l-[1.4cqw] border-[#dc2626] bg-[#071530]/85 px-[3cqw] py-[2.4cqw] text-[4.8cqw] font-black leading-tight text-white">{clip.title}</p> : null}
      </div>
    </PreviewStage>
  )
}

/** Tek çubukta iki tutamak: seçili aralık renkli, oynatıcının yeri ince çizgi. Klavyeyle de çalışır. */
const THUMB = 18
const HANDLE = cn(
  'pointer-events-none absolute inset-0 h-full w-full cursor-ew-resize appearance-none bg-transparent focus-visible:outline-none',
  '[&::-webkit-slider-runnable-track]:h-full [&::-webkit-slider-runnable-track]:bg-transparent [&::-moz-range-track]:bg-transparent',
  '[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-full [&::-webkit-slider-thumb]:w-[18px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-md [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[rgb(var(--color-card))] [&::-webkit-slider-thumb]:bg-[rgb(var(--color-brand))]',
  '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-[36px] [&::-moz-range-thumb]:w-[14px] [&::-moz-range-thumb]:rounded-md [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[rgb(var(--color-card))] [&::-moz-range-thumb]:bg-[rgb(var(--color-brand))]',
  'focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-[rgb(var(--color-text))]',
)
function Trim({ c, clip }: { c: MediaProjectCtl; clip: MediaClip }) {
  const dur = c.durMs
  const seek = (ms: number) => {
    const v = c.videoRef.current
    if (v) v.currentTime = ms / 1000
  }
  const at = (ms: number) => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${Math.min(1, Math.max(0, ms / (dur || 1)))})`
  const playing = () => {
    const v = c.videoRef.current
    if (v) (v.currentTime = clip.startMs / 1000), void v.play().catch(() => undefined)
  }
  return (
    <div className="shrink-0 space-y-3 border-t border-[rgb(var(--border-subtle))] p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-[14px] font-semibold tabular-nums">{time(clip.startMs)} – {time(clip.endMs)} <span className="font-normal text-[rgb(var(--text-secondary))]">({secs(clipSeconds(clip))})</span></p>
        <span className="flex items-center gap-3">
          <span className="st-meta hidden tabular-nums 2xl:inline">Oynatıcı {time(c.now)}{dur ? ` / ${time(dur)}` : ''}</span>
          <select aria-label="Hazır süre" value="" onChange={(e) => e.target.value && c.setRange(clip.startMs, clip.startMs + Number(e.target.value) * 1000)} className="st-input h-8 w-[124px] py-0 text-[13px]">
            <option value="">Hazır süre</option>
            {PRESET_SECONDS.map((s) => <option key={s} value={s}>{s} sn</option>)}
          </select>
        </span>
      </div>
      {dur ? (
        <div className="relative h-10 rounded-lg bg-[rgb(var(--color-surface))]">
          <span aria-hidden="true" className="absolute inset-y-0 border-y-2 border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]" style={{ left: at(clip.startMs), right: `calc(100% - ${at(clip.endMs)})` }} />
          <span aria-hidden="true" className="absolute inset-y-1 w-0.5 -translate-x-1/2 bg-[rgb(var(--color-text))]" style={{ left: at(c.now) }} />
          <input type="range" min={0} max={dur} step={100} value={clip.startMs} aria-label="Başlangıç" aria-valuetext={time(clip.startMs)} onChange={(e) => (c.setRange(Number(e.target.value), clip.endMs), seek(Number(e.target.value)))} className={HANDLE} />
          <input type="range" min={0} max={dur} step={100} value={clip.endMs} aria-label="Bitiş" aria-valuetext={time(clip.endMs)} onChange={(e) => c.setRange(clip.startMs, Number(e.target.value))} className={HANDLE} />
        </div>
      ) : <p className="st-meta">Videonun süresi okununca aralık çubuğu görünür.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" icon={Play} disabled={!c.draft?.sourceUrl} onClick={playing}>Bölümü oynat</Button>
        <Button size="sm" onClick={() => c.setRange(c.now, Math.max(c.now + CLIP_MIN_MS, clip.endMs))}>Buradan başlat</Button>
        <Button size="sm" onClick={() => c.setRange(clip.startMs, c.now)}>Burada bitir</Button>
      </div>
    </div>
  )
}

/* ── Sağ: bölüm ayarları ── */
function Limits({ clip, rights }: { clip: MediaClip; rights: RightsKind }) {
  const s = clipSeconds(clip)
  const cell = (ok: boolean, max: string) => <Pill tone={ok ? 'ok' : 'warn'}>{ok ? 'Uygun' : `En çok ${max}`}</Pill>
  const max = (n: number) => (n >= 120 ? `${n / 60} dk` : `${n} sn`)
  return (
    <table className="w-full text-[13px]">
      <thead className="text-left text-[rgb(var(--color-muted))]"><tr><th className="pb-1.5 font-semibold">Platform</th><th className="pb-1.5 font-semibold">Reels / video</th><th className="pb-1.5 font-semibold">Hikâye</th></tr></thead>
      <tbody>
        {(Object.keys(PLATFORM_LIMITS) as MediaSharePlatform[]).map((p) => {
          const lim = PLATFORM_LIMITS[p]
          const cap = p === 'youtube' && rights !== 'owned' ? 60 : lim.reelMaxSec
          return (
            <tr key={p} className="border-t border-[rgb(var(--border-subtle))] [&>td]:py-2">
              <td className="font-semibold">{PLATFORM_NAME[p]}</td>
              <td>{cell(s <= cap, max(cap))}</td>
              <td>{lim.storyMaxSec === null ? <span className="text-[rgb(var(--color-muted))]">Desteklenmez</span> : cell(s <= lim.storyMaxSec, max(lim.storyMaxSec))}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Settings({ c, d, ask }: { c: MediaProjectCtl; d: MediaProject; ask: (a: Ask) => void }) {
  const { clip } = c
  const o = clip?.options
  const full = d.clips.length >= MAX_CLIPS
  const drop = (x: MediaClip) =>
    isReady(c, x.id)
      ? ask({ title: 'Bölüm silinsin mi?', text: `«${x.name}» için üretilmiş bir video var. Kaydettiğinizde bölüm projeden çıkar.`, confirm: 'Bölümü sil', danger: true, run: () => c.deleteClip(x.id) })
      : c.deleteClip(x.id)
  return (
    <div>
      <Group title={`Bölümler (${d.clips.length}/${MAX_CLIPS})`} action={<Button size="sm" variant="ghost" icon={Plus} disabled={full} onClick={c.addClip}>Bölüm ekle</Button>}>
        <ul className="-mx-2 space-y-1">
          {d.clips.map((x) => {
            const on = x.id === clip?.id
            return (
              <li key={x.id} className={cn('flex items-center gap-1 rounded-lg border pr-1', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-transparent hover:bg-[rgb(var(--color-surface))]')}>
                <button type="button" aria-pressed={on} onClick={() => c.setClipId(x.id)} className="min-w-0 flex-1 px-2 py-2 text-left">
                  <span className="flex items-center gap-2"><span className="truncate text-[14px] font-semibold">{x.name}</span>{isReady(c, x.id) ? <Pill tone="ok">Hazır</Pill> : x.status === 'failed' ? <Pill tone="err">Hata</Pill> : null}</span>
                  <span className="st-meta block truncate">{secs(clipSeconds(x))} · {x.options.frame === 'original' ? 'orijinal' : x.options.showTitle ? 'yazılı' : 'yazısız'}</span>
                </button>
                <IconButton icon={Copy} label={`${x.name}: kopyala`} disabled={full} onClick={() => c.copyClip(x)} />
                <IconButton icon={Trash2} label={`${x.name}: sil`} onClick={() => drop(x)} />
              </li>
            )
          })}
        </ul>
      </Group>
      {clip && o ? (
        <>
          <Group title="Seçili bölüm">
            <div className="space-y-4">
              <Field label="Bölüm adı"><input value={clip.name} maxLength={80} onChange={(e) => c.setClip({ name: e.target.value })} className="st-input" /></Field>
              <div>
                <span className="st-label">Görünüm</span>
                <Segmented label="Görünüm" options={LOOKS} value={o.frame as 'vertical'} onChange={(f: 'vertical' | 'original') => c.setOpt({ frame: f, ...(f === 'original' ? { showTitle: false, showLogo: false, showSource: false } : {}) })} className="flex w-full [&>button]:flex-1 [&>button]:justify-center" />
                {o.frame === 'original' ? <p className="st-meta mt-1.5">Kırpma, yazı ve logo yok; yalnız platformların kabul ettiği MP4 biçimine çevrilir.</p> : o.frame !== 'vertical' ? <p className="st-meta mt-1.5">Bu bölüm «Video kes ve böl» ekranında başka bir oranla hazırlanmış; burada seçim yaparsanız oran değişir.</p> : null}
              </div>
              {o.frame === 'original' ? null : (
                <>
                  {o.showTitle ? <Field label="Başlık yazısı"><input value={clip.title} maxLength={140} onChange={(e) => c.setClip({ title: e.target.value })} className="st-input" /></Field> : null}
                  <Toggle label="Başlık yazısı görünsün" checked={o.showTitle} onChange={(showTitle) => c.setOpt({ showTitle })} />
                  <Toggle label="NaHaber logosu" checked={o.showLogo} onChange={(showLogo) => c.setOpt({ showLogo })} />
                  <Toggle label="Kaynak etiketi" checked={o.showSource} onChange={(showSource) => c.setOpt({ showSource })} />
                </>
              )}
              <Toggle label="Sesi kapat" checked={o.mute} onChange={(mute) => c.setOpt({ mute })} />
              {clip.cuts?.length ? <p className="st-meta">Bu bölümün içinden {clip.cuts.length} parça çıkarılmış. <Link href="/admin/video?start=cut" className="st-link">Video kes ve böl</Link> ekranında düzenlenir.</p> : null}
              {clip.status === 'failed' && clip.error ? <Note tone="err">Son üretim tamamlanamadı: {clip.error}</Note> : null}
            </div>
          </Group>
          <Group title="Platform süre sınırları"><Limits clip={clip} rights={d.rights.kind} /></Group>
        </>
      ) : null}
      <Group acc title="Kullanım hakkı" value={RIGHTS_TEXT[d.rights.kind].split(' (')[0]} open={d.rights.kind === 'found_online'}>
        <RightsV2 value={d.rights} onChange={(rights) => c.setDraft({ ...d, rights })} />
      </Group>
      <Group acc title="Proje adı ve paylaşım metni" value={d.caption ? 'Metin yazıldı' : 'Bölüm başlığı kullanılır'}>
        <Field label="Proje adı"><input value={d.title} maxLength={140} onChange={(e) => c.setDraft({ ...d, title: e.target.value })} className="st-input" /></Field>
        <Field label="Paylaşım metni" hint="Boşsa bölüm başlığı kullanılır. İzinli ve lisanslı görüntüde «Kaynak: …» kendiliğinden eklenir."><textarea value={d.caption} maxLength={2000} rows={4} onChange={(e) => c.setDraft({ ...d, caption: e.target.value })} className="st-input resize-y" /></Field>
      </Group>
    </div>
  )
}

export function MediaProjectV2({ c }: { c: MediaProjectCtl }) {
  const { draft: d, clip, project } = c
  const [pane, setPane] = useState<Pane>('left')
  const [share, setShare] = useState(false)
  const [view, setView] = useState<'kaynak' | 'sonuc'>('kaynak')
  const [ask, setAsk] = useState<Ask | null>(null)
  const rendering = c.busy === 'render'
  const jobId = useRunningJob(rendering)
  const saved = project?.clips.find((x) => x.id === clip?.id) ?? null
  const output = c.ready ? saved?.outputUrl ?? null : null
  const key = `${project?.id ?? ''}/${clip?.id ?? ''}/${output ?? ''}`
  useEffect(() => {
    setShare(false)
    setView(output ? 'sonuc' : 'kaynak')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    if (rendering) setPane('center')
  }, [rendering])
  const guard = (run: () => void) => (c.dirty ? setAsk({ title: 'Kaydedilmemiş değişiklikler var', text: 'Başka bir projeye geçerseniz bu projedeki son değişiklikler kaybolur.', confirm: 'Kaydetmeden geç', danger: true, run }) : run())
  const pick = (p: MediaProject) => {
    if (p.id === project?.id) return setPane('center')
    guard(() => (c.open(p), setPane('center')))
  }
  const fresh = () => guard(() => c.setCreating(true))
  const sharing = share && Boolean(output) && project && saved

  return (
    <>
      <Workbench
        id="medya-proje"
        className="min-h-0 flex-1 max-lg:h-auto max-lg:[&>.st-panel:last-child]:sticky max-lg:[&>.st-panel:last-child]:bottom-2 max-lg:[&>.st-panel:last-child]:z-20 max-lg:[&>.st-panel:last-child]:shadow-lg"
        pane={pane}
        onPane={setPane}
        left={{ title: 'Projeler', size: [264, 248, 420], actions: <Button size="sm" icon={Plus} disabled={!!c.busy} onClick={fresh}>Yeni proje</Button>, content: <Projects c={c} onPick={pick} /> }}
        center={{
          title: 'Önizleme',
          content: (
            <div className="st-panel flex min-h-0 flex-1 flex-col overflow-hidden">
              {rendering ? (
                <JobProgress jobId={jobId} title="Bölüm üretiliyor" hint={clip?.name ?? ''} />
              ) : !d ? (
                <EmptyState icon={Scissors} className="flex-1" title={c.projects?.length ? 'Bir proje seçin' : 'Kendi videonuzla başlayın'} text={c.projects?.length ? 'Soldaki projelerden birini açın ya da yeni proje oluşturun.' : 'Haberden bağımsız bir videoyu kısaltın, bölümlere ayırın, yazılı ya da orijinal hâliyle paylaşın.'} action={c.error && !c.projects?.length ? null : <Button variant="primary" icon={Plus} onClick={fresh}>Yeni proje</Button>} />
              ) : !clip ? (
                <EmptyState icon={Scissors} className="flex-1" title="Bölüm yok" text="Videodan paylaşılacak bir bölüm ekleyin." action={<Button icon={Plus} onClick={c.addClip}>Bölüm ekle</Button>} />
              ) : (
                <>
                  <div className="st-panel-head shrink-0">
                    {output ? <Segmented label="Önizleme" value={view} onChange={setView} options={[{ id: 'kaynak', label: 'Kaynak' }, { id: 'sonuc', label: 'Üretilen video' }]} /> : <h2 className="st-h3">Önizleme</h2>}
                    <span className="st-meta ml-auto truncate">{view === 'sonuc' && output ? clip.name : 'Yerleşim yaklaşıktır'}</span>
                  </div>
                  <div className="h-[56dvh] bg-[rgb(var(--bg-subtle))] p-3 lg:h-auto lg:min-h-0 lg:flex-1">
                    {view === 'sonuc' && output ? (
                      <PreviewStage ratio={clip.options.frame === 'original' ? 16 / 9 : RATIO[clip.options.frame]}><video key={output} src={output} poster={saved?.coverUrl ?? undefined} controls playsInline aria-label="Üretilen video" className="absolute inset-0 h-full w-full bg-black object-contain" /></PreviewStage>
                    ) : <Frame key={d.id} c={c} clip={clip} d={d} />}
                  </div>
                  {view === 'sonuc' && output ? null : <Trim c={c} clip={clip} />}
                </>
              )}
            </div>
          ),
        }}
        right={d ? {
          title: sharing ? 'Paylaşım' : 'Bölüm ayarları',
          actions: sharing ? <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => setShare(false)}>Ayarlar</Button> : undefined,
          size: [344, 320, 520],
          content: sharing ? (
            <div className="space-y-4 p-4"><div><p className="st-h3 truncate">{saved.name}</p><p className="st-meta">{secs(clipSeconds(saved))} · {RIGHTS_TEXT[project.rights.kind].split(' (')[0]}</p></div><SharePanel project={project} clip={saved} /></div>
          ) : <div inert={!!c.busy}><Settings c={c} d={d} ask={setAsk} /></div>,
        } : undefined}
        footer={d ? (
          <>
            <div className="min-w-0 flex-1 basis-24 sm:basis-40">
              <p className="truncate text-[14px] font-semibold" title={d.title}>{clip ? `${d.title} · ${clip.name}` : d.title}</p>
              <p className={cn('st-meta truncate', c.dirty && '!text-[rgb(var(--st-warn))]')}>{rendering ? 'Üretim sürüyor' : c.dirty ? 'Kaydedilmedi; üretim önce kaydeder' : output ? 'Video hazır' : 'Bu bölüm henüz üretilmedi'}</p>
            </div>
            <OverflowMenu
              label="Proje işlemleri"
              items={[
                output ? { label: 'MP4 indir', icon: Download, onSelect: () => void window.open(output, '_blank', 'noopener') } : null,
                { label: 'Projeyi sil', icon: Trash2, danger: true, disabled: !!c.busy, onSelect: () => setAsk({ title: 'Proje silinsin mi?', text: `«${project?.title ?? d.title}» ve bölümleri silinir, geri alınamaz. Paylaşım kayıtları korunur.`, confirm: 'Projeyi sil', danger: true, run: c.remove }) },
              ]}
            />
            {c.dirty ? <Button icon={Save} busy={c.busy === 'save'} disabled={!!c.busy} onClick={c.save}>Kaydet</Button> : null}
            {output && !rendering ? (
              sharing ? null : <Button variant="primary" icon={Send} onClick={() => (setShare(true), setPane('right'))}>Paylaşıma geç</Button>
            ) : (
              <Button variant="primary" icon={Clapperboard} busy={rendering} disabled={!!c.busy || !clip} onClick={c.render}>{rendering ? 'Üretiliyor' : 'Bölümü üret'}</Button>
            )}
          </>
        ) : undefined}
      />
      <Drawer open={c.creating} onClose={() => c.setCreating(false)} title="Yeni medya projesi" width={520}>
        <NewProject onCreated={(p) => (c.open(p), c.reload(), setPane('center'))} onCancel={() => c.setCreating(false)} />
      </Drawer>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  )
}
