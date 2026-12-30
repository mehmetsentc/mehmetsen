'use client'

/** Araç ekranının sonuç alanı: ses için oynatıcı ve liste, görsel için galeri, video için büyük önizleme ve şerit. İşlemler AiLibraryV2'den gelir. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Copy, Pause, Play } from 'lucide-react'
import toast from 'react-hot-toast'
import { IMAGE_SIZES, VIDEO_SIZES, isLiveJob, isRunningJob, type AiJob } from '@/lib/aiStudio/model'
import { cn } from '@/lib/utils'
import { Button, Progress, Skeleton, type MenuItem } from '../../ui'
import { dateTr } from '../taskMeta'
import { AI_TOOLS, type Screen } from './tools'

export type StageJob = AiJob & { urls: string[]; madeBy?: string | null }
export interface StageCtl {
  screen: Screen
  jobs: StageJob[]
  titleOf: (j: StageJob) => string
  open: (j: StageJob) => void
  menu: (j: StageJob) => ReactNode
  pill: (j: StageJob) => ReactNode
  actions: (j: StageJob, i: number) => MenuItem[]
  busy: boolean
}
const cover = (name: string) => `/media-studio/kapak/${name}.jpg`
const clock = (s: number) => (Number.isFinite(s) && s >= 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '–:––')
const outAt = (j: StageJob, kind: string) => j.outputs.findIndex((o, i) => o.kind === kind && !!j.urls[i])
const panel = 'rounded-[18px] bg-[rgb(var(--color-card))]'
const live = (j: StageJob) => isLiveJob(j.status)

export function ResultStage(c: StageCtl) {
  const jobs = useMemo(() => [...c.jobs].sort((a, b) => b.createdAt - a.createdAt), [c.jobs])
  const waiting = jobs.filter(live)
  // Son denemesi hatalı biten iş de görünür; nedeni saklanmaz.
  const failed = jobs[0]?.status === 'hata' ? jobs[0] : null
  const done = jobs.filter((j) => j.status === 'hazir' && j.urls.some(Boolean))
  const kind = c.screen.id === 'yazi' ? 'text' : c.screen.section === 'ses' || c.screen.section === 'muzik' ? 'audio' : c.screen.section === 'gorsel' ? 'image' : 'video'
  return (
    <>
      {waiting.length || failed ? (
        <ul className={cn(panel, 'divide-y divide-[rgb(var(--border-subtle))] px-4')} aria-label="Süren işler">
          {[...waiting, ...(failed ? [failed] : [])].slice(0, 6).map((j) => (
            <li key={j.id} className="py-3">
              <div className="flex items-center gap-3">{c.pill(j)}<button type="button" onClick={() => c.open(j)} className="min-w-0 flex-1 truncate text-left text-[14px] font-semibold text-[rgb(var(--color-text))] hover:underline">{c.titleOf(j)}</button>{c.menu(j)}</div>
              {isRunningJob(j.status) ? <Progress value={j.progress * 100} label="Üretim ilerlemesi" /> : null}
              {j.error || j.message ? <p className={cn('mt-1.5 text-[13px]', j.error ? 'text-[rgb(var(--st-err))]' : 'text-[rgb(var(--color-muted))]')}>{j.error ?? j.message}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!done.length ? <Empty screen={c.screen} /> : kind === 'audio' ? <Sound c={c} jobs={done} /> : kind === 'text' ? <Texts c={c} jobs={done} /> : kind === 'image' ? <Gallery c={c} jobs={done} /> : <Hero c={c} jobs={done} />}
    </>
  )
}

function Empty({ screen }: { screen: Screen }) {
  return (
    <div className={cn(panel, 'overflow-hidden p-2.5')}>
      <div className="relative aspect-video max-h-[460px] w-full overflow-hidden rounded-xl bg-[rgb(var(--color-surface))]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cover(screen.cover)} alt="" className="h-full w-full object-cover" />
      </div>
      <div className="px-3 pb-3 pt-3"><p className="mb-2 text-[13px] text-[rgb(var(--color-muted))]">Örnek görsel</p><p className="text-[20px] font-semibold text-[rgb(var(--color-text))]">{screen.title}</p><p className="mt-1 text-[14px] text-[rgb(var(--color-muted))]">{screen.planned ?? 'Bu araçla henüz üretim yok. Sonuçlarınız burada açılır.'}</p></div>
    </div>
  )
}

/* ── Ses ───────────────────────────────────────────────────────────────── */
/** Süs çubukları: ses verisi değildir, yalnız çalan yeri gösterir. */
const bars = (id: string) => {
  let seed = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)
  return Array.from({ length: 64 }, (_, i) => {
    seed = (seed * 1103515245 + 12345) >>> 0
    return 14 + (0.35 + 0.65 * ((seed >>> 16) % 100) / 100) * (38 + 26 * Math.sin(i / 5) + 14 * Math.sin(i / 2.3))
  })
}
function Sound({ c, jobs }: { c: StageCtl; jobs: StageJob[] }) {
  const list = jobs.filter((j) => outAt(j, 'audio') >= 0)
  const [id, setId] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [len, setLen] = useState(NaN)
  const audio = useRef<HTMLAudioElement>(null)
  const now = list.find((j) => j.id === id) ?? list[0]!
  const url = now.urls[outAt(now, 'audio')]!
  const wave = useMemo(() => bars(now.id), [now.id])
  // Bağlantı her yoklamada yenilenir; çalan ses kesilmesin diye adres yalnız iş değişince alınır.
  const [src, setSrc] = useState(url)
  const shownId = useRef(now.id)
  const start = useRef(false)
  useEffect(() => {
    if (shownId.current === now.id) return
    shownId.current = now.id
    setSrc(url)
    setAt(0)
    setLen(NaN)
  }, [now.id, url])
  useEffect(() => {
    if (!start.current) return
    start.current = false
    void audio.current?.play().catch(() => toast.error('Ses çalınamadı'))
  }, [src])
  const toggle = () => (playing ? audio.current?.pause() : void audio.current?.play().catch(() => (setSrc(url), toast.error('Ses çalınamadı; yeniden deneyin'))))
  const pick = (j: StageJob) => {
    if (j.id === now.id) return toggle()
    start.current = true
    setId(j.id)
  }
  const done = Number.isFinite(len) && len > 0 ? at / len : 0
  return (
    <>
      <section aria-label="Oynatıcı" className="overflow-hidden rounded-[18px] bg-[#7d1226] text-white">
        <div aria-hidden="true" className="flex h-[190px] items-center gap-[5px] px-7 max-sm:h-[130px] max-sm:gap-[3px] max-sm:px-4">{wave.map((h, i) => <span key={i} className={cn('flex-1 rounded', i / wave.length < done ? 'bg-white' : 'bg-white/35')} style={{ height: `${h}%` }} />)}</div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-[#5c0b1b] px-6 py-4 max-sm:px-4">
          <button type="button" onClick={toggle} aria-label={playing ? 'Durdur' : 'Oynat'} className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-white text-[#5c0b1b]">{playing ? <Pause className="h-[22px] w-[22px] fill-current" aria-hidden="true" /> : <Play className="ml-0.5 h-[22px] w-[22px] fill-current" aria-hidden="true" />}</button>
          <div className="min-w-[160px] flex-1"><p className="line-clamp-2 text-[20px] font-semibold leading-tight">{c.titleOf(now)}</p><p className="text-[14px] text-[#ffd3d9]">{[now.madeBy, dateTr(now.createdAt)].filter(Boolean).join(', ')}</p></div>
          <span className="tabular-nums text-[14px] text-[#ffd3d9]">{clock(at)} / {clock(len)}</span>
          <input type="range" aria-label="Çalınan yer" min={0} max={Number.isFinite(len) ? len : 0} step={0.1} value={Math.min(at, Number.isFinite(len) ? len : 0)} disabled={!Number.isFinite(len)} onChange={(e) => { if (audio.current) audio.current.currentTime = Number(e.target.value) }} className="h-2 w-full cursor-pointer accent-white" />
        </div>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <audio ref={audio} src={src} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setLen(e.currentTarget.duration)} />
      </section>
      <ul aria-label="Ses sonuçları" className={cn(panel, 'p-2')}>
        {list.slice(0, 20).map((j) => (
          <li key={j.id} className={cn('flex items-center gap-2 rounded-[13px] pr-1.5', j.id === now.id ? 'bg-[rgb(var(--color-surface))]' : 'hover:bg-[rgb(var(--st-hover))]')}>
            <button type="button" onClick={() => pick(j)} aria-label={`${c.titleOf(j)} ${j.id === now.id && playing ? 'durdur' : 'oynat'}`} className="flex min-w-0 flex-1 items-center gap-3.5 px-2.5 py-2 text-left">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cover(AI_TOOLS[j.type].cover)} alt="" className="h-[58px] w-[58px] shrink-0 rounded-[10px] object-cover max-sm:h-12 max-sm:w-12" />
              <span className="min-w-0"><span className="block truncate text-[15px] font-semibold text-[rgb(var(--color-text))]">{c.titleOf(j)}</span><span className="block truncate text-[13px] text-[rgb(var(--color-muted))]">{[AI_TOOLS[j.type].title, j.madeBy, dateTr(j.createdAt)].filter(Boolean).join(', ')}</span></span>
            </button>
            {c.menu(j)}
          </li>
        ))}
      </ul>
    </>
  )
}

/* ── Yazıya dökme ──────────────────────────────────────────────────────── */
function Texts({ c, jobs }: { c: StageCtl; jobs: StageJob[] }) {
  const [id, setId] = useState<string | null>(null)
  const now = jobs.find((j) => j.id === id) ?? jobs[0]!
  const i = now.outputs.findIndex((o) => o.path.endsWith('.txt'))
  const [text, setText] = useState<{ id: string; value: string | null } | null>(null)
  const url = now.urls[i]
  useEffect(() => {
    if (!url || text?.id === now.id) return
    let on = true
    void fetch(url).then((r) => (r.ok ? r.text() : null)).catch(() => null).then((value) => on && setText({ id: now.id, value }))
    return () => { on = false }
  }, [url, now.id, text?.id])
  const at = text?.id === now.id ? text : null
  return (
    <>
      <section aria-label="Yazıya dökülen metin" className={cn(panel, 'p-5')}>
        <div className="mb-3 flex items-start gap-3"><h2 className="min-w-0 flex-1 text-[20px] font-semibold leading-tight text-[rgb(var(--color-text))]">{c.titleOf(now)}</h2>{c.menu(now)}</div>
        {!at ? <Skeleton className="h-40" /> : at.value === null ? <p className="st-meta">Metin burada açılamadı; aşağıdan indirebilirsiniz.</p> : <p className="st-scroll max-h-[420px] overflow-y-auto whitespace-pre-wrap text-[15px] leading-6 text-[rgb(var(--color-body))]">{at.value}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {at?.value ? <Button icon={Copy} onClick={() => void navigator.clipboard.writeText(at.value!).then(() => toast.success('Metin kopyalandı'), () => toast.error('Kopyalanamadı'))}>Metni kopyala</Button> : null}
          {now.outputs.flatMap((_, k) => c.actions(now, k)).map((a) => <Button key={a.label} icon={a.icon} disabled={c.busy} onClick={a.onSelect}>{a.label}</Button>)}
        </div>
      </section>
      {jobs.length > 1 ? <ul className={cn(panel, 'p-2')}>{jobs.slice(0, 20).map((j) => <li key={j.id}><button type="button" aria-pressed={j.id === now.id} onClick={() => setId(j.id)} className={cn('flex min-h-12 w-full items-center gap-3 rounded-[13px] px-3 text-left', j.id === now.id ? 'bg-[rgb(var(--color-surface))]' : 'hover:bg-[rgb(var(--st-hover))]')}><span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{c.titleOf(j)}</span><span className="st-meta shrink-0">{dateTr(j.createdAt)}</span></button></li>)}</ul> : null}
    </>
  )
}

/* ── Görsel ────────────────────────────────────────────────────────────── */
const SPAN = { dikey: 'row-span-5 max-sm:row-span-4', kare: 'row-span-3 max-sm:row-span-2', yatay: 'row-span-2 max-sm:row-span-1' } as const
function Gallery({ c, jobs }: { c: StageCtl; jobs: StageJob[] }) {
  const all = jobs.flatMap((j) => j.outputs.flatMap((o, i) => (o.kind === 'image' && j.urls[i] ? [{ j, i, url: j.urls[i]! }] : [])))
  const [limit, setLimit] = useState(24)
  return (
    <>
      <ul aria-label="Görsel sonuçları" className="grid auto-rows-[80px] grid-cols-[repeat(auto-fill,minmax(min(230px,46%),1fr))] gap-2.5 [grid-auto-flow:dense]">
        {all.slice(0, limit).map(({ j, i, url }) => (
          <li key={`${j.id}-${i}`} className={cn('group relative overflow-hidden rounded-[14px] bg-[rgb(var(--color-surface))]', SPAN[j.input.size ?? 'kare'])}>
            <button type="button" onClick={() => c.open(j)} aria-label={`${c.titleOf(j)}, ${i + 1}. görseli aç`} className="block h-full w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
            </button>
            <span className="absolute right-1.5 top-1.5 rounded-lg bg-[rgb(var(--color-card))] opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">{c.menu(j)}</span>
          </li>
        ))}
      </ul>
      {all.length > limit ? <Button className="self-center" onClick={() => setLimit(limit + 24)}>Daha fazla göster ({all.length - limit})</Button> : null}
    </>
  )
}

/* ── Video ve araçlar ──────────────────────────────────────────────────── */
function Hero({ c, jobs }: { c: StageCtl; jobs: StageJob[] }) {
  const [id, setId] = useState<string | null>(null)
  const [len, setLen] = useState<{ id: string; s: number } | null>(null)
  const now = jobs.find((j) => j.id === id) ?? jobs[0]!
  const v = outAt(now, 'video')
  const i = v >= 0 ? v : outAt(now, 'image')
  const url = i >= 0 ? now.urls[i]! : null
  // Adres her yoklamada yenilenir; izlenen video başa sarmasın diye iş değişmedikçe korunur.
  const kept = useRef<{ id: string; url: string } | null>(null)
  if (url && kept.current?.id !== now.id) kept.current = { id: now.id, url }
  const src = url ? kept.current?.url ?? url : null
  const size = now.type === 'image' && now.input.size ? IMAGE_SIZES[now.input.size].label : now.input.videoSize ? VIDEO_SIZES[now.input.videoSize].label : null
  const facts: Array<[string, string]> = [
    ['Araç', AI_TOOLS[now.type].title],
    ...(now.madeBy ? [['Üretim yeri', now.madeBy] as [string, string]] : now.gpuSeconds ? [['Üretim yeri', 'Üretim sunucusu'] as [string, string]] : []),
    ...(len?.id === now.id && Number.isFinite(len.s) ? [['Süre', clock(len.s)] as [string, string]] : []),
    ...(size ? [['Oran', size] as [string, string]] : []),
    ['Tarih', dateTr(now.createdAt)],
  ]
  return (
    <>
      <section aria-label="Seçili sonuç" className={cn(panel, 'flex flex-wrap gap-x-5 gap-y-2.5 p-2.5')}>
        <div className="flex aspect-video min-w-0 flex-[3_1_360px] items-center justify-center overflow-hidden rounded-xl bg-black max-sm:flex-[1_1_100%]">
          {!src ? <span className="text-[14px] text-white/70">Önizleme yok</span> : v >= 0 ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video key={now.id} src={src} controls playsInline preload="metadata" onLoadedMetadata={(e) => setLen({ id: now.id, s: e.currentTarget.duration })} className="h-full w-full object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={c.titleOf(now)} className="h-full w-full object-contain" />
          )}
        </div>
        <div className="flex min-w-0 flex-[2_1_240px] flex-col gap-4 p-2.5">
          <div className="flex items-start gap-2"><h2 className="line-clamp-3 min-w-0 flex-1 text-[22px] font-semibold leading-tight tracking-[-0.01em] text-[rgb(var(--color-text))]">{c.titleOf(now)}</h2>{c.menu(now)}</div>
          <dl className="flex flex-col gap-2 text-[14px]">{facts.map(([k, x]) => <div key={k} className="flex justify-between gap-3 border-b border-[rgb(var(--border-subtle))] pb-2"><dt className="text-[rgb(var(--color-muted))]">{k}</dt><dd className="min-w-0 break-words text-right text-[rgb(var(--color-text))]">{x}</dd></div>)}</dl>
          {i >= 0 ? <div className="mt-auto flex flex-wrap gap-2">{c.actions(now, i).slice(0, 4).map((a) => <Button key={a.label} icon={a.icon} disabled={c.busy} onClick={a.onSelect}>{a.label}</Button>)}</div> : null}
        </div>
      </section>
      {jobs.length > 1 ? (
        <ul aria-label="Öbür sonuçlar" className="grid auto-rows-[84px] grid-cols-[repeat(auto-fill,minmax(138px,1fr))] gap-2.5">
          {jobs.slice(0, 24).map((j) => {
            const k = outAt(j, 'video')
            const m = outAt(j, 'image')
            return (
              <li key={j.id} className="min-w-0">
                <button type="button" aria-pressed={j.id === now.id} aria-label={c.titleOf(j)} title={c.titleOf(j)} onClick={() => setId(j.id)} className={cn('h-full w-full overflow-hidden rounded-[14px] bg-[rgb(var(--color-surface))]', j.id === now.id && 'ring-2 ring-[rgb(var(--st-accent))]')}>
                  {k >= 0 ? <video src={j.urls[k]} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : m >= 0 ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={j.urls[m]} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </>
  )
}
