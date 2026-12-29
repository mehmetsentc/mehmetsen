'use client'

/**
 * SESLENDİRME AYARLARI (20 Ara 2026) — bütün haber videolarının ses, müzik, görünüm, paylaşım ve anlatım ayarları tek sayfada,
 * tek «Kaydet» ile. Önceki «Kategori önerileri», «Kategori sesleri», «Sunucular ve sesler», «İl ses ve renk» ve
 * «Seslendirme tarzları» bölümlerinin yerine geçer; veriler aynı yerde durur (mediaStudioSettings/reelsVoice).
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Mic2 } from 'lucide-react'
import { shareCall, templateName, type ShareDoc } from '@/components/admin/social/CategoryRecipesPanel'
import { CityBrandingPanel } from '@/components/admin/social/CityBrandingPanel'
import type { PersonasView } from '@/components/admin/social/ReelsStudio'
import { reelsCall, voiceLabel, type VoiceSettings, type VoicesResponse } from '@/components/admin/social/reelsApi'
import type { TtsUsage } from '@/components/admin/social/TtsUsageMeters'
import { useVoicePlayer } from '@/components/admin/social/useVoicePlayer'
import { MUSIC_LABEL } from '@/components/admin/social/VoiceTonesPanel'
import { voiceReason, type ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { categoryMusic, categoryMusicText } from '@/lib/reels/categoryMusic'
import { parseCategoryRecipes, recipeGroups, resolveCategoryRecipe, type CategoryRecipe } from '@/lib/reels/categoryRecipe'
import { everywhere, mainVoice } from '@/lib/reels/mainVoice'
import { RATE_PRESETS } from '@/lib/reels/voiceRules'
import { autoVoiceForCategory, VOICE_TONE_IDS, VOICE_TONES, type VoiceToneId, type VoiceToneOverrides } from '@/lib/reels/voiceTones'
import type { VoiceTuning } from '@/lib/reels/voiceTuning'
import { cn } from '@/lib/utils'
import { Button, EmptyState, Note, OverflowMenu, Panel, Pill, SearchInput, Segmented, Toggle } from '../../ui'
import { musicName, useMusicTracks } from './MusicSelect'
import { PersonasV2 } from './PersonasV2'
import { AssignDrawer, BlockedNote, VoiceBrowser, voiceRows, type VoiceRow } from './VoiceBrowser'
import { BulkDrawer, CategoryDrawer, QUIET_TONES, rowName, ToneDrawer, voiceFor, type Bulk, type Draft, type FormCtl } from './VoiceSettingsForms'
import { Group, ListenButton, SaveBar, SectionHead, type Msg } from './voiceBits'

const draftOf = (s: VoiceSettings): Draft => ({
  defaultVoice: s.defaultVoice,
  rate: s.rate,
  toneRates: s.toneRates === true,
  categoryVoices: s.categoryVoices ?? {},
  categoryTuning: s.categoryTuning ?? {},
  categoryRecipes: parseCategoryRecipes(s.categoryRecipes),
  voiceTones: (s as { voiceTones?: VoiceToneOverrides }).voiceTones ?? {},
})
/** Anahtar sırasından etkilenmeyen karşılaştırma: geri alınan değişiklik «değişti» sayılmaz. */
const canon = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? ''
const same = (a: unknown, b: unknown) => canon(a) === canon(b)
/** Boş değerler atılır; hiç alan kalmazsa kayıt silinir. */
function put<T extends object>(map: Record<string, T>, id: string, patch: Partial<T> | null): Record<string, T> {
  const next = { ...map }
  const cur = patch ? Object.fromEntries(Object.entries({ ...map[id], ...patch }).filter(([, v]) => v !== undefined)) : {}
  if (Object.keys(cur).length) next[id] = cur as T
  else delete next[id]
  return next
}
/** Kategoriden önce gelen, haberin içeriğine göre seçilen tarzlar. */
const CONTENT_TONES: VoiceToneId[] = ['vefat', 'afet', 'asayis', 'sondakika']
const WHEN: Partial<Record<VoiceToneId, string>> = { vefat: 'Ölüm haberi', afet: 'Deprem, sel, heyelan', asayis: 'Olay ve adliye haberi', sondakika: 'Son dakika işaretli haber' }

/** Kapatınca içi silinmez: kaydedilmemiş değişiklik ve arama korunur. */
function Section({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  const [on, setOn] = useState(false)
  const [seen, setSeen] = useState(false)
  return (
    <section>
      <button type="button" aria-expanded={on} onClick={() => (setOn(!on), setSeen(true))} className="st-panel flex w-full items-center gap-3 px-4 py-3 text-left">
        <ChevronDown className={cn('h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))] transition-transform', !on && '-rotate-90')} aria-hidden="true" />
        <span className="min-w-0"><span className="st-h3 block">{title}</span><span className="st-meta block">{text}</span></span>
      </button>
      {seen ? <div hidden={!on} className="mt-3 space-y-4">{children}</div> : null}
    </section>
  )
}

export function VoiceSettingsV2({ data, personas, onPersonas, onSaved, visible }: { data: VoicesResponse; personas: PersonasView | null; onPersonas: (v: PersonasView) => void; onSaved: () => void; visible: boolean }) {
  const [saved, setSaved] = useState<Draft>(() => draftOf(data.settings))
  const [draft, setDraft] = useState<Draft>(saved)
  const [share, setShare] = useState<ShareDoc | null>(null)
  const [shareSaved, setShareSaved] = useState<ShareDoc | null>(null)
  const [shareErr, setShareErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const [usage, setUsage] = useState<TtsUsage | null>(null)
  const [api, setApi] = useState<ApiVoicesResponse | null>(null)
  const [apiError, setApiError] = useState<string | null>(null)
  const tracks = useMusicTracks(visible)

  const [q, setQ] = useState('')
  const [only, setOnly] = useState<'all' | 'other'>('all')
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [open, setOpen] = useState<{ kind: 'category' | 'tone'; id: string } | { kind: 'bulk' } | null>(null)
  const [applying, setApplying] = useState<string | null>(null)
  const [undo, setUndo] = useState<Pick<Draft, 'defaultVoice' | 'categoryVoices'> | null>(null)
  const [give, setGive] = useState<VoiceRow | null>(null)

  const loadUsage = useCallback(async (which: 'all' | 'google' | 'api') => {
    await Promise.all([
      which !== 'api' && reelsCall<{ usage: TtsUsage }>('GET', '/api/admin/social/reels/tts-usage').then((r) => r.ok && setUsage(r.data.usage)),
      which !== 'google' && reelsCall<ApiVoicesResponse>('GET', '/api/admin/social/reels/api-voices').then((r) => (r.ok ? (setApi(r.data), setApiError(null)) : setApiError(r.error))),
    ])
  }, [])
  useEffect(() => {
    void loadUsage('all')
    void shareCall('GET').then((r) => (r.ok ? (setShare(r.data), setShareSaved(r.data)) : setShareErr(r.error)))
  }, [loadUsage])

  const player = useVoicePlayer({ onError: (text) => setMsg(text ? { ok: false, text } : null), onSpent: (v) => void loadUsage(v.startsWith('api:') ? 'api' : 'google') })
  const groups = useMemo(() => recipeGroups(), [])
  const all = useMemo(() => groups.flatMap((g) => g.categories), [groups])
  const toneUse = useMemo(() => {
    const m = new Map<VoiceToneId, number>()
    for (const c of all) m.set(autoVoiceForCategory(c.id).toneId, (m.get(autoVoiceForCategory(c.id).toneId) ?? 0) + 1)
    return m
  }, [all])
  // hiçbir kategoriden açılamayan tarz da burada görünür; ayarsız kalmasın
  const tones = useMemo(() => [...CONTENT_TONES, ...VOICE_TONE_IDS.filter((t) => !CONTENT_TONES.includes(t) && !toneUse.has(t))], [toneUse])
  const rows = useMemo(() => voiceRows(data.voices, usage, api), [data.voices, usage, api])
  const byName = useMemo(() => new Map(rows.map((r) => [r.name, r])), [rows])
  const used = useMemo(() => {
    const m = new Map<string, number>()
    for (const v of Object.values(draft.categoryVoices)) m.set(v, (m.get(v) ?? 0) + 1)
    return m
  }, [draft.categoryVoices])

  const edit = (f: (d: Draft) => Draft) => (setDraft(f), setMsg(null), setUndo(null))
  const keys = (Object.keys(draft) as Array<keyof Draft>).filter((k) => !same(draft[k], saved[k]))
  const shareDirty = !same(share, shareSaved)
  const dirty = keys.length > 0 || shareDirty

  const save = async () => {
    setSaving(true)
    setMsg(null)
    setUndo(null)
    if (keys.length) {
      // Yalnız değişen alanlar gider; il profilleri, sunucular ve diğer ayarlara dokunulmaz.
      const r = await reelsCall<{ settings: VoiceSettings }>('POST', '/api/admin/social/reels/voices', Object.fromEntries(keys.map((k) => [k, draft[k]])))
      if (!r.ok) return (setSaving(false), setMsg({ ok: false, text: r.error }))
      const next = draftOf(r.data.settings)
      setSaved(next)
      setDraft(next)
      onSaved()
    }
    if (shareDirty && share) {
      const r = await shareCall('PUT', share)
      if (!r.ok) return (setSaving(false), setMsg({ ok: false, text: `${keys.length ? 'Ses ve video ayarları kaydedildi. ' : ''}Paylaşım türleri kaydedilemedi: ${r.error}` }))
      const merged = { categories: { ...share.categories, ...r.data.categories }, default: r.data.default }
      setShare(merged)
      setShareSaved(merged)
    }
    setSaving(false)
    setMsg({ ok: true, text: 'Kaydedildi. Bundan sonra hazırlanan videolarda geçerli.' })
  }

  /** Tek tuş: ses hemen kaydedilir; sayfadaki diğer kaydedilmemiş değişikliklere dokunulmaz. */
  const applyAll = async (next: Pick<Draft, 'defaultVoice' | 'categoryVoices'>, text: string, busy: string, back: typeof undo) => {
    setApplying(busy)
    setMsg(null)
    const r = await reelsCall<{ settings: VoiceSettings }>('POST', '/api/admin/social/reels/voices', next)
    setApplying(null)
    if (!r.ok) return setMsg({ ok: false, text: r.error })
    const { defaultVoice, categoryVoices } = draftOf(r.data.settings)
    setSaved((d) => ({ ...d, defaultVoice, categoryVoices }))
    setDraft((d) => ({ ...d, defaultVoice, categoryVoices }))
    setUndo(back)
    setMsg({ ok: true, text })
    onSaved()
  }
  const useEverywhere = (voice: string) => void applyAll(everywhere(voice, saved.categoryVoices), `Bundan sonra hazırlanan bütün haberleri ${rowName(byName, voice)} okuyacak.`, voice, { defaultVoice: saved.defaultVoice, categoryVoices: saved.categoryVoices })

  const listen = (id: string, voice: string, tuning?: VoiceTuning | null) => void player.listen(id, { voice, tuning, categoryId: id.startsWith('__') ? undefined : id })
  const play = (id: string) => (player.playing === id ? (player.loaded ? 'playing' : 'loading') : 'idle') as 'idle' | 'loading' | 'playing'
  const ctl: FormCtl = {
    draft, share, shareErr, tracks, rows, byName, play, listen,
    player: { playing: player.playing, loaded: player.loaded, listen },
    // listede olmayan API sesi (sağlayıcı kapatılmış): liste geldiyse söylenir
    problem: (v) => (byName.has(v) ? byName.get(v)!.blocked : v.startsWith('api:') && api ? 'VOICE_UNKNOWN' : null),
    setVoice: (id, voice) => edit((d) => {
      const categoryVoices = { ...d.categoryVoices }
      if (voice) categoryVoices[id] = voice
      else delete categoryVoices[id]
      return { ...d, categoryVoices }
    }),
    setTuning: (id, t) => edit((d) => {
      const categoryTuning = { ...d.categoryTuning }
      if (t) categoryTuning[id] = t
      else delete categoryTuning[id]
      return { ...d, categoryTuning }
    }),
    patchRecipe: (id, p) => edit((d) => ({ ...d, categoryRecipes: put<CategoryRecipe>(d.categoryRecipes, id, p) })),
    patchTone: (id, p) => edit((d) => ({ ...d, voiceTones: put(d.voiceTones as Record<string, object>, id, p) as VoiceToneOverrides })),
    patchShare: (id, p) => {
      setMsg(null)
      setShare((s) => {
        if (!s) return s
        const categories = { ...s.categories }
        if (p) categories[id] = { ...(categories[id] ?? s.default), ...p }
        else delete categories[id]
        return { ...s, categories }
      })
    },
  }
  const bulk = (f: (id: string) => void) => {
    for (const id of picked) f(id)
    setPicked(new Set())
    setOpen(null)
  }
  const applyBulk = (b: Bulk) => bulk((id) => {
    if (b.voice) ctl.setVoice(id, b.voice)
    if (b.tuning !== undefined) ctl.setTuning(id, b.tuning)
    if (b.music) ctl.patchRecipe(id, { music: b.music === 'auto' ? undefined : b.music })
  })

  const current = draft.defaultVoice ?? data.effective.voice
  const main = mainVoice(all.map((x) => x.id), (id) => voiceFor(draft, id).voice, current)
  const others = new Set(main.others)
  const mainRow = byName.get(main.voice)
  const mainBad = ctl.problem(main.voice)
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const shown = groups
    .map((g) => ({ ...g, categories: g.categories.filter((x) => (!needle || x.name.toLocaleLowerCase('tr-TR').includes(needle)) && (only === 'all' || others.has(x.id))) }))
    .filter((g) => g.categories.length)
  const toggle = (ids: string[], on: boolean) => setPicked((old) => {
    const next = new Set(old)
    for (const id of ids) if (on) next.add(id); else next.delete(id)
    return next
  })
  const changed = (id: string) => !same([saved.categoryVoices[id], saved.categoryTuning[id], saved.categoryRecipes[id], shareSaved?.categories[id]], [draft.categoryVoices[id], draft.categoryTuning[id], draft.categoryRecipes[id], share?.categories[id]])

  const rate = draft.rate ?? data.effective.rate
  const preset: string = RATE_PRESETS.find((p) => Math.abs(rate - p.rate) < 0.001)?.id ?? 'ozel'
  const openCat = open?.kind === 'category' ? all.find((x) => x.id === open.id) : undefined
  const check = 'h-[18px] w-[18px] shrink-0 accent-[rgb(var(--color-brand))]'
  return (
    <div className="space-y-4" data-voice-settings>
      <SectionHead title="Haber sesi" text="Bir ses seçin, bütün haberleri o okusun." />

      <Panel bodyClassName="p-0">
        <div className="grid gap-x-8 gap-y-4 p-4 lg:grid-cols-2" data-main-voice={main.voice}>
          <div className="min-w-0">
            <p className="st-meta">Haberleri okuyan ses</p>
            <div className="mt-1 flex items-center gap-3">
              <ListenButton state={play('__ana')} label={rowName(byName, main.voice)} disabled={!!player.playing && player.playing !== '__ana'} onClick={() => void player.listen('__ana', { voice: main.voice, rate })} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[20px] font-semibold leading-tight text-[rgb(var(--color-text))]">{mainRow?.label ?? voiceLabel(main.voice)}</p>
                <p className="st-meta truncate">{mainRow ? `${mainRow.providerName}, kalan ${mainRow.left}` : null}</p>
              </div>
              <OverflowMenu label="Ses seçenekleri" items={[{ label: 'Sesi haberin konusuna göre otomatik seç', onSelect: () => void applyAll({ defaultVoice: 'tr-TR-Wavenet-D', categoryVoices: {} }, 'Ses artık haberin konusuna göre otomatik seçilir.', 'auto', { defaultVoice: saved.defaultVoice, categoryVoices: saved.categoryVoices }) }]} />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented label="Konuşma hızı" value={preset} onChange={(id) => edit((d) => ({ ...d, rate: RATE_PRESETS.find((p) => p.id === id)!.rate }))} options={RATE_PRESETS.map((p) => ({ id: p.id as string, label: p.label }))} />
              <input type="range" aria-label="Hız ince ayarı" min={0.8} max={1.3} step={0.05} value={rate} onChange={(e) => edit((d) => ({ ...d, rate: Number(e.target.value) }))} className="st-range min-w-[120px] flex-1" />
              <span className="w-10 text-right text-[13px] font-semibold tabular-nums">{rate.toFixed(2).replace('.', ',')}</span>
            </div>
            <Toggle className="mt-3" checked={draft.toneRates} onChange={(v) => edit((d) => ({ ...d, toneRates: v }))} label="Spor biraz canlı, vefat haberi biraz sakin okunsun" />
          </div>
          {mainBad ? <div className="lg:col-span-2"><BlockedNote code={mainBad} /></div> : null}
          {main.others.length || main.textVideo ? (
            <div className="flex flex-wrap items-center gap-3 lg:col-span-2" data-voice-mixed>
              <p className="min-w-[200px] flex-1 text-[13px] text-[rgb(var(--color-body))]">{[main.others.length ? `${main.others.length} kategoriyi başka ses okuyor` : '', main.textVideo ? `Metinden Video'da ${rowName(byName, main.textVideo)} okuyor` : ''].filter(Boolean).join('. ')}.</p>
              <Button size="sm" busy={applying === main.voice} disabled={!!applying} onClick={() => useEverywhere(main.voice)}>Hepsinde bu sesi kullan</Button>
            </div>
          ) : null}
        </div>
        <div className="border-t border-[rgb(var(--color-border))] p-4">
          {apiError ? <Note tone="warn" className="mb-3"><span className="flex flex-wrap items-center gap-3">{apiError}<Button size="sm" onClick={() => void loadUsage('api')}>Yeniden dene</Button></span></Note> : null}
          <VoiceBrowser idPrefix="liste" rows={rows} player={ctl.player} used={used} quota={{ usage, api }} selected={main.others.length || main.textVideo ? undefined : main.voice} selectedLabel="Haberleri okuyor" busy={applying} actionLabel="Bütün haberlerde kullan" onAction={(r) => useEverywhere(r.name)} onMore={setGive} />
        </div>
      </Panel>

      <Panel title="Kategoriye özel ses, müzik ve görünüm" bodyClassName="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-[rgb(var(--color-border))] p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Kategori ara" className="min-w-[180px] flex-1" />
          <Segmented label="Ses süzgeci" value={only} onChange={setOnly} options={[{ id: 'all', label: 'Tümü' }, { id: 'other', label: 'Sesi farklı', count: main.others.length }]} />
          <Button size="sm" onClick={() => toggle(shown.flatMap((g) => g.categories.map((x) => x.id)), true)}>Hepsini seç</Button>
        </div>
        {picked.size ? (
          <div className="flex flex-wrap items-center gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--st-brand-soft))] px-4 py-3" role="status">
            <span className="flex-1 text-[14px] font-semibold text-[rgb(var(--color-text))]">{picked.size} kategori seçili</span>
            <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>Seçimi kaldır</Button>
            <Button size="sm" variant="primary" onClick={() => setOpen({ kind: 'bulk' })}>Ses ya da müzik ver</Button>
            <OverflowMenu label="Seçili kategoriler" items={[
              { label: 'Sesi otomatiğe döndür', onSelect: () => bulk((id) => ctl.setVoice(id, '')) },
              { label: 'Önerilen sesi sabitle', onSelect: () => bulk((id) => ctl.setVoice(id, autoVoiceForCategory(id, draft.voiceTones).voice)) },
              { label: 'Hız ve ton ayarlarını sıfırla', onSelect: () => bulk((id) => ctl.setTuning(id, null)) },
            ]} />
          </div>
        ) : null}
        {shown.length ? shown.map((g) => {
          const ids = g.categories.map((x) => x.id)
          const full = ids.every((id) => picked.has(id))
          return (
            <Group key={g.label} title={g.label} note={`${ids.length} kategori`} force={!!needle || only !== 'all'} action={<Button size="sm" variant="ghost" aria-label={`${g.label}: ${full ? 'seçimi kaldır' : 'hepsini seç'}`} onClick={() => toggle(ids, !full)}>{full ? 'Seçimi kaldır' : 'Hepsini seç'}</Button>}>
              {g.categories.map((x) => {
                const v = voiceFor(draft, x.id)
                const bad = ctl.problem(v.voice)
                const look = resolveCategoryRecipe(x.id, draft.categoryRecipes)
                const music = tracks.list || tracks.error ? categoryMusicText(categoryMusic(x.id, draft.categoryRecipes, draft.voiceTones, tracks.list ?? []), MUSIC_LABEL) : '…'
                return (
                  <div key={x.id} data-category={x.id} className={cn('flex items-center gap-3 px-4 py-2.5 hover:bg-[rgb(var(--color-surface))]', changed(x.id) && 'bg-[rgb(var(--st-warn-soft))]')}>
                    <input type="checkbox" aria-label={`${x.name}: seç`} checked={picked.has(x.id)} onChange={(e) => toggle([x.id], e.target.checked)} className={check} />
                    <button type="button" onClick={() => setOpen({ kind: 'category', id: x.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <span className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center">
                        <span className="truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{x.name}</span>
                        <span className="min-w-0 text-[13px] text-[rgb(var(--color-body))]">
                          <span className="block truncate"><span className="md:sr-only">Ses: </span>{others.has(x.id) ? `${rowName(byName, v.voice)}${v.from === 'own' ? '' : v.from === 'parent' ? ' (üst kategori)' : ' (otomatik)'}` : <span className="text-[rgb(var(--color-muted))]">Haber sesi</span>}</span>
                          {bad && others.has(x.id) ? <span className="block text-[rgb(var(--st-warn))]">Yedek ses okur: {voiceReason(bad).toLocaleLowerCase('tr-TR')}</span> : null}
                        </span>
                        <span className="truncate text-[13px] text-[rgb(var(--color-body))]" title={music}><span className="md:sr-only">Müzik: </span>{music}</span>
                        <span className="st-meta truncate max-md:hidden"><span className="sr-only">Görünüm: </span>{look.from.template === 'sistem' || look.template === 'auto' ? 'Otomatik' : templateName(look.template)}</span>
                      </span>
                      <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
                    </button>
                    <ListenButton state={play(x.id)} label={x.name} disabled={!!player.playing && player.playing !== x.id} onClick={() => listen(x.id, v.voice, draft.categoryTuning[x.id])} />
                  </div>
                )
              })}
            </Group>
          )
        }) : <EmptyState compact icon={Mic2} title="Eşleşen kategori yok" />}
      </Panel>

      <Section title="Gelişmiş: içerik tarzı, sunucular ve iller" text="Buradaki sesler yalnız ses verilmemiş kategorilerde okur.">
      <Panel title="Haberin içeriğine göre">
        <p className="st-meta mb-3">Bu durumlarda anlatım ve müzik kategoriden önce gelir.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {tones.map((t) => {
            const b = VOICE_TONES[t]
            const d = draft.voiceTones[t] ?? {}
            const music = QUIET_TONES.has(t) && !d.musicTrackId ? 'müziksiz' : `müzik: ${musicName(tracks, d.musicTrackId ?? d.music ?? b.music, MUSIC_LABEL)}`
            return (
              <button key={t} type="button" data-tone={t} onClick={() => setOpen({ kind: 'tone', id: t })} className="st-tile flex items-center gap-3 rounded-xl px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="st-h3 truncate">{b.label}</span>{same(saved.voiceTones[t], draft.voiceTones[t]) ? null : <Pill tone="warn">Değişti</Pill>}</span>
                  <span className="st-meta mt-0.5 block truncate">{[WHEN[t], music].filter(Boolean).join(', ')}</span>
                </span>
                <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </Panel>

      {personas ? <PersonasV2 view={personas} voices={data} onSaved={onPersonas} /> : null}
      <CityBrandingPanel />
      </Section>

      <SaveBar dirty={dirty} saving={saving} msg={msg} action={undo ? <Button size="sm" busy={applying === 'geri'} onClick={() => void applyAll(undo, 'Önceki sesler geri geldi.', 'geri', null)}>Geri al</Button> : null} onSave={() => void save()} onReset={() => (setDraft(saved), setShare(shareSaved), setMsg(null), setUndo(null))} />

      {openCat ? <CategoryDrawer key={openCat.id} c={ctl} cat={openCat} sharedWith={(t) => toneUse.get(t) ?? 0} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'tone' ? <ToneDrawer c={ctl} id={open.id as VoiceToneId} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'bulk' ? <BulkDrawer c={ctl} count={picked.size} onApply={applyBulk} onClose={() => setOpen(null)} /> : null}
      {give ? <AssignDrawer voice={give} groups={groups} draft={draft.categoryVoices} rows={byName} onClose={() => setGive(null)} onApply={(ids) => (ids.forEach((id) => ctl.setVoice(id, give.name)), setGive(null))} /> : null}
    </div>
  )
}
