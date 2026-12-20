'use client'

/** Her kategoriye sabit ses ve ses ayarları (hız, ton, düzey, profil, tonlama): arama, gruplar, toplu atama. Kurallar CategoryVoicesPanel'den gelir. */
import { useMemo, useState } from 'react'
import { ChevronDown, Lock, Mic2, SlidersHorizontal } from 'lucide-react'
import { voiceLabel, type VoiceInfo } from '@/components/admin/social/reelsApi'
import type { TtsUsage } from '@/components/admin/social/TtsUsageMeters'
import { voiceReason, type ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { cn } from '@/lib/utils'
import { Button, Drawer, EmptyState, OverflowMenu, Panel, SearchInput, Segmented, Toggle } from '../../ui'
import { tuningSummary, type VoiceTuning } from '@/lib/reels/voiceTuning'
import { VoiceTuningEditor } from './VoiceTuningEditor'
import { AssignDrawer, BlockedNote, QuotaPanel, VoiceBrowser, voiceRows, type VoiceRow } from './VoiceBrowser'
import { Group, ListenButton, SaveBar, SectionHead, type Msg } from './voiceBits'

export interface CategoryVoicesCtl {
  usage: TtsUsage | null
  api: ApiVoicesResponse | null
  apiError: string | null
  reloadApi: () => void
  groups: ReadonlyArray<{ label: string; categories: ReadonlyArray<{ id: string; name: string }> }>
  voices: readonly VoiceInfo[]
  saved: Record<string, string>
  draft: Record<string, string>
  setDraft: (d: Record<string, string>) => void
  savedT: Record<string, VoiceTuning>
  draftT: Record<string, VoiceTuning>
  setDraftT: (d: Record<string, VoiceTuning>) => void
  bulkTuning: VoiceTuning | null
  setBulkTuning: (t: VoiceTuning | null) => void
  reset: () => void
  changed: number
  assigned: number
  playing: string | null
  loaded: boolean
  listen: (id: string, voice: string, tuning?: VoiceTuning | null) => Promise<void>
  saving: boolean
  msg: Msg
  save: () => Promise<void>
  q: string
  setQ: (s: string) => void
  bulkVoice: string
  setBulkVoice: (s: string) => void
  onlyEmpty: boolean
  setOnlyEmpty: (v: boolean) => void
  allIds: string[]
  /** tuning: nesne = ayarları ver, null = sıfırla, undefined = dokunma */
  applyBulk: (ids: string[], voice: string, tuning?: VoiceTuning | null) => void
  /** Sesi tam bu kategorilere verir («Yalnız boş kategoriler» süzgeci uygulanmaz). */
  assign: (ids: string[], voice: string) => void
  fillRecommended: () => void
  autoOf: (id: string) => { voice: string; label: string }
}

/** Seçili sesi gösterir, basınca ses seçme panelini açar. */
function VoicePick({ row, value, placeholder, label, onClick }: { row?: VoiceRow; value: string; placeholder: string; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} aria-haspopup="dialog" onClick={onClick} className="st-input flex min-w-0 items-center gap-2 text-left">
      <span className={cn('min-w-0 flex-1 truncate', !value && 'text-[rgb(var(--color-muted))]')}>{value ? (row ? (row.api ? `${row.label}, ${row.providerName}` : row.label) : voiceLabel(value)) : placeholder}</span>
      <ChevronDown className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
    </button>
  )
}

export function CategoryVoicesV2(c: CategoryVoicesCtl) {
  const rows = useMemo(() => voiceRows(c.voices, c.usage, c.api), [c.voices, c.usage, c.api])
  const byName = useMemo(() => new Map(rows.map((r) => [r.name, r])), [rows])
  const used = useMemo(() => {
    const m = new Map<string, number>()
    for (const v of Object.values(c.draft)) m.set(v, (m.get(v) ?? 0) + 1)
    return m
  }, [c.draft])
  // ses seçme paneli: '__bulk' ya da kategori kimliği; `give` = sesi kategorilere verme paneli
  const [pick, setPick] = useState<{ id: string; title: string } | null>(null)
  const [give, setGive] = useState<VoiceRow | null>(null)
  const player = { playing: c.playing, loaded: c.loaded, listen: (id: string, voice: string) => void c.listen(id, voice) }
  // listede olmayan API sesi (sağlayıcı kapatılmış): liste geldiyse söylenir
  const problem = (v: string) => (!v ? null : byName.has(v) ? byName.get(v)!.blocked : c.api ? 'VOICE_UNKNOWN' : null)
  const [only, setOnly] = useState<'all' | 'fixed'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const setT = (id: string, t: VoiceTuning | null) => {
    const next = { ...c.draftT }
    if (t) next[id] = t
    else delete next[id]
    c.setDraftT(next)
  }
  // toplu: ses ya da ayar seçildiyse uygulanır; ayar paneli kapalıysa ayarlara dokunulmaz
  const bulkT = bulkOpen && c.bulkTuning ? c.bulkTuning : undefined
  const canBulk = !!c.bulkVoice || !!bulkT
  const needle = c.q.trim().toLocaleLowerCase('tr-TR')
  const play = (id: string) => (c.playing === id ? (c.loaded ? 'playing' : 'loading') : 'idle') as 'idle' | 'loading' | 'playing'
  const set = (id: string, voice: string) => {
    const next = { ...c.draft }
    if (voice) next[id] = voice
    else delete next[id]
    c.setDraft(next)
  }
  const groups = c.groups
    .map((g) => ({ ...g, all: g.categories, categories: g.categories.filter((x) => (!needle || x.name.toLocaleLowerCase('tr-TR').includes(needle)) && (only === 'all' || c.draft[x.id])) }))
    .filter((g) => g.categories.length)
  return (
    <div className="space-y-4" data-category-voices>
      <SectionHead title="Kategori sesleri" text="Sabitlediğiniz ses, o kategorinin bütün haber videolarında okunur. Otomatikte ses haberin tarzına göre seçilir." />
      <QuotaPanel usage={c.usage} api={c.api} apiError={c.apiError} onRetry={c.reloadApi} />

      <Panel title="Bütün sesler">
        <VoiceBrowser idPrefix="liste" rows={rows} player={player} used={used} actionLabel="Kategorilere ver" onAction={setGive} />
      </Panel>

      <Panel title="Toplu ata" action={<OverflowMenu label="Toplu işlemler" items={[{ label: 'Hepsini otomatiğe döndür', onSelect: () => c.applyBulk(c.allIds, '') }, { label: 'Boşlara önerilen sesi sabitle', onSelect: c.fillRecommended }, { label: 'Bütün ses ayarlarını sıfırla', onSelect: () => c.applyBulk(c.allIds, '', null) }]} />}>
        <div className="flex flex-wrap items-center gap-3" data-bulk-voice>
          <div className="flex min-w-[240px] flex-1 items-center gap-2">
            <VoicePick row={byName.get(c.bulkVoice)} value={c.bulkVoice} placeholder="Ses seçin" label="Toplu atanacak ses" onClick={() => setPick({ id: '__bulk', title: 'Toplu atanacak ses' })} />
            <ListenButton state={play('__bulk')} label="Seçili ses" disabled={!c.bulkVoice || (!!c.playing && c.playing !== '__bulk')} onClick={() => void c.listen('__bulk', c.bulkVoice, bulkT)} />
          </div>
          <Button size="sm" variant={bulkOpen ? 'primary' : 'secondary'} icon={SlidersHorizontal} aria-expanded={bulkOpen} onClick={() => setBulkOpen(!bulkOpen)}>Ses ayarları</Button>
          <Toggle checked={c.onlyEmpty} onChange={c.setOnlyEmpty} label="Yalnız boş kategoriler" />
          <Button disabled={!canBulk} onClick={() => c.applyBulk(c.allIds, c.bulkVoice, bulkT)}>{c.allIds.length} kategoriye uygula</Button>
        </div>
        {problem(c.bulkVoice) ? <div className="mt-3"><BlockedNote code={problem(c.bulkVoice)!} /></div> : null}
        {bulkOpen ? (
          <div className="mt-4 border-t border-[rgb(var(--border-subtle))] pt-4">
            <p className="st-meta mb-3">Bu ayarlar «Uygula» ile seçilen kategorilere sesle birlikte verilir. Ses seçmeden yalnız ayarları da uygulayabilirsiniz; ayarlar paneli kapalıyken ayarlara dokunulmaz.</p>
            <VoiceTuningEditor idPrefix="bulk" value={c.bulkTuning} onChange={c.setBulkTuning} voice={c.bulkVoice || undefined} />
          </div>
        ) : null}
      </Panel>

      <Panel bodyClassName="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[rgb(var(--color-border))] p-4">
          <SearchInput value={c.q} onChange={c.setQ} placeholder="Kategori ara" className="min-w-[180px] flex-1" />
          <Segmented label="Kategori filtresi" value={only} onChange={setOnly} options={[{ id: 'all', label: 'Tümü' }, { id: 'fixed', label: 'Sabit sesli', count: c.assigned }]} />
        </div>
        {groups.length ? groups.map((g, i) => {
          const fixed = g.all.filter((x) => c.draft[x.id]).length
          return (
            <Group key={g.label} title={g.label} note={fixed ? `${fixed} / ${g.all.length} sabit` : `${g.all.length} kategori`} first={i === 0} force={!!needle || only === 'fixed'} action={canBulk ? <Button size="sm" variant="ghost" onClick={() => c.applyBulk(g.all.map((x) => x.id), c.bulkVoice, bulkT)} title={c.bulkVoice ? `${byName.get(c.bulkVoice)?.label ?? voiceLabel(c.bulkVoice)} sesini bu gruba ver` : 'Ses ayarlarını bu gruba ver'}>Gruba uygula</Button> : null}>
              {g.categories.map((x) => {
                const v = c.draft[x.id] ?? ''
                const auto = c.autoOf(x.id)
                const t = c.draftT[x.id] ?? null
                const dirty = (c.saved[x.id] ?? '') !== v || JSON.stringify(c.savedT[x.id] ?? null) !== JSON.stringify(t)
                const isOpen = open === x.id
                const sum = tuningSummary(t)
                return (
                  <div key={x.id} className={cn(dirty && 'bg-[rgb(var(--st-warn-soft))]')}>
                  <div className="grid grid-cols-[minmax(0,1fr)_40px_40px] items-center gap-x-2 gap-y-1.5 px-4 py-2.5 sm:grid-cols-[200px_minmax(0,1fr)_40px_40px]">
                    <span className="flex min-w-0 flex-col text-[14px] font-medium text-[rgb(var(--color-text))] max-sm:col-span-3" title={x.name}>
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate">{x.name}</span>
                        {v && !dirty ? <Lock className="h-4 w-4 shrink-0 text-[rgb(var(--st-ok))]" aria-label="Sabit ses" /> : null}
                      </span>
                      {sum ? <span className="st-meta truncate" title={sum}>{sum}</span> : null}
                      {problem(v) ? <span className="text-[13px] font-normal text-[rgb(var(--st-warn))]">Yedek ses okur: {voiceReason(problem(v)!).toLocaleLowerCase('tr-TR')}</span> : null}
                    </span>
                    <VoicePick row={byName.get(v)} value={v} placeholder={`Otomatik: ${voiceLabel(auto.voice)}, ${auto.label}`} label={`${x.name} sesi`} onClick={() => setPick({ id: x.id, title: `${x.name} sesi` })} />
                    <button type="button" aria-expanded={isOpen} aria-label={`${x.name}: ses ayarları`} title="Ses ayarları" onClick={() => setOpen(isOpen ? null : x.id)} className={cn('st-icon-btn h-10 w-10 shrink-0 border border-[rgb(var(--color-border))]', (isOpen || t) && 'border-[rgb(var(--color-brand))] text-[rgb(var(--st-brand-ink))]')}>
                      <SlidersHorizontal aria-hidden="true" />
                    </button>
                    <ListenButton state={play(x.id)} label={x.name} disabled={!!c.playing && c.playing !== x.id} onClick={() => void c.listen(x.id, v || auto.voice, t)} />
                  </div>
                  {isOpen ? (
                    <div className="border-t border-[rgb(var(--border-subtle))] px-4 pb-4 pt-3">
                      <VoiceTuningEditor idPrefix={x.id} value={t} onChange={(nt) => setT(x.id, nt)} voice={v || auto.voice} />
                    </div>
                  ) : null}
                  </div>
                )
              })}
            </Group>
          )
        }) : <EmptyState compact icon={Mic2} title={needle ? 'Eşleşen kategori yok' : 'Sabit ses atanmamış'} text={needle ? undefined : 'Bütün kategoriler haberin tarzına göre otomatik okunuyor.'} />}
      </Panel>
      {pick ? (
        <Drawer open onClose={() => setPick(null)} title={pick.title} width={560}>
          {pick.id !== '__bulk' && c.draft[pick.id] ? <Button className="mb-4 w-full" onClick={() => (set(pick.id, ''), setPick(null))}>Otomatiğe döndür: {voiceLabel(c.autoOf(pick.id).voice)}</Button> : null}
          <VoiceBrowser idPrefix="sec" rows={rows} player={player} actionLabel="Seç" selected={pick.id === '__bulk' ? c.bulkVoice : c.draft[pick.id]} onAction={(r) => (pick.id === '__bulk' ? c.setBulkVoice(r.name) : set(pick.id, r.name), setPick(null))} />
        </Drawer>
      ) : null}
      {give ? <AssignDrawer voice={give} groups={c.groups} draft={c.draft} rows={byName} onClose={() => setGive(null)} onApply={(ids) => (c.assign(ids, give.name), setGive(null))} /> : null}
      <SaveBar dirty={c.changed > 0} text={c.msg?.text ?? `${c.changed} kategori değişti, kaydedilmedi.`} saving={c.saving} msg={c.msg} onSave={() => void c.save()} onReset={c.reset} />
    </div>
  )
}
