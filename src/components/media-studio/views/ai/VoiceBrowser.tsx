'use client'

/** Seslendirme ayarları › bütün sesler (Google + API Merkezi), kalan kotalar, süzme ve kategoriye verme. Durum VoiceSettingsV2'de. */
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, Mic2 } from 'lucide-react'
import { GENDER_TEXT, TIER_TEXT, voiceLabel, type VoiceInfo } from '@/components/admin/social/reelsApi'
import { shortChars, type TtsUsage } from '@/components/admin/social/TtsUsageMeters'
import { visibleTtsTiers } from '@/lib/reels/ttsQuotaRules'
import { LICENCE_TEXT, quotaPeriod, quotaUnit, voiceReason, type ApiProviderInfo, type ApiQuotaInfo, type ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { cn } from '@/lib/utils'
import { Button, Drawer, EmptyState, Note, Pill, SearchInput, Segmented } from '../../ui'
import { ListenButton } from './voiceBits'

export type VoiceRow = { name: string; label: string; provider: string; providerName: string; detail: string; gender: 'FEMALE' | 'MALE' | 'UNKNOWN'; left: string; blocked: string | null; licence: string | null; speed: boolean; api: boolean }
export type Player = { playing: string | null; loaded: boolean; listen: (id: string, voice: string) => void }

const n = (x: number, d = 0) => x.toLocaleString('tr-TR', { maximumFractionDigits: d })
const amount = (q: ApiQuotaInfo, x: number) => (q.metric === 'USD' || q.metric === 'EUR' || q.metric === 'TRY' ? n(x, 2) : x >= 100_000 ? shortChars(x) : n(x, x < 10 ? 1 : 0))
const ratioLeft = (q: ApiQuotaInfo) => (q.remaining === null || !q.limit ? null : q.remaining / q.limit)
/** En az kalan hak belirleyicidir (ör. günde 300 istek + 30 dakika). */
const tightest = (p: ApiProviderInfo) => [...p.quotas].sort((a, b) => (ratioLeft(a) ?? -1) - (ratioLeft(b) ?? -1))[0]
const leftText = (p: ApiProviderInfo) => {
  const q = tightest(p)
  return !q ? 'Sayaç yok' : q.remaining === null ? 'Bilinmiyor' : `${amount(q, q.remaining)} ${quotaUnit(q.metric)}`
}

export function voiceRows(google: readonly VoiceInfo[], usage: TtsUsage | null, api: ApiVoicesResponse | null): VoiceRow[] {
  const provider = new Map((api?.providers ?? []).map((p) => [p.id, p]))
  return [
    ...google.map((v): VoiceRow => {
      const t = usage?.tiers.find((x) => x.tier === v.tier)
      const left = t ? Math.max(0, t.cap - t.used) : null
      return { name: v.name, label: voiceLabel(v.name), provider: 'google', providerName: 'Google', detail: '', gender: v.gender === 'NEUTRAL' ? 'UNKNOWN' : v.gender, left: left === null ? 'Bilinmiyor' : `${shortChars(left)} karakter`, blocked: left === 0 && !usage?.overageApproved ? 'QUOTA_EXHAUSTED' : null, licence: null, speed: true, api: false }
    }),
    ...(api?.voices ?? []).map((v): VoiceRow => {
      const p = provider.get(v.provider)
      return { name: v.name, label: v.label, provider: v.provider, providerName: v.providerName, detail: v.modelName, gender: v.gender, left: p ? leftText(p) : 'Bilinmiyor', blocked: v.blocked, licence: v.licence, speed: v.speed, api: true }
    }),
  ]
}

const bar = (left: number) => (left <= 0.1 ? 'bg-[rgb(var(--st-err))]' : left <= 0.3 ? 'bg-[rgb(var(--st-warn))]' : 'bg-[rgb(var(--st-ok))]')
function Meter({ title, value, note, left }: { title: string; value: string; note: string; left: number | null }) {
  return (
    <div className="min-w-0 rounded-lg border border-[rgb(var(--border-subtle))] p-3">
      <dt className="truncate text-[13px] font-medium text-[rgb(var(--color-body))]" title={title}>{title}</dt>
      <dd className="mt-0.5 text-[16px] font-semibold tabular-nums text-[rgb(var(--color-text))]">{value}</dd>
      {left !== null ? <div className="mt-2 h-1 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]" aria-hidden="true"><span className={cn('block h-full rounded-full', bar(left))} style={{ width: `${Math.max(0, Math.min(1, left)) * 100}%` }} /></div> : null}
      <p className="st-meta mt-1.5">{note}</p>
    </div>
  )
}

/** Seçilen sağlayıcının kalan hakları. */
function ProviderQuota({ id, usage, api }: { id: string; usage: TtsUsage | null; api: ApiVoicesResponse | null }) {
  const p = api?.providers.find((x) => x.id === id)
  const tiers = id === 'google' ? visibleTtsTiers(usage?.tiers) : []
  if (!p && !tiers.length) return null
  return (
    <div className="mt-3" data-quota={id}>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tiers.map((t) => {
          const left = Math.max(0, t.cap - t.used)
          return <Meter key={t.tier} title={TIER_TEXT[t.tier] ?? t.tier} value={shortChars(left)} note={`Bu ay ${shortChars(t.cap)} karakterden kalan`} left={t.cap ? left / t.cap : null} />
        })}
        {p?.quotas.map((x) => <Meter key={x.name} title={x.name} value={x.remaining === null ? 'Bilinmiyor' : `${amount(x, x.remaining)} ${quotaUnit(x.metric)}`} left={ratioLeft(x)} note={`${quotaPeriod(x.period)} hak: ${amount(x, x.limit)}${x.verified ? '' : ' (doğrulanmadı)'}`} />)}
      </dl>
      {p ? <p className="st-meta mt-2">{p.quotas.length ? '' : 'Sağlayıcı sabit sınır bildirmiyor. '}{LICENCE_TEXT[p.licence]}.</p> : null}
      {p?.blocked ? <Note tone="warn" className="mt-2">{voiceReason(p.blocked)}. Bu sağlayıcının sesleri dinlenebilir ama videoda yerlerine yedek Google sesi okur. <Link href="/admin/api-merkezi" className="font-semibold underline">API Merkezi</Link></Note> : null}
    </div>
  )
}

type Gender = 'all' | 'FEMALE' | 'MALE'
type Use = 'all' | 'ready' | 'ALLOWED'
const PAGE = 20

/** Süzülebilir ses listesi; videoda okuyabilen sesler önce gelir. `quota` verilirse solda sağlayıcılar ve kalan haklar durur. */
export function VoiceBrowser({ rows, player, actionLabel, onAction, onMore, busy, used, selected, selectedLabel = 'Seçili', quota, idPrefix }: { rows: VoiceRow[]; player: Player; actionLabel: string; onAction: (r: VoiceRow) => void; onMore?: (r: VoiceRow) => void; busy?: string | null; used?: Map<string, number>; selected?: string; selectedLabel?: string; quota?: { usage: TtsUsage | null; api: ApiVoicesResponse | null }; idPrefix: string }) {
  const [q, setQ] = useState('')
  const [provider, setProvider] = useState('')
  const [gender, setGender] = useState<Gender>('all')
  const [use, setUse] = useState<Use>('all')
  const [limit, setLimit] = useState(PAGE)
  const providers = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>()
    for (const r of rows) m.set(r.provider, { name: r.providerName, n: (m.get(r.provider)?.n ?? 0) + 1 })
    return [...m.entries()]
  }, [rows])
  const list = useMemo(() => {
    const words = q.toLocaleLowerCase('tr-TR').split(/\s+/).filter(Boolean)
    return rows.filter((r) => {
      const hay = `${r.label} ${r.providerName} ${r.detail}`.toLocaleLowerCase('tr-TR')
      return (!provider || r.provider === provider) && (gender === 'all' || r.gender === gender) && (use === 'all' || (use === 'ready' ? !r.blocked : r.licence === null || r.licence === 'ALLOWED')) && words.every((w) => hay.includes(w))
    }).sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked))
  }, [rows, q, provider, gender, use])
  const reset = <T,>(f: (v: T) => void) => (v: T) => (f(v), setLimit(PAGE))
  const rail = quota ? [{ id: '', name: 'Bütün sağlayıcılar', n: rows.length, note: `${n(rows.filter((r) => !r.blocked).length)} ses videoda okur`, bad: false }, ...providers.map(([id, p]) => {
    const info = quota.api?.providers.find((x) => x.id === id)
    return { id, name: p.name, n: p.n, note: info ? (info.blocked ? voiceReason(info.blocked) : `Kalan ${leftText(info)}`) : 'Aylık ücretsiz hak', bad: !!info?.blocked }
  }).sort((a, b) => Number(a.bad) - Number(b.bad))] : []
  const main = (
    <div data-voice-browser={idPrefix} className="min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={reset(setQ)} placeholder="Ses ara" className="min-w-[180px] flex-1" />
        <select aria-label="Sağlayıcı" className={cn('st-input w-auto max-sm:w-full', quota && 'lg:hidden')} value={provider} onChange={(e) => reset(setProvider)(e.target.value)}>
          <option value="">Bütün sağlayıcılar</option>
          {providers.map(([id, p]) => <option key={id} value={id}>{p.name} ({p.n})</option>)}
        </select>
        <select aria-label="Kullanım durumu" className="st-input w-auto max-sm:w-full" value={use} onChange={(e) => reset(setUse)(e.target.value as Use)}>
          <option value="all">Bütün durumlar</option>
          <option value="ready">Haber videosunda hazır</option>
          <option value="ALLOWED">Ticari kullanımı açık</option>
        </select>
        <Segmented<Gender> label="Cinsiyet" value={gender} onChange={reset(setGender)} options={[{ id: 'all', label: 'Tümü' }, { id: 'FEMALE', label: 'Kadın' }, { id: 'MALE', label: 'Erkek' }]} />
      </div>
      {quota && provider ? <ProviderQuota id={provider} {...quota} /> : null}
      <p className="st-meta mt-3" role="status">{n(list.length)} ses</p>
      {list.length ? (
        <ul className="mt-1 divide-y divide-[rgb(var(--border-subtle))]">
          {list.slice(0, limit).map((r) => {
            const id = `__${idPrefix}:${r.name}`
            const on = player.playing === id
            const count = used?.get(r.name) ?? 0
            return (
              <li key={r.name} className="flex flex-wrap items-center gap-3 py-2.5" data-voice={r.name}>
                <ListenButton state={on ? (player.loaded ? 'playing' : 'loading') : 'idle'} label={`${r.label}, ${r.providerName}`} disabled={!!player.playing && !on} onClick={() => player.listen(id, r.name)} />
                <div className="min-w-[180px] flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-[14px] font-medium text-[rgb(var(--color-text))]">
                    <span className="min-w-0 break-words">{r.label}</span>
                    {count && selected !== r.name ? <Pill>{count} kategoride</Pill> : null}
                  </p>
                  <p className="st-meta">{[r.providerName, r.detail !== r.providerName && r.detail, r.gender !== 'UNKNOWN' && GENDER_TEXT[r.gender], `kalan ${r.left}`].filter(Boolean).join(', ')}</p>
                  {r.blocked ? <p className="text-[13px] text-[rgb(var(--st-warn))]">{voiceReason(r.blocked)}{quota ? '; videoda yedek ses okur' : ''}</p> : null}
                </div>
                {onMore ? <Button size="sm" variant="ghost" aria-label={`${r.label}, ${r.providerName}: kategori seç`} onClick={() => onMore(r)}>Kategori seç</Button> : null}
                {selected === r.name ? <Pill tone="ok" icon={Check}>{selectedLabel}</Pill> : <Button size="sm" busy={busy === r.name} disabled={!!busy} aria-label={`${r.label}, ${r.providerName}: ${actionLabel.toLocaleLowerCase('tr-TR')}`} onClick={() => onAction(r)}>{actionLabel}</Button>}
              </li>
            )
          })}
        </ul>
      ) : <EmptyState compact icon={Mic2} title="Eşleşen ses yok" text="Aramayı ya da süzgeçleri değiştirin." />}
      {list.length > limit ? <Button className="mt-3 w-full" onClick={() => setLimit(limit + PAGE * 2)}>Daha fazla göster ({n(list.length - limit)})</Button> : null}
    </div>
  )
  if (!quota) return main
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <ul aria-label="Sağlayıcılar" className="space-y-0.5 max-lg:hidden">
        {rail.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={provider === p.id} onClick={() => reset(setProvider)(p.id)} className={cn('w-full rounded-lg px-3 py-2 text-left', provider === p.id ? 'bg-[rgb(var(--st-brand-soft))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
              <span className="flex items-baseline justify-between gap-2 text-[14px] font-medium text-[rgb(var(--color-text))]"><span className="truncate">{p.name}</span><span className="st-meta shrink-0 tabular-nums">{n(p.n)}</span></span>
              <span className={cn('block truncate text-[12px]', p.bad ? 'text-[rgb(var(--st-warn))]' : 'text-[rgb(var(--color-muted))]')}>{p.note}</span>
            </button>
          </li>
        ))}
      </ul>
      {main}
    </div>
  )
}

type Groups = ReadonlyArray<{ label: string; categories: ReadonlyArray<{ id: string; name: string }> }>

/** Seçilen sesi işaretlenen kategorilere verir. Kaydetmez; taslağa yazar. */
export function AssignDrawer({ voice, groups, draft, rows, onClose, onApply }: { voice: VoiceRow; groups: Groups; draft: Record<string, string>; rows: Map<string, VoiceRow>; onClose: () => void; onApply: (ids: string[]) => void }) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const shown = groups.map((g) => ({ ...g, categories: g.categories.filter((c) => c.name.toLocaleLowerCase('tr-TR').includes(needle)) })).filter((g) => g.categories.length)
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(picked)
    for (const id of ids) if (on) next.add(id); else next.delete(id)
    setPicked(next)
  }
  return (
    <Drawer open onClose={onClose} title={`${voice.label}: kategori seçin`} footer={<><Button onClick={onClose}>Vazgeç</Button><Button variant="primary" disabled={!picked.size} onClick={() => onApply([...picked])}>{picked.size ? `${picked.size} kategoriye ver` : 'Kategoriye ver'}</Button></>}>
      <div className="space-y-4">
        {voice.blocked ? <BlockedNote code={voice.blocked} /> : null}
        <SearchInput value={q} onChange={setQ} placeholder="Kategori ara" />
        {shown.map((g) => {
          const free = g.categories.filter((c) => draft[c.id] !== voice.name).map((c) => c.id)
          const all = free.length > 0 && free.every((id) => picked.has(id))
          return (
            <fieldset key={g.label}>
              <div className="flex items-center justify-between gap-2">
                <legend className="st-h3 float-left">{g.label}</legend>
                {free.length ? <Button size="sm" variant="ghost" onClick={() => toggle(free, !all)}>{all ? 'Seçimi kaldır' : 'Hepsini seç'}</Button> : null}
              </div>
              {g.categories.map((c) => {
                const cur = draft[c.id]
                const has = cur === voice.name
                return (
                  <label key={c.id} className="flex min-h-10 cursor-pointer items-center gap-3 py-1 text-[14px]">
                    <input type="checkbox" checked={has || picked.has(c.id)} disabled={has} onChange={(e) => toggle([c.id], e.target.checked)} className="h-[18px] w-[18px] shrink-0 accent-[rgb(var(--color-brand))]" />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="st-meta max-w-[45%] truncate">{has ? 'Bu ses' : cur ? rows.get(cur)?.label ?? voiceLabel(cur) : 'Otomatik'}</span>
                  </label>
                )
              })}
            </fieldset>
          )
        })}
        {!shown.length ? <EmptyState compact icon={Mic2} title="Eşleşen kategori yok" /> : null}
      </div>
    </Drawer>
  )
}

export const BlockedNote = ({ code }: { code: string }) => <Note tone="warn">{voiceReason(code)}. Bu durum sürdükçe videoları yedek Google sesi okur.</Note>
