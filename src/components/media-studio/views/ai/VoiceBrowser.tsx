'use client'

/** Seslendirme ayarları › bütün sesler (Google + API Merkezi), kalan kotalar, süzme ve kategoriye verme. Durum VoiceSettingsV2'de. */
import { useMemo, useState, type ReactNode } from 'react'
import { Check, Mic2 } from 'lucide-react'
import { GENDER_TEXT, TIER_TEXT, voiceLabel, type VoiceInfo } from '@/components/admin/social/reelsApi'
import { shortChars, type TtsUsage } from '@/components/admin/social/TtsUsageMeters'
import { LICENCE_TEXT, quotaPeriod, quotaUnit, voiceReason, type ApiProviderInfo, type ApiQuotaInfo, type ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { cn } from '@/lib/utils'
import { Button, Drawer, EmptyState, Note, Panel, Pill, SearchInput, Segmented } from '../../ui'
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
function Meter({ title, value, note, left, foot }: { title: string; value: string; note: string; left: number | null; foot?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-[rgb(var(--border-subtle))] p-3">
      <dt className="truncate text-[13px] font-medium text-[rgb(var(--color-body))]" title={title}>{title}</dt>
      <dd className="mt-0.5 text-[16px] font-semibold tabular-nums text-[rgb(var(--color-text))]">{value}</dd>
      {left !== null ? <div className="mt-2 h-1 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]" aria-hidden="true"><span className={cn('block h-full rounded-full', bar(left))} style={{ width: `${Math.max(0, Math.min(1, left)) * 100}%` }} /></div> : null}
      <p className="st-meta mt-1.5">{note}</p>
      {foot}
    </div>
  )
}

const TIERS = ['standard', 'wavenet', 'chirp', 'neural2', 'studio']
export function QuotaPanel({ usage, api, apiError, onRetry }: { usage: TtsUsage | null; api: ApiVoicesResponse | null; apiError: string | null; onRetry: () => void }) {
  const tiers = TIERS.flatMap((id) => usage?.tiers.filter((t) => t.tier === id) ?? [])
  return (
    <Panel title="Kalan kullanım" action={<span className="st-meta max-sm:hidden">{usage?.overageApproved ? 'Bu ay Google\'da ücretli kullanım onaylı' : 'Sınırda durur, onaysız ücretliye geçmez'}</span>} bodyClassName="space-y-4">
      {tiers.length ? (
        <div data-quota="google">
          <h3 className="st-h3 mb-2">Google, bu ay</h3>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {tiers.map((t) => {
              const left = Math.max(0, t.cap - t.used)
              return <Meter key={t.tier} title={TIER_TEXT[t.tier] ?? t.tier} value={shortChars(left)} note={`${shortChars(t.cap)} karakterden kalan`} left={t.cap ? left / t.cap : null} />
            })}
          </dl>
        </div>
      ) : null}
      {apiError ? <Note tone="warn"><span className="flex flex-wrap items-center gap-3">{apiError}<Button size="sm" onClick={onRetry}>Yeniden dene</Button></span></Note> : null}
      {api?.providers.length ? (
        <div data-quota="api">
          <h3 className="st-h3 mb-2">Bağlı diğer sağlayıcılar</h3>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {api.providers.map((p) => {
              const q = tightest(p)
              const others = p.quotas.filter((x) => x !== q)
              return (
                <Meter key={p.id} title={p.name} value={leftText(p)} left={q ? ratioLeft(q) : null}
                  note={q ? `${quotaPeriod(q.period)} hak: ${amount(q, q.limit)}${q.verified ? '' : ' (doğrulanmadı)'}` : 'Sağlayıcı sabit sınır bildirmiyor'}
                  foot={<>
                    {others.map((x) => <p key={x.name} className="st-meta">{x.remaining === null ? 'Bilinmiyor' : `${amount(x, x.remaining)} ${quotaUnit(x.metric)}`} ({quotaPeriod(x.period)} {amount(x, x.limit)})</p>)}
                    <p className="st-meta">{LICENCE_TEXT[p.licence]}</p>
                    {p.voices ? null : <p className="st-meta">Türkçe ses eklenmemiş</p>}
                  </>} />
              )
            })}
          </dl>
        </div>
      ) : null}
    </Panel>
  )
}

type Gender = 'all' | 'FEMALE' | 'MALE'
type Use = 'all' | 'ready' | 'ALLOWED'
const PAGE = 20

/** Süzülebilir ses listesi. Sayfada «Kategorilere ver», seçim panelinde «Seç» düğmesiyle kullanılır. */
export function VoiceBrowser({ rows, player, actionLabel, onAction, used, selected, idPrefix }: { rows: VoiceRow[]; player: Player; actionLabel: string; onAction: (r: VoiceRow) => void; used?: Map<string, number>; selected?: string; idPrefix: string }) {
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
    })
  }, [rows, q, provider, gender, use])
  const reset = <T,>(f: (v: T) => void) => (v: T) => (f(v), setLimit(PAGE))
  return (
    <div data-voice-browser={idPrefix}>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={reset(setQ)} placeholder="Ses ara" className="min-w-[180px] flex-1" />
        <select aria-label="Sağlayıcı" className="st-input w-auto max-sm:w-full" value={provider} onChange={(e) => reset(setProvider)(e.target.value)}>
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
      <p className="st-meta mt-3" role="status">{n(list.length)} ses</p>
      {list.length ? (
        <ul className="mt-1 divide-y divide-[rgb(var(--border-subtle))]">
          {list.slice(0, limit).map((r) => {
            const id = `__${idPrefix}:${r.name}`
            const on = player.playing === id
            const count = used?.get(r.name) ?? 0
            return (
              <li key={r.name} className="flex items-center gap-3 py-2.5" data-voice={r.name}>
                <ListenButton state={on ? (player.loaded ? 'playing' : 'loading') : 'idle'} label={`${r.label}, ${r.providerName}`} disabled={!!player.playing && !on} onClick={() => player.listen(id, r.name)} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-[14px] font-medium text-[rgb(var(--color-text))]">
                    <span className="min-w-0 break-words">{r.label}</span>
                    {count ? <Pill>{count} kategoride</Pill> : null}
                  </p>
                  <p className="st-meta">{[r.providerName, r.detail !== r.providerName && r.detail, r.gender !== 'UNKNOWN' && GENDER_TEXT[r.gender], `kalan ${r.left}`].filter(Boolean).join(', ')}</p>
                  {r.blocked ? <p className="text-[13px] text-[rgb(var(--st-warn))]">{voiceReason(r.blocked)}</p> : null}
                </div>
                {selected === r.name ? <Pill tone="ok" icon={Check}>Seçili</Pill> : <Button size="sm" aria-label={`${r.label}, ${r.providerName}: ${actionLabel.toLocaleLowerCase('tr-TR')}`} onClick={() => onAction(r)}>{actionLabel}</Button>}
              </li>
            )
          })}
        </ul>
      ) : <EmptyState compact icon={Mic2} title="Eşleşen ses yok" text="Aramayı ya da süzgeçleri değiştirin." />}
      {list.length > limit ? <Button className="mt-3 w-full" onClick={() => setLimit(limit + PAGE * 2)}>Daha fazla göster ({n(list.length - limit)})</Button> : null}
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
