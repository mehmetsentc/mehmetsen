'use client'

/**
 * SESLENDİRME AYARLARI (20 Ara 2026) — bütün haber videolarının ses, müzik, görünüm, paylaşım ve anlatım ayarları tek sayfada,
 * tek «Kaydet» ile. Önceki «Kategori önerileri», «Kategori sesleri», «Sunucular ve sesler», «İl ses ve renk» ve
 * «Seslendirme tarzları» bölümlerinin yerine geçer; veriler aynı yerde durur (mediaStudioSettings/reelsVoice).
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Mic2 } from 'lucide-react'
import { shareCall, type ShareDoc } from '@/components/admin/social/CategoryRecipesPanel'
import { CityBrandingPanel } from '@/components/admin/social/CityBrandingPanel'
import type { PersonasView } from '@/components/admin/social/ReelsStudio'
import { reelsCall, type VoiceSettings, type VoicesResponse } from '@/components/admin/social/reelsApi'
import type { TtsUsage } from '@/components/admin/social/TtsUsageMeters'
import { useVoicePlayer } from '@/components/admin/social/useVoicePlayer'
import type { ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { parseCategoryRecipes, recipeGroups, type CategoryRecipe } from '@/lib/reels/categoryRecipe'
import { everywhere, mainVoice } from '@/lib/reels/mainVoice'
import { RATE_PRESETS } from '@/lib/reels/voiceRules'
import { autoVoiceForCategory, VOICE_TONE_IDS, VOICE_TONES, type VoiceToneId, type VoiceToneOverrides } from '@/lib/reels/voiceTones'
import type { VoiceTuning } from '@/lib/reels/voiceTuning'
import { cn } from '@/lib/utils'
import { Button, EmptyState, Note, OverflowMenu, SearchInput, Segmented, Tabs, Toggle } from '../../ui'
import { Fact } from '../../ui/Columns'
import { useMusicTracks } from './MusicSelect'
import { PersonasV2 } from './PersonasV2'
import { voiceRows } from './VoiceBrowser'
import { CategoryForm, FORM_TABS, ManyForm, ManyMusic, rowName, ToneForm, voiceFor, VoiceNow, VoicePicker, type Draft, type FormCtl, type FormTab } from './VoiceSettingsForms'
import { Group, SaveBar, type Msg } from './voiceBits'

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

/** Sağda ayarları açılan şey. `cats`: bir ya da birden çok kategori. */
type Sel = { kind: 'all' | 'personas' | 'cities' } | { kind: 'cats'; ids: string[] } | { kind: 'tone'; id: VoiceToneId }

/** Sol listede kategori dışı satır. */
const Item = ({ on, title, note, onClick }: { on: boolean; title: string; note?: string; onClick: () => void }) => (
  <button type="button" aria-current={on ? 'true' : undefined} onClick={onClick} className={cn('block w-full rounded-lg px-3 py-2 text-left', on ? 'bg-[rgb(var(--st-info-soft))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
    <span className="block truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{title}</span>
    {note ? <span className="st-meta block truncate">{note}</span> : null}
  </button>
)

/** Kullanım koşulları: kota, yedek ses ve klon izni yazıyla; ayarlar buradan kaydedilir. */
function VoiceTerms({ c, voice, text, children }: { c: FormCtl; voice: string; text: string; children: ReactNode }) {
  const row = c.byName.get(voice)
  const blocked = c.problem(voice)
  const seen = c.quota.usage || c.quota.api ? new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : null
  // saat, kota okunduğunda bir kez yazılır; her çizimde değişmez
  const [readAt, setReadAt] = useState<string | null>(null)
  useEffect(() => { setReadAt(seen) }, [c.quota.usage, c.quota.api]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <aside aria-label="Kullanım koşulları" className="flex min-h-0 flex-col border-[rgb(var(--color-border))] max-lg:border-t lg:border-l">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
        <h2 className="st-h2">Kullanım koşulları</h2>
        <p className="st-meta">{text}</p>
        <Fact label="Ses">{rowName(c.byName, voice)}</Fact>
        <Fact label="Kota" tone={blocked ? 'warn' : undefined}>{row ? `kalan ${row.left}${readAt ? `, saat ${readAt} okuması` : ''}` : 'doğrulanamadı'}</Fact>
        <Fact label="Yedek ses">kota bitince ücretsiz hakkı kalan ses okur</Fact>
        <Fact label="Ücretli kullanım" tone={c.quota.usage?.overageApproved ? 'warn' : undefined}>{c.quota.usage?.overageApproved ? 'bu ay onaylı' : c.quota.usage ? 'kapalı; onaysız geçilmez' : 'durumu okunamadı'}</Fact>
        <Fact label="Klonlama">yalnız izin belgesi olan kişi için</Fact>
      </div>
      <div className="border-t border-[rgb(var(--border-subtle))] p-4">{children}</div>
    </aside>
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
  const [sel, setSel] = useState<Sel>({ kind: 'all' })
  const [tab, setTab] = useState<FormTab>('ses')
  const [listOpen, setListOpen] = useState(false) // yalnız dar ekran: liste mi ayarlar mı görünür
  const [citiesSeen, setCitiesSeen] = useState(false)
  const [applying, setApplying] = useState<string | null>(null)
  const [undo, setUndo] = useState<Pick<Draft, 'defaultVoice' | 'categoryVoices'> | null>(null)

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
  const before = { defaultVoice: saved.defaultVoice, categoryVoices: saved.categoryVoices }
  const useEverywhere = (voice: string) => void applyAll(everywhere(voice, saved.categoryVoices), `Bundan sonra hazırlanan bütün haberleri ${rowName(byName, voice)} okuyacak.`, voice, before)
  const setVoices = (ids: string[], voice: string) => {
    const categoryVoices = { ...saved.categoryVoices }
    for (const id of ids) if (voice) categoryVoices[id] = voice; else delete categoryVoices[id]
    const who = ids.length === 1 ? all.find((x) => x.id === ids[0])?.name ?? 'Kategori' : `${ids.length} kategori`
    void applyAll({ defaultVoice: saved.defaultVoice, categoryVoices }, voice ? `${who}: ${rowName(byName, voice)} okuyacak.` : `${who}: ses otomatik seçilecek.`, voice || 'auto', before)
  }

  const listen = (id: string, voice: string, tuning?: VoiceTuning | null) => void player.listen(id, { voice, tuning, categoryId: id.startsWith('__') ? undefined : id })
  const play = (id: string) => (player.playing === id ? (player.loaded ? 'playing' : 'loading') : 'idle') as 'idle' | 'loading' | 'playing'
  const current = draft.defaultVoice ?? data.effective.voice
  const main = mainVoice(all.map((x) => x.id), (id) => voiceFor(draft, id).voice, current)
  const others = new Set(main.others)
  const ctl: FormCtl = {
    setVoices, busy: applying, main: main.voice, quota: { usage, api }, used,
    draft, share, shareErr, tracks, rows, byName, play, listen,
    player: { playing: player.playing, loaded: player.loaded, listen },
    // listede olmayan API sesi (sağlayıcı kapatılmış): liste geldiyse söylenir
    problem: (v) => (byName.has(v) ? byName.get(v)!.blocked : v.startsWith('api:') && api ? 'VOICE_UNKNOWN' : null),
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
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const shown = groups
    .map((g) => ({ ...g, categories: g.categories.filter((x) => (!needle || x.name.toLocaleLowerCase('tr-TR').includes(needle)) && (only === 'all' || others.has(x.id))) }))
    .filter((g) => g.categories.length)
  const ids = sel.kind === 'cats' ? sel.ids : []
  const toggle = (list: string[], on: boolean) => {
    const next = on ? [...new Set([...ids, ...list])] : ids.filter((id) => !list.includes(id))
    setSel(next.length ? { kind: 'cats', ids: next } : { kind: 'all' })
  }
  const go = (x: Sel) => { setSel(x); setListOpen(false); if (msg?.ok && !undo) setMsg(null); if (x.kind === 'cities') setCitiesSeen(true) }
  const changed = (id: string) => !same([saved.categoryTuning[id], saved.categoryRecipes[id], shareSaved?.categories[id]], [draft.categoryTuning[id], draft.categoryRecipes[id], share?.categories[id]])

  const rate = draft.rate ?? data.effective.rate
  const preset: string = RATE_PRESETS.find((p) => Math.abs(rate - p.rate) < 0.001)?.id ?? 'ozel'
  const cat = ids.length === 1 ? all.find((x) => x.id === ids[0]) : undefined
  const tabs = cat ? FORM_TABS : sel.kind === 'all' || ids.length ? FORM_TABS.slice(0, 2) : []
  const at: FormTab = tabs.some((t) => t.id === tab) ? tab : 'ses'
  const title = sel.kind === 'all' ? 'Bütün haberler' : sel.kind === 'personas' ? 'Haber sunucuları' : sel.kind === 'cities' ? 'İller' : sel.kind === 'tone' ? VOICE_TONES[sel.id].label : cat?.name ?? `${ids.length} kategori`
  const check = 'h-[18px] w-[18px] shrink-0 accent-[rgb(var(--color-brand))]'
  const scroll = 'min-h-0 flex-1 overflow-y-auto overscroll-contain'
  return (
    <div data-voice-settings className="st-panel grid lg:overflow-hidden lg:h-[calc(100dvh-270px)] lg:min-h-[540px] lg:grid-cols-[240px_minmax(0,1fr)_272px] 2xl:grid-cols-[280px_minmax(0,1fr)_340px]">
      <div className={cn('flex min-h-0 flex-col border-[rgb(var(--color-border))] lg:border-r', !listOpen && 'max-lg:hidden')}>
        <div className="space-y-2 border-b border-[rgb(var(--color-border))] p-3">
          <h2 className="st-h2 px-1">Ses profilleri</h2>
          <Item on={sel.kind === 'all'} title="Bütün haberler" note={`Okuyan: ${rowName(byName, main.voice)}`} onClick={() => go({ kind: 'all' })} />
          <SearchInput value={q} onChange={setQ} placeholder="Kategori ara" />
          <Segmented label="Kategori süzgeci" value={only} onChange={setOnly} options={[{ id: 'all', label: 'Tümü' }, { id: 'other', label: 'Sesi farklı', count: main.others.length }]} />
        </div>
        <nav aria-label="Kategoriler" className={scroll}>
          {shown.length ? shown.map((g, i) => {
            const list = g.categories.map((x) => x.id)
            const full = list.every((id) => ids.includes(id))
            return (
              <Group key={g.label} title={g.label} first={i === 0} force={!!needle || only !== 'all'} action={<input type="checkbox" aria-label={`${g.label}: hepsini seç`} title="Hepsini seç" checked={full} onChange={() => toggle(list, !full)} className={check} />}>
                {g.categories.map((x) => {
                  const on = ids.includes(x.id)
                  const voice = voiceFor(draft, x.id).voice
                  return (
                    <div key={x.id} data-category={x.id} className={cn('flex items-center gap-2 pl-4 pr-4', on ? 'bg-[rgb(var(--st-info-soft))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
                      <button type="button" aria-current={on ? 'true' : undefined} onClick={() => go({ kind: 'cats', ids: [x.id] })} className="min-h-11 min-w-0 flex-1 py-2 text-left">
                        <span className="block truncate text-[14px] font-medium text-[rgb(var(--color-text))]">{x.name}{changed(x.id) ? <span className="text-[rgb(var(--st-warn))]"> (kaydedilmedi)</span> : null}</span>
                        {others.has(x.id) ? <span className="st-meta block truncate">{rowName(byName, voice)}</span> : null}
                      </button>
                      <input type="checkbox" aria-label={`${x.name}: birlikte ayarla`} title="Birlikte ayarlamak için işaretleyin" checked={on} onChange={(e) => toggle([x.id], e.target.checked)} className={check} />
                    </div>
                  )
                })}
              </Group>
            )
          }) : <EmptyState compact icon={Mic2} title="Eşleşen kategori yok" />}
          {needle || only !== 'all' ? null : (
            <div className="space-y-0.5 p-2">
              <p className="st-meta px-3 pb-1 pt-2">Özel durumlar</p>
              {tones.map((t) => <Item key={t} on={sel.kind === 'tone' && sel.id === t} title={VOICE_TONES[t].label} note={WHEN[t]} onClick={() => go({ kind: 'tone', id: t })} />)}
              {personas ? <Item on={sel.kind === 'personas'} title="Haber sunucuları" onClick={() => go({ kind: 'personas' })} /> : null}
              <Item on={sel.kind === 'cities'} title="İller" note="İle özel ses, müzik ve renk" onClick={() => go({ kind: 'cities' })} />
            </div>
          )}
        </nav>
      </div>

      <div className={cn('flex min-h-0 min-w-0 flex-col', listOpen && 'max-lg:hidden')}>
        <div className="border-b border-[rgb(var(--color-border))] px-4 pt-3">
          <div className="flex items-center gap-3 pb-2">
            <h2 className="st-h2 min-w-0 flex-1 truncate">{title}</h2>
            {ids.length > 1 ? <Button size="sm" variant="ghost" onClick={() => go({ kind: 'all' })}>Seçimi kaldır</Button> : null}
            {sel.kind === 'all' || ids.length ? <OverflowMenu label="Ses seçenekleri" items={[{ label: 'Sesi haberin konusuna göre otomatik seç', onSelect: () => (ids.length ? setVoices(ids, '') : void applyAll({ defaultVoice: 'tr-TR-Wavenet-D', categoryVoices: {} }, 'Ses artık haberin konusuna göre otomatik seçilir.', 'auto', before)) }]} /> : null}
            <Button size="sm" className="lg:hidden" onClick={() => setListOpen(true)}>Kategori değiştir</Button>
          </div>
          {tabs.length ? <Tabs label={`${title} ayarları`} value={at} onChange={setTab} options={tabs} className="-mb-px" /> : null}
        </div>
        <div hidden={sel.kind === 'cities'} className={cn(scroll, 'p-4')} data-voice-pane>
          {sel.kind === 'all' && at === 'muzik' ? <ManyMusic c={ctl} ids={all.map((x) => x.id)} /> : null}
          {sel.kind === 'all' && at === 'ses' ? (
            <div className="space-y-5" data-main-voice={main.voice}>
              <div className="grid gap-x-8 gap-y-4 xl:grid-cols-2">
                <VoiceNow c={ctl} voice={main.voice} listenId="__ana" title="Haberleri okuyan ses" onListen={() => void player.listen('__ana', { voice: main.voice, rate })} />
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Segmented label="Konuşma hızı" value={preset} onChange={(id) => edit((d) => ({ ...d, rate: RATE_PRESETS.find((p) => p.id === id)!.rate }))} options={RATE_PRESETS.map((p) => ({ id: p.id as string, label: p.label }))} />
                    <input type="range" aria-label="Hız ince ayarı" min={0.8} max={1.3} step={0.05} value={rate} onChange={(e) => edit((d) => ({ ...d, rate: Number(e.target.value) }))} className="st-range min-w-[100px] flex-1" />
                    <span className="w-10 text-right text-[13px] font-semibold tabular-nums">{rate.toFixed(2).replace('.', ',')}</span>
                  </div>
                  <Toggle className="mt-3" checked={draft.toneRates} onChange={(v) => edit((d) => ({ ...d, toneRates: v }))} label="Spor biraz canlı, vefat haberi biraz sakin okunsun" />
                </div>
              </div>
              {main.others.length || main.textVideo ? (
                <div className="flex flex-wrap items-center gap-3" data-voice-mixed>
                  <p className="min-w-[200px] flex-1 text-[13px] text-[rgb(var(--color-body))]">{[main.others.length ? `${main.others.length} kategoriyi başka ses okuyor` : '', main.textVideo ? `Metinden Video'da ${rowName(byName, main.textVideo)} okuyor` : ''].filter(Boolean).join('. ')}.</p>
                  <Button size="sm" busy={applying === main.voice} disabled={!!applying} onClick={() => useEverywhere(main.voice)}>Hepsinde bu sesi kullan</Button>
                </div>
              ) : null}
              {apiError ? <Note tone="warn"><span className="flex flex-wrap items-center gap-3">{apiError}<Button size="sm" onClick={() => void loadUsage('api')}>Yeniden dene</Button></span></Note> : null}
              <VoicePicker c={ctl} selected={main.others.length || main.textVideo ? undefined : main.voice} selectedLabel="Haberleri okuyor" actionLabel="Bütün haberlerde kullan" onPick={useEverywhere} />
            </div>
          ) : null}
          {cat ? <CategoryForm c={ctl} cat={cat} tab={at} sharedWith={(t) => toneUse.get(t) ?? 0} /> : ids.length ? <ManyForm key={ids.join()} c={ctl} ids={ids} tab={at} /> : null}
          {sel.kind === 'tone' ? <ToneForm c={ctl} id={sel.id} /> : null}
          {sel.kind === 'personas' && personas ? <PersonasV2 view={personas} voices={data} onSaved={onPersonas} /> : null}
        </div>
        {citiesSeen ? <div hidden={sel.kind !== 'cities'} className={cn(scroll, 'p-4')}><CityBrandingPanel /></div> : null}
      </div>
      <VoiceTerms c={ctl} voice={cat ? voiceFor(draft, cat.id).voice : main.voice} text={cat ? cat.name : 'Bütün haberler'}>
        <SaveBar inline dirty={dirty} saving={saving} msg={msg} action={undo ? <Button size="sm" busy={applying === 'geri'} onClick={() => void applyAll(undo, 'Önceki sesler geri geldi.', 'geri', null)}>Geri al</Button> : null} onSave={() => void save()} onReset={() => (setDraft(saved), setShare(shareSaved), setMsg(null), setUndo(null))} />
      </VoiceTerms>
    </div>
  )
}
