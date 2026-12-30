'use client'

/** «Nerede üretilsin?»: üretim yeri (bağlı servisler, Kaggle, ekran kartı), servis seçimi ve okuma sesi. Seçimler AiStudio.tsx'te araç başına saklanır. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Cloud, Cpu, FlaskConical, Mic2, Zap, type LucideIcon } from 'lucide-react'
import { reelsCall, voiceLabel, type VoicesResponse } from '@/components/admin/social/reelsApi'
import type { TtsUsage } from '@/components/admin/social/TtsUsageMeters'
import { useVoicePlayer } from '@/components/admin/social/useVoicePlayer'
import { L, num, unitLabel } from '@/components/admin/apiMerkezi/client'
import { WAITS, type FreeCapacity as Free } from '@/lib/aiStudio/freeCapacity'
import type { EngineKind, MediaKind } from '@/lib/apiCenter/media'
import { voiceReason, type ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { cn } from '@/lib/utils'
import { Button, Drawer, ErrorState, Note, Skeleton } from '../../ui'
import { CardPlace, cardLabel, type CardChoice } from './CardPlace'
import { voiceRows, VoiceBrowser, type VoiceRow } from './VoiceBrowser'

export type Place = 'api' | 'modal' | 'kaggle' | 'gpu'
export type PlacePick = { place: Place; provider: string }
/** Seçilen yer bugün üretemiyorsa nedeni; başka yere sessizce geçilmez. */
export const PLACE_BLOCK: Record<Place, string | null> = {
  api: null,
  modal: null,
  kaggle: 'Kaggle henüz stüdyoya bağlı değil; bu seçimle üretim yapılamaz.',
  gpu: null,
}
const PLACES: ReadonlyArray<{ id: Place; name: string; sub: string; icon: LucideIcon; tint: string }> = [
  { id: 'api', name: 'Ücretsiz API', sub: 'Bağlı servisler', icon: Cloud, tint: 'text-[rgb(var(--st-src-api))]' },
  { id: 'modal', name: 'Modal', sub: 'Kendi modellerimiz', icon: Zap, tint: 'text-[rgb(var(--st-src-modal))]' },
  { id: 'kaggle', name: 'Kaggle', sub: 'Bağlı değil', icon: FlaskConical, tint: 'text-[rgb(var(--st-src-kaggle))]' },
  { id: 'gpu', name: 'Ekran kartı', sub: 'Kiralık, ücretli', icon: Cpu, tint: 'text-[rgb(var(--st-src-gpu))]' },
]
const WAIT: Record<string, string> = {
  QUOTA_EXHAUSTED: 'Hak bitti; iş sırada bekler, yenilenince üretilir', RATE_LIMITED: 'Servis dolu; iş sırada bekler', CIRCUIT_OPEN: 'Servis yanıt vermiyor; iş sırada bekler',
}
const box = 'mt-2 rounded-[14px] bg-[rgb(var(--color-surface))] p-1.5'

function Row({ on, name, note, tag, warn, off, onClick }: { on: boolean; name: string; note?: string; tag?: string; warn?: boolean; off?: boolean; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} disabled={off} onClick={onClick} className="flex min-h-[50px] w-full items-center gap-3 rounded-[10px] px-2.5 py-1.5 text-left enabled:hover:bg-[rgb(var(--st-hover))] disabled:cursor-not-allowed disabled:opacity-60">
      <span aria-hidden="true" className={cn('h-4 w-4 shrink-0 rounded-full', on ? 'border-[5px] border-[rgb(var(--st-accent))]' : 'border-2 border-[rgb(var(--border-strong))]')} />
      <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium text-[rgb(var(--color-text))]">{name}</span>{note ? <span className="block text-[12.5px] leading-4 text-[rgb(var(--color-muted))]">{note}</span> : null}</span>
      {tag ? <span className={cn('max-w-[45%] shrink-0 text-right text-[12.5px] leading-4 tabular-nums', warn ? 'text-[rgb(var(--st-warn))]' : 'text-[rgb(var(--color-muted))]')}>{tag}</span> : null}
    </button>
  )
}

function Services({ kind, free, provider, onProvider, paidName }: { kind: EngineKind | null; free: Free; provider: string; onProvider: (id: string) => void; paidName: string | null }) {
  // Üretebilen önce, sırada bekleten sonra; hiç üretemeyen en altta ve seçilemez.
  const usable = (p: EngineKind['providers'][number]) => (p.ready ? 0 : WAITS.includes(p.reason ?? '') ? 1 : 2)
  const modal = kind?.providers.some((p) => p.id === 'modal' && p.ready)
  const list = (kind?.providers ?? []).filter((p) => p.id !== 'modal').sort((a, b) => usable(a) - usable(b))
  if (paidName) return <p className={cn(box, 'px-3 py-2.5 text-[13px] text-[rgb(var(--color-body))]')}>Bu iş için {paidName} seçili.</p>
  if (free.reason === 'NO_FREE_SERVICE') return <p className={cn(box, 'px-3 py-2.5 text-[13px] text-[rgb(var(--color-body))]')}>Bağlı servislerde bu işi yapan yok.</p>
  return (
    <div className={box}>
      {list.length || modal ? (
        <div role="radiogroup" aria-label="Servis">
          <Row on={!provider} name="Otomatik" note={modal ? 'Hakkı olan servis seçilir; hiçbiri yoksa Modal kullanılır' : 'Hakkı olan servis kendiliğinden seçilir'} onClick={() => onProvider('')} />
          {list.map((p) => (
            <Row
              key={p.id} on={provider === p.id} name={p.name} warn={!p.ready} off={usable(p) === 2} onClick={() => onProvider(p.id)}
              note={p.ready ? p.models.join(', ') : WAIT[p.reason ?? ''] ?? L(p.reason)}
              tag={p.quotas.length ? p.quotas.map((q) => `${num(q.remaining, 1)} / ${num(q.limit, 1)} ${unitLabel(q.metric)}`).join(', ') : undefined}
            />
          ))}
        </div>
      ) : null}
      {free.missing.length ? <p className="px-2.5 py-2 text-[13px] text-[rgb(var(--color-body))]">Bağlı servis yok: {free.missing.join(', ')}. <Link href="/admin/api-merkezi/gorsel-video" className="st-link text-[13px]">API Merkezi’nden bağlayın</Link></p> : null}
    </div>
  )
}

/** Modal'ın bu araçtaki durumu. `none`: bu iş için modelimiz yok; `off`: hesap bağlı değil. */
export type ModalState = 'ready' | 'wait' | 'off' | 'none'
const MODAL_KINDS: ReadonlyArray<MediaKind | null> = ['image', 'video', 'music']
export function modalState(kindId: MediaKind | null, kind: EngineKind | null): ModalState {
  if (!MODAL_KINDS.includes(kindId)) return 'none'
  const p = kind?.providers.find((x) => x.id === 'modal')
  return !p ? 'off' : p.ready ? 'ready' : WAITS.includes(p.reason ?? '') ? 'wait' : 'off'
}
export const MODAL_BLOCK: Record<ModalState, string | null> = {
  ready: null, wait: null, off: 'Modal henüz bağlı değil; bu seçimle üretim yapılamaz.', none: 'Modal’da bu araç için model yok; başka bir üretim yeri seçin.',
}
const MODAL_LABEL: Record<ModalState, string> = { ready: 'Hazır', wait: 'Sırada bekler', off: 'Bağlı değil', none: 'Bu araçta yok' }
function ModalPlace({ state, kind }: { state: ModalState; kind: EngineKind | null }) {
  const p = kind?.providers.find((x) => x.id === 'modal')
  const q = p?.quotas[0]
  return (
    <div className={cn(box, 'space-y-1 px-3 py-2.5 text-[13px] text-[rgb(var(--color-body))]')}>
      {state === 'none' ? <p>{MODAL_BLOCK.none}</p> : state === 'off' || !p ? <p>Modal henüz bağlı değil. Bağlanınca görsel, video ve müzik kendi modellerimizle, aylık krediden üretilir. <Link href="/admin/api-merkezi/ai-servisleri" className="st-link text-[13px]">API Merkezi’nden bağlayın</Link></p> : (
        <>
          <p className="flex justify-between gap-3"><span className="font-medium text-[rgb(var(--color-text))]">{p.models.join(', ')}</span>{q ? <span className="shrink-0 tabular-nums">{num(q.remaining, 2)} / {num(q.limit, 2)} $ kaldı</span> : null}</p>
          <p>{state === 'wait' ? WAIT[p.reason ?? ''] ?? L(p.reason) : 'Kart yalnız bu iş için açılır ve bitince kapanır. İlk iş birkaç dakika sürebilir.'}</p>
        </>
      )}
    </div>
  )
}

export function SourcePicker({ free, engineOff, kind, modal, card, busy, post, pick, onPick, paidName, planned, voice }: {
  /** Ücretsiz motorun bu araçtaki durumu; motor kapalıysa null */
  free: Free | null
  /** Motor kapalıyken geçerli olan eski üretim sunucusunun durumu */
  engineOff: { label: string; text: string }
  kind: EngineKind | null
  modal: ModalState
  card: CardChoice
  busy: string | null
  post: (body: Record<string, unknown>, label: string) => Promise<Record<string, unknown> | null>
  pick: PlacePick
  onPick: (p: PlacePick) => void
  paidName: string | null
  planned?: string
  /** Yalnız sesle çalışan araç: servis yerine okuma sesi seçilir */
  voice?: React.ReactNode
}) {
  const state = planned ? 'Henüz kurulmadı' : pick.place === 'kaggle' ? 'Bağlı değil' : !free ? engineOff.label : pick.place === 'modal' ? MODAL_LABEL[modal] : pick.place === 'gpu' ? cardLabel(card) : free.reason === 'NO_FREE_SERVICE' ? 'Servis yok' : !free.ready ? 'Servis eksik' : free.reason ? 'Sırada bekler' : 'Hazır'
  return (
    <section aria-label="Üretim yeri">
      <div className="mb-2 flex items-baseline justify-between gap-3"><h2 className="text-[15px] font-semibold text-[rgb(var(--color-text))]">Nerede üretilsin?</h2><span data-ai-state className="text-[13px] text-[rgb(var(--color-muted))]">{state}</span></div>
      <div role="radiogroup" aria-label="Üretim yeri" className="grid grid-cols-2 gap-2">
        {PLACES.map((p) => {
          const on = pick.place === p.id
          return (
            <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => onPick({ ...pick, place: p.id })} className={cn('flex min-h-[84px] flex-col justify-between gap-2 rounded-[14px] p-[11px] text-left', on ? 'bg-[rgb(var(--st-brand-soft))] ring-[1.5px] ring-inset ring-[rgb(var(--st-accent))]' : 'bg-[rgb(var(--color-surface))] hover:bg-[rgb(var(--st-hover))]')}>
              <p.icon className={cn('h-5 w-5', p.tint)} strokeWidth={1.7} aria-hidden="true" />
              <span><span className="block text-[14px] font-semibold leading-tight text-[rgb(var(--color-text))]">{p.name}</span><span className="mt-0.5 block text-[12.5px] leading-4 text-[rgb(var(--color-body))]">{!free && p.id === 'api' ? 'Kapalı' : !free && p.id === 'gpu' ? engineOff.label : free && p.id === 'modal' && modal !== 'ready' ? MODAL_LABEL[modal] : p.id === 'gpu' && card.kind && card.view && card.view.cards[card.kind].status !== 'kapali' ? cardLabel(card) : p.sub}</span></span>
            </button>
          )
        })}
      </div>
      {planned ? <p className={cn(box, 'px-3 py-2.5 text-[13px] text-[rgb(var(--color-body))]')}>{planned}</p>
        : pick.place === 'kaggle' ? <p className={cn(box, 'px-3 py-2.5 text-[13px] text-[rgb(var(--color-body))]')}>Kaggle bağlantısı henüz kurulmadı. Bağlanınca haftalık ücretsiz süreniz burada görünecek.</p>
        : pick.place === 'modal' && free ? <ModalPlace state={modal} kind={kind} />
        : pick.place === 'gpu' && free ? <CardPlace choice={card} busy={busy} post={post} />
        : !free ? <p className={cn(box, 'px-3 py-2.5 text-[13px] text-[rgb(var(--color-body))]')}>{engineOff.text}</p>
        : voice ?? <Services kind={kind} free={free} provider={pick.provider} onProvider={(provider) => onPick({ ...pick, provider })} paidName={paidName} />}
    </section>
  )
}

/* ── Okuma sesi ────────────────────────────────────────────────────────── */
/** Sesler yalnız gerektiğinde ve bir kez okunur; sağlayıcıya çağrı yapılmaz. */
function useVoices(active: boolean) {
  const [voices, setVoices] = useState<VoicesResponse | null>(null)
  const [usage, setUsage] = useState<TtsUsage | null>(null)
  const [api, setApi] = useState<ApiVoicesResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setError(null)
    await Promise.all([
      reelsCall<VoicesResponse>('GET', '/api/admin/social/reels/voices').then((r) => (r.ok ? setVoices(r.data) : setError(r.error))),
      reelsCall<{ usage: TtsUsage }>('GET', '/api/admin/social/reels/tts-usage').then((r) => { if (r.ok) setUsage(r.data.usage) }),
      reelsCall<ApiVoicesResponse>('GET', '/api/admin/social/reels/api-voices').then((r) => (r.ok ? setApi(r.data) : setError(r.error))),
    ])
  }, [])
  useEffect(() => { if (active) void load() }, [active, load])
  const rows = useMemo(() => voiceRows(voices?.voices ?? [], usage, api), [voices, usage, api])
  return { rows, main: voices?.effective.voice ?? null, ready: !!voices, error, load }
}
const nameOf = (rows: VoiceRow[], name: string) => {
  const r = rows.find((x) => x.name === name)
  return r ? `${r.label}, ${r.providerName}` : voiceLabel(name)
}

/** `list`: seslendirme aracında sağlayıcılar satır satır; öbür araçlarda tek satır ve «Değiştir». */
export function SpeechVoice({ value, onChange, list }: { value: string; onChange: (v: string) => void; list?: boolean }) {
  const v = useVoices(true)
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const player = useVoicePlayer({ onError: setErr, onSpent: () => undefined })
  const at = v.rows.find((r) => r.name === value)
  const main = v.main ? nameOf(v.rows, v.main) : v.ready ? 'seçilmemiş' : 'okunuyor'
  const providers = useMemo(() => {
    const m = new Map<string, { id: string; name: string; n: number; ready: number; left: string; reason: string | null }>()
    for (const r of v.rows) {
      const p = m.get(r.provider) ?? { id: r.provider, name: r.providerName, n: 0, ready: 0, left: r.left, reason: r.blocked }
      p.n++
      if (!r.blocked) p.ready++
      m.set(r.provider, p)
    }
    return [...m.values()].sort((a, b) => Number(!a.ready) - Number(!b.ready))
  }, [v.rows])
  const shown = all ? providers : providers.slice(0, 3)
  const drawer = (
    <Drawer open={open !== null} onClose={() => (player.playing && void player.listen(player.playing, { voice: '' }), setOpen(null))} title="Okuma sesi" width={620}>
      {err ? <Note tone="err" className="mb-3">{err}</Note> : null}
      {v.error && !v.rows.length ? <ErrorState compact text={v.error} onRetry={() => void v.load()} /> : !v.rows.length ? <Skeleton className="h-64" /> : (
        <VoiceBrowser key={open} startProvider={open ?? ''} rows={v.rows} idPrefix="studyo" selected={value} actionLabel="Seç" onAction={(r) => (onChange(r.name), setOpen(null))} player={{ playing: player.playing, loaded: player.loaded, listen: (id, voice) => void player.listen(id, { voice }) }} />
      )}
    </Drawer>
  )
  if (!list)
    return (
      <div>
        <span className="st-label">Okuma sesi</span>
        <div className="flex min-h-[52px] items-center gap-3 rounded-[14px] bg-[rgb(var(--color-surface))] px-3 py-2">
          <Mic2 className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
          <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium text-[rgb(var(--color-text))]">{value ? nameOf(v.rows, value) : 'Genel ses'}</span><span className="block truncate text-[12.5px] text-[rgb(var(--color-muted))]">{value ? (at?.blocked ? `${voiceReason(at.blocked)}; yerine yedek ses okur` : 'Yalnız bu işte') : main}</span></span>
          {value ? <Button size="sm" variant="ghost" onClick={() => onChange('')}>Genel ses</Button> : null}
          <Button size="sm" onClick={() => setOpen('')}>Değiştir</Button>
        </div>
        {drawer}
      </div>
    )
  return (
    <div className={box}>
      <div role="radiogroup" aria-label="Okuyan ses">
        <Row on={!value} name="Genel ses" note={main} onClick={() => onChange('')} />
        {shown.map((p) => {
          const on = at?.provider === p.id
          return <Row key={p.id} on={on} name={p.name} warn={!p.ready} note={on ? `${at!.label}${at!.blocked ? '; yerine yedek ses okur' : ''}` : `${p.n} ses, seçmek için açın`} tag={p.ready ? (p.id === 'google' ? 'Aylık hak' : p.left) : voiceReason(p.reason ?? '')} onClick={() => setOpen(p.id)} />
        })}
      </div>
      {v.error ? <p className="px-2.5 py-2 text-[13px] text-[rgb(var(--st-warn))]">Ses listesi okunamadı: {v.error}</p> : null}
      <div className="flex gap-1 px-1 pb-1">
        {providers.length > 3 ? <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? 'Daha az göster' : `${providers.length - 3} sağlayıcı daha`}</Button> : null}
        <Button size="sm" variant="ghost" onClick={() => setOpen('')}>Bütün sesler</Button>
      </div>
      {drawer}
    </div>
  )
}
