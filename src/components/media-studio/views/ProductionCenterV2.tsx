'use client'

/**
 * ÜRETİM MERKEZİ (Master Talimat s.19) — iş durumları · iş kuyruğu · seçili iş. Taslak, kuyruk, çıktı ve yayın ayrı durur.
 * Veri, süzme ve yenileme mantığı GorevMerkezi'ndedir; `openIds` burada seçili iştir (adreste `?is=`).
 */
import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Ban, Check, Clapperboard, ListChecks, Loader2, Minus, Play, RefreshCw, SlidersHorizontal, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { overallProgress, type JobStep } from '@/lib/jobs/jobSteps'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import { gorevAccountHref, gorevNewsHref, gorevQuietSince } from '@/lib/jobs/gorevLinks'
import { DEFAULT_FILTER, accountLabel, currentStepLabel, type FacetOption, type GorevFacets, type GorevFilterState, type GorevGroup, type GorevGroupBy, type GorevStatusFilter } from '@/lib/jobs/gorevFilter'
import { StudioActions } from '../shell/StudioActions'
import { Button, Drawer, EmptyState, ErrorState, Note, Pill, Progress, Skeleton, btn } from '../ui'
import { Column, Columns, Fact, LockNote } from '../ui/Columns'
import { KindThumb, type KindColor } from '../ui/kind'
import { TASK_STATUS, dateTr, taskIcon } from './taskMeta'

export interface ProductionCenterProps {
  tasks: GorevTask[] | null
  error: string | null
  now: number
  filter: GorevFilterState
  setFilter: (p: Partial<GorevFilterState>) => void
  facets: GorevFacets
  counts: Record<GorevStatusFilter, number>
  groups: GorevGroup[]
  shownCount: number
  openIds: Set<string>
  toggle: (id: string) => void
  reload: () => void
  /** Adresle (`?is=`) aranan iş listede yoksa gösterilen not */
  notice?: string | null
}
const took = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s >= 3600 ? `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function Steps({ steps }: { steps: JobStep[] }) {
  return (
    <ol className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
      {steps.map((s, i) => (
        <li key={s.id} className="flex items-start gap-3">
          <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', s.state === 'done' ? 'bg-[rgb(var(--st-ok-soft))] text-[rgb(var(--st-ok))]' : s.state === 'run' ? 'bg-[rgb(var(--color-brand))] text-white' : s.state === 'fail' ? 'bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]')}>
            {s.state === 'done' ? <Check className="h-3.5 w-3.5" aria-label="Bitti" /> : s.state === 'run' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-label="Sürüyor" /> : s.state === 'fail' ? <X className="h-3.5 w-3.5" aria-label="Hata" /> : s.state === 'skip' ? <Minus className="h-3.5 w-3.5" aria-label="Atlandı" /> : i + 1}
          </span>
          <span className="min-w-0">
            <span className={cn('block text-[14px] font-medium', (s.state === 'wait' || s.state === 'skip') && 'text-[rgb(var(--color-muted))]')}>{s.label}</span>
            {s.note ? <span className="st-meta block">{s.note}</span> : null}
            {s.startedAt && s.finishedAt && s.finishedAt > s.startedAt ? <span className="st-meta block text-[12px] tabular-nums">{took(s.finishedAt - s.startedAt)}</span> : s.state === 'run' && s.pct ? <span className="st-meta block text-[12px] tabular-nums">%{Math.round(s.pct * 100)}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  )
}

const Pick = ({ label, all, value, options, onChange }: { label: string; all: string; value: string; options: FacetOption[]; onChange: (v: string) => void }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="st-input w-auto max-w-[220px] max-md:w-full max-md:max-w-none">
    <option value="">{all}</option>
    {value && !options.some((o) => o.value === value) ? <option value={value}>Seçili (0)</option> : null}
    {options.map((o) => <option key={o.value} value={o.value}>{o.label} ({o.count})</option>)}
  </select>
)


const STATES: ReadonlyArray<[id: GorevStatusFilter, label: string, hint: string]> = [
  ['suren', 'Çalışıyor', 'Şu an üretimde'],
  ['biten', 'Tamamlandı', 'Çıktısı hazır, yayın ayrı'],
  ['hata', 'Hata', 'Nedeni ve sonraki adımı gör'],
  ['tumu', 'Bütün işler', 'Son 24 saat'],
]
/** Kuyruğa alınmış ama hiçbir adımı başlamamış iş «Bekliyor»dur; çalışıyor diye gösterilmez. */
export const isWaiting = (t: GorevTask) => t.status === 'running' && t.steps.steps.every((s) => s.state === 'wait' || s.state === 'skip')
const colorOf = (t: GorevTask): KindColor => (t.source === 'gpu' ? 'purple' : t.label === 'Paylaşım' ? 'green' : t.label === 'AI haber yazımı' ? 'indigo' : 'blue')

function JobRow({ t, now, selected, onSelect }: { t: GorevTask; now: number; selected: boolean; onSelect: () => void }) {
  const waiting = isWaiting(t)
  const [label, tone] = waiting ? (['Bekliyor', 'neutral'] as const) : TASK_STATUS[t.status]
  const title = t.title ?? t.label
  const pct = Math.round(overallProgress(t.steps) * 100)
  const quiet = gorevQuietSince(t, now)
  return (
    <li id={`gorev-${t.id}`}>
      <button type="button" aria-pressed={selected} onClick={onSelect} className="st-row items-start">
        <KindThumb compact icon={taskIcon(t)} color={colorOf(t)} label={t.label} className="h-12 w-[72px] shrink-0 rounded-md max-sm:hidden" />
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-2"><span className="st-h3 line-clamp-2 min-w-0 flex-1">{title}</span><Pill tone={tone}>{label}</Pill></span>
          <span className="st-meta block truncate">{[t.label, t.category, t.account ? accountLabel(t.account) : null].filter(Boolean).join(' • ')}</span>
          {t.status === 'running' && !waiting ? <span className="mt-1.5 flex items-center gap-3"><Progress value={pct} label={`${title} ilerlemesi`} /><span className="st-meta whitespace-nowrap tabular-nums">{currentStepLabel(t)}</span></span> : null}
          {t.status === 'failed' && t.error ? <span className="mt-0.5 line-clamp-2 text-[13px] font-medium text-[rgb(var(--st-err))]">{t.error}</span> : null}
          {quiet ? <span data-gorev-quiet className="mt-0.5 block text-[13px] font-medium text-[rgb(var(--st-warn))]">Uzun süredir ilerleme yok; son ilerleme {dateTr(quiet)}</span> : null}
        </span>
      </button>
    </li>
  )
}

/** Çıktının süresi ve çözünürlüğü dosyanın kendisinden okunur; okunamazsa böyle söylenir. */
function Output({ url }: { url: string }) {
  const [info, setInfo] = useState<string | null>(null)
  return (
    <div className="space-y-2">
      <video key={url} src={url} controls preload="metadata" playsInline className="max-h-56 w-full rounded-lg bg-black object-contain" onLoadedMetadata={(e) => setInfo(`${e.currentTarget.videoWidth}×${e.currentTarget.videoHeight} • ${took(e.currentTarget.duration * 1000)}`)} onError={() => setInfo('Dosya açılamadı; çıktıyı yeniden denetleyin')} />
      <Fact label="Çıktı">{info ?? 'dosya okunuyor'}</Fact>
    </div>
  )
}

function Selected({ t, now, reload }: { t: GorevTask; now: number; reload: () => void }) {
  const [details, setDetails] = useState(false)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const newsHref = gorevNewsHref(t.newsId)
  const accountHref = gorevAccountHref(t.account?.id)
  const cancel = async () => {
    setBusy(true)
    const r = await reelsCall<{ ok: boolean }>('POST', '/api/admin/ai-studio', { action: 'cancel', id: t.id })
    setBusy(false)
    setAsking(false)
    if (r.ok && r.data.ok) toast.success('İş iptal edildi')
    else toast.error(r.ok ? 'İş artık iptal edilemiyor' : r.error)
    reload()
  }
  return (
    <>
      <p className="st-h3 line-clamp-3">{t.title ?? t.label}</p>
      <Fact label="Maliyet">bu iş için plan ya da gerçek tutar kaydı yok</Fact>
      <Fact label="Süre">{took((t.finishedAt ?? now) - t.startedAt)} • başladı {dateTr(t.startedAt)}</Fact>
      <Fact label="Günlük">{t.steps.steps.filter((s) => s.state === 'done').length}/{t.steps.steps.length} adım bitti</Fact>
      {t.outputUrl ? <Output url={t.outputUrl} /> : <Fact label="Çıktı">{t.status === 'done' ? 'bu işin video çıktısı kayıtlı değil' : 'henüz yok'}</Fact>}
      {t.error ? <Fact label="Hata" tone="err">{t.error}</Fact> : null}
      {t.status === 'failed' ? <LockNote title="Kendiliğinden yeniden denenmez">Sonucu belirsiz ya da ücretli iş ikinci kez başlatılmaz. Nedeni giderip kendi ekranından yeniden başlatın.</LockNote> : <LockNote title="Render, yayın değildir">Hazır çıktı kendiliğinden paylaşılmaz; her hesap paylaşım ekranında ayrıca onaylanır.</LockNote>}
      <Button variant="primary" icon={ListChecks} onClick={() => setDetails(true)} className="mt-2 w-full">İş ayrıntıları</Button>
      <Link href={t.href} className={btn('secondary')}>Stüdyoda aç <ArrowUpRight aria-hidden="true" /></Link>
      {newsHref ? <Link href={newsHref} className={btn('secondary')}>Haberi aç <ArrowUpRight aria-hidden="true" /></Link> : null}
      {accountHref ? <Link href={accountHref} className={btn('secondary')}>Hesabı aç <ArrowUpRight aria-hidden="true" /></Link> : null}
      {t.status !== 'running' ? null : t.source !== 'gpu' ? <p className="st-meta">Bu iş türü buradan iptal edilemez; başladığı adımı bitirir.</p> : asking ? (
        <Note tone="warn"><p>İş durdurulur; o ana kadarki üretim kaybolabilir.</p><div className="mt-2 flex gap-2"><Button size="sm" variant="danger" busy={busy} onClick={() => void cancel()}>İşi iptal et</Button><Button size="sm" onClick={() => setAsking(false)}>Vazgeç</Button></div></Note>
      ) : <Button variant="danger" icon={Ban} onClick={() => setAsking(true)}>İşi iptal et</Button>}
      <Drawer open={details} onClose={() => setDetails(false)} title="İş ayrıntıları" width={560}>
        <div className="space-y-5">
          <div><p className="st-h3">{t.title ?? t.label}</p><p className="st-meta">{t.label} • iş kimliği {t.id}</p></div>
          {t.error ? <Note tone="err">{t.error}</Note> : null}
          <Steps steps={t.steps.steps} />
          <p className="st-meta">Başladı: {dateTr(t.startedAt)}{t.finishedAt ? ` • Bitti: ${dateTr(t.finishedAt)}` : ''}{t.status === 'running' && t.steps.updatedAt ? ` • Son ilerleme: ${dateTr(t.steps.updatedAt)}` : ''}</p>
          {t.outputUrl ? <a href={t.outputUrl} target="_blank" rel="noreferrer" className={btn('secondary')}><Play aria-hidden="true" /> Çıktıyı yeni sekmede aç</a> : null}
        </div>
      </Drawer>
    </>
  )
}

export function ProductionCenterV2(p: ProductionCenterProps) {
  const { filter, setFilter, counts, facets, openIds, toggle } = p
  const [more, setMore] = useState(false)
  const facet = Boolean(filter.kind || filter.category || filter.account)
  const shown = p.groups.flatMap((g) => g.tasks)
  const picked = shown.find((t) => openIds.has(t.id)) ?? shown[0]
  const waiting = p.tasks?.filter(isWaiting).length ?? null
  const select = (id: string) => {
    if (openIds.has(id)) return
    for (const x of openIds) toggle(x)
    toggle(id)
  }
  const byStatus = filter.group === 'yok'
  return (
    <Columns>
      <StudioActions>
        <Button icon={SlidersHorizontal} aria-expanded={more} onClick={() => setMore((v) => !v)}>Süz{facet ? ' (etkin)' : ''}</Button>
        <Button icon={RefreshCw} onClick={p.reload}>Yenile</Button>
      </StudioActions>
      <Column title="İş durumları">
        <div className="st-fact flex items-baseline gap-2"><b>Bekliyor • {waiting ?? '—'}</b><span className="st-meta">sırada</span></div>
        <div role="tablist" aria-label="Durum" className="flex flex-col gap-2">
          {STATES.map(([id, label, hint]) => (
            <button key={id} type="button" role="tab" aria-selected={filter.status === id} onClick={() => setFilter({ status: id })} className="st-row">
              <span className="min-w-0"><span className={cn('st-h3 block', id === 'hata' && p.tasks && counts.hata > 0 && 'text-[rgb(var(--st-err))]')}>{label} • {p.tasks ? (id === 'suren' ? Math.max(0, counts.suren - (facet ? 0 : waiting ?? 0)) : counts[id]) : '—'}</span><span className="st-meta block">{hint}</span></span>
            </button>
          ))}
        </div>
        {more || facet ? (
          <div className="mt-2 flex flex-col gap-2 border-t border-[rgb(var(--border-subtle))] pt-3 [&_select]:w-full [&_select]:max-w-none">
            <Pick label="İş türü" all="Tüm türler" value={filter.kind} options={facets.kinds} onChange={(kind) => setFilter({ kind })} />
            <Pick label="Kategori" all="Tüm kategoriler" value={filter.category} options={facets.categories} onChange={(category) => setFilter({ category })} />
            <Pick label="Platform ya da hesap" all="Tüm hesaplar" value={filter.account} options={[...facets.platforms, ...facets.accounts]} onChange={(account) => setFilter({ account })} />
            <select aria-label="Gruplama" value={filter.group} onChange={(e) => setFilter({ group: e.target.value as GorevGroupBy })} className="st-input"><option value="yok">Gruplama yok</option><option value="tur">Türe göre grupla</option><option value="kategori">Kategoriye göre grupla</option><option value="hesap">Hesaba göre grupla</option><option value="haber">Habere / projeye göre grupla</option></select>
            {facet || filter.status !== 'tumu' ? <Button variant="ghost" icon={X} onClick={() => setFilter({ ...DEFAULT_FILTER, group: filter.group })}>Süzgeçleri temizle</Button> : null}
          </div>
        ) : null}
      </Column>

      <Column title="İş kuyruğu" action={p.tasks ? <span className="st-meta">{p.shownCount} / {p.tasks.length} iş</span> : null}>
        {p.error && p.tasks ? <Note tone="err">Liste yenilenemedi: {p.error}</Note> : null}
        {p.notice ? <Note>{p.notice}</Note> : null}
        {p.error && !p.tasks ? <ErrorState text={p.error} onRetry={p.reload} /> : !p.tasks ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[72px]" />) : !p.shownCount ? (
          facet || filter.status !== 'tumu' ? <EmptyState icon={Clapperboard} title={filter.status === 'hata' && !facet ? 'Hatalı üretim yok' : 'Bu süzgeçte üretim yok'} text="Son 24 saatin işleri içinde eşleşme bulunamadı." action={<Button size="sm" onClick={() => setFilter({ ...DEFAULT_FILTER })}>Süzgeçleri temizle</Button>} /> : <EmptyState icon={Clapperboard} title="Son 24 saatte üretim yok" text="Bir video ya da yapay zekâ işi başlattığınızda burada adım adım görünür." />
        ) : p.groups.map((g) => (
          <section key={g.key} className="space-y-2">
            {g.title && !byStatus ? <h3 className="st-meta pt-2 font-semibold">{g.title} • {g.tasks.length}</h3> : null}
            <ul className="space-y-2">{g.tasks.map((t) => <JobRow key={t.id} t={t} now={p.now} selected={picked?.id === t.id} onSelect={() => select(t.id)} />)}</ul>
          </section>
        ))}
      </Column>

      <Column title="Seçili iş" sticky>
        {picked ? <Selected key={picked.id} t={picked} now={p.now} reload={p.reload} /> : <p className="st-meta">Ayrıntısını görmek için kuyruktan bir iş seçin.</p>}
      </Column>
    </Columns>
  )
}
