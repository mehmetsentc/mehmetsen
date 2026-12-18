'use client'

/** Her kategoriye sabit ses ve ses ayarları (hız, ton, düzey, profil, tonlama): arama, gruplar, toplu atama. Kurallar CategoryVoicesPanel'den gelir. */
import { useState, type ReactNode } from 'react'
import { Lock, Mic2, SlidersHorizontal } from 'lucide-react'
import { voiceLabel } from '@/components/admin/social/reelsApi'
import { cn } from '@/lib/utils'
import { Button, EmptyState, OverflowMenu, Panel, SearchInput, Segmented, Toggle } from '../../ui'
import { tuningSummary, type VoiceTuning } from '@/lib/reels/voiceTuning'
import { VoiceTuningEditor } from './VoiceTuningEditor'
import { Group, ListenButton, SaveBar, SectionHead, VoiceOptions, type Msg, type VoicesByTier } from './voiceBits'

export interface CategoryVoicesCtl {
  quota?: ReactNode
  groups: ReadonlyArray<{ label: string; categories: ReadonlyArray<{ id: string; name: string }> }>
  voicesByTier: VoicesByTier
  tierNote: Record<string, string>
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
  fillRecommended: () => void
  autoOf: (id: string) => { voice: string; label: string }
}

export function CategoryVoicesV2(c: CategoryVoicesCtl) {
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
      {c.quota}

      <Panel title="Toplu ata" action={<OverflowMenu label="Toplu işlemler" items={[{ label: 'Hepsini otomatiğe döndür', onSelect: () => c.applyBulk(c.allIds, '') }, { label: 'Boşlara önerilen sesi sabitle', onSelect: c.fillRecommended }, { label: 'Bütün ses ayarlarını sıfırla', onSelect: () => c.applyBulk(c.allIds, '', null) }]} />}>
        <div className="flex flex-wrap items-center gap-3" data-bulk-voice>
          <div className="flex min-w-[240px] flex-1 items-center gap-2">
            <select value={c.bulkVoice} onChange={(e) => c.setBulkVoice(e.target.value)} aria-label="Toplu atanacak ses" className="st-input">
              <option value="">Ses seçin</option>
              <VoiceOptions tiers={c.voicesByTier} note={c.tierNote} />
            </select>
            <ListenButton state={play('__bulk')} label="Seçili ses" disabled={!c.bulkVoice || (!!c.playing && c.playing !== '__bulk')} onClick={() => void c.listen('__bulk', c.bulkVoice, bulkT)} />
          </div>
          <Button size="sm" variant={bulkOpen ? 'primary' : 'secondary'} icon={SlidersHorizontal} aria-expanded={bulkOpen} onClick={() => setBulkOpen(!bulkOpen)}>Ses ayarları</Button>
          <Toggle checked={c.onlyEmpty} onChange={c.setOnlyEmpty} label="Yalnız boş kategoriler" />
          <Button disabled={!canBulk} onClick={() => c.applyBulk(c.allIds, c.bulkVoice, bulkT)}>{c.allIds.length} kategoriye uygula</Button>
        </div>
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
            <Group key={g.label} title={g.label} note={fixed ? `${fixed} / ${g.all.length} sabit` : `${g.all.length} kategori`} first={i === 0} force={!!needle || only === 'fixed'} action={canBulk ? <Button size="sm" variant="ghost" onClick={() => c.applyBulk(g.all.map((x) => x.id), c.bulkVoice, bulkT)} title={c.bulkVoice ? `${voiceLabel(c.bulkVoice)} sesini bu gruba ver` : 'Ses ayarlarını bu gruba ver'}>Gruba uygula</Button> : null}>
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
                    </span>
                    <select value={v} aria-label={`${x.name} sesi`} onChange={(e) => set(x.id, e.target.value)} className={cn('st-input', !v && 'text-[rgb(var(--color-muted))]')}>
                      <option value="">{`Otomatik: ${voiceLabel(auto.voice)}, ${auto.label}`}</option>
                      <VoiceOptions tiers={c.voicesByTier} note={c.tierNote} />
                    </select>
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
      <SaveBar dirty={c.changed > 0} text={c.msg?.text ?? `${c.changed} kategori değişti, kaydedilmedi.`} saving={c.saving} msg={c.msg} onSave={() => void c.save()} onReset={c.reset} />
    </div>
  )
}
