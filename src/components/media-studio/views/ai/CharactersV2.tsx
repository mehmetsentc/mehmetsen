'use client'

/** KARAKTERLER V2 — kart ızgarası ve düzenleme çekmecesi. Durum ve istekler CharacterStudio.tsx'te. */
import { useState, type Dispatch, type SetStateAction } from 'react'
import { Archive, Check, Clapperboard, Newspaper, PawPrint, Play, Plus, RefreshCw, Shield, Smile, Sparkles, Store, UserRound, Users, type LucideIcon } from 'lucide-react'
import { CHARACTER_ROLES, CHARACTER_ROLE_LABEL, CHARACTER_STYLES, CHARACTER_STYLE_INFO, type CharacterRole, type CharacterStyle, type VideoCharacter } from '@/lib/characters/characterModel'
import { CHARACTER_PRESETS, PRESET_GROUPS, type CharacterPreset } from '@/lib/characters/characterPresets'
import { StudioActions } from '../../shell/StudioActions'
import { Button, Drawer, EmptyState, ErrorState, Field, IconButton, Note, Pill, SearchInput, Segmented, Skeleton, Thumb, btn } from '../../ui'
import { Fold } from './bits'

type VoiceRow = { name: string; gender: string; tier: string }
export type CharacterForm = { name: string; description: string; personality: string; style: CharacterStyle; role: CharacterRole; voice: { name: string | null; rate: number | null } }
type Tab = 'hazir' | 'onayli' | 'taslak'
type Group = (typeof PRESET_GROUPS)[number]
const GROUP_ICON: Record<Group, LucideIcon> = { Sunucular: UserRound, Hayvanlar: PawPrint, 'Süper kahraman': Shield, Haber: Newspaper, Mahalle: Store, Aile: Users, Komik: Smile, Maskot: Sparkles }
const voiceName = (v: VoiceRow) => `${v.name.replace('tr-TR-', '').replace('Chirp3-HD-', '')}, ${v.gender === 'MALE' ? 'erkek' : v.gender === 'FEMALE' ? 'kadın' : 'ses'}${v.tier === 'chirp' ? ', HD' : ''}`

export function CharactersV2(c: {
  list: VideoCharacter[]; shown: VideoCharacter[]; loading: boolean; loadError: string | null; load: () => unknown; free: boolean | null
  tab: Tab; setTab: Dispatch<SetStateAction<Tab>>; presetGroup: Group; setPresetGroup: Dispatch<SetStateAction<Group>>
  sel: VideoCharacter | null; pick: (x: VideoCharacter | null) => void; form: CharacterForm; setForm: Dispatch<SetStateAction<CharacterForm>>
  busy: string | null; voices: VoiceRow[]; create: () => Promise<unknown>; act: (action: string, extra?: Record<string, unknown>, b?: 'gen' | 'approve' | 'save' | 'presenter') => Promise<unknown>
  sample: () => Promise<unknown>; applyPreset: (p: CharacterPreset) => void; makePresenter: () => Promise<void>; archive: () => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [sure, setSure] = useState(false)
  const { sel, form, setForm, busy } = c
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const hit = (...t: string[]) => !needle || t.join(' ').toLocaleLowerCase('tr-TR').includes(needle)
  const start = (fn: () => void) => (setSure(false), fn(), setOpen(true))
  const mine = c.shown.filter((x) => hit(x.name, x.description))
  // Aramada grup sınırı kalkar
  const presets = CHARACTER_PRESETS.filter((p) => (needle ? hit(p.name, p.description) : p.group === c.presetGroup))
  const count = (s: 'onayli' | 'taslak') => c.list.filter((x) => x.status === s).length
  const fresh = <Button variant="primary" icon={Plus} onClick={() => start(() => c.pick(null))}>Yeni karakter</Button>
  return (
    <div>
      <StudioActions>{fresh}</StudioActions>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented label="Karakter listesi" value={c.tab} onChange={c.setTab} options={[{ id: 'onayli', label: 'Karakterlerim', count: count('onayli') }, { id: 'taslak', label: 'Taslaklar', count: count('taslak') }, { id: 'hazir', label: 'Hazır öneriler', count: CHARACTER_PRESETS.length }]} />
        <div className="ml-auto flex items-center gap-2 max-sm:w-full"><SearchInput value={q} onChange={setQ} placeholder="Karakter ara" className="w-60 max-sm:flex-1" /><IconButton icon={RefreshCw} label="Yenile" onClick={() => void c.load()} /></div>
      </div>
      {c.loadError && c.list.length ? <Note tone="err" className="mb-4">{c.loadError}</Note> : null}

      {c.tab === 'hazir' ? (
        <>
          {needle ? null : (
            <div role="radiogroup" aria-label="Öneri grubu" className="scrollbar-hide mb-4 flex gap-2 overflow-x-auto p-0.5">
              {PRESET_GROUPS.map((g) => { const I = GROUP_ICON[g]; return <button key={g} type="button" role="radio" aria-checked={c.presetGroup === g} onClick={() => c.setPresetGroup(g)} className="st-chip h-9"><I className="h-4 w-4" aria-hidden="true" />{g}</button> })}
            </div>
          )}
          {presets.length ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {presets.map((p) => {
                const I = GROUP_ICON[p.group]
                return (
                  <button key={p.id} type="button" onClick={() => start(() => c.applyPreset(p))} className="st-tile flex items-start gap-4 rounded-xl p-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[rgb(var(--color-surface))] text-[rgb(var(--text-secondary))]"><I className="h-[22px] w-[22px]" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-[15px] font-semibold text-[rgb(var(--color-text))]">{p.name}</span><span className="text-[13px] font-semibold text-[rgb(var(--st-brand-ink))]">Kullan</span></span><span className="st-meta mt-1 line-clamp-2">{p.description.split(';')[0]}</span></span>
                  </button>
                )
              })}
            </div>
          ) : <div className="st-panel"><EmptyState icon={UserRound} title="Eşleşen öneri yok" /></div>}
        </>
      ) : c.loading && !c.list.length ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[300px]" />)}</div>
      ) : mine.length ? (
        <ul className="grid grid-cols-2 gap-4 max-sm:gap-3 md:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
          {mine.map((x) => (
            <li key={x.id}>
              <button type="button" aria-pressed={open && sel?.id === x.id} onClick={() => start(() => c.pick(x))} className="st-tile w-full rounded-xl">
                <Thumb src={(x.image ?? x.candidates[0])?.url} icon={UserRound} className="aspect-[3/4] w-full" />
                <span className="block p-3"><span className="st-h3 block truncate">{x.name}</span><span className="st-meta block truncate">{CHARACTER_ROLE_LABEL[x.role]}</span><span className="st-meta block truncate text-[12px]">{CHARACTER_STYLE_INFO[x.style].label}</span></span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="st-panel">
          {c.loadError && !c.list.length ? <ErrorState text={c.loadError} onRetry={() => void c.load()} /> : needle ? <EmptyState icon={UserRound} title="Eşleşen karakter yok" /> : <EmptyState icon={UserRound} title={c.tab === 'onayli' ? 'Henüz onaylı karakter yok' : 'Taslak yok'} text="Görünüşünü yazın ya da hazır önerilerden başlayın; onayladığınız görsel videolarda aynı kalır." action={<><Button onClick={() => c.setTab('hazir')}>Hazır önerilere bak</Button>{fresh}</>} />}
        </div>
      )}

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        width={560}
        title={sel ? <span className="flex items-center gap-2"><span className="truncate">{sel.name}</span><Pill tone={sel.status === 'onayli' ? 'ok' : 'warn'}>{sel.status === 'onayli' ? 'Onaylı' : 'Taslak'}</Pill></span> : 'Yeni karakter'}
        footer={sel ? (
          <>
            <Button busy={busy === 'save'} disabled={busy !== null} onClick={() => void c.act('update', form, 'save')}>Kaydet</Button>
            {sel.status === 'onayli' ? <a href={`/admin/video?start=text&characters=${sel.id}`} className={btn('primary')}><Clapperboard aria-hidden="true" /> Bu karakterle video</a> : <Button variant="primary" icon={Check} busy={busy === 'approve'} disabled={busy !== null || !sel.image} onClick={() => void c.act('approve', {}, 'approve')}>Onayla</Button>}
          </>
        ) : <Button variant="primary" icon={Sparkles} busy={busy === 'create'} disabled={busy !== null || !form.name.trim() || form.description.trim().length < 10} onClick={() => void c.create()}>Karakteri çiz</Button>}
      >
        <div className="space-y-5">
          {sel ? (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2"><span className="st-label mb-0">Görsel</span><Button size="sm" icon={Sparkles} busy={busy === 'gen'} disabled={busy !== null} onClick={() => void c.act('generate', { count: 2 }, 'gen')}>Yeniden çiz</Button></div>
              {sel.candidates.length ? (
                <div role="radiogroup" aria-label="Görsel seçenekleri" className="grid grid-cols-3 gap-3">{sel.candidates.map((x, i) => <button key={x.path} type="button" role="radio" aria-checked={sel.image?.path === x.path} aria-label={`Görsel ${i + 1}`} disabled={busy !== null} onClick={() => void c.act('choose', { path: x.path })} className="st-tile"><Thumb src={x.url} icon={UserRound} className="aspect-[3/4] w-full" /></button>)}</div>
              ) : sel.image ? <Thumb src={sel.image.url} icon={UserRound} fit="contain" className="h-64 w-full rounded-lg" /> : <p className="st-meta">Henüz çizim yok.</p>}
              <p className="st-meta mt-2">{sel.image ? 'Onaylanan görsel her sahnede aynı kullanılır.' : 'Onaylamak için bir görsel seçin.'}</p>
              {sel.cutout ? (
                <div className="mt-3 flex items-center gap-3 rounded-lg border border-[rgb(var(--color-border))] p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sel.cutout.url} alt="Sahne kesiti" className="h-20 w-auto rounded bg-white" />
                  <p className="st-meta">Sahnelerde kullanılan kesit. Kenarları temiz değilse düz zeminli bir görsel seçip yeniden onaylayın.</p>
                </div>
              ) : null}
            </div>
          ) : null}
          <Field label="Ad"><input className="st-input" value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Örnek: Tonton Böcek" /></Field>
          <Field label="Görünüş"><textarea className="st-input" rows={4} value={form.description} maxLength={800} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Saç, kıyafet, renk ve ayırt edici özellikler" /></Field>
          <Field label="Kişilik ve konuşma tarzı"><textarea className="st-input" rows={2} value={form.personality} maxLength={400} onChange={(e) => setForm({ ...form, personality: e.target.value })} placeholder="Örnek: Esprili, kısa cümlelerle konuşur" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Çizim tarzı"><select className="st-input" value={form.style} onChange={(e) => setForm({ ...form, style: e.target.value as CharacterStyle })}>{CHARACTER_STYLES.map((s) => <option key={s} value={s}>{CHARACTER_STYLE_INFO[s].label}</option>)}</select></Field>
            <Field label="Rol"><select className="st-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as CharacterRole })}>{CHARACTER_ROLES.map((r) => <option key={r} value={r}>{CHARACTER_ROLE_LABEL[r]}</option>)}</select></Field>
          </div>
          <div className="flex items-end gap-2">
            <Field label="Ses" className="flex-1"><select className="st-input" value={form.voice.name ?? ''} onChange={(e) => setForm({ ...form, voice: { ...form.voice, name: e.target.value || null } })}><option value="">Anlatıcı sesi</option>{c.voices.map((v) => <option key={v.name} value={v.name}>{voiceName(v)}</option>)}</select></Field>
            <Field label="Hız" className="w-24"><input type="number" step={0.05} min={0.7} max={1.4} className="st-input" value={form.voice.rate ?? 1.05} onChange={(e) => setForm({ ...form, voice: { ...form.voice, rate: Number(e.target.value) } })} /></Field>
            <IconButton icon={Play} label="Sesi dinle" disabled={!form.voice.name} onClick={() => void c.sample()} className="h-10 w-10 border border-[rgb(var(--color-border))]" />
          </div>
          {c.free === false ? <Note tone="warn">Çizimler şu an ücretli: Gemini ile, aylık bütçeden yapılır.</Note> : c.free ? <p className="st-meta">Çizim, Cloudflare’in günlük ücretsiz kotasıyla yapılır.</p> : null}
          {sel ? (
            <Fold title="Diğer işlemler">
              <div className="flex flex-wrap gap-2">
                {sel.status === 'onayli' ? <Button size="sm" icon={Check} busy={busy === 'approve'} disabled={busy !== null || !sel.image} onClick={() => void c.act('approve', {}, 'approve')}>Yeniden onayla</Button> : null}
                {sel.status === 'onayli' && sel.role === 'sunucu' ? <Button size="sm" icon={UserRound} busy={busy === 'presenter'} disabled={busy !== null} onClick={() => void c.makePresenter()}>Haber sunucusu yap</Button> : null}
                {sure ? null : <Button size="sm" variant="danger" icon={Archive} disabled={busy !== null} onClick={() => setSure(true)}>Arşivle</Button>}
              </div>
              {sure ? <Note tone="warn"><p>{sel.name} listeden kalkar.</p><div className="mt-3 flex gap-2"><Button size="sm" variant="danger" disabled={busy !== null} onClick={() => void c.archive().then((ok) => ok && setOpen(false))}>Arşivle</Button><Button size="sm" onClick={() => setSure(false)}>Vazgeç</Button></div></Note> : null}
            </Fold>
          ) : null}
        </div>
      </Drawer>
    </div>
  )
}
