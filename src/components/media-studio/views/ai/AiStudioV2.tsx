'use client'

/** AI STÜDYO V2 — görselli araç kataloğu, tek araç çalışma alanı, üretimler ve «Teknik» çekmecesi. Bütün durum ve istekler AiStudio.tsx'te. */
import Link from 'next/link'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { Fragment, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { ArrowLeft, Cpu, FolderOpen, Images, Plus, Power, RefreshCw, Save, Trash2, UserRound, Wand2 } from 'lucide-react'
import type { PickedVideo } from '@/components/admin/social/ReelsVideoPicker'
import { AI_LIMITS, IMAGE_SIZES, MUSIC_KINDS, MUSIC_LANGS, MUSIC_SPAN, TRANSLATE_LANGS, VIDEO_SIZES, formatDuration, longPlanChars, longPlanSegments, type AiJob, type AiJobType, type FilmScene, type GpuState, type ImageSize, type LongPlan, type MusicKind, type MusicLang, type TranslateLang, type V2vStrength, type VideoSize } from '@/lib/aiStudio/model'
import type { EngineStatus } from '@/lib/apiCenter/media'
import { L, num, unitLabel } from '@/components/admin/apiMerkezi/client'
import { StudioActions } from '../../shell/StudioActions'
import { Button, Drawer, ErrorState, Field, IconButton, Note, Panel, Pill, Segmented, Skeleton, Toggle } from '../../ui'
import { Column, Columns, Fact, LockNote, ReasonButton } from '../../ui/Columns'
import { dateTr } from '../taskMeta'
import { Fold, MediaDrop, PersonPicker, VoiceSelect, type Avatar, type Character, type Voice } from './bits'
import { PaidGate } from './PaidGate'
import type { PaidChoice } from '@/components/admin/aiStudio/paidChoice'
import { longVideoCost, paidCalls, usdText } from '@/lib/aiStudio/paid'
import { freeCapacity, freeUnsupported, type FreeCapacity as Free } from '@/lib/aiStudio/freeCapacity'
import { readDraft, writeDraft, type PlanDraft } from './planDraft'
import { AI_TOOLS, AI_TOOL_GROUPS, aiGroupOf, type AiGroup } from './tools'
import { StockDrawer } from './StockDrawer'
import { VideoLibraryPicker } from './VideoLibraryPicker'

type Set<T> = Dispatch<SetStateAction<T>>
type Source = { path: string; url: string; kind: 'video' | 'image' }
type Portrait = { path: string; preview: string }
export type AiView = 'katalog' | 'arac' | 'kitaplik'
export interface AiStudioCtl {
  choice: PaidChoice
  /** Seçili aracın ücretsiz motordaki durumu */
  free: Free | null
  musicKind: MusicKind; setMusicKind: Set<MusicKind>
  /** uzun: önce stok arşivinde fotoğraf aranır */
  archive: boolean; setArchive: Set<boolean>
  st: { configured: boolean; freeEngine?: EngineStatus | null; gpu: GpuState | null; balance: { balance: number; spendPerHr: number } | null; presenterUrl: string | null; gpuLog?: { text: string; at: number } | null; voices?: Voice[]; avatars?: Avatar[]; characters?: Character[]; jobs: AiJob[] } | null
  loadError: string | null
  load: () => unknown
  view: AiView
  go: (view: AiView, tool?: AiJobType) => void
  busy: string | null
  tab: AiJobType
  post: (body: Record<string, unknown>, label: string) => Promise<Record<string, unknown> | null>
  submit: () => Promise<void>
  canSubmit: boolean
  est: number | null
  maxLen: number
  placeholder: string
  scenePlaceholder: string
  text: string; setText: Set<string>
  prompt: string; setPrompt: Set<string>
  size: ImageSize; setSize: Set<ImageSize>
  count: number; setCount: Set<number>
  portrait: Portrait | null; setPortrait: Set<Portrait | null>
  presetId: string; setPresetId: Set<string>
  voiceId: string; setVoiceId: Set<string>
  vSize: VideoSize; setVSize: Set<VideoSize>
  vQuality: 'hizli' | 'iyi'; setVQuality: Set<'hizli' | 'iyi'>
  scenes: FilmScene[] | null; setScenes: Set<FilmScene[] | null>
  character: string; setCharacter: Set<string>
  srcVideo: PickedVideo | null; setSrcVideo: Set<PickedVideo | null>
  lang: TranslateLang; setLang: Set<TranslateLang>
  ownVoice: boolean; setOwnVoice: Set<boolean>
  consent: boolean; setConsent: Set<boolean>
  source: Source | null; setSource: Set<Source | null>
  upPct: number | null
  strength: V2vStrength; setStrength: Set<V2vStrength>
  scale: 2 | 4; setScale: Set<2 | 4>
  smooth: boolean; setSmooth: Set<boolean>
  lyrics: string; setLyrics: Set<string>
  idea: string; setIdea: Set<string>
  duration: number; setDuration: Set<number>
  musicLang: MusicLang; setMusicLang: Set<MusicLang>
  minutes: number; setMinutes: Set<number>
  look: 'gercekci' | 'illustrasyon'; setLook: Set<'gercekci' | 'illustrasyon'>
  longPlan: LongPlan | null; setLongPlan: Set<LongPlan | null>
  planLong: () => Promise<void>
  planScenes: () => Promise<void>
  makeLyrics: () => Promise<void>
  makeCharacter: () => Promise<unknown>
  uploadSource: (f: File) => Promise<unknown>
  upload: (f: File) => Promise<unknown>
  /** Spikerli haber ve skeç formları (kendi durumları PresentationForms.tsx'te) */
  presentation: ReactNode
  /** AiLibrary: tam kitaplık ya da bir türün son sonuçları */
  library: (mode: 'full' | 'recent' | 'strip') => ReactNode
}

const VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/webm'
const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp'
const GPU_LABEL: Record<GpuState['status'], [string, 'neutral' | 'info' | 'ok' | 'warn']> = { kapali: ['Kapalı', 'neutral'], aciliyor: ['Açılıyor', 'info'], hazir: ['Hazır', 'ok'], kapaniyor: ['Kapanıyor', 'warn'] }
const since = (ts: number | null) => (ts ? formatDuration((Date.now() - ts) / 1000) : '—')
const opt = <T extends string>(o: Record<T, { label: string }>) => (Object.keys(o) as T[]).map((id) => ({ id, label: o[id].label }))

/** Bütün araçlar aynı üretim sunucusunu kullanır; durum tek yerden, sunucunun bildirdiği değerden okunur. */
export function toolsState(st: AiStudioCtl['st'], loadError: string | null): { label: string; tone: 'neutral' | 'info' | 'ok' | 'warn'; text: string } {
  if (!st) return loadError ? { label: 'Durum bilinmiyor', tone: 'warn', text: 'Üretim sunucusunun durumu okunamadı.' } : { label: 'Okunuyor', tone: 'neutral', text: 'Üretim sunucusunun durumu okunuyor.' }
  if (!st.configured) return { label: 'Bağlantı gerekli', tone: 'warn', text: 'Üretim sunucusu bağlı değil. Araçları inceleyebilirsiniz; iş gönderilemez.' }
  const s = st.gpu?.status ?? 'kapali'
  if (s === 'hazir') return { label: 'Hazır', tone: 'ok', text: 'Sunucu açık; gönderilen iş hemen başlar. Ücretli sunucu kullanılır.' }
  if (s === 'aciliyor') return { label: 'Açılıyor', tone: 'info', text: 'Sunucu açılıyor; gönderilen işler sırada bekler.' }
  return { label: s === 'kapaniyor' ? 'Kapanıyor' : 'Kapalı', tone: 'neutral', text: 'İş gönderildiğinde ücretli sunucu kendiliğinden açılır; ilk açılış 5–10 dakika sürer.' }
}

/** Ücretsiz motorun bu araçtaki durumu; motor kapalıyken null (GPU sunucusu). */
const freeOf = (c: AiStudioCtl, tool: AiJobType | null) => (tool === c.tab ? c.free : freeCapacity(c.st?.freeEngine, tool))
const FREE_REASON: Record<string, string> = {
  QUOTA_EXHAUSTED: 'Hak bitti; iş sıraya alınır, yenilenince üretilir', RATE_LIMITED: 'Servis dolu; iş sırada bekler', CIRCUIT_OPEN: 'Servis yanıt vermiyor; iş sırada bekler',
}
function FreeCapacity({ e, choice }: { e: Free; choice?: AiStudioCtl['choice'] }) {
  return (
    <>
      <Fact label="Durum" tone={!e.ready ? 'warn' : e.reason ? undefined : 'ok'}><span data-ai-state>{e.reason === 'NO_FREE_SERVICE' ? 'ücretsiz servis yok' : !e.ready ? `bağlı değil: ${e.missing.join(', ')}` : choice?.on ? 'ücretli servis seçili' : e.reason ? FREE_REASON[e.reason] ?? L(e.reason) : 'hazır'}</span></Fact>
      {choice?.on ? <Fact label="Maliyet" tone="warn">{choice.paid ? `en çok ${usdText(choice.paid.maxUsd)}` : 'hesaplanıyor'}</Fact> : e.reason === 'NO_FREE_SERVICE' ? null : <Fact label="Maliyet">ücretsiz</Fact>}
      {e.providers.map((p) => (
        <Fact key={p.id} label={p.name}>{p.quotas.length ? p.quotas.map((q) => `${num(q.remaining, 1)} / ${num(q.limit, 1)} ${unitLabel(q.metric)}`).join(', ') : p.ready ? 'hazır, adet sınırı yayımlanmıyor' : L(p.reason)}</Fact>
      ))}
      {e.ready || e.reason === 'NO_FREE_SERVICE' ? null : <p className="st-meta"><Link href="/admin/api-merkezi/gorsel-video" className="st-link">API Merkezi → Görsel ve video</Link> bölümünden servis bağlayın.</p>}
    </>
  )
}

/* ── AI üretim masası (s.10) ───────────────────────────────────────────── */
function Capacity({ c, tool }: { c: AiStudioCtl; tool: AiJobType | null }) {
  const free = freeOf(c, tool)
  if (free) return <FreeCapacity e={free} choice={tool === c.tab ? c.choice : undefined} />
  const state = toolsState(c.st, c.loadError)
  const rate = c.st?.gpu?.costPerHr
  return (
    <>
      <Fact label="Sağlayıcı">{c.st?.configured ? `RunPod sunucusu${c.st.gpu?.gpuType ? `, ${c.st.gpu.gpuType}` : ''}` : 'bağlı değil'}</Fact>
      <Fact label="Durum" tone={state.tone === 'warn' ? 'warn' : state.tone === 'ok' ? 'ok' : undefined}><span data-ai-state>{state.label}</span></Fact>
      <Fact label="Maliyet">{rate ? `saati ${rate.toFixed(2)} $` : 'hesaplanmadı; sunucu ücret bildirmedi'}</Fact>
      <Fact label="Bakiye">{c.st?.balance ? `${c.st.balance.balance.toFixed(2)} $` : 'okunamadı'}</Fact>
    </>
  )
}
function Catalog({ c }: { c: AiStudioCtl }) {
  const [group, setGroup] = useState<AiGroup>(AI_TOOL_GROUPS[1]!)
  const [tool, setTool] = useState<AiJobType | null>(null)
  const at = tool && group.tools.includes(tool) ? tool : null
  // Araç seçilmeden de grubun ilk aracının motoru gösterilir.
  const shownTool = at ?? group.tools[0] ?? null
  const free = freeOf(c, shownTool)
  const state = toolsState(c.st, c.loadError)
  return (
    <div className="flex flex-col gap-6">
      <Columns>
        <Column title="Üretim türü">
          {AI_TOOL_GROUPS.map((g) => (
            <button key={g.id} type="button" aria-pressed={g.id === group.id} onClick={() => setGroup(g)} className="st-tile p-3"><span className="st-h3 block">{g.title}</span><span className="st-meta block">{g.desc}</span></button>
          ))}
        </Column>
        <Column title="AI üretim planı">
          <section aria-label="Prompt ve referans" className="st-inset p-3">
            <h3 className="st-h3">1. Prompt ve referans</h3>
            <p className="st-meta mb-3">Aracı seçin; tarif ve referans sonraki ekranda yazılır.</p>
            <div className="grid grid-cols-2 gap-3 2xl:grid-cols-3">
              {group.tools.map((id) => {
                const t = AI_TOOLS[id]
                return (
                  <button key={id} type="button" aria-pressed={at === id} onClick={() => setTool(id)} onDoubleClick={() => c.go('arac', id)} className="st-tile flex flex-col">
                    <span className="relative block aspect-[16/9] w-full overflow-hidden bg-[rgb(var(--st-navy))]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/media-studio/kapak/${t.cover}.jpg`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                    </span>
                    <span className="block p-3"><span className="st-h3 block">{t.title}</span><span className="st-meta block">{t.desc}</span></span>
                  </button>
                )
              })}
            </div>
          </section>
          <section className="st-inset p-3"><h3 className="st-h3">2. Varyant ve hak kontrolü</h3><p className="st-meta">Biçim, süre ve adet seçilir. Kişi, ses ve kaynak videoda kullanım izni sorulur.</p></section>
          <section className="st-inset p-3"><h3 className="st-h3">3. Onay ve sonuç</h3><p className="st-meta">Plan onaylanmadan üretim düğmesi açılmaz. Sonuç kendiliğinden yayımlanmaz.</p></section>
          <p className="mt-2 text-[13px] font-semibold text-[rgb(var(--color-body))]">AI önerisi → editör kararı → üretim</p>
        </Column>
        <Column title="Kapasite ve maliyet" sticky footer={<div className="space-y-3"><LockNote title="Ücretli işlem yok">{free ? 'Bu araç yalnız ücretsiz servislerle çalışır. Hak biterse iş sırada bekler, yenilenince kendiliğinden sürer.' : state.text}</LockNote><ReasonButton variant="primary" reason={at ? null : 'Önce ortadan bir araç seçin.'} onClick={() => at && c.go('arac', at)}>Planı hazırla</ReasonButton></div>}>
          <Capacity c={c} tool={shownTool} />
        </Column>
      </Columns>
      {c.library('strip')}
    </div>
  )
}

/* ── Araç çalışma alanı ────────────────────────────────────────────────── */
function Prompt({ c, label, rows, hint, extra, placeholder }: { c: AiStudioCtl; label: string; rows: number; hint?: string; extra?: ReactNode; placeholder?: string }) {
  return (
    <Field label={label}>
      <textarea rows={rows} maxLength={c.maxLen} value={c.text} onChange={(e) => c.setText(e.target.value)} placeholder={placeholder ?? c.placeholder} className="st-input" />
      <span className="st-meta mt-1.5 flex justify-between gap-4"><span>{hint}</span><span className="shrink-0 tabular-nums">{c.text.length} / {c.maxLen}</span></span>
      {extra}
    </Field>
  )
}
function ScenePlan({ c }: { c: AiStudioCtl }) {
  const { scenes, setScenes } = c
  if (!scenes) return <p className="st-meta">Sahne planını siz çıkarmazsanız AI iş başlarken yapar. Her sahne yaklaşık 5 saniyedir.</p>
  const patch = (i: number, p: Partial<FilmScene>) => setScenes(scenes.map((x, k) => (k === i ? { ...x, ...p } : x)))
  return (
    <ol className="divide-y divide-[rgb(var(--color-border))] rounded-lg border border-[rgb(var(--color-border))]">
      {scenes.map((s, i) => (
        <li key={i} className="p-3">
          <div className="mb-2 flex items-center justify-between"><span className="st-h3">Sahne {i + 1}</span><IconButton icon={Trash2} label={`Sahne ${i + 1} sil`} onClick={() => setScenes(scenes.filter((_, k) => k !== i))} /></div>
          <div className="grid gap-3 2xl:grid-cols-2">
            <Field label="Görüntü"><textarea rows={2} value={s.prompt} onChange={(e) => patch(i, { prompt: e.target.value })} className="st-input" /></Field>
            <Field label="Seslendirme"><textarea rows={2} value={s.narration} onChange={(e) => patch(i, { narration: e.target.value })} className="st-input" /></Field>
          </div>
        </li>
      ))}
    </ol>
  )
}
function ChapterPlan({ c }: { c: AiStudioCtl }) {
  const { longPlan: p, setLongPlan } = c
  if (!p) return <p className="st-meta">Planı siz çıkarmazsanız metni AI iş oluşturulurken yazar.</p>
  const chapter = (ci: number, x: Partial<LongPlan['chapters'][number]>) => setLongPlan({ ...p, chapters: p.chapters.map((y, k) => (k === ci ? { ...y, ...x } : y)) })
  return (
    <div className="space-y-3">
      <Field label="Video başlığı" hint={`${p.chapters.length} bölüm, ${longPlanSegments(p)} parça, yaklaşık ${formatDuration(longPlanChars(p) / 14)} konuşma`}><input value={p.title} onChange={(e) => setLongPlan({ ...p, title: e.target.value })} className="st-input" /></Field>
      <div className="rounded-lg border border-[rgb(var(--color-border))] px-3 [&>details:first-child]:border-t-0">
        {p.chapters.map((ch, ci) => (
          <Fold key={ci} title={`${ci + 1}. ${ch.title}`} open={ci === 0}>
            <Field label="Bölüm başlığı"><input value={ch.title} onChange={(e) => chapter(ci, { title: e.target.value })} className="st-input" /></Field>
            {ch.segments.map((s, si) => <textarea key={si} rows={2} value={s.narration} title={s.prompt} aria-label={`Bölüm ${ci + 1} parça ${si + 1}`} onChange={(e) => chapter(ci, { segments: ch.segments.map((y, m) => (m === si ? { ...y, narration: e.target.value } : y)) })} className="st-input" />)}
          </Fold>
        ))}
      </div>
    </div>
  )
}

function ToolForm({ c }: { c: AiStudioCtl }) {
  const { tab, st } = c
  const characters = st?.characters ?? []
  const planBusy = c.busy === 'plan'
  const pickCharacter = (x: Character) => c.setPortrait(c.portrait?.path === x.path ? null : { path: x.path, preview: x.url })
  const selectedChar = characters.find((x) => x.path === c.portrait?.path)
  const voice = <VoiceSelect value={c.voiceId} onChange={c.setVoiceId} voices={st?.voices ?? []} base={tab === 'ceviri' ? 'Hazır ses, hedef dilde' : 'Hazır Türkçe ses'} />
  const ratio = <Field label="Oran" htmlFor="ai-oran"><Segmented label="Oran" value={c.vSize} onChange={c.setVSize} options={opt(VIDEO_SIZES)} /></Field>
  const castPicker = (label: string) => characters.length ? <PersonPicker label={label} avatars={[]} characters={characters} selected={selectedChar ? `c:${selectedChar.id}` : null} onAvatar={() => undefined} onCharacter={pickCharacter} /> : null
  switch (tab) {
    case 'video':
      return (
        <>
          <Prompt c={c} label="Video tarifi" rows={4} hint="İngilizce tarif daha iyi sonuç verir." />
          <div className="flex flex-wrap gap-x-6 gap-y-4">
            {ratio}
            {freeOf(c, tab) ? null : <Field label="Kalite" htmlFor="ai-kalite"><Segmented label="Kalite" value={c.vQuality} onChange={c.setVQuality} options={[{ id: 'hizli', label: 'Hızlı' }, { id: 'iyi', label: 'Yüksek' }]} /></Field>}
          </div>
          {castPicker('Karakterle başla')}
        </>
      )
    case 'film':
      return (
        <>
          <Prompt c={c} label="Filmin hikâyesi" rows={7} />
          {ratio}
          {voice}
          <Field label="Ana karakter" hint="Boş bırakırsanız AI yazar; her sahnede aynı kalır.">
            <div className="flex flex-wrap gap-2"><input value={c.character} maxLength={300} onChange={(e) => c.setCharacter(e.target.value)} placeholder="Örnek: 30s woman teacher, short black hair, red scarf" className="st-input min-w-[220px] flex-1" /><Button icon={UserRound} busy={c.busy === 'char'} disabled={!!c.busy || c.character.trim().length < 5} onClick={() => void c.makeCharacter()}>Resmini üret</Button></div>
          </Field>
          {castPicker('Hazır karakter')}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="st-h3">Sahneler{c.scenes ? ` (${c.scenes.length})` : ''}</h3><Button size="sm" icon={Wand2} busy={planBusy} disabled={!!c.busy || c.text.trim().length < 10} onClick={() => void c.planScenes()}>{c.scenes ? 'Planı yeniden çıkar' : 'Sahne planı çıkar'}</Button></div>
            <ScenePlan c={c} />
          </div>
        </>
      )
    case 'uzun':
      return (
        <>
          <Prompt c={c} label="Videonun konusu" rows={5} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Süre"><select value={c.minutes} onChange={(e) => (c.setMinutes(Number(e.target.value)), c.setLongPlan(null))} className="st-input">{[3, 5, 8, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} dakika</option>)}</select></Field>
            <Field label="Görsel tarzı" htmlFor="ai-tarz"><Segmented label="Görsel tarzı" value={c.look} onChange={c.setLook} options={[{ id: 'gercekci', label: 'Gerçekçi' }, { id: 'illustrasyon', label: 'İllüstrasyon' }]} /></Field>
          </div>
          {voice}
          {c.st?.freeEngine?.stock ? <Toggle checked={c.archive} onChange={c.setArchive} label="Önce ücretsiz stok arşivinde fotoğraf ara" /> : null}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="st-h3">Bölümler{c.longPlan ? ` (${c.longPlan.chapters.length})` : ''}</h3><Button size="sm" icon={Wand2} busy={planBusy} disabled={!!c.busy || c.text.trim().length < 10} onClick={() => void c.planLong()}>{c.longPlan ? 'Metni yeniden yaz' : 'Bölümleri ve metni yaz'}</Button></div>
            <ChapterPlan c={c} />
          </div>
          <p className="st-meta">Çıktı: 16:9 video, kapak görseli, altyazı dosyası ve bölüm zamanlı açıklama. YouTube’a otomatik yüklenmez.</p>
        </>
      )
    case 'v2v':
      return (
        <>
          <Prompt c={c} label="Yeni görünümün tarifi" rows={4} hint="İngilizce tarif daha iyi sonuç verir; en çok 10 saniye işlenir." />
          <Field label="Değişim gücü" htmlFor="ai-guc"><Segmented label="Değişim gücü" value={c.strength} onChange={c.setStrength} options={[{ id: 'hafif', label: 'Hafif' }, { id: 'orta', label: 'Orta' }, { id: 'guclu', label: 'Güçlü' }]} /></Field>
        </>
      )
    case 'avatar':
      return (
        <>
          <Prompt c={c} label="Okunacak metin" rows={5} hint="Kısa metinle başlayın: 1–3 cümle." />
          <PersonPicker label="Konuşacak kişi" avatars={st?.avatars ?? []} characters={characters} selected={selectedChar ? `c:${selectedChar.id}` : c.portrait ? null : `a:${c.presetId}`} onAvatar={(id) => (c.setPortrait(null), c.setPresetId(id))} onCharacter={pickCharacter} hint={<>Yeni kişi için <Link href="/admin/karakter-studyosu" className="st-link">Karakterler</Link> bölümünü kullanın.</>} />
          {voice}
          <Fold title="Gelişmiş"><Field label="Sahne tarifi" hint="İsteğe bağlı; İngilizce tarif daha iyi sonuç verir."><input value={c.prompt} maxLength={AI_LIMITS.avatarPrompt} onChange={(e) => c.setPrompt(e.target.value)} placeholder={c.scenePlaceholder} className="st-input" /></Field></Fold>
        </>
      )
    case 'ceviri':
      return (
        <>
          <Field label="Çevrilecek video" htmlFor="ai-video-sec">{c.source?.kind === 'video' ? <Note>Aşağıdaki yüklü video kullanılacak.</Note> : <VideoLibraryPicker value={c.srcVideo} onChange={c.setSrcVideo} />}</Field>
          <Field label="Hedef dil"><select value={c.lang} onChange={(e) => c.setLang(e.target.value as TranslateLang)} className="st-input">{(Object.keys(TRANSLATE_LANGS) as TranslateLang[]).map((k) => <option key={k} value={k}>{TRANSLATE_LANGS[k]}</option>)}</select></Field>
          {c.ownVoice ? null : voice}
          <Toggle checked={c.ownVoice} onChange={c.setOwnVoice} label="Konuşmacının kendi sesini kullan" />
          {c.ownVoice ? <Note tone="warn"><label className="flex cursor-pointer items-start gap-3"><input type="checkbox" checked={c.consent} onChange={(e) => c.setConsent(e.target.checked)} className="st-check mt-0.5" /><span>Videodaki konuşmacının sesinin klonlanması için iznim var ya da ses bize ait. İzinsiz ses klonlanmaz.</span></label></Note> : null}
          <p className="st-meta">Yeni ses ve altyazı eklenir, özgün ses altta kısılır. Dudak eşitlemesi yapılmaz.</p>
        </>
      )
    case 'tts':
      return <><Prompt c={c} label="Seslendirilecek metin" rows={9} />{voice}</>
    case 'muzik':
      return (
        <>
          <Field label="Ne üretilsin?" htmlFor="ai-muzik-tur"><Segmented label="Ne üretilsin?" value={c.musicKind} onChange={(v) => (c.setMusicKind(v), c.setDuration(MUSIC_SPAN[v][2]))} options={opt(MUSIC_KINDS)} /></Field>
          <Prompt c={c} label={c.musicKind === 'efekt' ? 'Sesin tarifi' : c.musicKind === 'jingle' ? 'Jingle’ın tarzı' : 'Müziğin tarzı'} placeholder={c.musicKind === 'efekt' ? 'Örnek: kalabalık salonda kısa alkış' : c.musicKind === 'jingle' ? 'Örnek: enerjik haber açılışı, vurmalı çalgılar, 120 BPM' : undefined} rows={3} hint={c.musicKind === 'efekt' ? 'Tek bir ses yazın: alkış, siren, kapı kapanması.' : c.musicKind === 'jingle' ? 'Tür, çalgılar ve tempo yazın.' : 'Tür, çalgılar, vokal ve tempo yazın.'} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Süre"><select value={c.duration} onChange={(e) => c.setDuration(Number(e.target.value))} className="st-input">{({ muzik: [30, 60, 90, 120, 180, 240], jingle: [10, 15, 20, 30], efekt: [1, 2, 4, 8, 15, 22] } as const)[c.musicKind].map((n) => <option key={n} value={n}>{n < 60 ? `${n} saniye` : `${String(n / 60).replace('.', ',')} dakika`}</option>)}</select></Field>
            {c.musicKind !== 'muzik' ? null : <Field label="Söz dili"><select value={c.musicLang} onChange={(e) => c.setMusicLang(e.target.value as MusicLang)} className="st-input">{(Object.keys(MUSIC_LANGS) as MusicLang[]).map((k) => <option key={k} value={k}>{MUSIC_LANGS[k]}</option>)}</select></Field>}
          </div>
          {c.musicKind !== 'muzik' ? null : <><Field label="Şarkının konusu" hint="Sözleri AI yazsın isterseniz doldurun."><div className="flex flex-wrap gap-2"><input value={c.idea} maxLength={600} onChange={(e) => c.setIdea(e.target.value)} placeholder="Örnek: İstanbul’da sonbahar, eski bir dostluk" className="st-input min-w-[220px] flex-1" /><Button icon={Wand2} busy={c.busy === 'lyrics'} disabled={!!c.busy || c.text.trim().length < 3} onClick={() => void c.makeLyrics()}>Sözleri yaz</Button></div></Field>
          <Field label="Sözler" hint="Boş bırakırsanız enstrümantal üretilir."><textarea rows={8} maxLength={AI_LIMITS.lyrics} value={c.lyrics} onChange={(e) => c.setLyrics(e.target.value)} placeholder={'[verse]\n…\n[chorus]\n…'} className="st-input" /></Field></>}
          {c.musicKind === 'efekt' ? null : <p className="st-meta">Özgün müzik üretilir; var olan şarkı ya da sanatçı taklit edilmez.{c.musicKind === 'muzik' ? ' Türkçe vokali yayından önce dinleyin.' : ''}</p>}
        </>
      )
    case 'image':
      return (
        <>
          <Prompt c={c} label="Görsel tarifi" rows={5} />
          <div className="flex flex-wrap gap-x-6 gap-y-4">
            <Field label="Boyut" htmlFor="ai-boyut"><Segmented label="Boyut" value={c.size} onChange={c.setSize} options={opt(IMAGE_SIZES)} /></Field>
            <Field label="Adet" htmlFor="ai-adet"><Segmented label="Adet" value={String(c.count)} onChange={(v) => c.setCount(Number(v))} options={['1', '2', '3', '4'].map((id) => ({ id, label: id }))} /></Field>
          </div>
        </>
      )
    case 'kalite':
      return (
        <>
          <MediaDrop src={c.source?.url} kind={c.source?.kind ?? 'image'} accept={`${VIDEO_ACCEPT},${IMAGE_ACCEPT}`} title="Görsel ya da video yükle" hint="En çok 50 MB. Üretimlerinizden «Kaliteyi artır» ile de gelebilirsiniz." busy={c.busy === 'src'} pct={c.upPct} disabled={!!c.busy} onFile={(f) => void c.uploadSource(f)} onClear={() => c.setSource(null)} />
          {c.source?.kind === 'image' ? <Field label="Büyütme" htmlFor="ai-olcek"><Segmented label="Büyütme" value={String(c.scale)} onChange={(v) => c.setScale(v === '4' ? 4 : 2)} options={[{ id: '2', label: '2 kat' }, { id: '4', label: '4 kat' }]} /></Field> : null}
          {c.source?.kind === 'video' ? <Toggle checked={c.smooth} onChange={c.setSmooth} label="Daha akıcı görüntü, en çok 60 fps" /> : null}
          <p className="st-meta">Video 2 kat büyütülür ve en çok 2 dakika işlenir.</p>
        </>
      )
    default:
      return null
  }
}

function SidePreview({ c }: { c: AiStudioCtl }) {
  const { tab, st } = c
  if (tab === 'avatar' || tab === 'video' || tab === 'film') {
    const person = tab === 'avatar' ? st?.avatars?.find((a) => a.id === c.presetId) : undefined
    const src = c.portrait?.preview || (tab === 'avatar' ? person?.url || st?.presenterUrl : null)
    return (
      <Panel title={tab === 'avatar' ? 'Portre' : tab === 'film' ? 'Karakter resmi' : 'Başlangıç resmi'} action={tab === 'avatar' ? null : <Pill>İsteğe bağlı</Pill>}>
        <MediaDrop src={src} fit="cover" accept={IMAGE_ACCEPT} title={tab === 'avatar' ? 'Portre yükle' : 'Resim yükle'} hint={tab === 'video' ? 'Video bu kareden başlar.' : undefined} busy={c.busy === 'upload'} disabled={!!c.busy} onFile={(f) => void c.upload(f)} onClear={c.portrait ? () => c.setPortrait(null) : undefined} clearLabel={tab === 'avatar' ? 'Galeriden seçime dön' : 'Resmi kaldır'} />
        <p className="st-meta mt-3">Yalnız AI ile üretilmiş ya da izni alınmış kişilerin portresi. Yüzü net, dikey fotoğraf en iyi sonucu verir.</p>
      </Panel>
    )
  }
  if (tab === 'v2v' || tab === 'ceviri')
    return (
      <Panel title={tab === 'ceviri' ? 'Ya da video yükleyin' : 'Kaynak video'}>
        <MediaDrop src={c.source?.kind === 'video' ? c.source.url : null} kind="video" accept={VIDEO_ACCEPT} title="Video yükle" hint="MP4, MOV, WEBM; en çok 50 MB" busy={c.busy === 'src'} pct={c.upPct} disabled={!!c.busy} onFile={(f) => void c.uploadSource(f)} onClear={() => c.setSource(null)} />
        <p className="st-meta mt-3">Yalnız yayın hakkı bize ait ya da izni alınmış videolar. YouTube videosu kullanılmaz.</p>
      </Panel>
    )
  return null
}

const MODEL: Partial<Record<AiJobType, string>> = { video: 'Wan2.2', v2v: 'Wan2.2' }
/** Bu araçta sorulan hak ya da izin; yayın hakkını makine doğrulamaz, editör beyan eder. */
function rightsOf(c: AiStudioCtl): { text: string; tone?: 'ok' | 'warn' } {
  if (c.tab === 'ceviri') return c.ownVoice ? (c.consent ? { text: 'ses klonlama izni beyan edildi', tone: 'ok' } : { text: 'ses klonlama izni beyan edilmedi', tone: 'warn' }) : { text: 'hazır ses kullanılır, klonlama yok' }
  if (c.portrait || c.source) return { text: 'yüklenen dosyanın izni sizin sorumluluğunuzda', tone: 'warn' }
  return { text: 'dış kaynak eklenmedi' }
}
/** Neden üretilemiyor? Hepsi yolundaysa null. */
function blockReason(c: AiStudioCtl, fromImage: boolean): string | null {
  const free = freeOf(c, c.tab)
  if (free) {
    const no = freeUnsupported(c.tab, { text: '', voiceId: c.voiceId || null, ownVoice: c.ownVoice, smooth: c.smooth })
    if (no) return no
    if (!free.ready) return `Ücretsiz servis bağlı değil (${free.missing.join(', ')}): API Merkezi → Görsel ve video.`
  }
  if (!free && !c.st?.configured) return 'Üretim sunucusu bağlı değil; iş gönderilemez.'
  if (fromImage && !c.portrait) return 'Görselden video için başlangıç resmi yükleyin.'
  if (c.canSubmit) return null
  if (c.tab === 'ceviri') return c.ownVoice && !c.consent ? 'Ses klonlama izni işaretlenmedi.' : 'Çevrilecek videoyu seçin.'
  if (c.tab === 'kalite' || (c.tab === 'v2v' && c.source?.kind !== 'video')) return 'Kaynak dosyayı yükleyin.'
  return 'Metin alanı boş ya da çok kısa.'
}

function Workspace({ c }: { c: AiStudioCtl }) {
  const t = AI_TOOLS[c.tab]
  const g = aiGroupOf(c.tab)
  const own = c.tab === 'sunum' || c.tab === 'skec'
  const [fromImage, setFromImage] = useState(false)
  const image = c.tab === 'video' && (fromImage || Boolean(c.portrait))
  const [saved, setSaved] = useState<PlanDraft | null>(null)
  useEffect(() => setSaved(readDraft(c.tab)), [c.tab])
  const suffix = c.tab === 'film' && c.scenes ? ` (${c.scenes.length} sahne)` : c.tab === 'uzun' && c.longPlan ? ` (${c.longPlan.chapters.length} bölüm)` : ''
  const rate = c.st?.gpu?.costPerHr
  const free = freeOf(c, c.tab)
  const cost = free?.reason === 'NO_FREE_SERVICE' ? 'Bu araç için ücretsiz servis yok.' : free ? `Ücretsiz servisle üretilir, para harcanmaz.${free.reason === 'QUOTA_EXHAUSTED' ? ' Hak bitti; iş sırada bekler, yenilenince üretilir.' : ''}` : !c.est ? 'Süre ve tutar metin yazılınca hesaplanır.' : `Tahmini ${formatDuration(c.est)}${rate ? `, yaklaşık ${((c.est / 3600) * rate).toFixed(2)} $` : '; tutar bilinmiyor'}. Kapalı sunucu kendiliğinden açılır.`
  const r = rightsOf(c)
  const save = () => {
    const d: PlanDraft = { text: c.text, scenes: c.scenes, longPlan: c.longPlan, character: c.character, lyrics: c.lyrics, at: Date.now() }
    if (!writeDraft(c.tab, d)) return void toast.error('Taslak kaydedilemedi; tarayıcı saklamayı kapatmış.')
    setSaved(d)
    toast.success('Plan bu tarayıcıya kaydedildi')
  }
  const restore = (d: PlanDraft) => (c.setText(d.text), c.setScenes(d.scenes), c.setLongPlan(d.longPlan), c.setCharacter(d.character), c.setLyrics(d.lyrics))
  const Item = ({ on, title, note, onClick }: { on: boolean; title: string; note?: string; onClick: () => void }) => <button type="button" aria-pressed={on} onClick={onClick} className="st-tile p-3"><span className="st-h3 block">{title}</span>{note ? <span className="st-meta block">{note}</span> : null}</button>
  return (
    <Columns>
      <Column title={g.columns[0]} action={<Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => c.go('katalog')}>Türler</Button>}>
        {g.tools.map((id) =>
          id === 'video' ? (
            <Fragment key={id}>
              <Item on={c.tab === 'video' && !image} title="Metinden video" note={AI_TOOLS.video.desc} onClick={() => (setFromImage(false), c.setPortrait(null), c.go('arac', 'video'))} />
              <Item on={c.tab === 'video' && image} title="Görselden video" note="Yüklediğiniz kareden başlar" onClick={() => (setFromImage(true), c.go('arac', 'video'))} />
            </Fragment>
          ) : <Item key={id} on={c.tab === id} title={{ film: 'Film / storyboard', uzun: 'Uzun video / montaj', v2v: 'Video dönüşümü' }[id as string] ?? AI_TOOLS[id].title} note={AI_TOOLS[id].desc} onClick={() => c.go('arac', id)} />,
        )}
      </Column>
      <div className="flex min-w-0 flex-col gap-4">
        {own ? c.presentation : (
          <Column title={g.columns[1]}>
            {saved && saved.text !== c.text ? (
              <div className="st-inset mb-2 flex flex-wrap items-center gap-2 p-3 text-[13px]"><span className="min-w-0 flex-1">Kayıtlı plan var, {dateTr(saved.at)}</span><Button size="sm" onClick={() => restore(saved)}>Aç</Button><Button size="sm" variant="ghost" onClick={() => (writeDraft(c.tab, null), setSaved(null))}>Taslağı sil</Button></div>
            ) : null}
            <div className="space-y-6"><ToolForm c={c} /></div>
          </Column>
        )}
        <SidePreview c={c} />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <Column
          title={g.columns[2]}
          footer={own ? undefined : (
            <div className="space-y-2">
              <Button icon={Save} disabled={!c.text.trim()} onClick={save} className="w-full">Planı kaydet</Button>
              {c.choice.node}
              <PaidGate
                key={c.tab}
                planKey={JSON.stringify([c.choice.paid, c.musicKind, c.archive, c.tab, c.text, c.scenes, c.longPlan, c.portrait?.path, c.source?.path, c.srcVideo?.id, c.voiceId, c.presetId, c.minutes, c.duration, c.count, c.size, c.vSize, c.vQuality, c.lyrics, c.lang, c.ownVoice, c.strength, c.scale, c.smooth, c.look, c.character, c.prompt])}
                approveLabel={g.id === 'video' ? 'Planı onayla' : g.approve}
                submitLabel={`${c.tab === 'muzik' && c.musicKind !== 'muzik' ? `${MUSIC_KINDS[c.musicKind].label} üret` : c.tab === 'muzik' && c.lyrics.trim() ? 'Şarkıyı üret' : t.submit}${suffix}${free && !c.choice.on ? '' : ', ücretli'}`}
                free={!!free && !c.choice.on}
                icon={t.icon}
                busy={c.busy === 'job'}
                disabled={!!c.busy}
                reason={blockReason(c, image) ?? c.choice.reason}
                cost={c.choice.on ? c.choice.cost ?? '' : cost}
                onSubmit={() => void c.submit()}
              />
            </div>
          )}
        >
          {g.id === 'sunucu' ? (
            <>
              <Fact label="Kişi">{c.tab === 'avatar' ? (c.portrait ? 'yüklenen portre' : 'özgün, temsilî sunucu') : own ? 'ortadaki formda seçilir' : 'bu araçta yok'}</Fact>
              <Fact label="Ses">{c.tab === 'muzik' ? (c.musicKind === 'muzik' ? 'AI vokal' : 'sözsüz') : c.voiceId ? 'izinli ses klonu' : 'hazır ses'}</Fact>
              <Fact label="Dil">{c.tab === 'ceviri' ? TRANSLATE_LANGS[c.lang] : c.tab === 'muzik' ? (c.musicKind === 'muzik' ? MUSIC_LANGS[c.musicLang] : 'yok') : 'Türkçe'}</Fact>
              <Fact label="İşaret">yapay zekâ ile üretildi</Fact>
            </>
          ) : <Fact label="Model">{c.choice.name ? c.choice.name : free ? free.providers.filter((p) => p.ready).flatMap((p) => p.models).join(', ') || 'servis bağlanınca seçilir' : MODEL[c.tab] ?? 'sunucudaki araç modeli'}</Fact>}
          <Fact label="Süre">{c.est ? `üretim yaklaşık ${formatDuration(c.est)}` : 'metin yazılınca hesaplanır'}</Fact>
          <Fact label="Haklar" tone={r.tone}>{r.text}</Fact>
          <Capacity c={c} tool={c.tab} />
          {free && c.tab === 'uzun' ? <LongCost c={c} /> : null}
        </Column>
        {c.library('recent')}
      </div>
    </Columns>
  )
}

/** Uzun videonun üretimden önceki maliyet dökümü. Tamamı AI videoyla üretilmez; fotoğraf ve AI görsele kamera hareketi verilir. */
function LongCost({ c }: { c: AiStudioCtl }) {
  if (!c.longPlan) return <Fact label="Toplam maliyet">bölümler çıkınca hesaplanır</Fact>
  const images = paidCalls('uzun', { text: c.text, look: c.look, longPlan: c.longPlan }).reduce((n, x) => n + x.times, 0)
  const all = (c.st?.freeEngine?.paid ?? []).filter((p) => p.kind === 'video' && p.unit === 'VIDEO_SECOND')
  const cost = longVideoCost({ minutes: c.minutes, images, imageUsd: 0, scenes: 0, videoUsdPerSecond: all.length ? Math.min(...all.map((p) => p.unitPrice)) : null })
  return (
    <>
      <Fact label="Görseller">{images} adet, {c.archive ? 'önce stok arşivi, bulunamazsa AI görsel' : 'AI görsel'}; kamera hareketi eklenir</Fact>
      <Fact label="AI video sahnesi">yok</Fact>
      <Fact label="Toplam maliyet">{c.choice.on ? (c.choice.paid ? `en çok ${usdText(c.choice.paid.maxUsd)}` : 'hesaplanıyor') : usdText(cost.totalUsd)}</Fact>
      {cost.fullVideoUsd === null ? null : <Fact label="Tamamı AI video olsaydı">{usdText(cost.fullVideoUsd)}</Fact>}
    </>
  )
}

/* ── Teknik çekmece ────────────────────────────────────────────────────── */
function TechDrawer({ c, open, onClose }: { c: AiStudioCtl; open: boolean; onClose: () => void }) {
  const gpu = c.st?.gpu
  const [label, tone] = c.st?.configured ? GPU_LABEL[gpu?.status ?? 'kapali'] : (['Bağlı değil', 'warn'] as const)
  const warm = gpu?.keepWarmUntil && gpu.keepWarmUntil > Date.now() ? formatDuration((gpu.keepWarmUntil - Date.now()) / 1000) : null
  const rows: Array<[string, ReactNode]> = [
    ['Durum', <Pill key="d" tone={tone}>{label}</Pill>],
    ['Sunucu', gpu?.gpuType ?? '—'],
    ['Saatlik ücret', gpu?.costPerHr ? `$${gpu.costPerHr.toFixed(2)}` : '—'],
    ['Açık kaldığı süre', gpu?.podId ? since(gpu.startedAt) : '—'],
    ['Son iş', gpu?.podId ? `${since(gpu.lastActivityAt)} önce` : '—'],
    ['Açık tutma', warm ? `${warm} daha` : '—'],
    ['Bakiye', c.st?.balance ? `$${c.st.balance.balance.toFixed(2)}` : '—'],
    ['Şu anki harcama', c.st?.balance ? `$${c.st.balance.spendPerHr.toFixed(2)} / saat` : '—'],
  ]
  return (
    <Drawer open={open} onClose={onClose} title="Üretim sunucusu" footer={<>
      <Button icon={RefreshCw} onClick={() => void c.load()}>Yenile</Button>
      {gpu?.podId ? <><Button busy={c.busy === 'warm'} disabled={!!c.busy} onClick={() => void c.post({ action: 'keep-warm' }, 'warm')}>30 dk açık tut</Button><Button variant="danger" icon={Power} busy={c.busy === 'stop'} disabled={!!c.busy} onClick={() => void c.post({ action: 'gpu-stop' }, 'stop')}>Kapat</Button></> : <Button icon={Power} busy={c.busy === 'start'} disabled={!!c.busy || !c.st?.configured} onClick={() => void c.post({ action: 'gpu-start' }, 'start')}>30 dk aç, ücretli</Button>}
    </>}>
      {!c.st?.configured ? <Note tone="warn" className="mb-4">Sunucu anahtarı (RUNPOD_API_KEY) tanımlı değil; üretim işi gönderilemez.</Note> : null}
      {gpu?.lastError ? <Note tone="err" className="mb-4">{gpu.lastError}</Note> : null}
      <dl className="divide-y divide-[rgb(var(--color-border))]">{rows.map(([k, v]) => <div key={k} className="flex min-h-11 items-center justify-between gap-4 text-[14px]"><dt className="text-[rgb(var(--color-muted))]">{k}</dt><dd className="text-right font-medium text-[rgb(var(--color-text))]">{v}</dd></div>)}</dl>
      <p className="st-meta mt-4">İş gönderilince kendiliğinden açılır, 10 dakika boşta kalınca kapanır. İlk açılış 5–10 dakika sürer.</p>
      {c.st?.gpuLog ? <div className="mt-5"><h3 className="st-h3 mb-2">Son günlük, {dateTr(c.st.gpuLog.at)}</h3><pre className="st-scroll max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[rgb(var(--color-surface))] p-3 text-[12px] leading-5 text-[rgb(var(--color-body))]">{c.st.gpuLog.text}</pre></div> : null}
    </Drawer>
  )
}

export function AiStudioV2(c: AiStudioCtl) {
  const [tech, setTech] = useState(false)
  const [stock, setStock] = useState(false)
  return (
    <>
      <StudioActions>
        {c.st?.freeEngine?.stock ? <Button icon={Images} onClick={() => setStock(true)}>Stok arşivi</Button> : null}
        <Button icon={Cpu} onClick={() => setTech(true)} className="max-sm:hidden">Teknik</Button>
        <IconButton icon={Cpu} label="Teknik" onClick={() => setTech(true)} className="sm:hidden" />
        {c.view === 'kitaplik' ? <Button variant="primary" icon={Plus} onClick={() => c.go('katalog')}>Yeni üretim</Button> : <Button icon={FolderOpen} onClick={() => c.go('kitaplik')}>Üretimlerim</Button>}
      </StudioActions>
      {!c.st && c.view !== 'katalog' ? (
        c.loadError ? <div className="st-panel"><ErrorState text={c.loadError} onRetry={() => void c.load()} /></div> : <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-[232px]" />)}</div>
      ) : (
        <>
          {c.loadError ? <Note tone="err" className="mb-4"><div className="flex flex-wrap items-center justify-between gap-2"><span>Son durum alınamadı: {c.loadError}</span><Button size="sm" onClick={() => void c.load()}>Yeniden dene</Button></div></Note> : null}
          {c.view === 'katalog' ? <Catalog c={c} /> : c.view === 'arac' ? <Workspace c={c} /> : c.library('full')}
        </>
      )}
      <StockDrawer sources={c.st?.freeEngine?.stockSources ?? []} open={stock} onClose={() => setStock(false)} />
      <TechDrawer c={c} open={tech} onClose={() => setTech(false)} />
    </>
  )
}
