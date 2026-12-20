'use client'

/** Seslendirme ayarları sayfasının düzenleme çekmeceleri: kategori, içeriğe göre tarz ve toplu değişiklik. Taslak VoiceSettingsV2'de durur. */
import { useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronDown, LayoutTemplate, RotateCcw, Sparkles } from 'lucide-react'
import { effectName, MODE_TEXT, templateName, type Mode, type ShareDoc, type ShareRule } from '@/components/admin/social/CategoryRecipesPanel'
import { MUSIC_LABEL, tonePick, VOICE_CHOICES } from '@/components/admin/social/VoiceTonesPanel'
import { voiceLabel } from '@/components/admin/social/reelsApi'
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
import { cn } from '@/lib/utils'
import { Button, Drawer, Field, Note, Thumb, Toggle } from '../../ui'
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
  setVoice: (id: string, voice: string) => void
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
const without = (draft: Draft, id: string, key: 'categoryVoices' | 'categoryRecipes'): Draft => {
  if (key === 'categoryVoices') {
    const m = { ...draft.categoryVoices }
    delete m[id]
    return { ...draft, categoryVoices: m }
  }
  const { music: _, ...rest } = draft.categoryRecipes[id] ?? {}
  return { ...draft, categoryRecipes: { ...draft.categoryRecipes, [id]: rest } }
}

export function VoicePick({ value, empty, label, rows, onClick }: { value: string; empty: string; label: string; rows: Map<string, VoiceRow>; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="st-input flex min-w-0 flex-1 items-center gap-2 text-left">
      <span className={cn('min-w-0 flex-1 truncate', !value && 'text-[rgb(var(--color-muted))]')}>{value ? rowName(rows, value) : empty}</span>
      <ChevronDown className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
    </button>
  )
}

function Part({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-[rgb(var(--color-border))] pt-5 first:border-t-0 first:pt-0">
      <div><h3 className="st-h3">{title}</h3>{text ? <p className="st-meta mt-0.5">{text}</p> : null}</div>
      {children}
    </section>
  )
}

/** Aynı çekmecede ses seçme adımı: ikinci bir pencere açılmaz. */
function VoiceStep({ c, idPrefix, selected, rows, onPick }: { c: FormCtl; idPrefix: string; selected?: string; rows?: VoiceRow[]; onPick: (v: string) => void }) {
  return <VoiceBrowser idPrefix={idPrefix} rows={rows ?? c.rows} player={c.player} actionLabel="Seç" selected={selected} onAction={(r) => onPick(r.name)} />
}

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

export function CategoryDrawer({ c, cat, sharedWith, onClose }: { c: FormCtl; cat: Category; sharedWith: (id: VoiceToneId) => number; onClose: () => void }) {
  const [picking, setPicking] = useState(false)
  const { id } = cat
  const { draft } = c
  const own = draft.categoryRecipes[id] ?? {}
  const fixed = draft.categoryVoices[id] ?? ''
  const tuning = draft.categoryTuning[id] ?? null
  const fallback = voiceFor(without(draft, id, 'categoryVoices'), id)
  const voice = fixed || fallback.voice
  const toneId = autoVoiceForCategory(id).toneId
  const others = sharedWith(toneId) - 1
  const res = resolveCategoryRecipe(id, draft.categoryRecipes)
  const sys = systemRecipe(id)
  const tpl = res.template === 'auto' ? sys.template : res.template
  const fx = recipeEffectId(res.template === 'auto' ? { ...res, template: sys.template } : res)
  const look = categoryLook({ categoryId: id, breaking: false })
  const img = isReelTemplateId(tpl) && res.template !== 'kart' ? templatePreviewUrl(tpl) : `/reels/kartlar/${look.id}.jpg`
  const hint = (k: 'template' | 'effect' | 'sticker') => (own[k] === undefined && res.from[k] !== 'sistem' ? 'Üst kategoriden geliyor.' : undefined)
  const autoMusic = categoryMusicText(categoryMusic(id, without(draft, id, 'categoryRecipes').categoryRecipes, draft.voiceTones, c.tracks.list ?? []), MUSIC_LABEL)
  const music = own.music && own.music !== 'auto' ? own.music : ''
  const rule = c.share?.categories[id] ?? null
  const eff = rule ?? c.share?.default
  const special = !!fixed || !!tuning || Object.keys(own).length > 0
  const autoText = `${fallback.from === 'parent' ? 'Üst kategoriden' : 'Otomatik'}: ${rowName(c.byName, fallback.voice)}`

  if (picking)
    return (
      <Drawer open onClose={onClose} title={`${cat.name} sesi`} width={560} footer={<Button icon={ArrowLeft} onClick={() => setPicking(false)}>Geri</Button>}>
        {fixed ? <Button className="mb-4 w-full" onClick={() => (c.setVoice(id, ''), setPicking(false))}>{autoText}</Button> : null}
        <VoiceStep c={c} idPrefix="sec" selected={fixed} onPick={(v) => (c.setVoice(id, v), setPicking(false))} />
      </Drawer>
    )
  return (
    <Drawer open onClose={onClose} title={cat.name} width={560} footer={<>{special ? <Button icon={RotateCcw} onClick={() => (c.setVoice(id, ''), c.setTuning(id, null), c.patchRecipe(id, { template: undefined, effect: undefined, music: undefined, sticker: undefined }))}>Otomatiğe döndür</Button> : null}<Button variant="primary" onClick={onClose}>Tamam</Button></>}>
      <div className="space-y-5" data-category-form={id}>
        <Part title="Ses">
          <div className="flex gap-2">
            <VoicePick rows={c.byName} value={fixed} empty={autoText} label={`${cat.name} sesini seç`} onClick={() => setPicking(true)} />
            <ListenButton state={c.play(id)} label={cat.name} disabled={!!c.player.playing && c.player.playing !== id} onClick={() => c.listen(id, voice, tuning)} />
          </div>
          {c.problem(voice) ? <BlockedNote code={c.problem(voice)!} /> : null}
          <Fold title={`Ses ayarları: ${tuningSummary(tuning) || 'varsayılan'}`}><VoiceTuningEditor idPrefix={id} value={tuning} onChange={(t) => c.setTuning(id, t)} voice={voice} /></Fold>
        </Part>
        <Part title="Müzik">
          <MusicSelect label="Müzik" tracks={c.tracks} empty={`Otomatik: ${autoMusic}`} builtinLabel="Genel" builtin={[['on', 'Müzikli'], ['off', 'Müziksiz']]} value={music} onChange={(m) => c.patchRecipe(id, { music: m || undefined })} />
          {music ? null : <p className="st-meta">Otomatikte, kendi videosu olan habere müzik eklenmez.</p>}
        </Part>
        <Part title="Görünüm">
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
        </Part>
        <Part title="Sosyal medya paylaşımı">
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
        </Part>
        <Part title={`Anlatım: ${VOICE_TONES[toneId].label}`} text={others > 0 ? `Bu anlatımı ${others} kategori daha kullanıyor; değişiklik onlarda da geçerli olur.` : undefined}>
          <Fold title="Yazım ve okuma talimatı"><div className="space-y-4"><ToneTexts c={c} id={toneId} /></div></Fold>
        </Part>
      </div>
    </Drawer>
  )
}

/** Sistem kuralıyla müziksiz okunan içerik tarzları: hazır müzik seçilse de çalmaz, depodan seçilen müzik çalar. */
export const QUIET_TONES: ReadonlySet<VoiceToneId> = new Set(['vefat', 'afet', 'sondakika'])

export function ToneDrawer({ c, id, onClose }: { c: FormCtl; id: VoiceToneId; onClose: () => void }) {
  const base = VOICE_TONES[id]
  const o = c.draft.voiceTones[id] ?? {}
  const music = o.musicTrackId ?? o.music ?? base.music
  return (
    <Drawer open onClose={onClose} title={base.label} width={560} footer={<>{Object.keys(o).length ? <Button icon={RotateCcw} onClick={() => c.patchTone(id, null)}>Varsayılana dön</Button> : null}<Button variant="primary" onClick={onClose}>Tamam</Button></>}>
      <div className="space-y-5" data-tone-form={id}>
        <Field label="Ses" hint="Kategorisine sabit ses verilmemiş haberlerde okur.">
          <select className="st-input" value={o.voice ?? base.voice} onChange={(e) => c.patchTone(id, { voice: e.target.value })}>{VOICE_CHOICES.map((v) => <option key={v} value={v}>{`${voiceLabel(v)}, ${/[BE]$/.test(v) ? 'erkek' : 'kadın'}`}</option>)}</select>
        </Field>
        <Field label="Müzik" htmlFor="tarz-muzik" hint={isTrackId(music) ? 'Haberin kendi sesi duyulan videolarda çalmaz.' : undefined}>
          <MusicSelect id="tarz-muzik" label="Müzik" tracks={c.tracks} value={music} builtin={Object.entries(MUSIC_LABEL)} onChange={(v) => c.patchTone(id, tonePick(v))} />
        </Field>
        {QUIET_TONES.has(id) && !isTrackId(music) ? <Note>Bu haberler müziksiz hazırlanır. Müzik çalmasını istiyorsanız listeden Müzik deposundaki bir müziği seçin.</Note> : null}
        <ToneTexts c={c} id={id} />
      </div>
    </Drawer>
  )
}

export function DefaultVoiceDrawer({ c, current, onPick, onClose }: { c: FormCtl; current: string; onPick: (v: string) => void; onClose: () => void }) {
  return <Drawer open onClose={onClose} title="Varsayılan ses" width={560}><VoiceStep c={c} idPrefix="varsayilan" rows={c.rows.filter((r) => !r.api)} selected={current} onPick={onPick} /></Drawer>
}

export type Bulk = { voice: string; music: string; tuning?: VoiceTuning | null }
export function BulkDrawer({ c, count, onApply, onClose }: { c: FormCtl; count: number; onApply: (b: Bulk) => void; onClose: () => void }) {
  const [picking, setPicking] = useState(false)
  const [voice, setVoice] = useState('')
  const [music, setMusic] = useState('')
  const [tune, setTune] = useState(false)
  const [tuning, setTuning] = useState<VoiceTuning | null>(null)
  if (picking)
    return (
      <Drawer open onClose={onClose} title="Ses seçin" width={560} footer={<Button icon={ArrowLeft} onClick={() => setPicking(false)}>Geri</Button>}>
        <VoiceStep c={c} idPrefix="toplu" selected={voice} onPick={(v) => (setVoice(v), setPicking(false))} />
      </Drawer>
    )
  return (
    <Drawer open onClose={onClose} title={`${count} kategoriyi değiştir`} width={560} footer={<><Button onClick={onClose}>Vazgeç</Button><Button variant="primary" disabled={!voice && !music && !tune} onClick={() => onApply({ voice, music, ...(tune ? { tuning } : {}) })}>{count} kategoriye uygula</Button></>}>
      <div className="space-y-5">
        <Part title="Ses">
          <div className="flex gap-2">
            <VoicePick rows={c.byName} value={voice} empty="Değiştirme" label="Toplu verilecek ses" onClick={() => setPicking(true)} />
            <ListenButton state={c.play('__bulk')} label="Seçili ses" disabled={!voice || (!!c.player.playing && c.player.playing !== '__bulk')} onClick={() => c.listen('__bulk', voice, tune ? tuning : null)} />
          </div>
          {voice && c.problem(voice) ? <BlockedNote code={c.problem(voice)!} /> : null}
          <Toggle checked={tune} onChange={setTune} label="Hız ve ton ayarlarını da değiştir" />
          {tune ? <VoiceTuningEditor idPrefix="bulk" value={tuning} onChange={setTuning} voice={voice || undefined} /> : null}
        </Part>
        <Part title="Müzik">
          <MusicSelect label="Toplu verilecek müzik" tracks={c.tracks} empty="Değiştirme" builtinLabel="Genel" builtin={[['auto', 'Otomatik'], ['on', 'Müzikli'], ['off', 'Müziksiz']]} value={music} onChange={setMusic} />
        </Part>
      </div>
    </Drawer>
  )
}
