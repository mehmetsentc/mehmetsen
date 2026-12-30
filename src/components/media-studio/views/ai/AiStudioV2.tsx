'use client'

/** AI STÜDYO V2 — solda bölümler ve ayarlar, sağda sonuçlar, araç galerisi ya da üretimler; «Teknik» çekmecesi. Bütün durum ve istekler AiStudio.tsx'te. */
import Link from 'next/link'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Cpu, Images, Power, RefreshCw, Save, Trash2, UserRound, Wand2 } from 'lucide-react'
import type { PickedVideo } from '@/components/admin/social/ReelsVideoPicker'
import { AI_LIMITS, IMAGE_SIZES, MUSIC_KINDS, MUSIC_LANGS, MUSIC_SPAN, TRANSLATE_LANGS, VIDEO_SIZES, formatDuration, longPlanChars, longPlanSegments, type AiJob, type AiJobType, type FilmScene, type GpuState, type ImageSize, type LongPlan, type MusicKind, type MusicLang, type TranslateLang, type V2vStrength, type VideoSize } from '@/lib/aiStudio/model'
import type { EngineKind, EngineStatus } from '@/lib/apiCenter/media'
import { VoiceClonePanel } from '@/components/admin/social/VoiceClonePanel'
import { cn } from '@/lib/utils'
import { StudioActions } from '../../shell/StudioActions'
import { Button, Drawer, ErrorState, Field, IconButton, Note, Pill, Segmented, Skeleton, Toggle } from '../../ui'
import { Fact } from '../../ui/Columns'
import { dateTr } from '../taskMeta'
import { Fold, MediaDrop, PersonPicker, VoiceSelect, type Avatar, type Character, type Voice } from './bits'
import { PaidGate } from './PaidGate'
import type { PaidChoice } from '@/components/admin/aiStudio/paidChoice'
import { longVideoCost, paidCalls, usdText } from '@/lib/aiStudio/paid'
import { freeCapacity, freeUnsupported, type FreeCapacity as Free } from '@/lib/aiStudio/freeCapacity'
import { readDraft, writeDraft, type PlanDraft } from './planDraft'
import type { CardChoice } from './CardPlace'
import { CARDS, type CardKind, type CardView } from '@/lib/aiStudio/cardRules'
import { SourcePicker, SpeechVoice, type ModalState, type PlacePick } from './SourcePicker'
import { AI_TOOLS, SCREENS, SECTIONS, type Screen, type ScreenId } from './tools'
import { StockDrawer } from './StockDrawer'
import { VideoLibraryPicker } from './VideoLibraryPicker'

type Set<T> = Dispatch<SetStateAction<T>>
type Source = { path: string; url: string; kind: 'video' | 'image' | 'audio'; name?: string }
type Portrait = { path: string; preview: string }
export type AiView = 'katalog' | 'arac' | 'kitaplik'
export interface AiStudioCtl {
  choice: PaidChoice
  /** Seçili aracın ücretsiz motordaki durumu */
  free: Free | null
  musicKind: MusicKind
  /** Açık ekran (bölüm + sekme) */
  screen: Screen
  openScreen: (s: Screen) => void
  /** Bu işin servis türü ve bağlı servisleri; yalnız sesle çalışan araçta null */
  kind: EngineKind | null
  modal: ModalState; cardChoice: CardChoice
  /** İş kiralık karta gidecek */
  onCard: boolean
  pick: PlacePick; setPick: (p: PlacePick) => void
  /** Seçilen üretim yeri üretemiyorsa nedeni */
  placeBlock: string | null
  speechVoice: string; setSpeechVoice: Set<string>
  /** uzun: önce stok arşivinde fotoğraf aranır */
  archive: boolean; setArchive: Set<boolean>
  st: { configured: boolean; freeEngine?: EngineStatus | null; card?: CardView | null; gpu: GpuState | null; balance: { balance: number; spendPerHr: number } | null; presenterUrl: string | null; gpuLog?: { text: string; at: number } | null; voices?: Voice[]; avatars?: Avatar[]; characters?: Character[]; jobs: AiJob[] } | null
  loadError: string | null
  load: () => unknown
  view: AiView
  go: (view: AiView, tool?: AiJobType, planned?: ScreenId) => void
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
  /** AiLibrary: tam kitaplık ya da açık ekranın sonuçları */
  library: (mode: 'full' | 'stage') => ReactNode
}

const VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/webm'
const RECORD_ACCEPT = `audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg,${VIDEO_ACCEPT}`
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

/** Ücretsiz motorun bu araçtaki durumu; motor kapalıyken (GPU sunucusu) ve kiralık kart seçiliyken null. */
const freeOf = (c: AiStudioCtl, tool: AiJobType | null) => (tool === c.tab && c.onCard ? null : tool === c.tab ? c.free : freeCapacity(c.st?.freeEngine, tool))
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
          <div className="grid gap-3 ">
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
  const free = freeOf(c, tab)
  // Klon ses ücretsiz serviste okunmaz; orada hazır sesler arasından seçilir.
  const voice = (
    <>
      {free && tab !== 'ceviri' && tab !== 'tts' ? <SpeechVoice value={c.speechVoice} onChange={c.setSpeechVoice} /> : null}
      {!free || c.voiceId ? <VoiceSelect value={c.voiceId} onChange={c.setVoiceId} voices={st?.voices ?? []} base={tab === 'ceviri' ? 'Hazır ses, hedef dilde' : 'Hazır Türkçe ses'} /> : null}
    </>
  )
  const ratio = <Field label="Oran" htmlFor="ai-oran"><Segmented label="Oran" value={c.vSize} onChange={c.setVSize} options={opt(VIDEO_SIZES)} /></Field>
  const castPicker = (label: string) => characters.length ? <PersonPicker label={label} avatars={[]} characters={characters} selected={selectedChar ? `c:${selectedChar.id}` : null} onAvatar={() => undefined} onCharacter={pickCharacter} /> : null
  switch (tab) {
    case 'video':
      return (
        <>
          {c.screen.id === 'gorv' ? <References c={c} /> : null}
          <Prompt c={c} label="Video tarifi" rows={4} hint="İngilizce tarif daha iyi sonuç verir." />
          <div className="flex flex-wrap gap-x-6 gap-y-4">
            {ratio}
            {free ? null : <Field label="Kalite" htmlFor="ai-kalite"><Segmented label="Kalite" value={c.vQuality} onChange={c.setVQuality} options={[{ id: 'hizli', label: 'Hızlı' }, { id: 'iyi', label: 'Yüksek' }]} /></Field>}
          </div>
          {c.screen.id === 'gorv' ? castPicker('Karakterle başla') : null}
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
          <References c={c} />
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
          <div className="grid gap-4">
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
          <References c={c} />
          <Prompt c={c} label="Yeni görünümün tarifi" rows={4} hint="İngilizce tarif daha iyi sonuç verir; en çok 10 saniye işlenir." />
          <Field label="Değişim gücü" htmlFor="ai-guc"><Segmented label="Değişim gücü" value={c.strength} onChange={c.setStrength} options={[{ id: 'hafif', label: 'Hafif' }, { id: 'orta', label: 'Orta' }, { id: 'guclu', label: 'Güçlü' }]} /></Field>
        </>
      )
    case 'avatar':
      return (
        <>
          <Prompt c={c} label="Okunacak metin" rows={5} hint="Kısa metinle başlayın: 1–3 cümle." />
          <PersonPicker label="Konuşacak kişi" avatars={st?.avatars ?? []} characters={characters} selected={selectedChar ? `c:${selectedChar.id}` : c.portrait ? null : `a:${c.presetId}`} onAvatar={(id) => (c.setPortrait(null), c.setPresetId(id))} onCharacter={pickCharacter} hint={<>Yeni kişi için <Link href="/admin/karakter-studyosu" className="st-link">Karakterler</Link> bölümünü kullanın.</>} />
          <References c={c} />
          {voice}
          <Fold title="Gelişmiş"><Field label="Sahne tarifi" hint="İsteğe bağlı; İngilizce tarif daha iyi sonuç verir."><input value={c.prompt} maxLength={AI_LIMITS.avatarPrompt} onChange={(e) => c.setPrompt(e.target.value)} placeholder={c.scenePlaceholder} className="st-input" /></Field></Fold>
        </>
      )
    case 'ceviri':
      return (
        <>
          <Field label="Çevrilecek video" htmlFor="ai-video-sec">{c.source?.kind === 'video' ? <Note>Yüklediğiniz video kullanılacak.</Note> : <VideoLibraryPicker value={c.srcVideo} onChange={c.setSrcVideo} />}</Field>
          <References c={c} />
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
          <Prompt c={c} label={c.musicKind === 'efekt' ? 'Sesin tarifi' : c.musicKind === 'jingle' ? 'Jingle’ın tarzı' : 'Müziğin tarzı'} placeholder={c.musicKind === 'efekt' ? 'Örnek: kalabalık salonda kısa alkış' : c.musicKind === 'jingle' ? 'Örnek: enerjik haber açılışı, vurmalı çalgılar, 120 BPM' : undefined} rows={3} hint={c.musicKind === 'efekt' ? 'Tek bir ses yazın: alkış, siren, kapı kapanması.' : c.musicKind === 'jingle' ? 'Tür, çalgılar ve tempo yazın.' : c.screen.id === 'enst' ? 'Tür, çalgılar ve tempo yazın.' : 'Tür, çalgılar, vokal ve tempo yazın.'} />
          <div className={cn('grid gap-3', c.screen.id === 'sarki' && 'grid-cols-2')}>
            <Field label="Süre"><select value={c.duration} onChange={(e) => c.setDuration(Number(e.target.value))} className="st-input">{({ muzik: [30, 60, 90, 120, 180, 240], jingle: [10, 15, 20, 30], efekt: [1, 2, 4, 8, 15, 22] } as const)[c.musicKind].map((n) => <option key={n} value={n}>{n < 60 ? `${n} saniye` : `${String(n / 60).replace('.', ',')} dakika`}</option>)}</select></Field>
            {c.screen.id !== 'sarki' ? null : <Field label="Söz dili"><select value={c.musicLang} onChange={(e) => c.setMusicLang(e.target.value as MusicLang)} className="st-input">{(Object.keys(MUSIC_LANGS) as MusicLang[]).map((k) => <option key={k} value={k}>{MUSIC_LANGS[k]}</option>)}</select></Field>}
          </div>
          {c.screen.id !== 'sarki' ? null : <><Field label="Şarkının konusu" hint="Sözleri AI yazsın isterseniz doldurun."><div className="flex flex-wrap gap-2"><input value={c.idea} maxLength={600} onChange={(e) => c.setIdea(e.target.value)} placeholder="Örnek: İstanbul’da sonbahar, eski bir dostluk" className="st-input min-w-[220px] flex-1" /><Button icon={Wand2} busy={c.busy === 'lyrics'} disabled={!!c.busy || c.text.trim().length < 3} onClick={() => void c.makeLyrics()}>Sözleri yaz</Button></div></Field>
          <Field label="Sözler"><textarea rows={8} maxLength={AI_LIMITS.lyrics} value={c.lyrics} onChange={(e) => c.setLyrics(e.target.value)} placeholder={'[verse]\n…\n[chorus]\n…'} className="st-input" /></Field></>}
          {c.musicKind === 'efekt' ? null : <p className="st-meta">Özgün müzik üretilir; var olan şarkı ya da sanatçı taklit edilmez.{c.screen.id === 'sarki' ? ' Türkçe vokali yayından önce dinleyin.' : ''}</p>}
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
          <MediaDrop src={c.source && c.source.kind !== 'audio' ? c.source.url : null} kind={c.source?.kind === 'video' ? 'video' : 'image'} accept={`${VIDEO_ACCEPT},${IMAGE_ACCEPT}`} title="Görsel ya da video yükle" hint="En çok 50 MB. Üretimlerinizden «Kaliteyi artır» ile de gelebilirsiniz." busy={c.busy === 'src'} pct={c.upPct} disabled={!!c.busy} onFile={(f) => void c.uploadSource(f)} onClear={() => c.setSource(null)} />
          {c.source?.kind === 'image' ? <Field label="Büyütme" htmlFor="ai-olcek"><Segmented label="Büyütme" value={String(c.scale)} onChange={(v) => c.setScale(v === '4' ? 4 : 2)} options={[{ id: '2', label: '2 kat' }, { id: '4', label: '4 kat' }]} /></Field> : null}
          {c.source?.kind === 'video' ? <Toggle checked={c.smooth} onChange={c.setSmooth} label="Daha akıcı görüntü, en çok 60 fps" /> : null}
          <p className="st-meta">Video 2 kat büyütülür ve en çok 2 dakika işlenir.</p>
        </>
      )
    case 'yazi':
      return (
        <>
          <MediaDrop src={c.source && c.source.kind !== 'image' ? c.source.url : null} kind={c.source?.kind === 'video' ? 'video' : 'audio'} accept={RECORD_ACCEPT} title="Ses ya da video kaydı yükle" hint="MP3, M4A, WAV, MP4, MOV; en çok 50 MB" busy={c.busy === 'src'} pct={c.upPct} disabled={!!c.busy} onFile={(f) => void c.uploadSource(f)} onClear={() => c.setSource(null)} />
          <p className="st-meta">Kaydın ilk 15 dakikası yazılır. Sonuçta metin ve zamanlı altyazı dosyası verilir; yayından önce metni okuyun.</p>
          <p className="st-meta">Kayıt, seçilen servise gönderilir. Gizli kaynak ya da yayımlanmamış hassas görüşme yüklemeyin.</p>
        </>
      )
    default:
      return null
  }
}

/** Yüklenen portre, başlangıç resmi ya da kaynak video. */
function References({ c }: { c: AiStudioCtl }) {
  const { tab, st } = c
  if (tab === 'v2v' || tab === 'ceviri')
    return (
      <Field label={tab === 'ceviri' ? 'Ya da video yükleyin' : 'Kaynak video'} htmlFor="ai-kaynak" hint="Yalnız yayın hakkı bize ait ya da izni alınmış videolar. YouTube videosu kullanılmaz.">
        <MediaDrop src={c.source?.kind === 'video' ? c.source.url : null} kind="video" accept={VIDEO_ACCEPT} title="Video yükle" hint="MP4, MOV, WEBM; en çok 50 MB" busy={c.busy === 'src'} pct={c.upPct} disabled={!!c.busy} onFile={(f) => void c.uploadSource(f)} onClear={() => c.setSource(null)} />
      </Field>
    )
  const person = tab === 'avatar' ? st?.avatars?.find((a) => a.id === c.presetId) : undefined
  const src = c.portrait?.preview || (tab === 'avatar' ? person?.url || st?.presenterUrl : null)
  return (
    <Field label={tab === 'avatar' ? 'Portre' : tab === 'film' ? 'Karakter resmi, isteğe bağlı' : 'Başlangıç resmi'} htmlFor="ai-resim" hint="Yalnız AI ile üretilmiş ya da izni alınmış kişilerin portresi. Yüzü net, dikey fotoğraf en iyi sonucu verir.">
      <MediaDrop src={src} fit="cover" accept={IMAGE_ACCEPT} title={tab === 'avatar' ? 'Portre yükle' : 'Resim yükle'} hint={tab === 'video' ? 'Video bu kareden başlar.' : undefined} busy={c.busy === 'upload'} disabled={!!c.busy} onFile={(f) => void c.upload(f)} onClear={c.portrait ? () => c.setPortrait(null) : undefined} clearLabel={tab === 'avatar' ? 'Galeriden seçime dön' : 'Resmi kaldır'} />
    </Field>
  )
}

/** Bu araçta sorulan hak ya da izin; yayın hakkını makine doğrulamaz, editör beyan eder. */
function rightsOf(c: AiStudioCtl): string | null {
  if (c.tab === 'ceviri' && c.ownVoice) return c.consent ? 'Ses klonlama izni beyan edildi.' : null
  return c.portrait || c.source ? 'Yüklenen dosyanın izni sizin sorumluluğunuzda.' : null
}
/** Neden üretilemiyor? Hepsi yolundaysa null. */
function blockReason(c: AiStudioCtl): string | null {
  if (c.placeBlock) return c.placeBlock
  const free = freeOf(c, c.tab)
  if (free) {
    const no = freeUnsupported(c.tab, { text: '', voiceId: c.voiceId || null, ownVoice: c.ownVoice, smooth: c.smooth })
    if (no) return no
    if (!free.ready) return `Ücretsiz servis bağlı değil (${free.missing.join(', ')}): API Merkezi → Görsel ve video.`
  }
  if (!free && c.tab === 'yazi') return 'Yazıya dökme için API motoru açık olmalı.'
  if (!free && !c.onCard && !c.st?.configured) return 'Üretim sunucusu bağlı değil; iş gönderilemez.'
  if (c.screen.id === 'gorv' && !c.portrait) return 'Görselden video için başlangıç resmi yükleyin.'
  if (c.screen.id === 'sarki' && c.canSubmit && !c.lyrics.trim()) return 'Sözleri yazın ya da «Sözsüz» sekmesini kullanın.'
  if (c.canSubmit) return null
  if (c.tab === 'ceviri') return c.ownVoice && !c.consent ? 'Ses klonlama izni işaretlenmedi.' : 'Çevrilecek videoyu seçin.'
  if (c.tab === 'kalite' || c.tab === 'yazi' || (c.tab === 'v2v' && c.source?.kind !== 'video')) return 'Kaynak dosyayı yükleyin.'
  return 'Metin alanı boş ya da çok kısa.'
}

/* ── Ayar paneli ───────────────────────────────────────────────────────── */
function Settings({ c }: { c: AiStudioCtl }) {
  const s = c.screen
  const t = AI_TOOLS[c.tab]
  const own = c.tab === 'sunum' || c.tab === 'skec'
  const [saved, setSaved] = useState<PlanDraft | null>(null)
  useEffect(() => setSaved(readDraft(c.tab)), [c.tab])
  const suffix = c.tab === 'film' && c.scenes ? ` (${c.scenes.length} sahne)` : c.tab === 'uzun' && c.longPlan ? ` (${c.longPlan.chapters.length} bölüm)` : ''
  const rate = c.st?.gpu?.costPerHr
  const free = freeOf(c, c.tab)
  // Kartın en yüksek tutarı kart açılırken onaylandı; iş başına yeniden sorulmaz.
  const paid = !c.onCard && (c.choice.on || !free)
  const cost = c.onCard ? 'Açık kartta üretilir; tutar kartın harcama sınırına dahildir.' : free?.reason === 'NO_FREE_SERVICE' ? '' : free ? `${c.est ? `Yaklaşık ${formatDuration(c.est)}. ` : ''}Ücretsiz hakla üretilir${free.reason === 'QUOTA_EXHAUSTED' ? '; hak bitti, iş sırada bekler' : ''}.` : !c.est ? 'Süre ve tutar metin yazılınca hesaplanır.' : `Tahmini ${formatDuration(c.est)}${rate ? `, yaklaşık ${((c.est / 3600) * rate).toFixed(2)} $` : '; tutar bilinmiyor'}. Kapalı sunucu kendiliğinden açılır.`
  const rights = rightsOf(c)
  const save = () => {
    const d: PlanDraft = { text: c.text, scenes: c.scenes, longPlan: c.longPlan, character: c.character, lyrics: c.lyrics, at: Date.now() }
    if (!writeDraft(c.tab, d)) return void toast.error('Taslak kaydedilemedi; tarayıcı saklamayı kapatmış.')
    setSaved(d)
    toast.success('Plan bu tarayıcıya kaydedildi')
  }
  const restore = (d: PlanDraft) => (c.setText(d.text), c.setScenes(d.scenes), c.setLongPlan(d.longPlan), c.setCharacter(d.character), c.setLyrics(d.lyrics))
  const tabs = SCREENS.filter((x) => x.section === s.section)
  const server = toolsState(c.st, c.loadError)
  const submitLabel = s.id === 'sarki' ? 'Şarkıyı üret' : s.id === 'enst' ? 'Müziği üret' : c.tab === 'muzik' ? `${MUSIC_KINDS[c.musicKind].label} üret` : t.submit
  return (
    <section aria-label="Üretim ayarları" className="st-pro-panel">
      <div className="px-[18px] pt-[18px]">
        <h1 className="mb-3.5 text-[24px] font-semibold leading-tight tracking-[-0.01em] text-[rgb(var(--color-text))]">{s.title}</h1>
        {s.section === 'arac' ? (
          <select aria-label="Araç" value={s.id} onChange={(e) => c.openScreen(tabs.find((x) => x.id === e.target.value)!)} className="st-input">{tabs.map((x) => <option key={x.id} value={x.id}>{x.name}{x.planned ? ' (henüz bağlı değil)' : ''}</option>)}</select>
        ) : (
          <div role="group" aria-label="Üretim türü" className="flex gap-0.5 rounded-xl bg-[rgb(var(--color-surface))] p-1">
            {tabs.map((x) => <button key={x.id} type="button" aria-pressed={x.id === s.id} onClick={() => c.openScreen(x)} className="st-pro-tab">{x.name}</button>)}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-5 px-[18px] py-4">
        <SourcePicker free={c.free} engineOff={server} kind={c.kind} modal={c.modal} card={c.cardChoice} busy={c.busy} post={c.post} pick={c.pick} onPick={c.setPick} paidName={c.choice.on ? c.choice.name ?? 'ücretli servis' : null} planned={s.planned} voice={c.tab === 'tts' ? <SpeechVoice list value={c.speechVoice} onChange={c.setSpeechVoice} /> : undefined} />
        {s.planned ? null : own ? (
          <>
            {free && c.tab === 'sunum' ? <SpeechVoice value={c.speechVoice} onChange={c.setSpeechVoice} /> : null}
            {c.presentation}
          </>
        ) : (
          <>
            {saved && saved.text !== c.text ? (
              <div className="flex flex-wrap items-center gap-2 rounded-[14px] bg-[rgb(var(--color-surface))] p-3 text-[13px]"><span className="min-w-0 flex-1">Kayıtlı plan var, {dateTr(saved.at)}</span><Button size="sm" onClick={() => restore(saved)}>Aç</Button><Button size="sm" variant="ghost" onClick={() => (writeDraft(c.tab, null), setSaved(null))}>Taslağı sil</Button></div>
            ) : null}
            <ToolForm c={c} />
            {free && c.tab === 'uzun' ? <div><LongCost c={c} /></div> : null}
            {rights ? <p className="st-meta">{rights}</p> : null}
            {c.text.trim() && c.tab !== 'yazi' ? <Button size="sm" variant="ghost" icon={Save} onClick={save} className="self-start">Planı kaydet</Button> : null}
          </>
        )}
      </div>
      {own || s.planned ? null : (
        <div className="st-pro-foot">
          {c.choice.node}
          <PaidGate
            key={s.id}
            planKey={JSON.stringify([c.choice.paid, c.pick, c.speechVoice, s.id, c.archive, c.text, c.scenes, c.longPlan, c.portrait?.path, c.source?.path, c.srcVideo?.id, c.voiceId, c.presetId, c.minutes, c.duration, c.count, c.size, c.vSize, c.vQuality, c.lyrics, c.lang, c.ownVoice, c.strength, c.scale, c.smooth, c.look, c.character, c.prompt])}
            approveLabel="Planı onayla"
            submitLabel={`${submitLabel}${suffix}${paid ? ', ücretli' : ''}`}
            free={!paid}
            icon={t.icon}
            busy={c.busy === 'job'}
            disabled={!!c.busy}
            reason={blockReason(c) ?? c.choice.reason}
            cost={c.choice.on ? c.choice.cost ?? '' : cost}
            onSubmit={() => void c.submit()}
          />
        </div>
      )}
    </section>
  )
}

/* ── Araç galerisi ─────────────────────────────────────────────────────── */
/** Aynı kapağı paylaşan sekmeler tek kartta toplanır; öbürleri kartın açıklamasında yazar. */
const GALLERY = SCREENS.filter((s, i) => SCREENS.findIndex((x) => x.cover === s.cover) === i)
const also = (s: Screen) => SCREENS.filter((x) => x !== s && x.cover === s.cover).map((x) => x.title.toLocaleLowerCase('tr-TR')).join(', ')
function Gallery({ c }: { c: AiStudioCtl }) {
  const tag = (s: Screen) => {
    if (s.planned) return 'Bağlı değil'
    const free = freeCapacity(c.st?.freeEngine, s.tool, undefined, { sfx: s.id === 'efekt' })
    return !free ? null : free.ready ? 'Ücretsiz' : free.reason === 'NO_FREE_SERVICE' ? 'Servis yok' : 'Servis eksik'
  }
  return (
    <ul aria-label="Tüm araçlar" className="grid grid-cols-[repeat(auto-fill,minmax(min(230px,46%),1fr))] gap-2.5">
      {GALLERY.map((s) => (
        <li key={s.id} className="min-w-0">
          <button type="button" onClick={() => c.openScreen(s)} className="group flex h-full w-full flex-col rounded-2xl bg-[rgb(var(--color-card))] p-1.5 text-left hover:bg-[rgb(var(--st-hover))]">
            <span className="block aspect-[16/10] overflow-hidden rounded-[11px] bg-[rgb(var(--color-surface))]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media-studio/kapak/${s.cover}.jpg`} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
            </span>
            <span className="flex flex-wrap items-baseline justify-between gap-x-2 px-2 pt-2.5"><span className="text-[15px] font-semibold text-[rgb(var(--color-text))]">{s.title}</span>{tag(s) ? <span className={cn('text-[13px] font-medium', tag(s) === 'Ücretsiz' ? 'text-[rgb(var(--st-src-api))]' : 'text-[rgb(var(--color-muted))]')}>{tag(s)}</span> : null}</span>
            <span className="block px-2 pb-2 pt-0.5 text-[13px] leading-[18px] text-[rgb(var(--color-muted))]">{s.desc}{also(s) ? `. Ayrıca: ${also(s)}` : ''}</span>
          </button>
        </li>
      ))}
    </ul>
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
  const gpu = c.st?.gpu
  const rented = c.st?.card ? (Object.keys(CARDS) as CardKind[]).filter((k) => c.st!.card!.cards[k].status !== 'kapali').map((k) => CARDS[k].name.toLocaleLowerCase('tr-TR')) : []
  const card = !c.st ? 'okunuyor' : rented.length ? `${rented.join(', ')} açık` : c.st.card && !gpu?.podId ? 'kapalı' : gpu?.podId ? GPU_LABEL[gpu.status][0].toLocaleLowerCase('tr-TR') : 'bağlı değil'
  const views: Array<[AiView, string]> = [['arac', 'Sonuçlar'], ['katalog', 'Tüm araçlar'], ['kitaplik', 'Üretimlerim']]
  return (
    <>
      <StudioActions>
        {c.st?.freeEngine?.stock ? <Button icon={Images} onClick={() => setStock(true)}>Stok arşivi</Button> : null}
        <Button icon={Cpu} onClick={() => setTech(true)} className="max-sm:hidden">Teknik</Button>
        <IconButton icon={Cpu} label="Teknik" onClick={() => setTech(true)} className="sm:hidden" />
      </StudioActions>
      <div className="st-pro" data-view={c.view}>
        <nav aria-label="Stüdyo bölümleri" className="st-pro-nav">
          {SECTIONS.map((x) => (
            <button key={x.id} type="button" aria-current={c.view === 'arac' && c.screen.section === x.id ? 'page' : undefined} onClick={() => c.openScreen(c.screen.section === x.id ? c.screen : SCREENS.find((s) => s.section === x.id)!)}>
              <x.icon className="h-[22px] w-[22px]" strokeWidth={1.7} aria-hidden="true" />{x.label}
            </button>
          ))}
        </nav>
        {c.view === 'kitaplik' ? null : c.st ? <Settings c={c} /> : <section aria-label="Üretim ayarları" className="st-pro-panel gap-4 p-[18px]"><Skeleton className="h-8" /><Skeleton className="h-24" /><Skeleton className="h-56" /></section>}
        <div className="st-pro-main">
          <header className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 rounded-[18px] bg-[rgb(var(--color-card))] px-3.5 py-2.5">
            <div role="group" aria-label="Görünüm" className="flex gap-1">{views.map(([id, label]) => <button key={id} type="button" aria-pressed={c.view === id} onClick={() => c.go(id, id === 'arac' ? c.tab : undefined, id === 'arac' && c.screen.planned ? c.screen.id : undefined)} className="st-pro-view">{label}</button>)}</div>
            <div className="flex items-center gap-2 text-[13.5px] text-[rgb(var(--color-muted))]"><span>Ekran kartı: <strong className="font-semibold text-[rgb(var(--color-text))]">{card}</strong></span>{gpu?.podId ? <Button size="sm" icon={Power} busy={c.busy === 'stop'} disabled={!!c.busy} onClick={() => void c.post({ action: 'gpu-stop' }, 'stop')}>Hemen kapat</Button> : null}</div>
          </header>
          {!c.st ? (
            c.loadError ? <div className="st-panel"><ErrorState text={c.loadError} onRetry={() => void c.load()} /></div> : <Skeleton className="h-[420px] rounded-[18px]" />
          ) : (
            <>
              {c.loadError ? <Note tone="err"><div className="flex flex-wrap items-center justify-between gap-2"><span>Son durum alınamadı: {c.loadError}</span><Button size="sm" onClick={() => void c.load()}>Yeniden dene</Button></div></Note> : null}
              {c.view === 'katalog' ? <Gallery c={c} /> : c.view === 'kitaplik' ? c.library('full') : c.screen.id === 'klon' ? <div className="rounded-[18px] bg-[rgb(var(--color-card))] p-5 max-sm:p-4"><VoiceClonePanel /></div> : c.library('stage')}
            </>
          )}
        </div>
      </div>
      <StockDrawer sources={c.st?.freeEngine?.stockSources ?? []} open={stock} onClose={() => setStock(false)} />
      <TechDrawer c={c} open={tech} onClose={() => setTech(false)} />
    </>
  )
}
