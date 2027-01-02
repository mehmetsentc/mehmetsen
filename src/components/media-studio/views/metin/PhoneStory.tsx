'use client'

/**
 * HIZLI KURGU ve VİDEO HİKÂYE (telefon) — tek ekran: 9:16 önizleme, sahne listesi, araçlar ve sabit ana eylem.
 * Kayıt, üretim ve paylaşım useStoryStudio'dadır; paneller masaüstünün aynı bileşenleridir.
 */
import { useEffect, useRef, useState } from 'react'
import { AudioLines, Captions, ChevronRight, Film, GalleryVerticalEnd, Image as ImageIcon, ListVideo, Loader2, Maximize, Pause, Play, Plus, Smartphone, Sparkles, Trash2, Type, Undo2, ArrowUp, ArrowDown, type LucideIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { MSheet } from '@/components/admin/mobile/mobileUi'
import { FramePreview, type StoryStudio } from '@/components/admin/social/StoryStudioPro'
import { SafeZones } from '@/components/admin/social/VideoFinalCheck'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { HEADLINE_MAX, hasHeadline, MAX_SCENES, SCENE_TEXT_MAX, type StoryScene } from '@/lib/story/storyProject'
import { Button, Field, IconButton, Thumb } from '../../ui'
import { clock, FrameStage } from './parts'
import { SceneProps } from './SceneProps'
import { StoryTools, type StoryTool } from './StoryTools'

type Sheet = 'scene' | 'sound' | 'caption' | 'cover' | 'ai' | 'look' | null
const TOOLS: ReadonlyArray<[Exclude<Sheet, null | 'look'>, string, LucideIcon]> = [
  ['scene', 'Sahne', ListVideo],
  ['sound', 'Ses', AudioLines],
  ['caption', 'Altyazı', Captions],
  ['cover', 'Kapak', ImageIcon],
  ['ai', 'AI', Sparkles],
]
const TITLE: Record<Exclude<Sheet, null>, string> = { scene: 'Sahne', sound: 'Ses ve müzik', caption: 'Altyazı ve başlık', cover: 'Kapak', ai: 'AI', look: 'Görünüm ve süre' }

/** Sahne geri alma: yalnız kullanıcının değişiklikleri; art arda yazılan harfler tek adımdır. */
function useSceneUndo(S: StoryStudio) {
  const stack = useRef<StoryScene[][]>([])
  const last = useRef(S.scenes)
  const at = useRef(0)
  const own = useRef(false)
  const [n, setN] = useState(0)
  useEffect(() => {
    const before = last.current
    last.current = S.scenes
    if (own.current) return void (own.current = false)
    if (before === S.scenes || !before.length || JSON.stringify(before) === JSON.stringify(S.scenes)) return
    const now = Date.now()
    if (!(now - at.current < 900 && before.length === S.scenes.length && stack.current.length)) stack.current = [...stack.current, before].slice(-40)
    at.current = now
    setN(stack.current.length)
  }, [S.scenes])
  const undo = () => {
    const prev = stack.current.pop()
    if (!prev) return
    own.current = true
    setN(stack.current.length)
    const known = new Set(S.p?.assets.map((a) => a.id))
    S.setScenes(prev.map((s) => (s.visual.kind === 'asset' && !known.has(s.visual.assetId) ? { ...s, keepAudio: false, visual: { kind: 'card' } } : s)))
    if (!prev.some((s) => s.id === S.sel)) S.setSel(prev[0]?.id ?? null)
    S.setDirty(true)
  }
  return { undo, can: n > 0 }
}

export function PhoneStory({ S, playing, play, stop, showVideo, setShowVideo, onShare, onPro, story }: { S: StoryStudio; playing: boolean; play: () => void; stop: () => void; showVideo: boolean; setShowVideo: (v: boolean) => void; onShare: () => void; onPro: (id: string) => void; /** Çıktı «Video hikâye» olarak paylaşılacak */ story: boolean }) {
  const { scenes, cur, selIdx, timing, total, draft, fresh, problem, busy, p } = S
  const [sheet, setSheet] = useState<Sheet>(null)
  const [full, setFull] = useState(false)
  const [safe, setSafe] = useState(false)
  const [moving, setMoving] = useState(false)
  const { undo, can } = useSceneUndo(S)
  const url = p?.render.outputUrl ?? null
  const ratio = draft.format === 'vertical' ? 9 / 16 : 16 / 9
  const over = total > S.maxSec
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [S.sel])
  const pro = async () => {
    setMoving(true)
    const saved = S.dirty || S.metaDirty ? await S.saveAll() : true
    const r = saved && p ? await reelsCall<{ project: { id: string } }>('POST', '/api/admin/video/projects', { fromStory: p.id }) : null
    setMoving(false)
    if (!r) return
    if (r.ok) onPro(r.data.project.id)
    else toast.error(r.error)
  }
  const frame = (w: number) => (
    <>
      <FramePreview scene={cur} asset={cur ? S.assetOf(cur.visual) : undefined} thumb={cur ? S.thumbOf(cur.visual) : null} format={draft.format} style={draft.style} series={draft.seriesLabel} title={draft.title} width={w} />
      {safe && draft.format === 'vertical' ? <SafeZones format={story ? 'video_story' : 'reel'} /> : null}
    </>
  )
  const stage = (
    <FrameStage ratio={ratio}>
      {(w) => (showVideo && url ? <video key={url} src={url} controls playsInline className="h-full w-full bg-black object-contain" /> : scenes.length ? frame(w) : <span className="flex h-full items-center justify-center bg-[rgb(var(--color-surface))] p-4 text-center text-[14px] text-[rgb(var(--color-muted))]">{busy ? 'Sahneler hazırlanıyor' : 'Henüz sahne yok'}</span>)}
    </FrameStage>
  )
  const tools = (tool: StoryTool) => <div className="-mx-4 [&_nav]:hidden"><StoryTools S={S} tool={tool} setTool={() => undefined} /></div>
  const main = fresh
    ? { label: 'Son kontrol ve hesap seçimi', run: onShare, off: false }
    : !scenes.length
      ? { label: 'Sahneleri hazırla', run: () => void S.plan(), off: Boolean(busy) }
      : { label: story ? 'Video hikâyeyi üret' : 'Videoyu hazırla', run: () => void S.render(), off: Boolean(busy) || Boolean(problem) }
  const proLink = (
    <button type="button" disabled={moving || Boolean(busy) || !scenes.length} onClick={() => void pro()} className="flex min-h-11 w-full items-center gap-2 px-1 text-left text-[14px] font-medium disabled:opacity-45">
          {moving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <GalleryVerticalEnd className="h-5 w-5" aria-hidden="true" />}<span className="flex-1">Profesyonel düzenlemeye geç</span><ChevronRight className="h-5 w-5 text-[rgb(var(--color-muted))]" aria-hidden="true" />
        </button>
  )
  return (
    <div data-phone-story="" className="flex h-full min-h-0 flex-col [@media(orientation:landscape)_and_(max-height:480px)]:grid [@media(orientation:landscape)_and_(max-height:480px)]:grid-cols-[38%_minmax(0,1fr)] [@media(orientation:landscape)_and_(max-height:480px)]:grid-rows-[auto_minmax(0,1fr)_auto_auto]">
      <div className="relative min-h-[120px] flex-1 [@media(orientation:landscape)_and_(max-height:480px)]:row-span-4 [@media(orientation:landscape)_and_(max-height:480px)]:min-h-0 bg-black p-2">{stage}</div>
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2">
        <span className={cn('min-w-0 flex-1 pl-1 text-[13px] tabular-nums', over ? 'text-[rgb(var(--st-err))]' : 'text-[rgb(var(--color-body))]')}>{clock(timing[selIdx]?.start ?? 0)} / {clock(total)}</span>
        {url ? <button type="button" aria-pressed={showVideo} onClick={() => (stop(), setShowVideo(!showVideo))} className="flex h-11 items-center gap-1.5 px-2 text-[13px] font-medium"><Film className="h-5 w-5" aria-hidden="true" />{showVideo ? 'Sahneler' : fresh ? 'Video' : 'Önceki'}</button> : null}
        <IconButton icon={playing ? Pause : Play} label={playing ? 'Durdur' : 'Sahneleri sessiz oynat'} disabled={!scenes.length} onClick={play} />
        {draft.format === 'vertical' ? <IconButton icon={Smartphone} label="Güvenli alan" aria-pressed={safe} onClick={() => setSafe(!safe)} className={safe ? 'text-[rgb(var(--text-link))]' : undefined} /> : null}
        <IconButton icon={Maximize} label="Tam ekran önizleme" disabled={!scenes.length} onClick={() => setFull(true)} />
      </div>
      <section aria-label="Sahne planı" className="flex max-h-[34%] min-h-[104px] [@media(orientation:landscape)_and_(max-height:480px)]:max-h-none [@media(orientation:landscape)_and_(max-height:480px)]:min-h-0 shrink-0 flex-col bg-[rgb(var(--color-card))]">
        <div className="flex h-11 shrink-0 items-center pl-4 pr-1">
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">Sahne planı{scenes.length ? ` · ${scenes.length}` : ''}</h2>
          <IconButton icon={Undo2} label="Sahne değişikliğini geri al" disabled={!can} onClick={undo} />
          <IconButton icon={Plus} label="Sahne ekle" disabled={scenes.length >= MAX_SCENES} onClick={() => (stop(), S.addScene(), setSheet('scene'))} />
        </div>
        <ol ref={list} className="st-scroll min-h-0 flex-1 overflow-y-auto">
          {scenes.map((s, i) => {
            const on = s.id === S.sel
            return (
              <li key={s.id}>
                <button type="button" aria-pressed={on} onClick={() => (stop(), setShowVideo(false), on ? setSheet('scene') : S.setSel(s.id))} className={cn('flex min-h-[56px] w-full items-center gap-3 px-4 py-1.5 text-left', on && 'bg-[rgb(var(--color-surface))] shadow-[inset_3px_0_0_rgb(var(--color-brand))]')}>
                  <span className="w-5 shrink-0 text-[13px] font-semibold tabular-nums text-[rgb(var(--color-muted))]">{String(i + 1).padStart(2, '0')}</span>
                  <Thumb src={S.thumbOf(s.visual)} icon={s.visual.kind === 'ai' ? Sparkles : s.visual.kind === 'card' ? Type : ImageIcon} className="h-11 w-11 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px]">{s.headline || s.text || 'Boş sahne'}</span><span className="block text-[13px] text-[rgb(var(--color-muted))]">yaklaşık {Math.max(1, Math.round(timing[i]?.len ?? 0))} sn{s.visual.kind === 'card' ? ' · metin kartı' : ''}</span></span>
                  {on ? <ChevronRight className="h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" /> : null}
                </button>
              </li>
            )
          })}
          <li className="hidden px-3 [@media(max-height:640px)]:block">{proLink}</li>
        </ol>
      </section>
      <nav aria-label="Araçlar" className="flex h-14 shrink-0 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        {TOOLS.map(([id, label, Icon]) => (
          <button key={id} type="button" disabled={!scenes.length && id !== 'ai' && id !== 'sound'} onClick={() => (stop(), setSheet(id))} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[12px] font-medium disabled:opacity-40"><Icon className="h-5 w-5" aria-hidden="true" />{label}</button>
        ))}
      </nav>
      <div className="shrink-0 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 pt-1 pb-[calc(8px+env(safe-area-inset-bottom))]">
        <div className="[@media(max-height:640px)]:hidden">{proLink}</div>
        <button type="button" disabled={main.off} onClick={main.run} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[rgb(var(--color-brand))] text-[16px] font-semibold text-white disabled:opacity-45">{busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}{main.label}</button>
      </div>

      {full ? (
        <MSheet title="Önizleme" full onClose={() => setFull(false)}>
          <div className="h-[calc(100dvh-140px)]">{stage}</div>
        </MSheet>
      ) : null}
      {sheet ? (
        <MSheet title={sheet === 'scene' && cur ? `Sahne ${selIdx + 1} / ${scenes.length}` : TITLE[sheet]} onClose={() => setSheet(null)}>
          {sheet === 'scene' && cur ? (
            <>
              <div className="grid grid-cols-3 gap-2 pt-3">
                <Button icon={ArrowUp} disabled={selIdx <= 0} onClick={() => S.nudge(cur.id, -1)}>Öne al</Button>
                <Button icon={ArrowDown} disabled={selIdx >= scenes.length - 1} onClick={() => S.nudge(cur.id, 1)}>Sona al</Button>
                <Button icon={Trash2} variant="danger" onClick={() => (S.deleteScene(cur.id), setSheet(null), toast('Sahne silindi; «Geri al» ile dönebilirsin'))}>Sil</Button>
              </div>
              <div className="-mx-4"><SceneProps S={S} /></div>
            </>
          ) : sheet === 'caption' && cur ? (
            <div className="space-y-4 pt-2">
              <p className="text-[14px] text-[rgb(var(--color-body))]">Altyazı, sahnenin okunan metnidir; videoda kelime kelime çizilir. Seçili sahne: {selIdx + 1}</p>
              <Field label="Okunan metin ve altyazı" hint={`${[...cur.text].length} / ${SCENE_TEXT_MAX} karakter`}><textarea rows={4} maxLength={SCENE_TEXT_MAX} value={cur.text} onChange={(e) => S.patchScene(cur.id, (x) => ({ ...x, text: e.target.value }))} className="st-input resize-y" /></Field>
              <Field label="Vurgulanan kelimeler" hint="Virgülle ayırın, en fazla dört."><input value={cur.highlights.join(', ')} onChange={(e) => S.patchScene(cur.id, (x) => ({ ...x, highlights: e.target.value.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 4) }))} className="st-input" /></Field>
              {hasHeadline(draft.style) ? <Field label="Hareketli başlık"><input value={cur.headline ?? ''} maxLength={HEADLINE_MAX} onChange={(e) => S.patchScene(cur.id, (x) => ({ ...x, headline: e.target.value || null }))} className="st-input" /></Field> : null}
              <Button className="w-full" onClick={() => setSheet('look')}>Görünüm, üst etiket ve süre</Button>
            </div>
          ) : sheet === 'cover' ? (
            <div className="space-y-4 pt-2">
              <p className="text-[14px] text-[rgb(var(--color-body))]">Kapak, videonun ilk sahnesinden alınır. Başka bir görüntü istiyorsan o sahneyi başa al.</p>
              <ul className="grid grid-cols-3 gap-2">
                {scenes.slice(0, 12).map((s, i) => (
                  <li key={s.id}><button type="button" aria-pressed={i === 0} onClick={() => i && (S.moveScene(s.id, scenes[0]!.id), S.setSel(s.id))} className={cn('block w-full rounded-xl border-2 p-1 text-[13px]', i === 0 ? 'border-[rgb(var(--color-brand))]' : 'border-transparent')}><Thumb src={S.thumbOf(s.visual)} icon={Type} className="aspect-[9/16] w-full rounded-lg" /><span className="mt-1 block">{i === 0 ? 'Kapak' : `Sahne ${i + 1}`}</span></button></li>
                ))}
              </ul>
            </div>
          ) : sheet === 'sound' ? tools('sound') : sheet === 'ai' ? tools('ai') : sheet === 'look' ? tools('look') : null}
        </MSheet>
      ) : null}
    </div>
  )
}
