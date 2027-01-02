'use client'

/**
 * MEDYA KÜTÜPHANESİ (telefon) — görsel, video ve ses tek listede. Kaynaklar değişmez: video deposu, haber görselleri,
 * müzik deposu. Biri okunamazsa yalnız o kaynak hata gösterir. Seçilen varlık Kurgu projesine sunucu denetimiyle eklenir.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Download, ImageIcon, Link2, Music, Play, ShieldAlert, Upload, Video } from 'lucide-react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { M_CARD, M_PRIMARY, M_SECONDARY, MInfo, MRow, MSection, MSheet, mChip } from '@/components/admin/mobile/mobileUi'
import { useKeptState } from '@/lib/admin/keptState'
import type { LibraryTrack } from '@/lib/reels/musicModel'
import { cn } from '@/lib/utils'
import { SearchInput } from '../../ui'
import type { VideoLibraryCtl } from './VideoLibraryV2'
import { audioItem, filterMedia, imageItem, mixKinds, videoItem, type MediaKind, type NewsImage, type PhoneMedia, type RightState } from './phoneMedia'

const KINDS: Array<{ id: MediaKind | 'all'; label: string }> = [{ id: 'all', label: 'Tümü' }, { id: 'image', label: 'Görsel' }, { id: 'video', label: 'Video' }, { id: 'audio', label: 'Ses' }]
const ICON = { image: ImageIcon, video: Video, audio: Music }
const KIND_LABEL = { image: 'Görsel', video: 'Video', audio: 'Ses' }
const STEP = 24
type Load<T> = { data: T[]; state: 'yukleniyor' | 'hazir' | 'hata'; error?: string }

function useSource<T>(path: string, pick: (d: Record<string, unknown>) => T[], on = true) {
  const [s, set] = useState<Load<T>>({ data: [], state: 'yukleniyor' })
  const ticket = useRef(0)
  const load = useCallback(async () => {
    const mine = ++ticket.current
    set((p) => ({ ...p, state: 'yukleniyor' }))
    const r = await reelsCall<Record<string, unknown>>('GET', path)
    if (mine !== ticket.current) return
    set(r.ok ? { data: pick(r.data), state: 'hazir' } : { data: [], state: 'hata', error: r.status === 403 ? 'Bu kaynağı görme yetkin yok.' : r.error })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path])
  useEffect(() => {
    if (on) void load()
    return () => void ticket.current++
  }, [load, on])
  return { ...s, load }
}

export function PhoneLibrary({ c }: { c: VideoLibraryCtl }) {
  const [kind, setKind] = useKeptState<MediaKind | 'all'>('telefon-kutuphane:tur', 'all')
  const [right, setRight] = useKeptState<RightState | 'all'>('telefon-kutuphane:hak', 'all')
  const [q, setQ] = useKeptState<string>('telefon-kutuphane:q', '')
  const [asked, setAsked] = useState(q)
  const [limit, setLimit] = useState(STEP)
  const [openKey, setOpen] = useState<string | null>(null)
  // haber görselleri sunucuda aranır; yazarken her harfte istek gitmez
  useEffect(() => {
    const t = setTimeout(() => setAsked(q.trim()), 450)
    return () => clearTimeout(t)
  }, [q])
  const news = useSource<NewsImage>(`/api/admin/social/reels/news${asked.length > 1 ? `?q=${encodeURIComponent(asked)}` : ''}`, (d) => (d.items as NewsImage[]) ?? [])
  const music = useSource<LibraryTrack>('/api/admin/social/reels/music', (d) => (d.tracks as LibraryTrack[]) ?? [])
  const all = useMemo(() => mixKinds(news.data.flatMap((n) => imageItem(n) ?? []), c.items.map(videoItem), music.data.map(audioItem)), [c.items, news.data, music.data])
  const list = filterMedia(all, { kind, right, q })
  const n = (r: RightState) => filterMedia(all, { kind, right: r, q }).length
  const open = all.find((m) => m.key === openKey) ?? null
  const wanted = (k: MediaKind) => kind === 'all' || kind === k
  const loading = (wanted('video') && c.loading) || (wanted('image') && news.state === 'yukleniyor') || (wanted('audio') && music.state === 'yukleniyor')
  const failed = [
    wanted('video') && c.loadError ? { name: 'Videolar', error: c.loadError, retry: c.load } : null,
    wanted('image') && news.state === 'hata' ? { name: 'Haber görselleri', error: news.error, retry: news.load } : null,
    wanted('audio') && music.state === 'hata' ? { name: 'Müzik deposu', error: music.error, retry: music.load } : null,
  ].filter((x) => x !== null)

  return (
    <div className="space-y-4 pb-4 lg:hidden">
      <div role="radiogroup" aria-label="Medya türü" className="grid grid-cols-4 gap-2">
        {KINDS.map((k) => <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => (setKind(k.id), setLimit(STEP))} className={cn(mChip(kind === k.id), '!px-1')}>{k.label}</button>)}
      </div>
      <SearchInput value={q} onChange={(v) => (setQ(v), setLimit(STEP))} placeholder="Dosya, haber ya da kaynak ara" label="Medya ara" />
      {failed.map((f) => (
        <div key={f.name} role="alert" className={cn(M_CARD, 'flex items-center gap-3 p-3')}>
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-[#EDB64F]" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-[14px]"><b>{f.name} okunamadı.</b> {f.error}</p>
          <button type="button" onClick={() => void f.retry()} className={cn(M_SECONDARY, 'min-h-11 shrink-0')}>Yeniden dene</button>
        </div>
      ))}
      {list.length ? (
        <>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {list.slice(0, limit).map((m) => <li key={m.key} className="min-w-0"><Tile m={m} onOpen={() => setOpen(m.key)} /></li>)}
          </ul>
          {limit < list.length ? <button type="button" onClick={() => setLimit((v) => v + STEP)} className={cn(M_SECONDARY, 'w-full')}>Daha fazla göster ({list.length - limit})</button> : null}
        </>
      ) : loading ? (
        <div role="status" aria-label="Medya yükleniyor" className="grid grid-cols-3 gap-2">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-[rgb(var(--color-surface))] motion-reduce:animate-none" />)}</div>
      ) : failed.length ? null : (
        <p className="py-8 text-center text-[15px] text-[rgb(var(--color-muted))]">{q || right !== 'all' ? 'Eşleşen medya yok. Aramayı ya da hak süzgecini değiştir.' : 'Burada henüz medya yok. «Medya yükle» ile başla.'}</p>
      )}
      <MSection title="Hak durumu">
        <div className="space-y-2">
          {([['ok', 'Kullanılabilir', 'Hakkı kayıtlı ve hazır, projeye eklenebilir', CheckCircle2], ['unknown', 'Hak belirsiz', 'Görünür ama projeye eklenemez', ShieldAlert]] as const).map(([id, title, desc, Icon]) => (
            <button key={id} type="button" aria-pressed={right === id} onClick={() => (setRight(right === id ? 'all' : id), setLimit(STEP))} className={cn(M_CARD, 'flex min-h-[60px] w-full items-center gap-3 px-3 text-left', right === id && 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]')}>
              <Icon className={cn('h-5 w-5 shrink-0', id === 'ok' ? 'text-emerald-600 dark:text-[#39B98A]' : 'text-amber-600 dark:text-[#EDB64F]')} aria-hidden="true" />
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{title}</span><span className="block text-[13px] text-[rgb(var(--color-muted))]">{desc}</span></span>
              <span className="text-[15px] font-semibold tabular-nums">{loading ? '…' : n(id)}</span>
            </button>
          ))}
        </div>
      </MSection>
      {c.canCreate ? <button type="button" onClick={() => c.setTab('add')} className={cn(M_PRIMARY, 'w-full')}><Upload className="h-5 w-5" aria-hidden="true" /> Medya yükle</button> : null}
      <MSection title="Diğer işlemler">
        <div className="space-y-2">
          <MRow href="/admin/olustur/medya" icon={ImageIcon} title="Fotoğraf çek ya da yükle" desc="Fotoğraf yeni haber taslağına eklenir" />
          <MRow href="/admin/media-studio/reels/ayarlar" icon={Music} title="Müzik yükle" desc="Müzik deposu ve kategori sesleri" />
          <MRow href="/admin/media-studio" icon={Link2} title="Bağlantıdan içe aktar" desc="Haber sayfasındaki metin ve medya" />
          <MRow href="/admin/media-studio/jobs" icon={Download} title="İndirmeler" desc="Süren ve biten indirmeler" />
        </div>
      </MSection>
      {open ? <Detail m={open} c={c} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}

function Tile({ m, onOpen }: { m: PhoneMedia; onOpen: () => void }) {
  const [bad, setBad] = useState(false)
  const Icon = ICON[m.kind]
  return (
    <button type="button" onClick={onOpen} aria-label={`${m.title}, ${KIND_LABEL[m.kind]}, ${m.rightLabel}`} className="block w-full text-left">
      <span className={cn(M_CARD, 'relative flex aspect-square items-center justify-center overflow-hidden')}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {m.thumb && !bad ? <img src={m.thumb} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} className="h-full w-full object-cover" /> : <Icon className="h-8 w-8 text-[rgb(var(--color-muted))]" aria-hidden="true" />}
        {m.durationMs ? <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 text-[12px] font-semibold tabular-nums text-white">{clock(m.durationMs)}</span> : null}
        {m.right === 'unknown' ? <span className="absolute left-1 top-1 rounded-full bg-black/75 p-1"><ShieldAlert className="h-4 w-4 text-[#EDB64F]" aria-hidden="true" /></span> : null}
      </span>
      <span className="mt-1 block truncate text-[13px] font-medium">{m.title}</span>
      <span className="block text-[12px] text-[rgb(var(--color-muted))]">{KIND_LABEL[m.kind]}</span>
    </button>
  )
}
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

type Project = { id: string; title: string }
function Detail({ m, c, onClose }: { m: PhoneMedia; c: VideoLibraryCtl; onClose: () => void }) {
  const router = useRouter()
  const [picking, setPicking] = useState(false)
  const [play, setPlay] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const projects = useSource<Project>('/api/admin/video/projects', (d) => (d.projects as Project[]) ?? [], picking)
  // çift dokunuş ya da yanıtı kaybolan istek ikinci proje açmaz: kimliği telefon verir
  const fresh = useRef(`ep${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`)
  const add = async (id: string | null) => {
    if (busy) return
    setBusy(id ?? 'yeni')
    setError(null)
    let target = id
    if (!target) {
      const made = await reelsCall<{ project: Project }>('POST', '/api/admin/video/projects', { id: fresh.current, title: m.title.slice(0, 60), aspect: '9:16' })
      if (!made.ok) return setBusy(null), setError(made.error)
      target = made.data.project.id
    }
    const r = await reelsCall('POST', `/api/admin/video/projects/${target}/assets`, { action: 'add', ...m.add })
    if (!r.ok) return setBusy(null), setError(r.error)
    router.push(`/admin/video?e=${target}`)
  }
  const rows: Array<[string, string]> = [
    ['Kaynak', m.source],
    ['Hak', m.rightLabel],
    ['Biçim', m.format ?? 'Kayıtlı değil'],
    ...(m.kind === 'image' ? [] : [['Süre', m.durationMs ? clock(m.durationMs) : 'Kayıtlı değil'] as [string, string]]),
    ['Boyut', m.bytes ? c.fmt.bytes(m.bytes) : 'Kayıtlı değil'],
  ]
  return (
    <MSheet
      title={picking ? 'Hangi projeye?' : m.title}
      onClose={onClose}
      footer={picking ? <button type="button" onClick={() => setPicking(false)} className={cn(M_SECONDARY, 'w-full')}>Ayrıntıya dön</button> : <button type="button" disabled={!!m.blocked} onClick={() => setPicking(true)} className={cn(M_PRIMARY, 'w-full')}>{m.kind === 'image' ? 'Haberin medyasını projeye ekle' : 'Projeye ekle'}</button>}
    >
      {picking ? (
        <div className="space-y-2">
          {error ? <p role="alert" className="text-[14px] text-red-700 dark:text-red-300">Eklenemedi: {error}</p> : null}
          <button type="button" disabled={!!busy} onClick={() => void add(null)} className={cn(M_PRIMARY, 'w-full')}>{busy === 'yeni' ? 'Ekleniyor' : 'Yeni projeye ekle'}</button>
          {projects.state === 'yukleniyor' ? <p role="status" className="py-4 text-[14px]">Projeler yükleniyor</p> : projects.state === 'hata' ? <p role="alert" className="py-2 text-[14px]">Projeler okunamadı. {projects.error} <button type="button" onClick={() => void projects.load()} className="min-h-11 font-semibold text-[rgb(var(--text-link))]">Yeniden dene</button></p> : (
            <ul className={cn(M_CARD, 'divide-y divide-[rgb(var(--color-border))] empty:hidden')}>
              {projects.data.slice(0, 20).map((p) => <li key={p.id}><button type="button" disabled={!!busy} onClick={() => void add(p.id)} className="flex min-h-12 w-full items-center px-3 text-left text-[15px] disabled:opacity-50"><span className="truncate">{busy === p.id ? 'Ekleniyor' : p.title}</span></button></li>)}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {m.kind === 'audio' ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            m.url ? <audio src={m.url} controls preload="none" className="w-full" /> : null
          ) : m.kind === 'video' && m.url && play ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={m.url} poster={m.thumb ?? undefined} controls autoPlay playsInline className="max-h-[40dvh] w-full rounded-xl bg-black" />
          ) : (
            <div className="relative flex min-h-32 items-center justify-center overflow-hidden rounded-xl bg-[rgb(var(--color-surface))]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {m.thumb ? <img src={m.thumb} alt={m.title} className="max-h-[40dvh] w-full object-contain" /> : m.kind === 'video' && m.url ? null : <Video className="h-8 w-8 text-[rgb(var(--color-muted))]" aria-hidden="true" />}
              {m.kind === 'video' && m.url ? <button type="button" onClick={() => setPlay(true)} aria-label="Oynat" className="absolute flex h-14 w-14 items-center justify-center rounded-full bg-black/70 text-white"><Play className="h-6 w-6" aria-hidden="true" /></button> : null}
            </div>
          )}
          <dl className={cn(M_CARD, 'divide-y divide-[rgb(var(--color-border))] px-3 text-[14px]')}>
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-[rgb(var(--color-muted))]">{k}</dt><dd className="min-w-0 break-words text-right font-medium">{v}</dd></div>)}
          </dl>
          {m.blocked ? <MInfo tone="warn" title="Projeye eklenemez">{m.blocked}</MInfo> : null}
        </div>
      )}
    </MSheet>
  )
}
