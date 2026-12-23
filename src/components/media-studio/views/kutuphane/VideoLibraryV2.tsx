'use client'

/**
 * MEDYA KÜTÜPHANESİ — yer listesi, arama, süzgeçler, ızgara ya da liste ve ayrıntı çekmecesi.
 * Bütün sunucu işleri VideoLibraryAdminClient'tadır. Kütüphane yalnız video saklar; görsel ve ses sekmesi bu yüzden yok.
 * Hakkı belirsiz kayıt uyarısı buradadır, kullanım engeli sunucudadır (reels/libraryVideo).
 */
import { useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { AlertTriangle, CheckCircle2, Clock, Download, ExternalLink, Film, Layers, ListChecks, Loader2, Play, Plus, RefreshCw, RotateCcw, Search, SearchX, ShieldAlert, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BulkInspectRow } from '@/video/library/inspectBulk'
import type { JobRow, LibraryRow, TabId } from '@/app/admin/videos/VideoLibraryAdminClient'
import { StudioActions } from '../../shell/StudioActions'
import { Button, Drawer, EmptyState, ErrorState, Field, IconButton, Note, Pill, SearchInput, Segmented, Skeleton, Thumb, btn, type Tone } from '../../ui'
import { Facts, PlaceRail, ViewSwitch, useStoredView, type Place } from './parts'
import { useKeptState } from '@/lib/admin/keptState'

type Do = () => Promise<void>
export interface VideoLibraryCtl {
  tab: TabId; setTab: (t: TabId) => void
  canCreate: boolean; importEnabled: boolean
  text: string; setText: (v: string) => void
  inspecting: boolean; inspect: Do; rows: BulkInspectRow[]
  selected: Record<string, boolean>; setSelected: Dispatch<SetStateAction<Record<string, boolean>>>
  downloadableRows: BulkInspectRow[]; selectedDownloadableUrls: string[]
  queueing: boolean; importSelectedNow: Do; importDirectNow: (url: string) => Promise<void>; directImportUrl: string | null
  uploading: boolean; uploadOwnedFile: (f: File) => Promise<void>
  items: LibraryRow[]; total: number; loading: boolean; loadError: string | null; load: Do
  jobs: JobRow[]; jobsError: string | null; jobsLoading: boolean; loadJobs: Do
  importingId: string | null; enqueueImport: (id: string) => Promise<void>
  fmt: { duration: (ms: number | null) => string; bytes: (b: number | null) => string; platform: (p: string | null) => string; when: (d: string | Date | null | undefined) => string }
}

const RIGHTS: Record<string, [string, Tone]> = { UNKNOWN: ['Hak belirsiz', 'warn'], OWNED: ['Bize ait', 'ok'], LICENSED: ['Lisanslı', 'ok'], PARTNER: ['İş ortağı', 'ok'], PERMISSION_GRANTED: ['İzin alındı', 'ok'], EMBED_ONLY: ['Yalnız gömme', 'warn'] }
const STATUS: Record<string, [string, Tone]> = {
  INSPECTED: ['İncelendi', 'neutral'], PENDING_IMPORT: ['Kuyrukta', 'info'], IMPORTING: ['İndiriliyor', 'info'], READY: ['Depolandı', 'ok'], PROCESSING: ['İşleniyor', 'info'], PLAYBACK_READY: ['Oynatılabilir', 'ok'], PROCESSING_FAILED: ['İşlenemedi', 'err'], FAILED: ['Hata', 'err'], REJECTED: ['Reddedildi', 'neutral'],
  QUEUED: ['Bekliyor', 'neutral'], RUNNING: ['İndiriliyor', 'info'], SUCCEEDED: ['Tamamlandı', 'ok'],
}
const rights = (s: string): [string, Tone] => RIGHTS[s] ?? [s, 'neutral']
const status = (s: string): [string, Tone] => STATUS[s] ?? [s, 'neutral']
const okRights = (r: LibraryRow) => rights(r.rightsStatus)[1] === 'ok'
const nameOf = (r: LibraryRow) => r.title || r.normalizedUrl || 'Adsız video'
const posterOf = (r: LibraryRow) => r.posterPublicUrl || r.thumbnailUrl
const fold = (s: string) => s.toLocaleLowerCase('tr-TR')

type PlaceId = 'all' | 'ready' | 'working' | 'failed' | 'unknown' | 'queue'
const IN: Record<Exclude<PlaceId, 'queue'>, (r: LibraryRow) => boolean> = {
  all: () => true,
  ready: (r) => (r.status === 'READY' || r.status === 'PLAYBACK_READY') && okRights(r),
  working: (r) => ['PENDING_IMPORT', 'IMPORTING', 'PROCESSING', 'INSPECTED'].includes(r.status),
  failed: (r) => ['FAILED', 'PROCESSING_FAILED', 'REJECTED'].includes(r.status),
  unknown: (r) => !okRights(r),
}

/** Kaynak türünün Türkçe adı; kayıttaki ham değer ekrana çıkmaz */
const kindLabel = (label: (p: string | null) => string, p: string | null) => (/^(direct|generic)$/i.test(p ?? '') ? 'Doğrudan dosya' : label(p?.toLowerCase() ?? null))

export function VideoLibraryV2(c: VideoLibraryCtl) {
  const { fmt } = c
  const [place, setPlace] = useKeptState<Exclude<PlaceId, 'queue'>>('video-kutuphane:place', 'all')
  const [view, setView] = useStoredView('nh_studio_video_kutuphane')
  const [q, setQ] = useKeptState<string>('video-kutuphane:q', '')
  const [platform, setPlatform] = useKeptState<string>('video-kutuphane:platform', 'all')
  const [sort, setSort] = useKeptState<'new' | 'old' | 'name' | 'size'>('video-kutuphane:sort', 'new')
  const [openId, setOpen] = useState<string | null>(null)
  const queue = c.tab === 'queue'
  const open = c.items.find((i) => i.id === openId) ?? null
  const platforms = useMemo(() => [...new Set(c.items.map((i) => i.platform))], [c.items])
  const list = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean)
    const at = (r: LibraryRow) => new Date(r.createdAt).getTime() || 0
    return c.items
      .filter((r) => IN[place](r) && (platform === 'all' || r.platform === platform))
      .filter((r) => {
        const hay = fold([r.title, r.sourceName, r.sourceUsername, r.originalUrl].filter(Boolean).join(' '))
        return words.every((w) => hay.includes(w))
      })
      .sort((a, b) => (sort === 'name' ? nameOf(a).localeCompare(nameOf(b), 'tr') : sort === 'size' ? (b.fileSizeBytes ?? 0) - (a.fileSizeBytes ?? 0) : sort === 'old' ? at(a) - at(b) : at(b) - at(a)))
  }, [c.items, place, platform, q, sort])
  const ok = !c.loading && !c.loadError
  const n = (id: Exclude<PlaceId, 'queue'>) => (ok ? c.items.filter(IN[id]).length : undefined)
  const places: Array<Place<PlaceId>> = [
    { id: 'all', label: 'Tüm videolar', icon: Layers, count: ok ? c.total : undefined },
    { id: 'ready', label: 'Kullanıma hazır', icon: CheckCircle2, count: n('ready') },
    { id: 'unknown', label: 'Hakkı belirsiz', icon: ShieldAlert, count: n('unknown') },
    { id: 'working', label: 'İşlenen', icon: Loader2, count: n('working') },
    { id: 'failed', label: 'Hatalı', icon: AlertTriangle, count: n('failed') },
    { id: 'queue', label: 'İndirme kuyruğu', icon: ListChecks, group: 'İçe aktarma' },
  ]
  const add = () => c.setTab('add')
  const retry = (r: LibraryRow): ReactNode => (c.canCreate && c.importEnabled && (r.status === 'INSPECTED' || r.status === 'FAILED') ? <Button icon={RotateCcw} busy={c.importingId === r.id} onClick={() => void c.enqueueImport(r.id)}>{r.status === 'FAILED' ? 'Yeniden dene' : 'İndir'}</Button> : null)
  const src = open?.playbackPublicUrl || open?.originalPublicUrl

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-6">
      <StudioActions>
        <IconButton icon={RefreshCw} label="Yenile" disabled={c.loading} onClick={() => (void c.load(), queue && void c.loadJobs())} />
        <Button variant="primary" icon={Plus} onClick={add}>Ekle</Button>
      </StudioActions>
      <PlaceRail label="Kütüphane bölümleri" places={places} value={queue ? 'queue' : place} onChange={(v) => (v === 'queue' ? c.setTab('queue') : (setPlace(v), c.setTab('library')))} />

      <section aria-label={queue ? 'İndirme kuyruğu' : 'Videolar'} className="min-w-0">
        {queue ? <Queue c={c} /> : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <SearchInput value={q} onChange={setQ} placeholder="Ad, kaynak ya da adres ara" className="w-full sm:w-72" />
              {platforms.length > 1 ? <select aria-label="Kaynak türü" value={platform} onChange={(e) => setPlatform(e.target.value)} className="st-input w-auto"><option value="all">Tüm kaynaklar</option>{platforms.map((p) => <option key={p} value={p}>{kindLabel(fmt.platform, p)}</option>)}</select> : null}
              <select aria-label="Sıralama" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="st-input w-auto"><option value="new">En yeni</option><option value="old">En eski</option><option value="name">Ada göre</option><option value="size">Boyuta göre</option></select>
              <ViewSwitch value={view} onChange={setView} />
            </div>
            {c.loadError ? <div className="st-panel"><ErrorState title="Kütüphane yüklenemedi" text={c.loadError} onRetry={() => void c.load()} /></div>
              : c.loading ? <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[230px]" />)}</div>
                : !list.length ? (
                  <div className="st-panel">{c.items.length ? <EmptyState icon={SearchX} title="Eşleşen video yok" text="Aramayı ya da süzgeçleri değiştirin." action={<Button size="sm" onClick={() => (setQ(''), setPlatform('all'), setPlace('all'))}>Süzgeçleri temizle</Button>} /> : <EmptyState icon={Film} title="Kütüphane boş" text="Kendi videonuzu yükleyin ya da doğrudan dosya bağlantısı ekleyin." action={<Button icon={Plus} onClick={add}>Ekle</Button>} />}</div>
                ) : view === 'grid' ? (
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4 max-sm:grid-cols-2 max-sm:gap-3">
                    {list.map((r) => (
                      <li key={r.id} className="min-w-0">
                        <button type="button" onClick={() => setOpen(r.id)} className="st-tile block w-full rounded-xl">
                          <Thumb src={posterOf(r)} icon={Film} className="aspect-video w-full">{r.durationMs ? <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-white">{fmt.duration(r.durationMs)}</span> : null}</Thumb>
                          <span className="block p-3"><span className="st-h3 line-clamp-2 [overflow-wrap:anywhere]">{nameOf(r)}</span><span className="st-meta mt-0.5 block truncate">{[r.sourceName || kindLabel(fmt.platform, r.platform), r.fileSizeBytes ? fmt.bytes(r.fileSizeBytes) : null].filter(Boolean).join(' · ')}</span><span className="mt-2 flex flex-wrap gap-1.5"><Pill tone={rights(r.rightsStatus)[1]}>{rights(r.rightsStatus)[0]}</Pill>{status(r.status)[1] === 'ok' ? null : <Pill tone={status(r.status)[1]}>{status(r.status)[0]}</Pill>}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="st-panel overflow-hidden">
                    <table className="w-full table-fixed text-left text-[14px]">
                      <thead className="text-[13px] text-[rgb(var(--color-muted))] [&_th]:h-10 [&_th]:px-3 [&_th]:font-medium"><tr><th className="!pl-4">Ad</th><th className="w-40 max-2xl:hidden">Tür</th><th className="w-24 max-xl:hidden">Boyut</th><th className="w-20 max-[1399px]:hidden">Süre</th><th className="w-32 max-sm:hidden">Hak</th><th className="w-32 max-xl:hidden">Durum</th><th className="w-44 max-2xl:hidden">Eklendi</th></tr></thead>
                      <tbody className="[&_td]:px-3 [&_td]:py-2.5">
                        {list.map((r) => (
                          <tr key={r.id} className="border-t border-[rgb(var(--border-subtle))] hover:bg-[rgb(var(--bg-subtle))]">
                            <td className="!pl-4"><button type="button" onClick={() => setOpen(r.id)} className="flex w-full min-w-0 items-center gap-3 text-left"><Thumb src={posterOf(r)} icon={Film} className="h-11 w-[78px] shrink-0 rounded-lg" /><span className="min-w-0"><span className="st-h3 block truncate hover:underline">{nameOf(r)}</span><span className="st-meta block truncate">{r.sourceName || r.sourceUsername || r.originalUrl}</span><span className="mt-1 block sm:hidden"><Pill tone={rights(r.rightsStatus)[1]}>{rights(r.rightsStatus)[0]}</Pill></span></span></button></td>
                            <td className="truncate max-2xl:hidden">{kindLabel(fmt.platform, r.platform)}</td>
                            <td className="tabular-nums max-xl:hidden">{fmt.bytes(r.fileSizeBytes)}</td>
                            <td className="tabular-nums max-[1399px]:hidden">{fmt.duration(r.durationMs)}</td>
                            <td className="max-sm:hidden"><Pill tone={rights(r.rightsStatus)[1]}>{rights(r.rightsStatus)[0]}</Pill></td>
                            <td className="max-xl:hidden"><Pill tone={status(r.status)[1]}>{status(r.status)[0]}</Pill></td>
                            <td className="truncate text-[rgb(var(--color-muted))] max-2xl:hidden">{fmt.when(r.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            {ok && c.total > c.items.length ? <p className="st-meta mt-4 text-center">En yeni {c.items.length} video gösteriliyor, toplam {c.total}.</p> : null}
          </>
        )}
      </section>

      <Drawer open={Boolean(open)} onClose={() => setOpen(null)} title="Video ayrıntısı" footer={open ? <>{/^https?:\/\//i.test(open.originalUrl ?? '') ? <a href={open.originalUrl} target="_blank" rel="noreferrer" className={btn('secondary')}><ExternalLink aria-hidden="true" /> Kaynağa git</a> : null}{retry(open)}</> : undefined}>
        {open ? (
          <>
            {src ? <video key={open.id} src={src} poster={open.posterPublicUrl ?? undefined} controls playsInline preload="metadata" className="aspect-video w-full rounded-lg bg-black object-contain" /> : <Thumb src={posterOf(open)} icon={Play} className="aspect-video w-full rounded-lg" />}
            {src ? null : <p className="st-meta mt-2">Oynatma dosyası henüz yok.</p>}
            <h3 className="st-h2 mt-4 break-words [overflow-wrap:anywhere]">{nameOf(open)}</h3>
            {okRights(open) ? null : <Note tone="warn" className="mt-3"><p className="font-semibold">{open.rightsStatus === 'EMBED_ONLY' ? 'Bu video yalnız gömülerek kullanılabilir' : 'Yayın hakkı onaylı değil'}</p><p>Hak doğrulanmadan bu video üretimde kullanılamaz.</p></Note>}
            <div className="mt-2">
              <Facts rows={[['Yayın hakkı', rights(open.rightsStatus)[0]], ['Durum', status(open.status)[0]], ['Tür', kindLabel(fmt.platform, open.platform)], ['Kaynak', open.sourceName || open.sourceUsername || '—'], ['Boyut', fmt.bytes(open.fileSizeBytes)], ['Süre', fmt.duration(open.durationMs)], ['Dosya', open.originalStorageKey ? 'Depoda' : 'Depoda yok'], ['Dosya doğrulaması', open.contentHash ? 'Var' : 'Yok'], ['Eklendi', fmt.when(open.createdAt)], ['Adres', open.originalUrl]]} />
            </div>
          </>
        ) : null}
      </Drawer>
      <AddDrawer c={c} />
    </div>
  )
}

function Queue({ c }: { c: VideoLibraryCtl }) {
  if (c.jobsError) return <div className="st-panel"><ErrorState title="Kuyruk yüklenemedi" text={c.jobsError} onRetry={() => void c.loadJobs()} /></div>
  if (c.jobsLoading) return <Skeleton className="h-40" />
  if (!c.jobs.length) return <div className="st-panel"><EmptyState icon={Clock} title="Kuyruk boş" text="Kuyruğa alınan indirmeler burada izlenir." /></div>
  return (
    <ul className="st-panel divide-y divide-[rgb(var(--border-subtle))]">
      {c.jobs.map((j) => (
        <li key={j.id} className="flex items-start gap-3 px-4 py-3">
          <Download className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="st-h3 truncate">{j.title || j.sourceUrl || j.itemId}</p>
            <p className="st-meta truncate">{[kindLabel(c.fmt.platform, j.platform), `${j.attempts}. deneme`, j.finishedAt ? `Bitti: ${c.fmt.when(j.finishedAt)}` : j.startedAt ? `Başladı: ${c.fmt.when(j.startedAt)}` : `Eklendi: ${c.fmt.when(j.createdAt)}`].join(' · ')}</p>
            <p className="st-meta truncate">{j.sourceUrl || j.originalUrl}</p>
            {j.errorCode ? <p className="mt-1 text-[13px] text-[rgb(var(--st-err))]">{j.lastError || 'İndirme tamamlanamadı'} <span className="opacity-75">({j.errorCode})</span></p> : null}
          </div>
          <Pill tone={status(j.status)[1]}>{status(j.status)[0]}</Pill>
        </li>
      ))}
    </ul>
  )
}

function AddDrawer({ c }: { c: VideoLibraryCtl }) {
  const [way, setWay] = useState<'file' | 'link'>('file')
  const [hot, setHot] = useState(false)
  const at = c.canCreate ? way : 'link'
  const busy = c.uploading || c.queueing || Boolean(c.directImportUrl)
  const picked = c.selectedDownloadableUrls.length
  return (
    <Drawer
      open={c.tab === 'add'}
      onClose={() => c.setTab('library')}
      title="Kütüphaneye ekle"
      width={560}
      footer={at === 'link' ? (c.canCreate && c.downloadableRows.length ? <Button variant="primary" icon={Download} busy={c.queueing} disabled={!picked || busy} onClick={() => void c.importSelectedNow()}>{`Seçilenleri ekle (${picked})`}</Button> : <Button variant="primary" icon={Search} busy={c.inspecting} disabled={!c.text.trim()} onClick={() => void c.inspect()}>İncele</Button>) : undefined}
    >
      {c.canCreate ? <Segmented label="Ekleme yolu" value={at} onChange={setWay} options={[{ id: 'file', label: 'Dosya yükle', icon: Upload }, { id: 'link', label: 'Bağlantı ekle', icon: ExternalLink }]} /> : null}
      {at === 'file' ? (
        <label
          onDragOver={(e) => (e.preventDefault(), setHot(true))}
          onDragLeave={() => setHot(false)}
          onDrop={(e) => {
            e.preventDefault()
            setHot(false)
            const f = e.dataTransfer.files[0]
            if (f && !busy && /\.(mp4|webm|mov|m4v)$/i.test(f.name)) void c.uploadOwnedFile(f)
          }}
          className={cn('mt-4 flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center focus-within:outline focus-within:outline-2 focus-within:outline-[rgb(var(--color-brand))]', hot ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-[rgb(var(--border-strong))]', busy && 'pointer-events-none opacity-60')}
        >
          {c.uploading ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" /> : <Upload className="h-7 w-7 text-[rgb(var(--color-muted))]" aria-hidden="true" />}
          <span className="st-h3">{c.uploading ? 'Yükleniyor' : 'Video seçin ya da buraya bırakın'}</span>
          <span className="st-meta">MP4, WebM, MOV ya da M4V. Yalnız kendi videonuzu yükleyin.</span>
          <input type="file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.webm,.mov,.m4v" className="sr-only" disabled={busy} onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void c.uploadOwnedFile(f)
          }} />
        </label>
      ) : (
        <div className="mt-4">
          <Field label="Video dosyasının adresi" hint="Her satıra bir adres. Yalnız doğrudan MP4, WebM, MOV ve M4V dosyaları alınır; sosyal medya ve YouTube videoları indirilmez."><textarea rows={4} spellCheck={false} placeholder="https://…" className="st-input" value={c.text} onChange={(e) => c.setText(e.target.value)} /></Field>
          {c.rows.length ? (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <h3 className="st-h3 mr-auto">{c.rows.length} adres incelendi</h3>
                <Button size="sm" variant="ghost" icon={RotateCcw} busy={c.inspecting} onClick={() => void c.inspect()}>Yeniden incele</Button>
                {c.downloadableRows.length > 1 ? <Button size="sm" variant="ghost" onClick={() => c.setSelected(picked ? {} : Object.fromEntries(c.downloadableRows.map((r) => [r.originalUrl, true])))}>{picked ? 'Seçimi kaldır' : 'Tümünü seç'}</Button> : null}
              </div>
              <ul className="mt-2 divide-y divide-[rgb(var(--border-subtle))]">
                {c.rows.map((r) => {
                  const can = r.downloadable && !r.error
                  return (
                    <li key={r.originalUrl} className="flex items-start gap-3 py-3">
                      <span className="flex h-11 w-4 shrink-0 items-center">{can ? <input type="checkbox" className="st-check" aria-label={`${r.title || r.originalUrl} seç`} checked={Boolean(c.selected[r.originalUrl])} onChange={(e) => c.setSelected((p) => ({ ...p, [r.originalUrl]: e.target.checked }))} /> : null}</span>
                      <Thumb src={r.thumbnailUrl} icon={Film} className="h-11 w-[78px] shrink-0 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <p className="st-h3 truncate">{r.title || kindLabel(c.fmt.platform, r.platform)}</p>
                        <p className="st-meta truncate">{r.originalUrl}</p>
                        <p className="mt-1 flex flex-wrap gap-1.5">{r.duplicate ? <Pill tone="warn">Zaten kütüphanede</Pill> : null}<Pill tone="warn">Hak belirsiz</Pill></p>
                        {can ? null : <p className="mt-1 text-[13px] text-[rgb(var(--st-err))]">{r.error || r.downloadMessage || 'Bu adres desteklenmiyor'}</p>}
                      </div>
                      {can && c.canCreate ? <Button size="sm" busy={c.directImportUrl === r.originalUrl} disabled={busy} onClick={() => void c.importDirectNow(r.originalUrl)}>Ekle</Button> : null}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : null}
        </div>
      )}
      <Note className="mt-4">Eklemek yayın izni vermez. Hakkı doğrulanmamış videolar üretimde kullanılamaz.</Note>
    </Drawer>
  )
}
