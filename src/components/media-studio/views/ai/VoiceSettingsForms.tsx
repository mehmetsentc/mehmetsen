'use client'

/** Seslendirme ayarları › sağ alan: seçilen kategorinin (ya da birden çok kategorinin, içerik tarzının) bütün ayarları. Taslak VoiceSettingsV2'de durur. */
import { useState, type ReactNode } from 'react'
import { LayoutTemplate, RotateCcw, Sparkles } from 'lucide-react'
import { effectName, MODE_TEXT, templateName, type Mode, type ShareDoc, type ShareRule } from '@/components/admin/social/CategoryRecipesPanel'
import { MUSIC_LABEL, tonePick, VOICE_CHOICES } from '@/components/admin/social/VoiceTonesPanel'
import { voiceLabel } from '@/components/admin/social/reelsApi'
import type { TtsUsage } from '@/components/admin/social/TtsUsageMeters'
import type { ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { STICKERS, STICKER_CATEGORIES } from '@/lib/edit/stickers'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES, effectPreviewUrl } from '@/lib/edit/videoEffects'
import { categoryLook, LOOK_LABEL } from '@/lib/reels/categoryLook'
import { categoryMusic, categoryMusicText } from '@/lib/reels/categoryMusic'
import { recipeEffectId, resolveCategoryRecipe, systemRecipe, type CategoryRecipe, type CategoryRecipes } from '@/lib/reels/categoryRecipe'
import { fixedCategoryVoice } from '@/lib/reels/categoryVoice'
import { isTrackId } from '@/lib/reels/musicModel'
import { isReelTemplateId, REEL_TEMPLATES, templateEffect } from '@/lib/reels/reelTemplates'
import { templatePreviewUrl } from '@/lib/reels/templateGallery'
import { autoVoiceForCategory, VOICE_TONES, type VoiceToneId, type VoiceToneOverrides } from '@/lib/reels/voiceTones'
import { tuningSummary, type VoiceTuning } from '@/lib/reels/voiceTuning'
import { Button, Field, Note, Thumb, Toggle } from '../../ui'
import { Fold } from './bits'
import { MusicSelect, type MusicTracks } from './MusicSelect'
import { BlockedNote, VoiceBrowser, type Player, type VoiceRow } from './VoiceBrowser'
import { ListenButton } from './voiceBits'
import { VoiceTuningEditor } from './VoiceTuningEditor'

export type Category = { id: string; name: string }
export interface Draft {
  defaultVoice: string | null
  rate: number | null
  toneRates: boolean
  categoryVoices: Record<string, string>
  categoryTuning: Record<string, VoiceTuning>
  categoryRecipes: CategoryRecipes
  voiceTones: VoiceToneOverrides
}
type TonePatch = Partial<{ prompt: string; script: string; voice: string; music: string; musicTrackId: string }>
export interface FormCtl {
  draft: Draft
  /** Ses hemen kaydedilir; '' = otomatik. */
  setVoices: (ids: string[], voice: string) => void
  /** Kaydedilmekte olan ses */
  busy: string | null
  /** Haberlerin çoğunu okuyan ses */
  main: string
  quota: { usage: TtsUsage | null; api: ApiVoicesResponse | null }
  used: Map<string, number>
  setTuning: (id: string, t: VoiceTuning | null) => void
  patchRecipe: (id: string, p: Partial<CategoryRecipe>) => void
  patchTone: (id: VoiceToneId, p: TonePatch | null) => void
  share: ShareDoc | null
  shareErr: string | null
  patchShare: (id: string, p: Partial<ShareRule> | null) => void
  tracks: MusicTracks
  rows: VoiceRow[]
  byName: Map<string, VoiceRow>
  /** Sesin haberi okumasına engel (kota, kapalı hesap …); yoksa null */
  problem: (voice: string) => string | null
  play: (id: string) => 'idle' | 'loading' | 'playing'
  listen: (id: string, voice: string, tuning?: VoiceTuning | null) => void
  player: Player
}

export const rowName = (rows: Map<string, VoiceRow>, voice: string) => {
  const r = rows.get(voice)
  return r?.api ? `${r.label}, ${r.providerName}` : r?.label ?? voiceLabel(voice)
}

/** Kategoride gerçekten okuyacak ses ve nereden geldiği. */
export function voiceFor(draft: Draft, id: string) {
  const fixed = fixedCategoryVoice(id, draft.categoryVoices)
  return fixed ? { voice: fixed.voice, from: fixed.from === id ? ('own' as const) : ('parent' as const) } : { voice: autoVoiceForCategory(id, draft.voiceTones).voice, from: 'auto' as const }
}
const withoutMusic = (draft: Draft, id: string): CategoryRecipes => {
  const { music: _, ...rest } = draft.categoryRecipes[id] ?? {}
  return { ...draft.categoryRecipes, [id]: rest }
}

function Part({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-[rgb(var(--color-border))] pt-5 first:border-t-0 first:pt-0">
      <div><h3 className="st-h3">{title}</h3>{text ? <p className="st-meta mt-0.5">{text}</p> : null}</div>
      {children}
    </section>
  )
}

/** Okuyan ses: dinle, ad, kalan hak ve sağda ek işlem. */
export function VoiceNow({ c, voice, listenId, title, onListen, children }: { c: FormCtl; voice: string; listenId: string; title: string; onListen: () => void; children?: ReactNode }) {
  const row = c.byName.get(voice)
  const bad = c.problem(voice)
  return (
    <div className="min-w-0">
      <p className="st-meta">{title}</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <ListenButton state={c.play(listenId)} label={rowName(c.byName, voice)} disabled={!!c.player.playing && c.player.playing !== listenId} onClick={onListen} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[18px] font-semibold leading-tight text-[rgb(var(--color-text))]">{row?.label ?? voiceLabel(voice)}</p>
          <p className="st-meta truncate">{row ? `${row.providerName}, kalan ${row.left}` : null}</p>
        </div>
        {children}
      </div>
      {bad ? <div className="mt-3"><BlockedNote code={bad} /></div> : null}
    </div>
  )
}

export const VoicePicker = ({ c, selected, selectedLabel, actionLabel, onPick }: { c: FormCtl; selected?: string; selectedLabel: string; actionLabel: string; onPick: (voice: string) => void }) => (
  <VoiceBrowser idPrefix="liste" rows={c.rows} player={c.player} used={c.used} quota={c.quota} selected={selected} selectedLabel={selectedLabel} busy={c.busy} actionLabel={actionLabel} onAction={(r) => onPick(r.name)} />
)

export type FormTab = 'ses' | 'muzik' | 'gorunum' | 'paylasim' | 'anlatim'
export const FORM_TABS: ReadonlyArray<{ id: FormTab; label: string }> = [{ id: 'ses', label: 'Ses' }, { id: 'muzik', label: 'Müzik' }, { id: 'gorunum', label: 'Görünüm' }, { id: 'paylasim', label: 'Paylaşım' }, { id: 'anlatim', label: 'Anlatım' }]

function ToneTexts({ c, id }: { c: FormCtl; id: VoiceToneId }) {
  const base = VOICE_TONES[id]
  const o = c.draft.voiceTones[id] ?? {}
  return (
    <>
      <Field label="Yazım talimatı" hint="Seslendirme metni bu kurala göre yazılır."><textarea className="st-input" rows={5} maxLength={400} value={o.script ?? base.script} onChange={(e) => c.patchTone(id, { script: e.target.value })} /></Field>
      <Field label="Okuma talimatı" hint="Yalnız Gemini sesi açıkken kullanılır."><textarea className="st-input" rows={4} maxLength={400} value={o.prompt ?? base.prompt} onChange={(e) => c.patchTone(id, { prompt: e.target.value })} /></Field>
    </>
  )
}

export function CategoryForm({ c, cat, tab, sharedWith }: { c: FormCtl; cat: Category; tab: FormTab; sharedWith: (id: VoiceToneId) => number }) {
  const { id } = cat
  const { draft } = c
  const own = draft.categoryRecipes[id] ?? {}
  const tuning = draft.categoryTuning[id] ?? null
  const { voice, from } = voiceFor(draft, id)
  const toneId = autoVoiceForCategory(id).toneId
  const others = sharedWith(toneId) - 1
  const res = resolveCategoryRecipe(id, draft.categoryRecipes)
  const sys = systemRecipe(id)
  const tpl = res.template === 'auto' ? sys.template : res.template
  const fx = recipeEffectId(res.template === 'auto' ? { ...res, template: sys.template } : res)
  const look = categoryLook({ categoryId: id, breaking: false })
  const img = isReelTemplateId(tpl) && res.template !== 'kart' ? templatePreviewUrl(tpl) : `/reels/kartlar/${look.id}.jpg`
  const hint = (k: 'template' | 'effect' | 'sticker') => (own[k] === undefined && res.from[k] !== 'sistem' ? 'Üst kategoriden geliyor.' : undefined)
  const autoMusic = categoryMusicText(categoryMusic(id, withoutMusic(draft, id), draft.voiceTones, c.tracks.list ?? []), MUSIC_LABEL)
  const music = own.music && own.music !== 'auto' ? own.music : ''
  const rule = c.share?.categories[id] ?? null
  const eff = rule ?? c.share?.default
  const special = !!tuning || Object.keys(own).length > 0
  return (
    <div className="space-y-5" data-category-form={id}>
      {tab === 'ses' ? (
        <>
          <VoiceNow c={c} voice={voice} listenId={id} title={voice === c.main ? 'Haber sesiyle okunuyor' : from === 'own' ? 'Bu kategoriye özel ses' : from === 'parent' ? 'Üst kategorinin sesi' : 'Otomatik seçilen ses'} onListen={() => c.listen(id, voice, tuning)}>
            {voice === c.main ? null : <Button size="sm" busy={c.busy === c.main} disabled={!!c.busy} onClick={() => c.setVoices([id], c.main)}>Haber sesine dön</Button>}
          </VoiceNow>
          <Fold title={`Hız ve ton: ${tuningSummary(tuning) || 'varsayılan'}`}><VoiceTuningEditor idPrefix={id} value={tuning} onChange={(t) => c.setTuning(id, t)} voice={voice} /></Fold>
          <VoicePicker c={c} selected={voice} selectedLabel="Bunu okuyor" actionLabel="Bu kategoride kullan" onPick={(v) => c.setVoices([id], v)} />
        </>
      ) : null}
        {tab === 'muzik' ? <Part title="Müzik">
          <MusicSelect label="Müzik" tracks={c.tracks} empty={`Otomatik: ${autoMusic}`} builtinLabel="Genel" builtin={[['on', 'Müzikli'], ['off', 'Müziksiz']]} value={music} onChange={(m) => c.patchRecipe(id, { music: m || undefined })} />
          {music ? null : <p className="st-meta">Otomatikte, kendi videosu olan habere müzik eklenmez.</p>}
        </Part> : null}
        {tab === 'gorunum' ? <Part title="Görünüm">
          <div className="grid grid-cols-[88px_88px_minmax(0,1fr)] gap-3 max-sm:grid-cols-2">
            <Thumb src={img} icon={LayoutTemplate} className="aspect-[9/16] w-full rounded-lg" />
            {fx ? <video key={fx} src={effectPreviewUrl(fx)} poster={effectPreviewUrl(fx, 'jpg')} aria-label={`Efekt: ${effectName(fx)}`} muted loop autoPlay playsInline className="aspect-[9/16] w-full rounded-lg bg-[rgb(var(--st-navy))] object-cover" /> : <Thumb icon={Sparkles} className="aspect-[9/16] w-full rounded-lg" />}
            <div className="space-y-3 max-sm:col-span-2">
              <Field label="Video şablonu" hint={hint('template')}>
                <select className="st-input" value={own.template ?? ''} onChange={(e) => c.patchRecipe(id, { template: (e.target.value || undefined) as CategoryRecipe['template'] })}>
                  <option value="">{`Sistem önerisi: ${templateName(sys.template)}`}</option>
                  <option value="auto">Otomatik, AI yönetmen seçsin</option>
                  <option value="kart">{`Kategori kartı: ${LOOK_LABEL[look.id]}`}</option>
                  {REEL_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </Field>
              <Field label="Efekt" hint={hint('effect')}>
                <select className="st-input" value={own.effect ?? ''} onChange={(e) => c.patchRecipe(id, { effect: e.target.value || undefined })}>
                  <option value="">{`Şablonun efekti: ${effectName(isReelTemplateId(tpl) ? templateEffect(tpl) : null)}`}</option>
                  <option value="none">Efektsiz</option>
                  {VIDEO_EFFECT_CATEGORIES.map((g) => <optgroup key={g.id} label={g.label}>{VIDEO_EFFECTS.filter((x) => x.category === g.id).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>)}
                </select>
              </Field>
            </div>
          </div>
          <Field label="Çıkartma" hint={hint('sticker')}>
            <select className="st-input" value={own.sticker ?? ''} onChange={(e) => c.patchRecipe(id, { sticker: e.target.value || undefined })}>
              <option value="">Otomatik: yok</option>
              <option value="none">Çıkartmasız</option>
              {STICKER_CATEGORIES.map((g) => <optgroup key={g.id} label={g.label}>{STICKERS.filter((x) => x.category === g.id).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>)}
            </select>
          </Field>
        </Part> : null}
        {tab === 'paylasim' ? <Part title="Sosyal medya paylaşımı">
          {c.share && eff ? (
            <>
              <select aria-label="Sosyal medya paylaşımı" className="st-input" value={rule?.defaultMode ?? ''} onChange={(e) => c.patchShare(id, e.target.value ? { defaultMode: e.target.value as Mode } : null)}>
                <option value="">{`Genel kural: ${MODE_TEXT[c.share.default.defaultMode]}`}</option>
                {(Object.keys(MODE_TEXT) as Mode[]).map((m) => <option key={m} value={m}>{MODE_TEXT[m]}</option>)}
              </select>
              <Toggle checked={eff.autoPost !== false} onChange={(x) => c.patchShare(id, { autoPost: x })} label="Otomatik gönderiye dahil" />
              <Toggle checked={eff.autoStory === true} onChange={(x) => c.patchShare(id, { autoStory: x })} label="Otomatik hikâyeye dahil" />
            </>
          ) : <p className="st-meta">{c.shareErr ? 'Paylaşım türü okunamadı.' : 'Paylaşım türü yükleniyor.'}</p>}
        </Part> : null}
        {tab === 'anlatim' ? <Part title={`Anlatım: ${VOICE_TONES[toneId].label}`} text={others > 0 ? `Bu anlatımı ${others} kategori daha kullanıyor; değişiklik onlarda da geçerli olur.` : undefined}>
          <div className="space-y-4"><ToneTexts c={c} id={toneId} /></div>
        </Part> : null}
      {special && tab !== 'paylasim' && tab !== 'anlatim' ? <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => (c.setTuning(id, null), c.patchRecipe(id, { template: undefined, effect: undefined, music: undefined, sticker: undefined }))}>Hız, müzik ve görünümü sıfırla</Button> : null}
    </div>
  )
}

/** Sistem kuralıyla müziksiz okunan içerik tarzları: hazır müzik seçilse de çalmaz, depodan seçilen müzik çalar. */
export const QUIET_TONES: ReadonlySet<VoiceToneId> = new Set(['vefat', 'afet', 'sondakika'])

export function ToneForm({ c, id }: { c: FormCtl; id: VoiceToneId }) {
  const base = VOICE_TONES[id]
  const o = c.draft.voiceTones[id] ?? {}
  const music = o.musicTrackId ?? o.music ?? base.music
  return (
      <div className="space-y-5" data-tone-form={id}>
        <Field label="Ses" hint="Kategorisine sabit ses verilmemiş haberlerde okur.">
          <select className="st-input" value={o.voice ?? base.voice} onChange={(e) => c.patchTone(id, { voice: e.target.value })}>{VOICE_CHOICES.map((v) => <option key={v} value={v}>{`${voiceLabel(v)}, ${/[BE]$/.test(v) ? 'erkek' : 'kadın'}`}</option>)}</select>
        </Field>
        <Field label="Müzik" htmlFor="tarz-muzik" hint={isTrackId(music) ? 'Haberin kendi sesi duyulan videolarda çalmaz.' : undefined}>
          <MusicSelect id="tarz-muzik" label="Müzik" tracks={c.tracks} value={music} builtin={Object.entries(MUSIC_LABEL)} onChange={(v) => c.patchTone(id, tonePick(v))} />
        </Field>
        {QUIET_TONES.has(id) && !isTrackId(music) ? <Note>Bu haberler müziksiz hazırlanır. Müzik çalmasını istiyorsanız listeden Müzik deposundaki bir müziği seçin.</Note> : null}
        <ToneTexts c={c} id={id} />
        {Object.keys(o).length ? <Button size="sm" icon={RotateCcw} onClick={() => c.patchTone(id, null)}>Varsayılana dön</Button> : null}
      </div>
  )
}

/** Birden çok kategoriye (ya da hepsine) müzik. Boş seçenek hiçbir şeyi değiştirmez. */
export function ManyMusic({ c, ids }: { c: FormCtl; ids: string[] }) {
  const [music, setMusic] = useState('')
  return (
    <Field label={`${ids.length} kategorinin müziği`} hint={music ? 'Kaydet\'e basınca geçerli olur.' : 'Seçim yapılana kadar her kategorinin kendi müziği kalır.'}>
      <MusicSelect label={`${ids.length} kategorinin müziği`} tracks={c.tracks} empty="Değiştirme" builtinLabel="Genel" builtin={[['auto', 'Otomatik'], ['on', 'Müzikli'], ['off', 'Müziksiz']]} value={music}
        onChange={(m) => { setMusic(m); if (m) for (const id of ids) c.patchRecipe(id, { music: m === 'auto' ? undefined : m }) }} />
    </Field>
  )
}

export function ManyForm({ c, ids, tab }: { c: FormCtl; ids: string[]; tab: FormTab }) {
  const [tuning, setTuning] = useState<VoiceTuning | null>(null)
  const voices = new Set(ids.map((id) => voiceFor(c.draft, id).voice))
  if (tab === 'muzik') return <ManyMusic c={c} ids={ids} />
  return (
    <div className="space-y-5" data-many-form>
      <Fold title="Hız ve ton: hepsine ver"><VoiceTuningEditor idPrefix="cok" value={tuning} onChange={(t) => { setTuning(t); for (const id of ids) c.setTuning(id, t) }} /></Fold>
      <VoicePicker c={c} selected={voices.size === 1 ? [...voices][0] : undefined} selectedLabel="Bunları okuyor" actionLabel={`${ids.length} kategoride kullan`} onPick={(v) => c.setVoices(ids, v)} />
    </div>
  )
}
