'use client'

/**
 * KURGU — CapCut düzeninde tek video editörü (Video Merkezi).
 *   Üst: araç sekmeleri (Medya · Ses · Metin · Geçişler · Filtreler · Ayar · AI)
 *   Sol: sekmenin alt menüsü + içerik · Orta: Oynatıcı (Oran menüsü) · Sağ: Ayrıntılar / seçili öğe
 *   Alt: araç çubuğu (geri al, yinele, böl, kırp, sil…) + izler (Metin · Video · Ses)
 * Tarayıcı yaklaşık önizleme yapar; «Dışa aktar» sunucuda tek MP4 üretir (kapanış dahil).
 * Paylaşım yalnız kullanıcı bir hesap için «Paylaş»a basınca; habere uygulama yalnız «Habere uygula» ile.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode, type SyntheticEvent } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  AudioLines,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Crop as CropIcon,
  Download,
  FlipHorizontal,
  Film,
  ImageIcon,
  Loader2,
  Mic,
  Music,
  Newspaper,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCw,
  Scissors,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wand2,
  X,
  Smile,
  LayoutTemplate,
  UserRound,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useRouter } from 'next/navigation'
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage'
import { cn } from '@/lib/utils'
import { auth } from '@/lib/firebase/auth'
import { storage } from '@/lib/firebase/storage'
import { reelsCall, LONG_JOB_MAX_MS, runReelJob } from '@/components/admin/social/reelsApi'
import { elapsedText, needsSections } from '@/lib/edit/editSections'
import { ReelsVideoPicker } from '@/components/admin/social/ReelsVideoPicker'
import {
  ASPECTS,
  ASPECT_LABEL,
  CLOSING_MS,
  FILTERS,
  FILTER_LABEL,
  IMAGE_DEFAULT_MS,
  CUT_MS,
  MAX_AUDIO,
  MAX_CLIPS,
  maxTotalMs,
  tooLongText,
  MIN_CLIP_MS,
  MUSIC_LABEL,
  MUSIC_PRESETS,
  SFX,
  SFX_LABEL,
  SFX_MS,
  SFX_VOLUME,
  TEXT_STYLES,
  TEXT_STYLE_LABEL,
  TRANSITIONS,
  TRANSITION_LABEL,
  clipMs,
  defaultClip,
  newItemId,
  renderKeyFor,
  renderProblem,
  timeline,
  audioLenMs,
  voiceHoldMs,
  type Aspect,
  type Sfx,
  type AudioItem,
  type Crop,
  type EditAsset,
  type EditProject,
  type FilterPreset,
  type MusicPreset,
  type TextItem,
  type TextStyle,
  type VideoClip,
  EMPTY_RENDER,
} from '@/lib/edit/editProject'

import { EFFECT_KEYFRAMES, EffectOverlay, EffectPanel, effectCss } from './EffectPanel'
import { autoEffects } from '@/lib/edit/videoEffects'
import { PresetTextCanvas, TextPresetPanel, useTextPresetFonts } from './TextPresetPanel'
import { DraftNotice, DraftStatusText } from '@/components/admin/drafts/DraftStatus'
import { draftCall, useDraftSaver } from '@/components/admin/drafts/useDraftSaver'
import type { DraftSaver } from '@/lib/drafts/draftSaver'
import { revOf } from '@/lib/drafts/editRev'
import { StickerCanvas, StickerPanel } from './StickerPanel'
import { cloneIdOf, VOICE_FILTERS, VoiceGallery, type VoiceFilter } from './VoiceGallery'
import { StudioSide } from './StudioSide'
import { AvatarPanel } from './AvatarPanel'
import { TemplateGallerySection, reelsLinkFor } from './TemplateGallerySection'
import { sticker as stickerOf, type Sticker } from '@/lib/edit/stickers'
import { presetPrimary, textPreset, type TextPreset } from '@/lib/edit/textPresets'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { CanvasStage, type CanvasOptions } from '@/components/media-studio/views/kurgu/Canvas'
import { CropView, ExportView, ShareView, type CropPreset } from '@/components/media-studio/views/kurgu/Dialogs'
import { ExportChecks, useMercekStudio } from '@/components/media-studio/views/kurgu/MercekStudio'
import { useVisualMaker } from '@/components/media-studio/views/kurgu/VisualMaker'
import { withCredits } from '@/lib/edit/credits'
import { isDated } from '@/lib/mercek/findable'
import { clearSlot, emptySlots, fillEmpty, fillSlot, findSlot, holdTiming, nextEmpty, rollEdge, skipSlot, slotGroups, slotMs, splitSlot, swapSlots } from '@/lib/edit/slots'
import { fileMs, gainAt, retime, sourceMs, splitAudio, trimAudio } from '@/lib/edit/audioEdit'
import { applyPrompt, planScore } from '@/lib/edit/score'
import { ScorePanel } from '@/components/media-studio/views/kurgu/ScorePanel'
import { useScoreUrls } from '@/components/media-studio/views/kurgu/scoreAudio'
import { planNarration } from '@/lib/edit/narration'
import { transitionLook } from '@/lib/edit/transitionLook'
import { researchHref } from '@/components/admin/mercek/client'
import { KurguEditorV2 } from '@/components/media-studio/views/kurgu/KurguEditorV2'
import { AudioPanel, MediaPanel, NewsView } from '@/components/media-studio/views/kurgu/Panels'
import { CSS_FILTER, RATIO, fmt, textLook, withEffect, type ClonePending, type Draft, type NewsHit, type Sel, type ShareAccount, type ShareRow, type TL } from '@/components/media-studio/views/kurgu/shared'

export const KURGU_API = '/api/admin/video/projects'

type Tool = 'media' | 'audio' | 'text' | 'sticker' | 'effect' | 'transition' | 'filter' | 'adjust' | 'template' | 'avatar' | 'ai'

const TOOLS: Array<[Tool, string, typeof Film]> = [
  ['media', 'Medya', Film],
  ['audio', 'Ses', Music],
  ['text', 'Metin', Type],
  ['sticker', 'Çıkartma', Smile],
  ['effect', 'Efektler', Zap],
  ['transition', 'Geçişler', Sparkles],
  ['filter', 'Filtreler', Wand2],
  ['adjust', 'Ayar', SlidersHorizontal],
  ['template', 'Şablonlar', LayoutTemplate],
  ['avatar', 'YZ avatar', UserRound],
  ['ai', 'AI video', Sparkles],
]

const draftOf = (p: EditProject): Draft => ({ title: p.title, caption: p.caption, aspect: p.aspect, clips: p.clips, texts: p.texts, audio: p.audio, closing: p.closing })

/** Kaydedilmemiş alanlar (yalnız değişenler gönderilir). */
const draftDiff = (d: Draft, saved: Draft): Record<string, unknown> | null => {
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(d) as Array<keyof Draft>) if (d[k] !== saved[k] && JSON.stringify(d[k]) !== JSON.stringify(saved[k])) out[k] = d[k]
  return Object.keys(out).length ? out : null
}
/** Yeni proje: ilk içerik gelene kadar yalnız tarayıcıda durur (boş taslak kaydı oluşmaz). */
export type NewEditDraft = { aspect: Aspect; title: string }
const localProject = (id: string, n: NewEditDraft): EditProject => ({
  id,
  title: n.title,
  caption: '',
  aspect: n.aspect,
  assets: [],
  clips: [],
  texts: [],
  audio: [],
  closing: true,
  linkedNewsId: null,
  newsVideo: false,
  newsApplied: null,
  render: { ...EMPTY_RENDER },
  createdBy: '',
  createdAt: Date.now(),
  updatedAt: Date.now(),
})

// ── small UI bits (dark) ─────────────────────────────────────────────────────

/** Paneller: açık temada gri zemin üstünde beyaz kart, koyu temada kömür zemin üstünde bir ton açık kart; ince kenarlık iki temada da ayırır */
const panel = 'rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]'
const lbl = 'text-[11px] font-semibold text-[rgb(var(--color-muted))]'
const inputCls = 'w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 py-1.5 text-[13px] text-[rgb(var(--color-text))] outline-none focus:border-[rgb(var(--color-brand))]'
const chip = (on: boolean) => cn('rounded-md border px-2.5 py-1.5 text-[12px] font-semibold transition', on ? 'border-cyan-400 bg-cyan-400/10 text-cyan-700 dark:text-cyan-300' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-muted))] hover:border-zinc-400')

function Slider(props: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; show?: (v: number) => string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between">
        <span className={lbl}>{props.label}</span>
        <span className="text-[11px] tabular-nums text-[rgb(var(--color-muted))]">{props.show ? props.show(props.value) : props.value}</span>
      </span>
      <input type="range" min={props.min} max={props.max} step={props.step} value={props.value} onChange={(e) => props.onChange(Number(e.target.value))} className="w-full accent-[rgb(var(--color-brand))]" />
    </label>
  )
}
function Section(props: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-[rgb(var(--color-border))] px-3 py-3 last:border-0">
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-bold text-[rgb(var(--color-text))]">{props.title}</p>
        {props.right}
      </div>
      {props.children}
    </div>
  )
}
function ToolBtn(props: { title: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={props.title} aria-label={props.title} onClick={props.onClick} disabled={props.disabled} className="flex h-8 w-8 items-center justify-center rounded-md text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))] disabled:opacity-30">
      {props.children}
    </button>
  )
}

// ── editor ───────────────────────────────────────────────────────────────────

export function KurguEditor({ projectId, onExit, initialMedia, isNew, onCreated }: { projectId: string; onExit: () => void; initialMedia?: 'device' | 'library'; isNew?: NewEditDraft; onCreated?: () => void }) {
  const shell = useStudioShell().active
  const router = useRouter()
  const [p, setP] = useState<EditProject | null>(null)
  /** MERCEK: üzerinde çalışılan görüntü yeri ve dolu yerde «Değiştir» */
  const [slotKey, setSlotKey] = useState<string | null>(null)
  const [finding, setFinding] = useState(false)
  const slotRef = useRef<string | null>(null)
  const pRef = useRef<EditProject | null>(null)
  pRef.current = p
  const [d, setDraft] = useState<Draft | null>(null)
  const [past, setPast] = useState<Draft[]>([])
  const [future, setFuture] = useState<Draft[]>([])
  const [leaving, setLeaving] = useState(false)
  const [sel, setSel] = useState<Sel>(null)
  const [tool, setTool] = useState<Tool>('media')
  /** EKRAN YERLEŞİMİ: mobilde araç paneli alttan açılır; mobil/tablette denetçi (Özellikler) çekmecede */
  const [sheet, setSheet] = useState<null | 'tools' | 'inspect'>(null)
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [zoom, setZoom] = useState(60) // px per second
  const [cropFor, setCropFor] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const savedRef = useRef<Draft | null>(null)
  const dRef = useRef<Draft | null>(null)
  dRef.current = d

  const exitRef = useRef(onExit)
  exitRef.current = p?.mercek ? () => router.push(researchHref(p.mercek!.researchId)) : onExit
  const onCreatedRef = useRef(onCreated)
  onCreatedRef.current = onCreated
  const newRef = useRef(isNew)
  const saverRef = useRef<DraftSaver<EditProject> | null>(null)

  const load = useCallback((project: EditProject) => {
    const x = draftOf(project)
    dRef.current = x
    savedRef.current = x
    setP(project)
    setDraft(x)
    setPast([])
    setFuture([])
    const first = project.mercek ? nextEmpty(x.clips, project.assets, null) : null
    setSlotKey(first?.slot.key ?? null)
    setSel(first ? { kind: 'clip', id: x.clips[first.from]!.id } : null)
    if (first) setT(timeline(x.clips).starts[first.from]! + 1)
  }, [])
  /** Çakışmada diğer pencerenin sürümünü açar (buradaki kaydedilmemiş değişiklik bırakılır). */
  const loadOther = async (merged = false) => {
    const r = await reelsCall<{ project: EditProject }>('GET', `${KURGU_API}/${projectId}`)
    if (!r.ok) return void toast.error(r.error)
    if (merged && saver.hasUnsaved()) return
    load(r.data.project)
    saver.reset(revOf(r.data.project))
    setLeaving(false)
  }
  useEffect(() => {
    let off = false
    if (newRef.current) {
      if (!dRef.current) load(localProject(projectId, newRef.current))
      return
    }
    void reelsCall<{ project: EditProject }>('GET', `${KURGU_API}/${projectId}`).then((r) => {
      if (off) return
      if (!r.ok) {
        toast.error(r.error)
        exitRef.current()
        return
      }
      load(r.data.project)
      saverRef.current?.reset(revOf(r.data.project))
    })
    return () => {
      off = true
    }
  }, [projectId, load])

  /** Aynı alana art arda gelen değişiklikler (kaydırıcı, yazı, sürükleme) tek geri alma adımıdır. */
  const streak = useRef<{ key: string; at: number } | null>(null)
  /** MERCEK: hız ve geçiş değişse de görüntüler sesin üstünde kalır. */
  const settle = useCallback((cur: Draft, next: Draft): Draft => {
    const x = pRef.current
    const clips = x?.mercek ? holdTiming(cur.clips, next.clips, x.assets) : next.clips
    return clips === next.clips ? next : { ...next, clips }
  }, [])
  const graveRef = useRef(false)
  /** Projeye göre müzik: bölümler, altyazı ve seslendirmeden okunur; yazılı tarif üstüne uygulanır. */
  const scoreFor = useCallback((x: Draft, prompt: string, seed: number) => {
    const at = timeline(x.clips)
    const all = pRef.current?.assets ?? []
    return applyPrompt(planScore({
      texts: x.texts.filter((k) => !k.sticker), parts: x.clips.flatMap((c, i) => (c.slot ? [{ startMs: at.starts[i]!, part: c.slot.part }] : [])),
      spoken: `${x.title} ${x.caption} ${x.audio.map((k) => (k.kind === 'voice' ? k.text ?? '' : '')).join(' ')}`,
      totalMs: at.total + voiceHoldMs(at.total, x.audio, all, x.aspect), grave: graveRef.current, research: !!pRef.current?.mercek, seed,
    }), prompt)
  }, [])
  /** Bütün videoya yayılan beste, video değişince yeni akışa kendiliğinden uyar. */
  const reflow = useCallback((cur: Draft, next: Draft): Draft => {
    if (next.clips === cur.clips && next.texts === cur.texts) return next
    const i = next.audio.findIndex((a) => a.score && !a.startMs && a.endMs === null && !a.inMs)
    if (i < 0) return next
    const old = next.audio[i]!.score!
    const { marks } = scoreFor(next, old.prompt ?? '', old.seed)
    return JSON.stringify(marks) === JSON.stringify(old.marks) ? next : { ...next, audio: next.audio.map((a, k) => (k === i ? { ...a, score: { ...old, marks } } : a)) }
  }, [scoreFor])
  /** Change the draft (pushes undo history). */
  const change = useCallback((fn: (x: Draft) => Draft, timed = false) => {
    streak.current = null
    const cur = dRef.current
    if (!cur) return
    // `timed`: işlev klipleri kendisi yerine oturttu (ses hızı)
    const made = timed ? fn(cur) : settle(cur, fn(cur))
    const next = made === cur ? cur : reflow(cur, made)
    if (next === cur) return
    setPast((h) => [...h.slice(-79), cur])
    setFuture([])
    dRef.current = next
    setDraft(next)
  }, [settle, reflow])
  /** Live update during a drag gesture (history pushed once at the start via `pushHistory`). */
  const live = useCallback((next: Draft) => {
    dRef.current = next
    setDraft(next)
  }, [])
  const pushHistory = useCallback((prev: Draft) => {
    setPast((h) => [...h.slice(-79), prev])
    setFuture([])
  }, [])
  const edit = useCallback((key: string, fn: (x: Draft) => Draft) => {
    const last = streak.current
    if (key && last?.key === key && Date.now() - last.at < 700 && dRef.current) live(settle(dRef.current, fn(dRef.current)))
    else change(fn)
    streak.current = key ? { key, at: Date.now() } : null
  }, [change, live, settle])
  const undo = () => {
    streak.current = null
    if (!d || !past.length) return
    setFuture((f) => [d, ...f])
    dRef.current = past[past.length - 1]!
    setDraft(past[past.length - 1]!)
    setPast((h) => h.slice(0, -1))
  }
  const redo = () => {
    streak.current = null
    if (!d || !future.length) return
    setPast((h) => [...h, d])
    dRef.current = future[0]!
    setDraft(future[0]!)
    setFuture((f) => f.slice(1))
  }

  // otomatik kayıt (lib/drafts): hata olursa yeniden dener, başka pencerenin kaydını ezmez
  const { saver, state: save } = useDraftSaver<EditProject>(`${KURGU_API}/${projectId}`, {
    delayMs: 1200,
    peek: () => (dRef.current && savedRef.current ? draftDiff(dRef.current, savedRef.current) : null),
    saved: (sent, project) => {
      savedRef.current = { ...(savedRef.current ?? draftOf(project)), ...(sent as Partial<Draft>) }
      setP(project)
    },
    send: (body) => draftCall('PATCH', `${KURGU_API}/${projectId}`, body, (j) => j.project as EditProject | undefined),
    ...(isNew
      ? {
          create: async () => {
            const r = await draftCall('POST', KURGU_API, { id: projectId, ...isNew }, (j) => j.project as EditProject | undefined)
            if (r.ok) onCreatedRef.current?.()
            return r
          },
        }
      : {}),
  })
  saverRef.current = saver
  useEffect(() => {
    if (d) saver.touch()
  }, [d, saver])

  /** Server-side change (assets, voice) — saves the timeline first, then takes the new project. */
  const serverAction = async (path: string, body: Record<string, unknown>): Promise<EditProject | null> => {
    if (!(await saver.ensure())) {
      toast.error(saver.state.error ?? 'Kaydedilemedi')
      return null
    }
    const r = await reelsCall<{ project: EditProject; added?: EditAsset[] }>('POST', `${KURGU_API}/${projectId}/${path}`, { ...body, ...saver.stamp() })
    if (!r.ok) {
      toast.error(r.error)
      return null
    }
    setP(r.data.project)
    saver.seen(r.data.project.edit)
    // yerel çizelge kalır; sunucunun eklediği ses (seslendirme) alınır, işlem sürerken yapılan ses düzenlemesi korunur
    const server = r.data.project.audio
    const before = new Set((savedRef.current?.audio ?? []).map((a) => a.id))
    if (dRef.current) {
      const mine = new Set(dRef.current.audio.map((a) => a.id))
      const added = server.filter((a) => !before.has(a.id) && !mine.has(a.id))
      if (added.length) {
        savedRef.current = { ...(savedRef.current ?? draftOf(r.data.project)), audio: server }
        live({ ...dRef.current, audio: [...dRef.current.audio, ...added] })
      }
    }
    return r.data.project
  }

  const { uploads, upload } = useUploads(projectId, serverAction)
  /** yükleme ve çizim bittiğinde güncel ekleme işlevi */
  const addRef = useRef<(a: EditAsset, at?: number) => void>(() => undefined)
  const finishRef = useRef<(o: { motion: boolean; music: boolean }) => void>(() => undefined)
  const studio = useMercekStudio(p?.mercek, projectId, () => saver.flush(), (id) => router.replace(`/admin/video?e=${id}`))

  /** Hazırlanan görseli yerine koyar; kullanıcı bu arada orayı doldurduysa dokunmaz (görsel «Bu projede» listesinde kalır). */
  graveRef.current = !!studio?.data?.grave
  const maker = useVisualMaker(p?.mercek?.contentId, projectId, (key) => findSlot(dRef.current?.clips ?? [], key)?.slot, (key, project, assetId, replace) => {
    setP(project)
    saver.seen(project.edit)
    const a = project.assets.find((x) => x.id === assetId)
    const clips = dRef.current?.clips
    const at = clips ? findSlot(clips, key) : null
    // Yenisi hazırlanamazsa eldeki fotoğraf ya da sahne, ad ve yazı kartıyla değiştirilmez.
    const dated = !!at && !!a && /^(Fotoğraf|Temsilî):/.test(a.name) && isDated(project.assets.find((x) => x.id === clips![at.from]!.assetId))
    if (!a || !clips || !(replace || dated || emptySlots(clips, project.assets).some((g) => g.slot.key === key))) return
    const next = fillSlot(clips, key, a)
    if (next !== clips) change((x) => ({ ...x, clips: next }))
  })

  /** Çıkış: kaydedilemeyen iş varsa editör açık kalır ve sorulur. */
  const leave = async () => {
    if (await saver.flush()) exitRef.current()
    else setLeaving(true)
  }

  const assets = useMemo(() => new Map((p?.assets ?? []).map((a) => [a.id, a])), [p?.assets])
  const tl = useMemo(() => timeline(d?.clips ?? []), [d?.clips])
  const total = tl.total

  // keyboard: space play, delete, ctrl+z / ctrl+shift+z, s split
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!p || !d) return
      const el = e.target as HTMLElement | null
      if (shell) {
        if (el?.closest('[role=separator]') || document.querySelector('[role=dialog][aria-modal=true]:not([data-kurgu-v2])')) return
        // klavyeyle odaklanmış düğmede Boşluk düğmeyi çalıştırır
        if (e.code === 'Space' && el?.matches('button:focus-visible,a:focus-visible')) return
      }
      if (el && !(shell && el instanceof HTMLInputElement && el.type === 'range') && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (e.code === 'Space') {
        e.preventDefault()
        setPlaying((x) => !x)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault()
        removeSel()
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) split()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!p || !d)
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgb(var(--color-bg))] text-[rgb(var(--color-muted))]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Proje açılıyor…
      </div>
    )

  // ── edits ──
  const clipAt = (ms: number) => {
    for (let i = d.clips.length - 1; i >= 0; i--) if (ms >= tl.starts[i]! && ms < tl.ends[i]!) return i
    return -1
  }
  /** Uzun proje 3 dakikalık orana geçirilmez; kayıt sunucuda reddedilirdi */
  const setAspect = (aspect: Aspect) => {
    if (total > maxTotalMs(aspect)) return void toast.error(tooLongText(aspect))
    change((x) => (x.aspect === aspect ? x : { ...x, aspect }))
  }
  const updClip = (id: string, patchC: Partial<VideoClip>) => change((x) => ({ ...x, clips: x.clips.map((c) => (c.id === id ? { ...c, ...patchC } : c)) }))
  const updText = (id: string, patchT: Partial<TextItem>) => change((x) => ({ ...x, texts: x.texts.map((c) => (c.id === id ? { ...c, ...patchT } : c)) }))
  const updAudio = (id: string, patchA: Partial<AudioItem>) => change((x) => ({ ...x, audio: x.audio.map((c) => (c.id === id ? { ...c, ...patchA } : c)) }))
  // ── MERCEK: senaryonun görüntü yerleri ──
  const synced = !!p.mercek && d.clips.some((c) => c.slot)
  const selected = sel?.kind === 'clip' ? d.clips.find((c) => c.id === sel.id) : undefined
  const current = synced ? (selected?.slot?.key ?? slotKey) : null
  const emptyKeys = new Set(synced ? emptySlots(d.clips, p.assets).map((g) => g.slot.key) : [])
  const goSlot = (key: string, clips = d.clips) => {
    const g = findSlot(clips, key)
    if (!g) return
    setSlotKey(key)
    setFinding(false)
    setSel({ kind: 'clip', id: clips[g.from]!.id })
    setPlaying(false)
    setT(timeline(clips).starts[g.from]! + 1)
  }
  const nextSlot = (after = current) => {
    const g = nextEmpty(dRef.current!.clips, p.assets, after)
    if (g) goSlot(g.slot.key, dRef.current!.clips)
    return !!g
  }
  /** Görüntüyü yerine koyar ve sıradaki eksiğe geçer. `stay`: kullanıcı bu sırada başka yere geçti. */
  const place = (key: string, a: EditAsset, stay = false) => {
    const clips = dRef.current!.clips
    const was = emptySlots(clips, p.assets).some((g) => g.slot.key === key)
    const next = fillSlot(clips, key, a)
    if (next === clips) return
    if (next.length > MAX_CLIPS) return void toast.error(`${a.name} bu yer için çok kısa; daha uzun bir video seçin.`)
    change((x) => ({ ...x, clips: next }))
    if (stay) return
    if (!was || !nextSlot(key)) goSlot(key, next)
  }
  slotRef.current = current
  const placeFiles = (key: string, files: File[]) => {
    let at: string | null = key
    void upload(files, (a) => {
      if (!at) return
      const here = at
      place(here, a, slotRef.current !== here)
      at = nextEmpty(dRef.current!.clips, p.assets, here)?.slot.key ?? null
    })
  }
  /** Bilgisayardan çizelgeye bırakılan dosyalar: bırakılan sıraya, sırayla girer. */
  const dropFiles = (files: File[], at: number) => {
    let i = at
    void upload(files, (a) => addRef.current(a, Math.min(i++, dRef.current?.clips.length ?? 0)))
  }
  const draw = async (prompt: string, style: 'foto' | 'cizim') => {
    const before = new Set(p.assets.map((a) => a.id))
    const a = (await serverAction('draw', { prompt, style }))?.assets.find((x) => !before.has(x.id) && x.name.startsWith('Temsilî'))
    if (a && synced) {
      // dolu bir yerin üstüne yazılmaz: seçili boş yere ya da sıradaki eksiğe girer
      const empty = emptySlots(dRef.current!.clips, p.assets)
      const key = empty.find((g) => g.slot.key === slotRef.current)?.slot.key ?? empty[0]?.slot.key
      if (key) place(key, a)
    } else if (a) addRef.current(a)
    if (a) toast.success('Görsel çizildi ve projeye eklendi')
    return !!a
  }
  const placeLibrary = async (key: string, videoItemId: string) => {
    const next = await serverAction('assets', { action: 'add', kind: 'library', videoItemId })
    const a = next?.assets.find((x) => x.libraryId === videoItemId)
    if (a) place(key, a)
  }
  const placeNews = async (key: string, hit: NewsHit) => {
    const before = new Set(p.assets.map((a) => a.id))
    const next = await serverAction('assets', { action: 'add', kind: 'news', newsId: hit.newsId })
    if (!next) return
    const added = next.assets.filter((a) => !before.has(a.id) && a.kind !== 'audio')
    const video = findSlot(dRef.current!.clips, key)?.slot.kind === 'VIDEO' ? added.find((a) => a.kind === 'video') : undefined
    const a = video ?? next.assets.find((x) => x.url === hit.imageUrl) ?? added[0]
    if (!a) return void toast.error('Bu haberde kullanılabilir görüntü yok.')
    place(key, a)
    if (added.length > 1) toast.success(`Haberin ${added.length} görüntüsü projeye eklendi; diğerleri «Bu projede» listesinde.`)
  }
  const skip = (key: string) => {
    change((x) => ({ ...x, clips: skipSlot(x.clips, key, p.assets) }))
    if (!nextSlot(key)) goSlot(key, dRef.current!.clips)
  }

  const addClip = (a: EditAsset, at?: number) => {
    if (a.kind === 'audio') return
    if (synced && at === undefined) {
      const key = current ?? nextEmpty(d.clips, p.assets, null)?.slot.key
      if (key) return place(key, a)
    }
    const c = defaultClip(a)
    const limit = maxTotalMs(d.aspect)
    if (total + clipMs(c) > limit) {
      const room = limit - total
      if (room < MIN_CLIP_MS * 3) return void toast.error(tooLongText(d.aspect))
      c.outMs = a.kind === 'image' ? Math.min(IMAGE_DEFAULT_MS, room) : Math.min(c.outMs, room)
      toast(`${limit / 60_000} dakika sınırı için klip kısaltıldı`)
    }
    change((x) => ({ ...x, clips: at === undefined ? [...x.clips, c] : [...x.clips.slice(0, at), c, ...x.clips.slice(at)] }))
    setSel({ kind: 'clip', id: c.id })
  }
  addRef.current = addClip
  /** Hız: anlatımın üstündeki görüntü, yazı ve efektler istenirse sesle birlikte taşınır. */
  const setAudioSpeed = (id: string, speed: number, follow: boolean) => {
    const cur = dRef.current
    if (!cur) return
    const next = retime(cur, id, speed, p.assets, follow)
    const long = timeline(next.clips).total
    if (long > maxTotalMs(cur.aspect) && long > total) return void toast.error(tooLongText(cur.aspect))
    change((x) => ({ ...x, ...next }), true)
  }
  const narrate = (grave: boolean, sound: boolean) => {
    const cur = dRef.current
    if (!cur) return
    const r = planNarration(cur, p.assets, { grave, sound })
    change((x) => ({ ...x, ...r.d }))
    toast.success(`${r.transitions} geçiş${sound ? ` ve ${r.sounds} ses efekti` : ''} anlatıma göre yerleştirildi`)
  }
  const pickAudio = () => (sel?.kind === 'audio' ? d.audio.find((a) => a.id === sel.id) : undefined)
  const split = () => {
    const sound = pickAudio()
    if (sound) {
      if (d.audio.length >= MAX_AUDIO) return void toast.error(`En fazla ${MAX_AUDIO} ses eklenebilir`)
      const two = splitAudio(sound, t, fileMs(sound, p.assets))
      if (!two) return void toast(sound.kind === 'sfx' ? 'Ses efekti bölünmez' : 'Bölmek için oynatma çizgisini sesin içine getirin')
      change((x) => ({ ...x, audio: x.audio.flatMap((c) => (c.id === sound.id ? two : [c])) }))
      return setSel({ kind: 'audio', id: two[1].id })
    }
    const i = sel?.kind === 'clip' ? d.clips.findIndex((c) => c.id === sel.id) : clipAt(t)
    const c = d.clips[i]
    if (!c) return
    const local = t - tl.starts[i]!
    const cut = Math.round(c.inMs + local * c.speed)
    if (local < MIN_CLIP_MS || cut > c.outMs - MIN_CLIP_MS * c.speed) return void toast('Bölmek için oynatma çizgisini klibin ortasına getirin')
    // kesme payı (CUT_MS) ikinci yarıya eklenir ki sonraki görüntüler kaymasın
    const [a, b] = splitSlot(c, cut)
    if (synced && b.inMs >= CUT_MS) b.inMs -= Math.round(CUT_MS * c.speed)
    change((x) => ({ ...x, clips: [...x.clips.slice(0, i), a, b, ...x.clips.slice(i + 1)] }))
    setSel({ kind: 'clip', id: b.id })
  }
  const trimTo = (side: 'left' | 'right') => {
    const a = pickAudio()
    if (a) {
      if (!splitAudio(a, t, fileMs(a, p.assets))) return void toast('Oynatma çizgisini sesin içine getirin')
      return change((x) => ({ ...x, audio: x.audio.map((c) => (c.id === a.id ? trimAudio(c, side === 'left' ? 'l' : 'r', t, fileMs(c, p.assets)) : c)) }))
    }
    const i = sel?.kind === 'clip' ? d.clips.findIndex((c) => c.id === sel.id) : clipAt(t)
    const c = d.clips[i]
    if (!c) return
    const local = Math.min(Math.max(t - tl.starts[i]!, 0), clipMs(c))
    const at = Math.round(c.inMs + local * c.speed)
    if (synced) return change((x) => ({ ...x, clips: rollEdge(x.clips, i, side === 'left' ? 'l' : 'r', side === 'left' ? local : local - clipMs(c), p.assets) }))
    if (side === 'left' && c.outMs - at >= MIN_CLIP_MS) updClip(c.id, { inMs: at })
    else if (side === 'right' && at - c.inMs >= MIN_CLIP_MS) updClip(c.id, { outMs: at })
    else toast('Oynatma çizgisini klibin içine getirin')
  }
  const removeSel = () => {
    if (!sel) return
    // senaryonun yeri silinmez: dolu yer boşalır, boş yerde önceki görüntü sürer
    const key = selected?.slot?.key
    if (synced && key) return emptyKeys.has(key) ? skip(key) : change((x) => ({ ...x, clips: clearSlot(x.clips, key, p.assets) }))
    change((x) => ({ ...x, clips: x.clips.filter((c) => c.id !== sel.id), texts: x.texts.filter((c) => c.id !== sel.id), audio: x.audio.filter((c) => c.id !== sel.id) }))
    setSel(null)
  }
  const duplicate = () => {
    if (!sel) return
    if (sel.kind === 'clip') {
      if (synced) return void toast('Görüntüler sese göre dizili; çoğaltmak yerine «Böl» ile yeri ikiye ayırın.')
      const i = d.clips.findIndex((c) => c.id === sel.id)
      const c = d.clips[i]
      if (!c) return
      if (total + clipMs(c) > maxTotalMs(d.aspect)) return void toast.error(tooLongText(d.aspect))
      const n = { ...c, id: newItemId() }
      change((x) => ({ ...x, clips: [...x.clips.slice(0, i + 1), n, ...x.clips.slice(i + 1)] }))
      setSel({ kind: 'clip', id: n.id })
    } else if (sel.kind === 'text') {
      const c = d.texts.find((x) => x.id === sel.id)
      if (!c) return
      const n = { ...c, id: newItemId(), startMs: c.endMs, endMs: c.endMs + (c.endMs - c.startMs) }
      change((x) => ({ ...x, texts: [...x.texts, n] }))
      setSel({ kind: 'text', id: n.id })
    } else {
      const c = pickAudio()
      if (!c) return
      if (d.audio.length >= MAX_AUDIO) return void toast.error(`En fazla ${MAX_AUDIO} ses eklenebilir`)
      const len = audioLenMs(c, fileMs(c, p.assets)) ?? 0
      const { auto: _auto, ...own } = c
      const n = { ...own, id: newItemId(), startMs: c.startMs + len, endMs: c.endMs === null ? null : c.endMs + len }
      change((x) => ({ ...x, audio: [...x.audio, n] }))
      setSel({ kind: 'audio', id: n.id })
    }
  }
  const selClip = sel?.kind === 'clip' ? d.clips.find((c) => c.id === sel.id) ?? null : null
  const selText = sel?.kind === 'text' ? d.texts.find((c) => c.id === sel.id) ?? null : null
  const selAudio = sel?.kind === 'audio' ? d.audio.find((c) => c.id === sel.id) ?? null : null
  const targetClip = selClip ?? d.clips[clipAt(t)] ?? null

  const addText = (style: TextStyle, text = 'Metninizi yazın') => {
    const pos: Record<TextStyle, { y: number; size: number }> = { baslik: { y: 0.2, size: 92 }, altyazi: { y: 0.8, size: 60 }, altbant: { y: 0.86, size: 56 }, etiket: { y: 0.1, size: 44 }, sade: { y: 0.5, size: 64 } }
    const start = Math.min(t, Math.max(0, total - 1000))
    const item: TextItem = { id: newItemId(), text, startMs: Math.round(start), endMs: Math.round(start + 3000), style, x: 0.5, y: pos[style].y, size: pos[style].size, color: '#FFFFFF' }
    change((x) => ({ ...x, texts: [...x.texts, item] }))
    setSel({ kind: 'text', id: item.id })
  }
  /** YAZI ŞABLONU: seçili yazıya uygular ya da şablonun örnek metniyle yeni yazı ekler */
  const pickPreset = (p: TextPreset) => {
    if (selText) {
      updText(selText.id, { preset: p.id, color: presetPrimary(p.spec), size: p.size })
      return
    }
    const start = Math.min(t, Math.max(0, total - 1000))
    const item: TextItem = { id: newItemId(), text: p.sample, startMs: Math.round(start), endMs: Math.round(start + 3000), style: 'sade', x: 0.5, y: p.y, size: p.size, color: presetPrimary(p.spec), preset: p.id }
    change((x) => ({ ...x, texts: [...x.texts, item] }))
    setSel({ kind: 'text', id: item.id })
  }
  /** ÇIKARTMA: seçili çıkartmayı değiştirir ya da oynatma anına 3 sn'lik yeni çıkartma ekler */
  const pickSticker = (s: Sticker) => {
    if (selText?.sticker) {
      updText(selText.id, { sticker: s.id, text: s.label })
      return
    }
    const start = Math.min(t, Math.max(0, total - 1000))
    const item: TextItem = { id: newItemId(), text: s.label, startMs: Math.round(start), endMs: Math.round(start + 3000), style: 'sade', x: 0.5, y: s.category === 'haber' || s.category === 'sosyal' ? 0.14 : 0.4, size: s.w > 150 ? 70 : 120, color: '#FFFFFF', sticker: s.id }
    change((x) => ({ ...x, texts: [...x.texts, item] }))
    setSel({ kind: 'text', id: item.id })
  }
  const addMusic = (m: MusicPreset) => {
    const item: AudioItem = { id: newItemId(), kind: 'music', assetId: null, music: m, text: null, startMs: 0, endMs: null, volume: 0.25, fade: true }
    change((x) => ({ ...x, audio: [...x.audio.filter((a) => a.kind !== 'music'), item] }))
    setSel({ kind: 'audio', id: item.id })
    toast.success(`Müzik: ${MUSIC_LABEL[m]}`)
  }

  /** Projeye göre müzik; `fresh`: başka bir ezgi. Eski müziğin yerine geçer, ses düzeyi korunur. */
  const withScore = (cur: Draft, prompt: string, fresh: boolean): AudioItem[] => {
    const old = cur.audio.find((a) => a.score)
    const seed = fresh || !old ? Math.floor(Math.random() * 1_000_000) : old.score!.seed
    const item: AudioItem = { id: old?.id ?? newItemId(), kind: 'music', assetId: null, music: null, score: scoreFor(cur, prompt, seed), text: null, startMs: 0, endMs: null, volume: old?.volume ?? (graveRef.current ? 0.14 : 0.18), fade: true, fadeInMs: 1500, fadeOutMs: 3500 }
    return [...cur.audio.filter((a) => a.kind !== 'music'), item]
  }
  /** Tek tuşun son adımı. Görseller uzun sürer; bu yüzden projenin o anki hâliyle çalışır. */
  finishRef.current = ({ motion, music }) => {
    const cur = dRef.current
    if (!cur?.clips.length) return
    const r = motion ? planNarration(cur, p.assets, { grave: graveRef.current, sound: true }) : null
    const next = { ...cur, ...r?.d }
    const audio = music ? withScore(next, '', true) : next.audio
    change((x) => ({ ...x, clips: next.clips, audio, caption: withCredits(x.caption, next.clips, p.assets) }))
    toast.success([r ? `${r.transitions} geçiş ve ${r.sounds} ses efekti yerleşti` : '', music ? 'müzik bestelendi' : ''].filter(Boolean).join(', '), { duration: 7000 })
  }
  const composeMusic = (prompt: string, fresh: boolean) => {
    const cur = dRef.current
    if (!cur) return
    if (!cur.clips.length) return void toast.error('Önce çizelgeye görüntü ekleyin; müzik videonun akışına göre bestelenir')
    const audio = withScore(cur, prompt, fresh)
    change((x) => ({ ...x, audio }))
    toast.success('Müzik bestelendi; oynatınca duyulur')
  }

  /** Ses efekti oynatma anına eklenir; aynı türden istenen kadar olabilir */
  const addSfx = (s: Sfx) => {
    if (d.audio.length >= MAX_AUDIO) return void toast.error(`En fazla ${MAX_AUDIO} ses eklenebilir`)
    const item: AudioItem = { id: newItemId(), kind: 'sfx', assetId: null, music: null, sfx: s, text: null, startMs: Math.round(Math.min(t, Math.max(0, total - 300))), endMs: null, volume: SFX_VOLUME, fade: false }
    change((x) => ({ ...x, audio: [...x.audio, item] }))
    setSel({ kind: 'audio', id: item.id })
    toast.success(`${SFX_LABEL[s]} eklendi`)
  }

  const goTo = async (href: string) => {
    if (await saver.flush()) window.location.assign(href)
    else setLeaving(true)
  }
  const fresh = p.render.status === 'ready' && p.render.key === renderKeyFor({ ...p, ...d }) && !!p.render.outputUrl

  const notice = {
    onRetry: () => void saver.flush(),
    onKeepMine: () => void saver.keepMine().then((ok) => (ok ? loadOther(true) : undefined)),
    onLoadOther: () => void loadOther(),
    onLeave: () => (saver.close(true), exitRef.current()),
  }
  const dialogs = (
    <>
      {cropFor ? (
        <CropDialog
          clip={d.clips.find((c) => c.id === cropFor) ?? null}
          asset={(() => {
            const c = d.clips.find((x) => x.id === cropFor)
            return c ? assets.get(c.assetId) ?? null : null
          })()}
          onClose={() => setCropFor(null)}
          onApply={(crop, rotate) => {
            updClip(cropFor, { crop, rotate })
            setCropFor(null)
          }}
        />
      ) : null}
      {exportOpen ? <ExportDialog p={p} d={d} fresh={fresh} flush={() => saver.ensure()} setP={setP} onClose={() => setExportOpen(false)} gate={studio ? <ExportChecks m={studio} empty={emptyKeys.size} silent={!d.audio.some((a) => a.kind === 'voice')} onNext={() => (setExportOpen(false), nextSlot())} onFillAll={() => change((x) => ({ ...x, clips: fillEmpty(x.clips, p.assets) }))} /> : null} locked={!!studio && (!studio.approved || studio.outdated)} hideProblem={emptyKeys.size > 0} /> : null}
    </>
  )

  if (shell)
    return (
      <KurguEditorV2
        p={p}
        d={d}
        assets={assets}
        tl={tl}
        total={total}
        hold={voiceHoldMs(total, d.audio, p.assets, d.aspect)}
        t={t}
        setT={setT}
        playing={playing}
        setPlaying={setPlaying}
        sel={sel}
        setSel={setSel}
        targetClip={targetClip}
        save={save}
        leaving={leaving}
        onLeave={() => void leave()}
        notice={notice}
        undo={undo}
        redo={redo}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        change={change}
        setAspect={setAspect}
        edit={edit}
        live={live}
        pushHistory={pushHistory}
        split={split}
        trimTo={trimTo}
        removeSel={removeSel}
        duplicate={duplicate}
        addClip={addClip}
        dropFiles={dropFiles}
        uploads={uploads}
        draw={draw}
        startMercek={(id) => void saver.flush().then(() => router.replace(`/admin/video?e=${id}`))}
        addText={addText}
        pickPreset={pickPreset}
        pickSticker={pickSticker}
        addMusic={addMusic}
        audioSpeed={setAudioSpeed}
        narrate={narrate}
        crop={setCropFor}
        openExport={() => setExportOpen(true)}
        goTo={(href) => void goTo(href)}
        templateLink={(id) => reelsLinkFor(id, p.linkedNewsId)}
        player={(v2) => <Player v2={v2} d={d} assets={assets} tl={tl} t={t} setT={setT} playing={playing} setPlaying={setPlaying} sel={sel} onSelectText={(id) => setSel({ kind: 'text', id })} onMoveText={(id, x, y) => edit(`${id}:yer`, (dr) => ({ ...dr, texts: dr.texts.map((c) => (c.id === id ? { ...c, x, y } : c)) }))} />}
        mediaPanel={<MediaTool p={p} onAdd={addClip} serverAction={serverAction} initial={initialMedia} />}
        audioPanel={<AudioTool score={<ScorePanel key={p.id} score={d.audio.find((a) => a.score)?.score ?? null} grave={graveRef.current} onMake={composeMusic} onRemove={() => change((x) => ({ ...x, audio: x.audio.filter((a) => !a.score) }))} />} projectId={p.id} ensure={() => saver.ensure()} d={d} onMusic={addMusic} onSfx={addSfx} t={t} serverAction={serverAction} onPick={(id) => setSel({ kind: 'audio', id })} noVoice={!!studio} />}
        mercek={
          studio
            ? {
                studio,
                maker,
                finish: (o) => finishRef.current(o),
                current,
                currentEmpty: !!current && emptyKeys.has(current),
                empty: emptyKeys.size,
                uploads,
                finding,
                setFinding,
                slot: (() => {
                  const g = current ? findSlot(d.clips, current) : null
                  return g ? { ...g.slot, ms: slotMs(d.clips, g) } : null
                })(),
                total: slotGroups(d.clips).length,
                go: goSlot,
                next: () => void nextSlot(),
                skip,
                place,
                placeFiles,
                placeLibrary,
                placeNews,
                swap: (a, b) => change((x) => ({ ...x, clips: swapSlots(x.clips, a, b, p.assets) })),
                researchHref: researchHref(p.mercek!.researchId, p.mercek!.contentId),
              }
            : null
        }
        avatarPanel={<AvatarPanel />}
        dialogs={dialogs}
      />
    )

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))] dark:bg-[rgb(var(--color-bg))]" role="dialog" aria-label="Video düzenleyici">
      {/* header */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3">
        <button type="button" aria-label="Video Merkezi'ne dön" onClick={() => void leave()} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-semibold text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]">
          <ArrowLeft className="h-4 w-4" /> <span className="max-sm:hidden">Video Merkezi</span>
        </button>
        <span className="h-5 w-px bg-[rgb(var(--color-surface))]" />
        <input value={d.title} onChange={(e) => change((x) => ({ ...x, title: e.target.value.slice(0, 140) }))} aria-label="Proje adı" className="w-72 min-w-0 max-w-[40vw] flex-1 rounded-md sm:flex-none bg-transparent px-2 py-1 text-[14px] font-bold text-[rgb(var(--color-text))] outline-none hover:bg-[rgb(var(--color-surface))] focus:bg-[rgb(var(--color-card))]" />
        <DraftStatusText state={save} className="text-[11px]" />
        {p.newsVideo ? <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">Haberin videosu</span> : null}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => setSheet((x) => (x === 'inspect' ? null : 'inspect'))} aria-label="Özellikler" aria-pressed={sheet === 'inspect'} className={cn('flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] font-semibold lg:hidden', sheet === 'inspect' ? 'border-cyan-400 text-cyan-700 dark:text-cyan-300' : 'border-[rgb(var(--color-border))]')}>
            <SlidersHorizontal className="h-4 w-4" /> <span className="max-sm:hidden">Özellikler</span>
          </button>
          <button type="button" aria-label="Dışa aktar" onClick={() => setExportOpen(true)} className="flex items-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-1.5 text-[13px] font-bold text-black hover:bg-cyan-400">
            <Download className="h-4 w-4" /> <span className="max-sm:hidden">Dışa aktar</span>
          </button>
        </div>
      </header>
      <DraftNotice
        state={save}
        leaving={leaving}
        {...notice}
      />

      {/* top area */}
      {/* ÜST ARAÇ SEKMELERİ (CapCut gibi): tablet ve üstünde tek satır, tam genişlik, eşit aralık, taşma yok.
          Her aracın kategorileri altta soldaki yan menüde (StudioSide). Mobilde alttaki araç çubuğu. */}
      <nav className="hidden shrink-0 items-stretch gap-0.5 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-1.5 py-1 md:flex" aria-label="Araçlar">
        {TOOLS.map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setTool(id)} aria-pressed={tool === id} className={cn('relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-md px-0.5 py-1 text-[11px] font-semibold leading-tight lg:max-w-[96px]', tool === id ? 'bg-cyan-400/15 text-cyan-700 dark:text-cyan-300' : 'text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))]')}>
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span className="max-w-full truncate">{label}</span>
            {tool === id ? <span className="absolute inset-x-3 -bottom-1 h-[2px] rounded-full bg-cyan-500 dark:bg-cyan-400" aria-hidden="true" /> : null}
          </button>
        ))}
      </nav>

      {/* Ekran boyları: mobil (<768) oynatıcı + zaman çizelgesi + alt araç çubuğu, araç paneli alttan açılır ·
          tablet (768–1023) araç paneli + oynatıcı, özellikler çekmecede · bilgisayar (≥1024) üç sütun · büyük ekran (≥1536) geniş paneller */}
      <div className="flex min-h-0 flex-1 gap-1 p-1">
        {/* left: tools */}
        {sheet === 'tools' ? <button type="button" aria-label="Paneli kapat" onClick={() => setSheet(null)} className="fixed inset-0 z-[74] bg-black/50 md:hidden" /> : null}
        <section className={cn(panel, 'flex shrink-0 flex-col overflow-hidden md:w-[360px] lg:w-[400px] xl:w-[440px] 2xl:w-[520px]', sheet === 'tools' ? 'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-[75] max-md:h-[68dvh] max-md:rounded-b-none max-md:rounded-t-2xl max-md:shadow-2xl' : 'max-md:hidden')}>
          <div className="flex shrink-0 items-center justify-between border-b border-[rgb(var(--color-border))] px-3 py-2 md:hidden">
            <span className="text-[13px] font-bold">{TOOLS.find(([id]) => id === tool)?.[1]}</span>
            <button type="button" onClick={() => setSheet(null)} className="rounded-md px-2 py-1 text-[12px] font-semibold text-[rgb(var(--color-muted))]">Kapat</button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {tool === 'media' ? <MediaTool p={p} onAdd={addClip} serverAction={serverAction} initial={initialMedia} /> : null}
            {tool === 'audio' ? <AudioTool projectId={p.id} ensure={() => saver.ensure()} d={d} onMusic={addMusic} onSfx={addSfx} t={t} serverAction={serverAction} onPick={(id) => setSel({ kind: 'audio', id })} /> : null}
            {tool === 'text' ? <TextTool onAdd={addText} onPreset={pickPreset} selPreset={selText ? selText.preset ?? null : undefined} /> : null}
            {tool === 'sticker' ? <StickerPanel side onPick={pickSticker} activeId={selText?.sticker ?? null} note={selText?.sticker ? 'Seçili çıkartma değiştirilir.' : 'Tıklayınca oynatma anına eklenir; önizlemede sürükleyip taşıyın.'} /> : null}
            {tool === 'effect' ? (
              <EffectPanel
                side
                current={targetClip?.effect ?? null}
                hasTarget={!!targetClip}
                clipCount={d.clips.length}
                onApply={(id, all) => change((x) => ({ ...x, clips: x.clips.map((c) => (all || c.id === targetClip?.id ? withEffect(c, id) : c)) }))}
                onAuto={() => {
                  const ids = autoEffects(d.clips.map((c) => ({ transition: c.transition, kind: assets.get(c.assetId)?.kind === 'image' ? 'image' : 'video' })))
                  change((x) => ({ ...x, clips: x.clips.map((c, i) => withEffect(c, ids[i] ?? null)) }))
                  toast.success(`Otomatik efekt: ${ids.filter(Boolean).length} klibe efekt kondu`)
                }}
              />
            ) : null}
            {tool === 'transition' ? <TransitionTool clips={d.clips} target={targetClip} onApply={(tr, all) => change((x) => ({ ...x, clips: x.clips.map((c, i) => (i > 0 && (all || c.id === targetClip?.id) ? { ...c, transition: tr } : c)) }))} /> : null}
            {tool === 'filter' ? <FilterTool target={targetClip} asset={targetClip ? assets.get(targetClip.assetId) ?? null : null} onApply={(f, all) => change((x) => ({ ...x, clips: x.clips.map((c) => (all || c.id === targetClip?.id ? { ...c, filter: f } : c)) }))} /> : null}
            {tool === 'adjust' ? targetClip ? <AdjustPanel c={targetClip} upd={(v) => updClip(targetClip.id, v)} /> : <p className="p-4 text-[12px] text-[rgb(var(--color-muted))]">Ayar için zaman çizelgesinde bir klip seçin.</p> : null}
            {tool === 'template' ? <TemplateGallerySection compact /> : null}
            {tool === 'avatar' ? <AvatarPanel /> : null}
            {tool === 'ai' ? <AiTool /> : null}
          </div>
        </section>

        {/* center: player */}
        <section className={cn(panel, 'flex min-w-0 flex-1 flex-col overflow-hidden')}>
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-[rgb(var(--color-border))] px-3">
            <span className="text-[12px] font-bold text-[rgb(var(--color-muted))]">Oynatıcı</span>
            <AspectMenu value={d.aspect} onChange={setAspect} />
          </div>
          <Player d={d} assets={assets} tl={tl} t={t} setT={setT} playing={playing} setPlaying={setPlaying} sel={sel} onSelectText={(id) => setSel({ kind: 'text', id })} onMoveText={(id, x, y) => updText(id, { x, y })} />
          <div className="flex h-10 shrink-0 items-center gap-3 border-t border-[rgb(var(--color-border))] px-3">
            <span className="w-32 text-[12px] tabular-nums text-cyan-700 dark:text-cyan-300">
              {fmt(t)} <span className="text-[rgb(var(--color-muted))]">/ {fmt(total)}</span>
            </span>
            <button type="button" onClick={() => setPlaying((x) => !x)} disabled={!d.clips.length} aria-label={playing ? 'Duraklat' : 'Oynat'} className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))] shadow-sm disabled:opacity-30">
              {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
            </button>
            <span className="w-32 text-right text-[11px] text-[rgb(var(--color-muted))]">{d.closing ? `+ kapanış ${(CLOSING_MS / 1000).toFixed(1)} sn` : 'kapanış yok'}</span>
          </div>
        </section>

        {/* right: inspector — bilgisayarda sütun, daha dar ekranda «Özellikler» çekmecesi */}
        {sheet === 'inspect' ? <button type="button" aria-label="Özellikleri kapat" onClick={() => setSheet(null)} className="fixed inset-0 z-[74] bg-black/50 lg:hidden" /> : null}
        <section className={cn(panel, 'flex shrink-0 flex-col overflow-hidden lg:w-[300px] xl:w-[320px] 2xl:w-[380px]', sheet === 'inspect' ? 'max-lg:fixed max-lg:z-[75] max-lg:shadow-2xl max-md:inset-x-0 max-md:bottom-0 max-md:h-[68dvh] max-md:rounded-b-none max-md:rounded-t-2xl md:max-lg:bottom-0 md:max-lg:right-0 md:max-lg:top-12 md:max-lg:w-[360px] md:max-lg:rounded-none' : 'max-lg:hidden')}>
          {selClip ? (
            <ClipInspector c={selClip} asset={assets.get(selClip.assetId) ?? null} upd={(v) => updClip(selClip.id, v)} onCrop={() => setCropFor(selClip.id)} isFirst={d.clips[0]?.id === selClip.id} />
          ) : selText ? (
            <TextInspector x={selText} upd={(v) => updText(selText.id, v)} total={total} />
          ) : selAudio ? (
            <AudioInspector a={selAudio} upd={(v) => updAudio(selAudio.id, v)} total={total} />
          ) : (
            <ProjectInspector p={p} d={d} total={total} change={change} />
          )}
        </section>
      </div>

      {/* toolbar + timeline */}
      <section className="flex h-[200px] shrink-0 flex-col border-t md:h-[220px] lg:h-[250px] 2xl:h-[300px] border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        <div className="flex h-10 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[rgb(var(--color-border))] px-2">
          <ToolBtn title="Geri al (Ctrl+Z)" onClick={undo} disabled={!past.length}>
            <Undo2 className="h-4 w-4" />
          </ToolBtn>
          <ToolBtn title="Yinele (Ctrl+Shift+Z)" onClick={redo} disabled={!future.length}>
            <Redo2 className="h-4 w-4" />
          </ToolBtn>
          <span className="mx-1 h-5 w-px bg-[rgb(var(--color-surface))]" />
          <ToolBtn title="Böl (S)" onClick={split} disabled={!d.clips.length}>
            <Scissors className="h-4 w-4" />
          </ToolBtn>
          <ToolBtn title="Soldan kırp (oynatma çizgisine kadar)" onClick={() => trimTo('left')} disabled={!d.clips.length}>
            <span className="text-[13px] font-black">[</span>
          </ToolBtn>
          <ToolBtn title="Sağdan kırp (oynatma çizgisinden sonrası)" onClick={() => trimTo('right')} disabled={!d.clips.length}>
            <span className="text-[13px] font-black">]</span>
          </ToolBtn>
          <ToolBtn title="Sil (Delete)" onClick={removeSel} disabled={!sel}>
            <Trash2 className="h-4 w-4" />
          </ToolBtn>
          <ToolBtn title="Çoğalt" onClick={duplicate} disabled={!sel || sel.kind === 'audio'}>
            <Copy className="h-4 w-4" />
          </ToolBtn>
          <span className="mx-1 h-5 w-px bg-[rgb(var(--color-surface))]" />
          <ToolBtn title="Kırp (çerçeve)" onClick={() => targetClip && setCropFor(targetClip.id)} disabled={!targetClip}>
            <CropIcon className="h-4 w-4" />
          </ToolBtn>
          <ToolBtn title="90° döndür" onClick={() => targetClip && updClip(targetClip.id, { rotate: ((targetClip.rotate + 90 + 180) % 360) - 180 })} disabled={!targetClip}>
            <RotateCw className="h-4 w-4" />
          </ToolBtn>
          <ToolBtn title="Ayna" onClick={() => targetClip && updClip(targetClip.id, { flipH: !targetClip.flipH })} disabled={!targetClip}>
            <FlipHorizontal className="h-4 w-4" />
          </ToolBtn>
          <div className="ml-auto flex items-center gap-1">
            <span className="mr-2 whitespace-nowrap text-[11px] max-lg:hidden text-[rgb(var(--color-muted))]">Sürükle: sırala · kenardan çek: kısalt</span>
            <ToolBtn title="Uzaklaştır" onClick={() => setZoom((z) => Math.max(10, Math.round(z / 1.5)))}>
              <ZoomOut className="h-4 w-4" />
            </ToolBtn>
            <ToolBtn title="Yakınlaştır" onClick={() => setZoom((z) => Math.min(400, Math.round(z * 1.5)))}>
              <ZoomIn className="h-4 w-4" />
            </ToolBtn>
          </div>
        </div>
        <Timeline d={d} assets={assets} tl={tl} t={t} setT={(v) => (setPlaying(false), setT(v))} zoom={zoom} sel={sel} setSel={setSel} change={change} live={live} pushHistory={pushHistory} />
      </section>

      {/* MOBİL: CapCut telefon düzeni gibi alt araç çubuğu — dokununca araç paneli alttan açılır */}
      <nav className="flex shrink-0 gap-0.5 overflow-x-auto border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-1 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden" aria-label="Araçlar (mobil)">
        {TOOLS.map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => (setTool(id), setSheet('tools'))} aria-pressed={sheet === 'tools' && tool === id} className={cn('flex min-w-[58px] shrink-0 flex-col items-center gap-0.5 rounded-md px-1 py-1 text-[10.5px] font-semibold', sheet === 'tools' && tool === id ? 'bg-cyan-400/15 text-cyan-700 dark:text-cyan-300' : 'text-[rgb(var(--color-muted))]')}>
            <Icon className="h-5 w-5" />
            {label}
          </button>
        ))}
      </nav>

      {dialogs}
    </div>
  )
}

// ── player ───────────────────────────────────────────────────────────────────

function Player(props: { v2?: CanvasOptions; d: Draft; assets: Map<string, EditAsset>; tl: TL; t: number; setT: (n: number) => void; playing: boolean; setPlaying: (b: boolean) => void; sel: Sel; onSelectText: (id: string) => void; onMoveText: (id: string, x: number, y: number) => void }) {
  const { d, assets, tl, t } = props
  // seslendirme kliplerden uzunsa önizleme de son karede ses bitene kadar sürer (dışa aktarmayla aynı)
  const playEnd = tl.total + voiceHoldMs(tl.total, d.audio, [...assets.values()], d.aspect)
  const holding = !!d.clips.length && t >= tl.total
  const boxRef = useRef<HTMLDivElement>(null)
  const vidRef = useRef<HTMLVideoElement>(null)
  const voiceRefs = useRef(new Map<string, HTMLAudioElement>())
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const idx = (() => {
    for (let i = d.clips.length - 1; i >= 0; i--) if (t >= tl.starts[i]! && t < tl.ends[i]!) return i
    return d.clips.length && t >= tl.total ? d.clips.length - 1 : d.clips.length ? 0 : -1
  })()
  const clip = idx >= 0 ? d.clips[idx]! : null
  const asset = clip ? assets.get(clip.assetId) ?? null : null
  const firstVideo = d.clips.map((c) => assets.get(c.assetId)).find((a) => a?.kind === 'video') ?? null

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const ratio = d.aspect === 'original' ? (natural && firstVideo ? natural.w / natural.h : 9 / 16) : RATIO[d.aspect]
  const pad = props.v2 ? 32 : 24
  const previewVol = props.v2?.volume ?? 1
  const solo = props.v2?.solo ?? null
  const fw = Math.max(40, Math.min(box.w - pad, (box.h - pad) * ratio))
  const fh = fw / ratio

  // seek / play the active video
  const local = clip ? Math.max(0, t - tl.starts[idx]!) : 0
  const srcSec = clip ? (clip.inMs + local * clip.speed) / 1000 : 0
  useEffect(() => {
    const v = vidRef.current
    if (!v || !clip || asset?.kind !== 'video') return
    v.playbackRate = clip.speed
    v.volume = Math.min(1, clip.mute ? 0 : clip.volume) * previewVol
    v.muted = clip.mute || clip.volume === 0 || !!solo
    if (!props.playing || holding) {
      if (!holding && Math.abs(v.currentTime - srcSec) > 0.05) v.currentTime = srcSec
      v.pause()
    } else {
      if (Math.abs(v.currentTime - srcSec) > 0.35) v.currentTime = srcSec
      void v.play().catch(() => undefined)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip?.id, asset?.url, props.playing, props.playing ? 0 : srcSec, clip?.speed, clip?.volume, clip?.mute, holding, previewVol, solo])

  // clock
  const tRef = useRef(t)
  tRef.current = t
  useEffect(() => {
    if (!props.playing) return
    if (tRef.current >= playEnd - 30) props.setT(0)
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = now - last
      last = now
      const cur = tRef.current
      let next = cur + dt
      const v = vidRef.current
      const i = (() => {
        for (let k = d.clips.length - 1; k >= 0; k--) if (cur >= tl.starts[k]! && cur < tl.ends[k]!) return k
        return -1
      })()
      const c = i >= 0 ? d.clips[i]! : null
      if (c && v && assets.get(c.assetId)?.kind === 'video' && !v.paused && v.readyState >= 2) {
        const fromVideo = tl.starts[i]! + ((v.currentTime * 1000 - c.inMs) / c.speed)
        if (Math.abs(fromVideo - next) < 400) next = Math.max(cur, fromVideo)
      }
      if (next >= playEnd) {
        props.setT(playEnd)
        props.setPlaying(false)
        return
      }
      props.setT(next)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.playing, tl.total, playEnd, d.clips])

  const scores = useScoreUrls(d.audio, playEnd)
  // seslendirme, müzik ve efekt önizlemesi; dosya, çalmasına üç saniye kala yüklenir
  useEffect(() => {
    const all = [...assets.values()]
    // önizlemede kısma yaklaşıktır; dışa aktarmada ses düzeyine göre yumuşak yapılır
    const speaking = d.audio.some((a) => a.kind === 'voice' && a.volume > 0 && t >= a.startMs && t < a.startMs + (audioLenMs(a, fileMs(a, all)) ?? 0))
    d.audio.forEach((a) => {
      const url = a.score ? scores.get(a.id) : a.assetId ? assets.get(a.assetId)?.url : a.sfx ? `/api/reels/sfx/${a.sfx}` : a.music ? `/api/reels/music/${a.music}` : null
      if (!url) return
      const loop = !!a.music && !a.assetId
      const file = fileMs(a, all)
      const len = audioLenMs(a, file)
      const end = Math.min(playEnd, len === null ? playEnd : a.startMs + len)
      let el = voiceRefs.current.get(a.id)
      if (el && el.dataset.url !== url) {
        el.pause()
        el = undefined
      }
      if (!el) {
        if (t < a.startMs - 3000 || t >= end) return
        el = new Audio(url)
        el.dataset.url = url
        el.preload = 'auto'
        el.loop = loop
        voiceRefs.current.set(a.id, el)
      }
      const inside = t >= a.startMs && t < end
      if (props.playing && inside) {
        el.volume = solo && a.kind !== solo ? 0 : gainAt(a, t, end - a.startMs) * previewVol * (a.duck && speaking ? 0.35 : 1)
        if (el.playbackRate !== (a.speed ?? 1)) el.playbackRate = a.speed ?? 1
        const src = sourceMs(a, t) / 1000
        const want = loop && el.duration > 0 ? src % el.duration : src
        if (Number.isFinite(el.duration) && want >= el.duration - 0.03) return
        if (el.paused) {
          el.currentTime = want
          void el.play().catch(() => undefined)
        } else if (Math.abs(el.currentTime - want) > 0.4 && !(loop && Math.abs(el.currentTime - want) > el.duration - 1)) el.currentTime = want
      } else if (!el.paused) el.pause()
    })
    voiceRefs.current.forEach((el, id) => {
      if (!d.audio.some((a) => a.id === id)) {
        el.pause()
        voiceRefs.current.delete(id)
      }
    })
  }, [t, props.playing, d.audio, assets, previewVol, playEnd, scores])
  useEffect(() => {
    const m = voiceRefs.current
    return () => m.forEach((el) => el.pause())
  }, [])

  // clip look (approximate)
  const anim = (() => {
    if (!clip) return { opacity: 1, scale: 1 }
    const len = clipMs(clip)
    const a = Math.min(500, len / 3)
    let opacity = 1
    let scale = 1
    if (clip.animIn === 'fade' && local < a) opacity = local / a
    if (clip.animOut === 'fade' && len - local < a) opacity = Math.min(opacity, (len - local) / a)
    if (clip.animIn === 'zoom') scale *= 1 + 0.12 * (1 - Math.min(1, local / len))
    if (clip.animOut === 'zoom') scale *= 1 + 0.12 * Math.min(1, local / len)
    return { opacity, scale }
  })()
  const cssFilter = clip ? [CSS_FILTER[clip.filter], `brightness(${1 + clip.brightness})`, `contrast(${clip.contrast})`, `saturate(${clip.saturation})`].filter(Boolean).join(' ') : ''
  const crop = clip?.crop
  const objectViewBox = crop ? `inset(${(crop.y * 100).toFixed(2)}% ${((1 - crop.x - crop.w) * 100).toFixed(2)}% ${((1 - crop.y - crop.h) * 100).toFixed(2)}% ${(crop.x * 100).toFixed(2)}%)` : undefined
  const fitCls = clip?.fit === 'cover' ? 'object-cover' : 'object-contain'
  const transform = clip ? `translate(${clip.posX * 50}%, ${clip.posY * 50}%) scale(${clip.scale * anim.scale}) rotate(${clip.rotate}deg) scaleX(${clip.flipH ? -1 : 1})` : undefined
  const mediaStyle = { transform, filter: cssFilter, opacity: anim.opacity, objectViewBox } as CSSProperties
  // geçiş: örtüşme boyunca önceki klibin son karesi üstte kalır
  const lap = idx > 0 ? tl.overlaps[idx]! : 0
  const look = clip && lap && local < lap ? transitionLook(clip.transition, local / lap) : null
  const before = look ? d.clips[idx - 1]! : null
  const beforeAsset = before ? assets.get(before.assetId) ?? null : null
  const beforeUrl = beforeAsset?.source === 'slot' ? null : beforeAsset?.kind === 'image' ? beforeAsset.url : beforeAsset?.posterUrl ?? null
  const passing = look && before && beforeUrl ? { look, url: beforeUrl, fit: before.fit, style: {
    transform: `translate(${before.posX * 50}%, ${before.posY * 50}%) scale(${before.scale}) rotate(${before.rotate}deg) scaleX(${before.flipH ? -1 : 1})`,
    filter: [CSS_FILTER[before.filter], `brightness(${1 + before.brightness})`, `contrast(${before.contrast})`, `saturate(${before.saturation})`].filter(Boolean).join(' '),
  } } : null
  const visibleTexts = d.texts.filter((x) => t >= x.startMs && t < x.endMs)
  const short = Math.min(fw, fh)
  const fontsReady = useTextPresetFonts()

  const dragText = (e: RPointerEvent, id: string) => {
    e.stopPropagation()
    props.onSelectText(id)
    const frame = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect()
    const move = (ev: PointerEvent) => props.onMoveText(id, Math.round(Math.min(1, Math.max(0, (ev.clientX - frame.left) / frame.width)) * 1000) / 1000, Math.round(Math.min(1, Math.max(0, (ev.clientY - frame.top) / frame.height)) * 1000) / 1000)
    const up = () => (window.removeEventListener('pointermove', move), window.removeEventListener('pointerup', up))
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const onMeta = (e: SyntheticEvent<HTMLVideoElement>) => {
    if (asset?.id === firstVideo?.id) setNatural({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })
    e.currentTarget.currentTime = srcSec
  }
  if (props.v2) return <CanvasStage passing={passing} o={props.v2} boxRef={boxRef} vidRef={vidRef} w={fw} h={fh} clip={clip} asset={asset} mediaStyle={mediaStyle} fitCls={fitCls} texts={visibleTexts} sel={props.sel} fontsReady={fontsReady} onMeta={onMeta} onMoveText={props.onMoveText} />

  return (
    <div ref={boxRef} className="relative flex min-h-0 flex-1 items-center justify-center bg-[rgb(var(--color-bg))]">
      {!d.clips.length ? (
        <div className="flex flex-col items-center gap-2 text-center text-[rgb(var(--color-muted))]">
          <Film className="h-8 w-8" />
          <p className="text-[13px]">Medya aracından video ya da görsel ekleyin.</p>
        </div>
      ) : (
        <div className="relative overflow-hidden bg-black shadow-2xl" style={{ width: fw, height: fh }}>
          {/* EFEKT: yaklaşık önizleme (dışa aktarmada gerçek ffmpeg efekti) */}
          <style>{EFFECT_KEYFRAMES}</style>
          <div key={clip?.effect ? `${clip.id}:${clip.effect}` : 'fx-yok'} className="absolute inset-0 overflow-hidden" style={effectCss(clip?.effect)}>
          {clip && asset && clip.fit === 'blur' ? (
            asset.kind === 'video' && !asset.posterUrl ? null : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={asset.kind === 'video' ? asset.posterUrl! : asset.url} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
            )
          ) : null}
          {clip && asset ? (
            asset.kind === 'video' ? (
              <video
                key={asset.url}
                ref={vidRef}
                src={asset.url}
                playsInline
                preload="auto"
                onLoadedMetadata={onMeta}
                className={cn('absolute inset-0 h-full w-full', fitCls)}
                style={mediaStyle}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={asset.url} alt="" className={cn('absolute inset-0 h-full w-full', fitCls)} style={mediaStyle} />
            )
          ) : null}
          </div>
          <EffectOverlay id={clip?.effect} />
          {visibleTexts.map((x) => {
            if (x.sticker && stickerOf(x.sticker))
              return (
                <div
                  key={x.id}
                  onPointerDown={(e) => dragText(e, x.id)}
                  className={cn('absolute -translate-x-1/2 -translate-y-1/2 cursor-move select-none', props.sel?.id === x.id && 'outline outline-2 outline-cyan-400')}
                  style={{ left: `${x.x * 100}%`, top: `${x.y * 100}%` }}
                >
                  <StickerCanvas id={x.sticker} size={(x.size * short) / 1080} fontsReady={fontsReady} className="pointer-events-none block" />
                </div>
              )
            const pr = textPreset(x.preset)
            if (pr)
              return (
                <div
                  key={x.id}
                  onPointerDown={(e) => dragText(e, x.id)}
                  className={cn('absolute -translate-x-1/2 -translate-y-1/2 cursor-move select-none', props.sel?.id === x.id && 'outline outline-2 outline-cyan-400')}
                  style={{ left: `${x.x * 100}%`, top: `${x.y * 100}%` }}
                >
                  <PresetTextCanvas spec={pr.spec} text={x.text} size={(x.size * short) / 1080} maxW={fw * 0.84} color={x.color} fontsReady={fontsReady} className="pointer-events-none block" />
                </div>
              )
            return (
            <div
              key={x.id}
              onPointerDown={(e) => dragText(e, x.id)}
              className={cn('absolute max-w-[90%] -translate-x-1/2 -translate-y-1/2 cursor-move select-none whitespace-pre-wrap text-center leading-tight', props.sel?.id === x.id && 'outline outline-2 outline-cyan-400')}
              style={{ left: `${x.x * 100}%`, top: `${x.y * 100}%`, fontSize: (x.size * short) / 1080, ...textLook(x) }}
            >
              {x.text}
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function AspectMenu({ value, onChange }: { value: Aspect; onChange: (a: Aspect) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((x) => !x)} className="flex items-center gap-1 rounded-md border border-[rgb(var(--color-border))] px-2 py-1 text-[12px] font-semibold text-[rgb(var(--color-text))] hover:border-zinc-400" aria-haspopup="listbox" aria-expanded={open}>
        Oran: {value === 'original' ? 'Orijinal' : value} <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <ul role="listbox" className="absolute right-0 top-8 z-20 w-52 overflow-hidden rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] py-1 shadow-xl">
          {ASPECTS.map((a) => (
            <li key={a}>
              <button type="button" role="option" aria-selected={a === value} onClick={() => (onChange(a), setOpen(false))} className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] hover:bg-[rgb(var(--color-surface))]">
                {ASPECT_LABEL[a]}
                {a === value ? <Check className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-300" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

// ── timeline ─────────────────────────────────────────────────────────────────

function Timeline(props: { d: Draft; assets: Map<string, EditAsset>; tl: TL; t: number; setT: (n: number) => void; zoom: number; sel: Sel; setSel: (s: Sel) => void; change: (fn: (x: Draft) => Draft) => void; live: (d: Draft) => void; pushHistory: (d: Draft) => void }) {
  const { d, tl, zoom } = props
  const scrollRef = useRef<HTMLDivElement>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)
  const px = (ms: number) => (ms / 1000) * zoom
  const width = Math.max(px(Math.max(props.tl.total, 10_000) + 5000), 600)
  const HEAD = 64
  const seek = (clientX: number) => {
    const el = scrollRef.current
    if (!el) return
    const x = clientX - el.getBoundingClientRect().left + el.scrollLeft - HEAD
    props.setT(Math.max(0, Math.min(tl.total, (x / zoom) * 1000)))
  }
  /** Generic drag on a block: returns the ms delta to the callback. */
  const drag = (e: RPointerEvent, onMove: (dMs: number) => void) => {
    e.stopPropagation()
    e.preventDefault()
    const x0 = e.clientX
    let first = true
    const move = (ev: PointerEvent) => {
      const dMs = ((ev.clientX - x0) / zoom) * 1000
      if (first && Math.abs(ev.clientX - x0) < 3) return
      first = false
      onMove(dMs)
    }
    const up = () => (window.removeEventListener('pointermove', move), window.removeEventListener('pointerup', up))
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  // trimming / moving updates the draft live; to keep one undo step per gesture we snapshot at start
  const gesture = (e: RPointerEvent, apply: (dMs: number) => (x: Draft) => Draft) => {
    const base = props.d
    let pushed = false
    drag(e, (dMs) => {
      if (!pushed) {
        pushed = true
        props.pushHistory(base)
      }
      props.live(apply(dMs)(base))
    })
  }

  const ticks: number[] = []
  const step = zoom >= 120 ? 1 : zoom >= 40 ? 2 : zoom >= 20 ? 5 : 10
  for (let s = 0; s * 1000 <= Math.max(tl.total, 10_000) + 5000; s += step) ticks.push(s)

  const row = 'relative h-[46px]'
  return (
    <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
      <div className="relative" style={{ width: width + HEAD }}>
        {/* ruler */}
        <div className="sticky top-0 z-10 flex h-6 cursor-pointer bg-[rgb(var(--color-card))]" onPointerDown={(e) => seek(e.clientX)}>
          <div style={{ width: HEAD }} className="shrink-0" />
          <div className="relative flex-1">
            {ticks.map((s) => (
              <span key={s} className="absolute top-1 text-[10px] tabular-nums text-[rgb(var(--color-muted))]" style={{ left: px(s * 1000) }}>
                <span className="absolute -left-px top-3 h-2 w-px bg-zinc-600" />
                {fmt(s * 1000).replace(/\.\d$/, '')}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 py-1.5" onPointerDown={(e) => (seek(e.clientX), props.setSel(null))}>
          {/* text track */}
          <div className="flex">
            <TrackHead icon={<Type className="h-3.5 w-3.5" />} label="Metin" width={HEAD} />
            <div className={row} style={{ width }}>
              {d.texts.map((x) => (
                <Block
                  key={x.id}
                  left={px(x.startMs)}
                  w={px(x.endMs - x.startMs)}
                  on={props.sel?.id === x.id}
                  cls="bg-[#6B3FA0] border-[#8B5CD6]"
                  onSelect={() => props.setSel({ kind: 'text', id: x.id })}
                  onMove={(e) => gesture(e, (dMs) => (dr) => ({ ...dr, texts: dr.texts.map((c) => (c.id === x.id ? { ...c, startMs: Math.max(0, Math.round(x.startMs + dMs)), endMs: Math.max(0, Math.round(x.startMs + dMs)) + (x.endMs - x.startMs) } : c)) }))}
                  onLeft={(e) => gesture(e, (dMs) => (dr) => ({ ...dr, texts: dr.texts.map((c) => (c.id === x.id ? { ...c, startMs: Math.max(0, Math.min(x.endMs - 300, Math.round(x.startMs + dMs))) } : c)) }))}
                  onRight={(e) => gesture(e, (dMs) => (dr) => ({ ...dr, texts: dr.texts.map((c) => (c.id === x.id ? { ...c, endMs: Math.max(x.startMs + 300, Math.round(x.endMs + dMs)) } : c)) }))}
                >
                  <span className="truncate text-[11px] font-semibold">{x.text}</span>
                </Block>
              ))}
            </div>
          </div>

          {/* main video track */}
          <div className="flex">
            <TrackHead icon={<Film className="h-3.5 w-3.5" />} label="Video" width={HEAD} />
            <div className={cn(row, 'h-[58px]')} style={{ width }}>
              {d.clips.map((c, i) => {
                const a = props.assets.get(c.assetId)
                const left = px(tl.starts[i]!)
                const w = px(clipMs(c))
                return (
                  <div
                    key={c.id}
                    draggable
                    onDragStart={(e) => (e.dataTransfer.setData('text/kurgu-clip', String(i)), (e.dataTransfer.effectAllowed = 'move'))}
                    onDragOver={(e) => (e.preventDefault(), setDragOver(i))}
                    onDragLeave={() => setDragOver(null)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDragOver(null)
                      const from = Number(e.dataTransfer.getData('text/kurgu-clip'))
                      if (!Number.isInteger(from) || from === i) return
                      props.change((x) => {
                        const arr = [...x.clips]
                        const [m] = arr.splice(from, 1)
                        arr.splice(i, 0, m!)
                        return { ...x, clips: arr }
                      })
                    }}
                    onPointerDown={(e) => (e.stopPropagation(), props.setSel({ kind: 'clip', id: c.id }))}
                    className={cn('group absolute top-0 flex h-full cursor-grab overflow-hidden rounded-md border-2 bg-[#20323A]', props.sel?.id === c.id ? 'border-white' : 'border-[#2E5260]', dragOver === i && 'ring-2 ring-cyan-400')}
                    style={{ left, width: Math.max(8, w) }}
                    title={`${a?.name ?? ''} · ${fmt(clipMs(c))}`}
                  >
                    {a?.posterUrl || a?.kind === 'image' ? (
                      <span className="absolute inset-0 opacity-70" style={{ backgroundImage: `url(${a.posterUrl ?? a.url})`, backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x' }} />
                    ) : null}
                    <span className="relative z-[1] m-1 self-start truncate rounded bg-black/60 px-1 text-[10px] font-semibold text-white">
                      {c.speed !== 1 ? `${c.speed}× · ` : ''}
                      {fmt(clipMs(c))}
                    </span>
                    {i > 0 && c.transition !== 'none' ? <span className="absolute left-0 top-1/2 z-[2] -translate-y-1/2 rounded-r bg-cyan-400 px-0.5 text-[9px] font-black text-black">⇄</span> : null}
                    {/* trim handles */}
                    <span
                      onPointerDown={(e) => gesture(e, (dMs) => (dr) => ({ ...dr, clips: dr.clips.map((k) => (k.id === c.id ? { ...k, inMs: Math.round(Math.max(0, Math.min(c.outMs - MIN_CLIP_MS, c.inMs + dMs * c.speed))) } : k)) }))}
                      className="absolute inset-y-0 left-0 z-[3] w-2 cursor-ew-resize bg-white/0 group-hover:bg-[rgb(var(--color-surface))]"
                      aria-label="Başını kısalt"
                    />
                    <span
                      onPointerDown={(e) =>
                        gesture(e, (dMs) => (dr) => ({
                          ...dr,
                          clips: dr.clips.map((k) => {
                            if (k.id !== c.id) return k
                            const max = a?.kind === 'video' ? (a.durationMs ?? c.outMs + 60_000) : 60_000
                            return { ...k, outMs: Math.round(Math.min(max, Math.max(c.inMs + MIN_CLIP_MS, c.outMs + dMs * c.speed))) }
                          }),
                        }))
                      }
                      className="absolute inset-y-0 right-0 z-[3] w-2 cursor-ew-resize bg-white/0 group-hover:bg-[rgb(var(--color-surface))]"
                      aria-label="Sonunu kısalt"
                    />
                  </div>
                )
              })}
              {d.closing && d.clips.length ? (
                <div className="absolute top-0 flex h-full items-center justify-center rounded-md border-2 border-dashed border-red-500/60 bg-red-950/40 text-[10px] font-bold text-red-700 dark:text-red-300" style={{ left: px(tl.total), width: px(CLOSING_MS) }} title="nahaber.com kapanışı (dışa aktarmada eklenir)">
                  nahaber.com
                </div>
              ) : null}
            </div>
          </div>

          {/* ses satırları: üst üste binen müzik, seslendirme ve efekt ayrı satırda durur */}
          {([['voice', 'Ses'], ['music', 'Müzik'], ['sfx', 'Efekt']] as const).filter(([kind], i) => d.audio.some((x) => x.kind === kind) || (!d.audio.length && !i)).map(([kind, label]) => (
          <div key={kind} className="flex">
            <TrackHead icon={<AudioLines className="h-3.5 w-3.5" />} label={label} width={HEAD} />
            <div className={row} style={{ width }}>
              {d.audio.filter((x) => x.kind === kind).map((x) => {
                const end = x.endMs ?? (x.sfx ? x.startMs + SFX_MS[x.sfx] : Math.max(tl.total, x.startMs + 1000))
                return (
                  <Block
                    key={x.id}
                    title={x.sfx ? SFX_LABEL[x.sfx] : undefined}
                    left={px(x.startMs)}
                    w={px(end - x.startMs)}
                    on={props.sel?.id === x.id}
                    cls={x.kind !== 'voice' ? 'bg-[#1F5C46] border-[#2E8A68]' : 'bg-[#2D4C8C] border-[#4471C9]'}
                    onSelect={() => props.setSel({ kind: 'audio', id: x.id })}
                    onMove={(e) => gesture(e, (dMs) => (dr) => ({ ...dr, audio: dr.audio.map((c) => (c.id === x.id ? { ...c, startMs: Math.max(0, Math.round(x.startMs + dMs)), endMs: x.endMs === null ? null : Math.max(0, Math.round(x.startMs + dMs)) + (x.endMs - x.startMs) } : c)) }))}
                    onRight={x.kind === 'music' ? (e) => gesture(e, (dMs) => (dr) => ({ ...dr, audio: dr.audio.map((c) => (c.id === x.id ? { ...c, endMs: Math.max(x.startMs + 300, Math.round(end + dMs)) } : c)) })) : undefined}
                  >
                    <span className="flex items-center gap-1 truncate text-[11px] font-semibold">
                      {x.kind !== 'voice' ? <Music className="h-3 w-3 shrink-0" /> : <Mic className="h-3 w-3 shrink-0" />}
                      {x.sfx ? SFX_LABEL[x.sfx] : x.kind === 'music' ? `Müzik · ${x.music ? MUSIC_LABEL[x.music] : 'dosya'}` : x.text}
                    </span>
                  </Block>
                )
              })}
            </div>
          </div>
          ))}
        </div>

        {/* playhead */}
        <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-rose-500 dark:bg-rose-400" style={{ left: HEAD + px(props.t) }}>
          <span className="absolute -left-[5px] top-0 h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent border-t-rose-500 dark:border-t-rose-400" />
        </div>
      </div>
    </div>
  )
}

function TrackHead({ icon, label, width }: { icon: ReactNode; label: string; width: number }) {
  return (
    <div className="sticky left-0 z-10 flex shrink-0 items-center gap-1.5 bg-[rgb(var(--color-card))] pl-2 text-[11px] font-semibold text-[rgb(var(--color-muted))]" style={{ width }}>
      {icon}
      {label}
    </div>
  )
}

function Block(props: { title?: string; left: number; w: number; on: boolean; cls: string; onSelect: () => void; onMove: (e: RPointerEvent) => void; onLeft?: (e: RPointerEvent) => void; onRight?: (e: RPointerEvent) => void; children: ReactNode }) {
  return (
    <div
      title={props.title}
      onPointerDown={(e) => (props.onSelect(), props.onMove(e))}
      className={cn('group absolute top-1 flex h-[38px] cursor-grab items-center overflow-hidden rounded-md border-2 px-2 text-white', props.cls, props.on && '!border-[rgb(var(--color-text))] ring-2 ring-cyan-400 ring-offset-1 ring-offset-[rgb(var(--color-card))]')}
      style={{ left: props.left, width: Math.max(10, props.w) }}
    >
      {props.onLeft ? <span onPointerDown={(e) => (props.onSelect(), props.onLeft!(e))} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize group-hover:bg-[rgb(var(--color-surface))]" /> : null}
      {props.children}
      {props.onRight ? <span onPointerDown={(e) => (props.onSelect(), props.onRight!(e))} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize group-hover:bg-[rgb(var(--color-surface))]" /> : null}
    </div>
  )
}

// ── left tools ───────────────────────────────────────────────────────────────

/** Dosyayı depoya yükler, projeye ekler; her dosya bitince `onAdded` çağrılır. */
function useUploads(projectId: string, serverAction: (path: string, body: Record<string, unknown>) => Promise<EditProject | null>) {
  const [uploads, setUploads] = useState<Record<string, number>>({})
  const upload = async (files: File[], onAdded: (a: EditAsset) => void) => {
    const uid = auth.currentUser?.uid
    if (!uid) return void toast.error('Oturumunuz kapanmış; yeniden giriş yapın.')
    for (const file of files) {
      const isVideo = file.type.startsWith('video/')
      const isImage = file.type.startsWith('image/')
      if (!isVideo && !isImage) {
        toast.error(`${file.name}: yalnız video ya da görsel`)
        continue
      }
      if (file.size > (isVideo ? 200 : 50) * 1024 * 1024) {
        toast.error(`${file.name}: ${isVideo ? '200' : '50'} MB sınırını aşıyor`)
        continue
      }
      const name = `${Date.now()}_${file.name.replace(/[^A-Za-z0-9._-]/g, '_')}`.slice(0, 120)
      const path = `${isVideo ? 'news-videos' : 'news-images'}/${uid}/edit/${projectId}/${name}`
      try {
        const task = uploadBytesResumable(storageRef(storage, path), file, { contentType: file.type })
        await new Promise<void>((resolve, reject) => task.on('state_changed', (s) => setUploads((u) => ({ ...u, [file.name]: Math.round((s.bytesTransferred / s.totalBytes) * 100) })), reject, () => resolve()))
        const url = await getDownloadURL(task.snapshot.ref)
        const next = await serverAction('assets', { action: 'add', kind: 'upload', type: isVideo ? 'video' : 'image', url, name: file.name })
        // adresle bulunur: döngüde `p` eskidir, kimlik karşılaştırması ikinci dosyada ilkini yeniden eklerdi
        const added = next?.assets.find((a) => a.url === url)
        if (added) onAdded(added)
      } catch (e) {
        toast.error(`${file.name}: yüklenemedi (${e instanceof Error ? e.message.slice(0, 80) : 'hata'})`)
      } finally {
        setUploads((u) => {
          const n = { ...u }
          delete n[file.name]
          return n
        })
      }
    }
  }
  return { uploads, upload }
}

function MediaTool({ p, onAdd, serverAction, initial }: { p: EditProject; onAdd: (a: EditAsset) => void; serverAction: (path: string, body: Record<string, unknown>) => Promise<EditProject | null>; initial?: 'device' | 'library' }) {
  const shell = useStudioShell().active
  const [sub, setSub] = useState<'project' | 'device' | 'library' | 'news'>(initial ?? (p.assets.length ? 'project' : 'device'))
  const { uploads, upload: send } = useUploads(p.id, serverAction)
  const fileRef = useRef<HTMLInputElement>(null)
  const visual = p.assets.filter((a) => a.kind !== 'audio' && a.source !== 'slot')

  const upload = (files: FileList | null) => send(Array.from(files ?? []), onAdd)

  const addLibrary = async (videoItemId: string) => {
    const before = new Set(p.assets.map((a) => a.id))
    const next = await serverAction('assets', { action: 'add', kind: 'library', videoItemId })
    const added = next?.assets.find((a) => !before.has(a.id))
    if (added) onAdd(added)
  }
  const addNews = async (newsId: string): Promise<number> => {
    const before = new Set(p.assets.map((a) => a.id))
    const next = await serverAction('assets', { action: 'add', kind: 'news', newsId })
    return next ? next.assets.filter((a) => !before.has(a.id)).length : 0
  }
  if (shell)
    return (
      <MediaPanel
        p={p}
        visual={visual}
        sub={sub}
        setSub={setSub}
        uploads={uploads}
        upload={upload}
        onAdd={onAdd}
        addLibrary={addLibrary}
        news={<NewsMedia onPick={async (newsId) => {
          const n = await addNews(newsId)
          if (!n) return
          toast.success(`${n} medya projeye eklendi`)
          setSub('project')
        }} />}
      />
    )

  return (
    <StudioSide items={[{ id: 'project' as const, label: 'Projede' }, { id: 'device' as const, label: 'Cihazdan' }, { id: 'library' as const, label: 'Video kütüphanesi' }, { id: 'news' as const, label: 'Haberden' }]} value={sub} onChange={setSub}>
      {sub === 'project' ? (
        visual.length ? (
          <div className="grid grid-cols-2 gap-2 p-2">
            {visual.map((a) => (
              <button key={a.id} type="button" onClick={() => onAdd(a)} title="Zaman çizelgesine ekle" className="group relative aspect-video overflow-hidden rounded-md border border-[rgb(var(--color-border))] bg-[#111] text-left hover:border-cyan-400">
                {a.posterUrl || a.kind === 'image' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.posterUrl ?? a.url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <video src={`${a.url}#t=0.5`} muted preload="metadata" className="h-full w-full object-cover" />
                )}
                <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[10px] font-bold text-white">{a.kind === 'video' ? (a.durationMs ? fmt(a.durationMs) : 'Video') : 'Görsel'}</span>
                <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/90 px-1.5 pb-1 pt-3 text-[10px] text-[rgb(var(--color-text))]">{a.name}</span>
                <span className="absolute right-1 top-1 hidden rounded-full bg-cyan-400 p-0.5 text-black group-hover:block">
                  <Plus className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="p-4 text-[12px] text-[rgb(var(--color-muted))]">Projede medya yok. «Cihazdan», «Video kütüphanesi» ya da «Haberden» ile ekleyin.</p>
        )
      ) : null}
      {sub === 'device' ? (
        <div className="flex flex-col gap-2 p-3">
          <input ref={fileRef} type="file" accept="video/*,image/*" multiple hidden onChange={(e) => (void upload(e.target.files), (e.target.value = ''))} />
          <button type="button" onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-[rgb(var(--color-border))] px-4 py-8 text-center hover:border-cyan-400">
            <Upload className="h-6 w-6 text-cyan-700 dark:text-cyan-300" />
            <span className="text-[13px] font-bold text-[rgb(var(--color-text))]">Bilgisayardan / telefondan yükle</span>
            <span className="text-[11px] text-[rgb(var(--color-muted))]">Video ≤ 200 MB · görsel ≤ 50 MB · birden çok seçilebilir</span>
          </button>
          {Object.entries(uploads).map(([n, pct]) => (
            <div key={n} className="text-[11px] text-[rgb(var(--color-muted))]">
              {n} · %{pct}
              <div className="mt-1 h-1 overflow-hidden rounded bg-[rgb(var(--color-surface))]">
                <div className="h-full bg-cyan-400" style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {sub === 'library' ? (
        <div className="p-2 [&_*]:text-zinc-200">
          <ReelsVideoPicker
            value={null}
            onChange={async (v) => {
              if (v) await addLibrary(v.id)
            }}
          />
        </div>
      ) : null}
      {sub === 'news' ? <NewsMedia onPick={async (newsId) => {
        const n = await addNews(newsId)
        if (n) toast.success(`${n} medya eklendi — «Projede» sekmesinden zaman çizelgesine ekleyin`)
      }} /> : null}
    </StudioSide>
  )
}

function NewsMedia({ onPick }: { onPick: (newsId: string) => Promise<void> }) {
  const shell = useStudioShell().active
  const [q, setQ] = useState('')
  const [items, setItems] = useState<NewsHit[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const search = useCallback(async (text: string) => {
    const r = await reelsCall<{ items: NewsHit[] }>('GET', `/api/admin/social/reels/news?q=${encodeURIComponent(text)}`)
    setItems(r.ok ? r.data.items : [])
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => void search(q.trim()), 350)
    return () => clearTimeout(timer)
  }, [q, search])
  const pick = async (id: string) => (setBusy(id), await onPick(id), setBusy(null))
  if (shell) return <NewsView q={q} setQ={setQ} items={items} busy={busy} pick={(id) => void pick(id)} />
  return (
    <div className="flex flex-col gap-2 p-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Haber ara" aria-label="Haber ara" className={inputCls} />
      {items === null ? <p className="text-[12px] text-[rgb(var(--color-muted))]">Yükleniyor…</p> : null}
      {items?.map((n) => (
        <button key={n.newsId} type="button" disabled={!!busy} onClick={() => void pick(n.newsId)} className="flex items-center gap-2 rounded-md border border-[rgb(var(--color-border))] p-1.5 text-left hover:border-cyan-400 disabled:opacity-50">
          {n.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={n.imageUrl} alt="" className="h-10 w-16 shrink-0 rounded object-cover" />
          ) : (
            <Newspaper className="h-10 w-16 shrink-0 p-2 text-[rgb(var(--color-muted))]" />
          )}
          <span className="line-clamp-2 flex-1 text-[12px] text-[rgb(var(--color-text))]">{n.title}</span>
          {busy === n.newsId ? <Loader2 className="h-4 w-4 animate-spin" /> : n.hasVideo ? <Film className="h-4 w-4 text-cyan-700 dark:text-cyan-300" /> : <ImageIcon className="h-4 w-4 text-[rgb(var(--color-muted))]" />}
        </button>
      ))}
    </div>
  )
}

function AudioTool({ score, projectId, ensure, d, onMusic, onSfx, t, serverAction, onPick, noVoice }: { score?: ReactNode; noVoice?: boolean; projectId: string; ensure: () => Promise<boolean>; d: Draft; onMusic: (m: MusicPreset) => void; onSfx: (s: Sfx) => void; t: number; serverAction: (path: string, body: Record<string, unknown>) => Promise<EditProject | null>; onPick: (id: string) => void }) {
  const shell = useStudioShell().active
  const [sub, setSub] = useState<'music' | 'sfx' | VoiceFilter>('music')
  const [text, setText] = useState('')
  const [voice, setVoice] = useState('tr-TR-Wavenet-A')
  const [defVoice, setDefVoice] = useState<string | null>(null)
  useEffect(() => {
    void reelsCall<{ settings?: { defaultVoice?: string | null } }>('GET', '/api/admin/social/reels/voices').then((r) => {
      const v = r.ok ? r.data.settings?.defaultVoice ?? null : null
      // Kurgu'nun ses listesi Google ve klon sesleridir; diğer sağlayıcının sesi burada seçilemez
      setDefVoice(v)
      if (v && !v.startsWith('api:')) setVoice(v)
    })
  }, [])
  const [rate, setRate] = useState(1)
  const [busy, setBusy] = useState(false)
  const current = d.audio.find((a) => a.kind === 'music')
  const cloneId = cloneIdOf(voice)

  // klon ses işleri (GPU'da sürer; sayfa kapansa da kaldığı yerden izlenir)
  const storeKey = `kurgu_clone_jobs_${projectId}`
  const [pending, setPending] = useState<ClonePending[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) ?? '[]') as ClonePending[]
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      if (pending.length) localStorage.setItem(storeKey, JSON.stringify(pending))
      else localStorage.removeItem(storeKey)
    } catch {
      /* gizli sekme */
    }
  }, [pending, storeKey])
  const importing = useRef(new Set<string>())
  const poll = useCallback(async () => {
    const list = pending.filter((x) => x.status === 'sirada' || x.status === 'calisiyor' || x.status === 'hazir')
    for (const x of list) {
      const r = await reelsCall<{ job: { status: string; progress: number; message: string | null; error: string | null; errorInfo: { title: string; fix: string } | null } }>('GET', `${KURGU_API}/${projectId}/clone-voice?job=${x.jobId}`)
      const j = r.ok ? r.data.job : null
      if (!j) continue
      if (j.status === 'hazir' && !importing.current.has(x.jobId)) {
        importing.current.add(x.jobId)
        const before = new Set(d.audio.map((a) => a.id))
        const next = await serverAction('clone-voice', { action: 'import', jobId: x.jobId, startMs: x.startMs })
        importing.current.delete(x.jobId)
        if (next) {
          setPending((ps) => ps.filter((p) => p.jobId !== x.jobId))
          const added = next.audio.find((a) => !before.has(a.id))
          if (added) onPick(added.id)
          toast.success('Klon seslendirme ses izine eklendi')
          continue
        }
        setPending((ps) => ps.map((p) => (p.jobId === x.jobId ? { ...p, status: 'hata', error: 'Ses izine eklenemedi', fix: 'Çıktı AI Stüdyo iş listesinde duruyor; oradan indirip Medya’dan yükleyebilirsiniz.' } : p)))
        continue
      }
      setPending((ps) =>
        ps.map((p) => (p.jobId === x.jobId ? { ...p, status: j.status, progress: j.progress, message: j.message, error: j.errorInfo ? `${j.errorInfo.title}` : j.error, fix: j.errorInfo?.fix ?? null } : p)),
      )
    }
  }, [pending, projectId, serverAction, d.audio, onPick])
  const live = pending.some((x) => x.status === 'sirada' || x.status === 'calisiyor')
  useEffect(() => {
    if (!pending.length) return
    void poll()
    if (!live) return
    const tm = setInterval(() => void poll(), 10_000)
    return () => clearInterval(tm)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, pending.length])

  const startClone = async () => {
    if (!cloneId) return
    if (!(await ensure())) return void toast.error('Önce proje kaydedilmeli')
    setBusy(true)
    const r = await reelsCall<{ jobId: string; gpuError: string | null }>('POST', `${KURGU_API}/${projectId}/clone-voice`, { action: 'start', voiceId: cloneId, text: text.trim() })
    setBusy(false)
    if (!r.ok) return void toast.error(r.error)
    if (r.data.gpuError) toast.error(`GPU açılamadı: ${r.data.gpuError}`)
    else toast.success('Klon seslendirme sıraya alındı — hazır olunca ses izine eklenecek')
    setPending((ps) => [...ps, { jobId: r.data.jobId, text: text.trim(), startMs: Math.round(t), status: 'sirada', progress: 0, message: null, error: null, fix: null }])
    setText('')
  }
  const addVoice = async () => {
    setBusy(true)
    const before = new Set(d.audio.map((a) => a.id))
    const next = await serverAction('voice', { text: text.trim(), voice, rate, startMs: Math.round(t) })
    setBusy(false)
    const added = next?.audio.find((a) => !before.has(a.id))
    if (added) {
      setText('')
      onPick(added.id)
      toast.success('Seslendirme ses izine eklendi')
    }
  }
  if (shell)
    return (
      <AudioPanel score={score} noVoice={noVoice}
        tab={sub === 'music' || sub === 'sfx' ? sub : 'voice'}
        setTab={(v) => setSub(v === 'voice' ? 'tumu' : v)}
        music={current?.music ?? null}
        onMusic={onMusic}
        onSfx={onSfx}
        text={text}
        setText={setText}
        rate={rate}
        setRate={setRate}
        pending={pending}
        dropPending={(id) => setPending((ps) => ps.filter((x) => x.jobId !== id))}
        isClone={!!cloneId}
        busy={busy}
        t={t}
        onVoice={() => void addVoice()}
        onClone={() => void startClone()}
        voices={<VoiceGallery value={voice} onSelect={setVoice} defaultVoice={defVoice} onDefaultSaved={setDefVoice} rate={rate} compact withClones />}
      />
    )
  return (
    <StudioSide items={[{ id: 'music' as const, label: 'Müzik' }, { id: 'sfx' as const, label: 'Ses efekti' }, ...VOICE_FILTERS.map((f) => ({ id: f.id, label: f.id === 'tumu' ? 'Seslendirme · tüm sesler' : f.label }))]} value={sub} onChange={setSub}>
      {sub === 'music' ? (
        <div className="flex flex-col gap-1.5 p-2">
          <p className="px-1 text-[11px] text-[rgb(var(--color-muted))]">Telifsiz NaHaber müzikleri. Videonun sesi altında kısık çalar; önizlemede duyulmaz.</p>
          {MUSIC_PRESETS.map((m) => (
            <button key={m} type="button" onClick={() => onMusic(m)} className={cn('flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-[13px] font-semibold', current?.music === m ? 'border-cyan-400 bg-cyan-400/10 text-cyan-700 dark:text-cyan-200' : 'border-[rgb(var(--color-border))] hover:border-zinc-400')}>
              <Music className="h-4 w-4 text-emerald-700 dark:text-emerald-300" /> {MUSIC_LABEL[m]}
              {current?.music === m ? <Check className="ml-auto h-4 w-4" /> : <Plus className="ml-auto h-4 w-4 text-[rgb(var(--color-muted))]" />}
            </button>
          ))}
        </div>
      ) : sub === 'sfx' ? (
        <div className="flex flex-col gap-1.5 p-2">
          <p className="px-1 text-[11px] text-[rgb(var(--color-muted))]">Oynatma anına eklenir; önizlemede duyulmaz.</p>
          {SFX.map((s) => (
            <button key={s} type="button" onClick={() => onSfx(s)} className="flex items-center gap-2 rounded-md border border-[rgb(var(--color-border))] px-2.5 py-2 text-left text-[13px] font-semibold hover:border-zinc-400">
              {SFX_LABEL[s]} <Plus className="ml-auto h-4 w-4 text-[rgb(var(--color-muted))]" />
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 p-3">
          <label className="flex flex-col gap-1">
            <span className={lbl}>Okunacak metin (oynatma çizgisinden başlar · {fmt(t)})</span>
            <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 1500))} rows={6} className={inputCls} placeholder="Örn. Antalya’da sabah saatlerinde başlayan yağış…" />
          </label>
          {cloneId ? null : <Slider label="Konuşma hızı" value={rate} min={0.8} max={1.3} step={0.05} onChange={setRate} show={(v) => `${v.toFixed(2).replace('.', ',')}×`} />}
          {pending.length ? (
            <ul className="flex flex-col gap-1" aria-label="Klon seslendirme işleri">
              {pending.map((x) => (
                <li key={x.jobId} className="rounded-md border border-violet-400/40 bg-violet-500/10 px-2 py-1.5 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold">
                    {x.status === 'hata' ? <AlertTriangle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" /> : <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span className="min-w-0 flex-1 truncate">{x.text}</span>
                    {x.status === 'hata' ? (
                      <button type="button" onClick={() => setPending((ps) => ps.filter((p) => p.jobId !== x.jobId))} className="rounded px-1 text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]" aria-label="Kaldır">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </span>
                  <span className="block text-[rgb(var(--color-muted))]">
                    {x.status === 'sirada'
                      ? 'Sırada — GPU açılıyor olabilir (~5 dk)'
                      : x.status === 'calisiyor'
                        ? `${x.message ?? 'Üretiliyor'} (%${Math.round(x.progress * 100)})`
                        : x.status === 'hazir'
                          ? 'Hazır — ses izine ekleniyor…'
                          : x.status === 'hata'
                            ? `${x.error ?? 'Başarısız'}${x.fix ? ` — ${x.fix}` : ''}`
                            : x.status}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <VoiceGallery value={voice} onSelect={setVoice} defaultVoice={defVoice} onDefaultSaved={setDefVoice} rate={rate} compact mood={sub} withClones />
          {cloneId ? (
            <>
              <p className="rounded-md bg-violet-500/10 px-2 py-1.5 text-[11px] text-violet-800 dark:text-violet-200">
                Klon ses kendi GPU sunucumuzda üretilir: sunucu kapalıysa açılır (~5 dk) ve <b>ücretlidir</b>. İş yalnız aşağıdaki düğmeyle başlar; hazır olunca oynatma çizgisindeki yere ({fmt(t)}) kendiliğinden eklenir.
              </p>
              <button
                type="button"
                disabled={busy || text.trim().length < 3}
                onClick={() => void startClone()}
                className="flex items-center justify-center gap-2 rounded-md bg-[rgb(var(--color-brand))] py-2 text-[13px] font-bold text-white disabled:opacity-40"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" />} Klon sesle üret (GPU · ücretli)
              </button>
            </>
          ) : (
          <button
            type="button"
            disabled={busy || text.trim().length < 3}
            onClick={() => void addVoice()}
            className="flex items-center justify-center gap-2 rounded-md bg-cyan-500 py-2 text-[13px] font-bold text-black disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />} Seslendir ve ekle
          </button>
          )}
        </div>
      )}
    </StudioSide>
  )
}

function TextTool({ onAdd, onPreset, selPreset }: { onAdd: (s: TextStyle) => void; onPreset: (p: TextPreset) => void; selPreset?: string | null }) {
  const basics = (
    <div className="grid grid-cols-2 gap-2 p-2">
      {TEXT_STYLES.map((s) => (
        <button key={s} type="button" onClick={() => onAdd(s)} className="flex aspect-video flex-col items-center justify-center gap-1 rounded-md border border-[rgb(var(--color-border))] bg-zinc-800 p-2 hover:border-cyan-400">
          <span className="max-w-full truncate text-[13px]" style={{ ...textLook({ style: s, color: '#FFFFFF' }), fontSize: 13 }}>
            {s === 'altbant' ? 'SON DAKİKA' : s === 'etiket' ? 'CANLI' : 'Başlık'}
          </span>
          <span className="text-[11px] text-zinc-300">{TEXT_STYLE_LABEL[s]}</span>
        </button>
      ))}
      <p className="col-span-2 px-1 text-[11px] text-[rgb(var(--color-muted))]">Metin oynatma çizgisinde eklenir. Oynatıcıda sürükleyerek yerini, zaman çizelgesinde süresini değiştirin.</p>
    </div>
  )
  return <TextPresetPanel side sideExtra={{ label: 'Temel stiller', node: basics }} onPick={onPreset} applyToSelected={selPreset !== undefined} activeId={selPreset ?? null} />
}

function TransitionTool({ clips, target, onApply }: { clips: VideoClip[]; target: VideoClip | null; onApply: (t: (typeof TRANSITIONS)[number], all: boolean) => void }) {
  const isFirst = !target || clips[0]?.id === target.id
  return (
    <div className="flex flex-col gap-2 p-2">
      <p className="px-1 text-[11px] text-[rgb(var(--color-muted))]">{isFirst ? 'Geçiş, bir klibe ÖNCEKİ klipten geçerken uygulanır. İkinci ya da sonraki bir klibi seçin.' : 'Seçili klibe girişteki geçiş:'}</p>
      <div className="grid grid-cols-3 gap-1.5">
        {TRANSITIONS.map((tr) => (
          <button key={tr} type="button" disabled={isFirst} onClick={() => onApply(tr, false)} className={cn(chip(target?.transition === tr), 'disabled:opacity-40')}>
            {TRANSITION_LABEL[tr]}
          </button>
        ))}
      </div>
      <button type="button" disabled={clips.length < 2 || !target} onClick={() => target && onApply(target.transition, true)} className="mt-1 rounded-md border border-[rgb(var(--color-border))] py-1.5 text-[12px] font-semibold hover:border-zinc-400 disabled:opacity-40">
        Bu geçişi tüm kliplere uygula
      </button>
    </div>
  )
}

function FilterTool({ target, asset, onApply }: { target: VideoClip | null; asset: EditAsset | null; onApply: (f: FilterPreset, all: boolean) => void }) {
  const thumb = asset?.posterUrl ?? (asset?.kind === 'image' ? asset.url : null)
  return (
    <div className="flex flex-col gap-2 p-2">
      {!target ? <p className="px-1 text-[11px] text-[rgb(var(--color-muted))]">Bir klip seçin.</p> : null}
      <div className="grid grid-cols-3 gap-1.5">
        {FILTERS.map((f) => (
          <button key={f} type="button" disabled={!target} onClick={() => onApply(f, false)} className={cn('flex flex-col overflow-hidden rounded-md border text-[11px] font-semibold disabled:opacity-40', target?.filter === f ? 'border-cyan-400 text-cyan-700 dark:text-cyan-200' : 'border-[rgb(var(--color-border))]')}>
            <span className="block aspect-square bg-zinc-700" style={{ backgroundImage: thumb ? `url(${thumb})` : undefined, backgroundSize: 'cover', filter: CSS_FILTER[f] }} />
            <span className="py-1">{FILTER_LABEL[f]}</span>
          </button>
        ))}
      </div>
      <button type="button" disabled={!target} onClick={() => target && onApply(target.filter, true)} className="rounded-md border border-[rgb(var(--color-border))] py-1.5 text-[12px] font-semibold hover:border-zinc-400 disabled:opacity-40">
        Bu filtreyi tüm kliplere uygula
      </button>
    </div>
  )
}

function AiTool() {
  const go = (start: string) => (window.location.href = `/admin/video?start=${start}`)
  return (
    <div className="flex flex-col gap-2 p-2">
      <p className="px-1 text-[11px] text-[rgb(var(--color-muted))]">AI ile hazır video üret (anlatım, seslendirme, görseller). Üretilen video Video Merkezi projelerinde açılır.</p>
      <a href="/admin/video?sekme=reels" className="flex flex-col gap-0.5 rounded-md border border-cyan-400/60 bg-cyan-400/10 p-2.5 text-left hover:border-cyan-400">
        <span className="flex items-center gap-1.5 text-[13px] font-bold text-[rgb(var(--color-text))]">
          <Zap className="h-4 w-4 text-cyan-600 dark:text-cyan-300" /> Hızlı Reels
        </span>
        <span className="text-[11px] text-[rgb(var(--color-muted))]">Haberi seç, şablon ve sesle tek tıkla Reels (Medya stüdyosu › Hızlı Reels sekmesi).</span>
      </a>
      {(
        [
          ['news', 'Haberden video', 'Haberi seç; AI anlatımı yazar, fotoğraf ve videoları dizer.'],
          ['text', 'Metinden video', 'Konu ya da hazır metin; 1–10 dk.'],
          ['digest', 'Günün bülteni', '2–7 haber tek videoda.'],
        ] as const
      ).map(([id, t, s]) => (
        <button key={id} type="button" onClick={() => go(id)} className="flex flex-col gap-0.5 rounded-md border border-[rgb(var(--color-border))] p-2.5 text-left hover:border-cyan-400">
          <span className="flex items-center gap-1.5 text-[13px] font-bold text-[rgb(var(--color-text))]">
            <Sparkles className="h-4 w-4 text-violet-700 dark:text-violet-300" /> {t}
          </span>
          <span className="text-[11px] text-[rgb(var(--color-muted))]">{s}</span>
        </button>
      ))}
    </div>
  )
}

// ── right inspectors ─────────────────────────────────────────────────────────

function Tabs<T extends string>({ items, value, onChange }: { items: Array<[T, string]>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-[rgb(var(--color-border))] px-2">
      {items.map(([id, l]) => (
        <button key={id} type="button" onClick={() => onChange(id)} className={cn('border-b-2 px-2 py-2 text-[12px] font-semibold', value === id ? 'border-cyan-400 text-[rgb(var(--color-text))]' : 'border-transparent text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
          {l}
        </button>
      ))}
    </div>
  )
}

function ClipInspector({ c, asset, upd, onCrop, isFirst }: { c: VideoClip; asset: EditAsset | null; upd: (v: Partial<VideoClip>) => void; onCrop: () => void; isFirst: boolean }) {
  const [tab, setTab] = useState<'video' | 'audio' | 'speed' | 'anim' | 'adjust'>('video')
  const isVideo = asset?.kind === 'video'
  const tabs: Array<['video' | 'audio' | 'speed' | 'anim' | 'adjust', string]> = isVideo
    ? [
        ['video', 'Video'],
        ['audio', 'Ses'],
        ['speed', 'Hız'],
        ['anim', 'Animasyon'],
        ['adjust', 'Ayarla'],
      ]
    : [
        ['video', 'Görsel'],
        ['anim', 'Animasyon'],
        ['adjust', 'Ayarla'],
      ]
  return (
    <>
      <Tabs items={tabs} value={tab} onChange={setTab} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <p className="truncate px-3 pt-2 text-[11px] text-[rgb(var(--color-muted))]">{asset?.name}</p>
        {tab === 'video' ? (
          <>
            <Section title="Temel" right={<button type="button" onClick={() => upd({ scale: 1, posX: 0, posY: 0, rotate: 0, flipH: false })} className="text-[11px] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">Sıfırla</button>}>
              <Slider label="Ölçek" value={c.scale} min={0.3} max={4} step={0.01} onChange={(v) => upd({ scale: v })} show={(v) => `%${Math.round(v * 100)}`} />
              <div className="grid grid-cols-2 gap-2">
                <Slider label="Konum X" value={c.posX} min={-1} max={1} step={0.01} onChange={(v) => upd({ posX: v })} show={(v) => v.toFixed(2)} />
                <Slider label="Konum Y" value={c.posY} min={-1} max={1} step={0.01} onChange={(v) => upd({ posY: v })} show={(v) => v.toFixed(2)} />
              </div>
              <Slider label="Döndür" value={c.rotate} min={-180} max={180} step={1} onChange={(v) => upd({ rotate: v })} show={(v) => `${v}°`} />
              <div className="flex gap-1.5">
                <button type="button" onClick={() => upd({ flipH: !c.flipH })} className={chip(c.flipH)}>
                  <FlipHorizontal className="mr-1 inline h-3.5 w-3.5" /> Ayna
                </button>
                <button type="button" onClick={onCrop} className={chip(!!c.crop)}>
                  <CropIcon className="mr-1 inline h-3.5 w-3.5" /> Kırp{c.crop ? ' ✓' : ''}
                </button>
              </div>
            </Section>
            <Section title="Çerçeveye yerleşim">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['blur', 'Bulanık arka plan'],
                    ['cover', 'Doldur (kırpar)'],
                    ['contain', 'Sığdır (siyah)'],
                  ] as const
                ).map(([f, l]) => (
                  <button key={f} type="button" onClick={() => upd({ fit: f })} className={chip(c.fit === f)}>
                    {l}
                  </button>
                ))}
              </div>
            </Section>
            {!isVideo ? (
              <Section title="Süre">
                <Slider label="Ekranda kalma" value={c.outMs} min={500} max={15000} step={100} onChange={(v) => upd({ inMs: 0, outMs: v })} show={(v) => `${(v / 1000).toFixed(1).replace('.', ',')} sn`} />
              </Section>
            ) : (
              <Section title="Kullanılan bölüm">
                <p className="text-[12px] tabular-nums text-[rgb(var(--color-muted))]">
                  {fmt(c.inMs)} → {fmt(c.outMs)} <span className="text-[rgb(var(--color-muted))]">({fmt(c.outMs - c.inMs)} kaynak)</span>
                </p>
                <p className="text-[11px] text-[rgb(var(--color-muted))]">Zaman çizelgesinde klibin kenarından çekerek ya da «Böl» ile değiştirin.</p>
              </Section>
            )}
            {!isFirst ? (
              <Section title="Girişteki geçiş">
                <select value={c.transition} onChange={(e) => upd({ transition: e.target.value as VideoClip['transition'] })} className={inputCls}>
                  {TRANSITIONS.map((tr) => (
                    <option key={tr} value={tr}>
                      {TRANSITION_LABEL[tr]}
                    </option>
                  ))}
                </select>
              </Section>
            ) : null}
          </>
        ) : null}
        {tab === 'audio' ? (
          <Section title="Videonun sesi">
            <Slider label="Ses düzeyi" value={c.mute ? 0 : c.volume} min={0} max={2} step={0.05} onChange={(v) => upd({ volume: v, mute: v === 0 })} show={(v) => `%${Math.round(v * 100)}`} />
            <button type="button" onClick={() => upd({ mute: !c.mute })} className={chip(c.mute)}>
              {c.mute ? 'Sessiz (aç)' : 'Sesi kapat'}
            </button>
          </Section>
        ) : null}
        {tab === 'speed' ? (
          <Section title="Hız">
            <div className="flex flex-wrap gap-1.5">
              {[0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((s) => (
                <button key={s} type="button" onClick={() => upd({ speed: s })} className={chip(c.speed === s)}>
                  {String(s).replace('.', ',')}×
                </button>
              ))}
            </div>
            <Slider label="Özel" value={c.speed} min={0.25} max={4} step={0.05} onChange={(v) => upd({ speed: Math.round(v * 100) / 100 })} show={(v) => `${v.toFixed(2).replace('.', ',')}×`} />
            <p className="text-[11px] text-[rgb(var(--color-muted))]">Zaman çizelgesindeki süre: {fmt(clipMs(c))}</p>
          </Section>
        ) : null}
        {tab === 'anim' ? (
          <>
            {(['animIn', 'animOut'] as const).map((k) => (
              <Section key={k} title={k === 'animIn' ? 'Giriş' : 'Çıkış'}>
                <div className="flex gap-1.5">
                  {(
                    [
                      ['none', 'Yok'],
                      ['fade', 'Belirme'],
                      ['zoom', 'Yakınlaşma'],
                    ] as const
                  ).map(([v, l]) => (
                    <button key={v} type="button" onClick={() => upd({ [k]: v } as Partial<VideoClip>)} className={chip(c[k] === v)}>
                      {l}
                    </button>
                  ))}
                </div>
              </Section>
            ))}
          </>
        ) : null}
        {tab === 'adjust' ? <AdjustPanel c={c} upd={upd} /> : null}
      </div>
    </>
  )
}

function AdjustPanel({ c, upd }: { c: VideoClip; upd: (v: Partial<VideoClip>) => void }) {
  return (
    <>
      <Section title="Filtre">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button key={f} type="button" onClick={() => upd({ filter: f })} className={chip(c.filter === f)}>
              {FILTER_LABEL[f]}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Ayarla" right={<button type="button" onClick={() => upd({ brightness: 0, contrast: 1, saturation: 1 })} className="text-[11px] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">Sıfırla</button>}>
        <Slider label="Parlaklık" value={c.brightness} min={-0.5} max={0.5} step={0.01} onChange={(v) => upd({ brightness: v })} show={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`} />
        <Slider label="Kontrast" value={c.contrast} min={0.3} max={2} step={0.01} onChange={(v) => upd({ contrast: v })} show={(v) => `%${Math.round(v * 100)}`} />
        <Slider label="Doygunluk" value={c.saturation} min={0} max={3} step={0.01} onChange={(v) => upd({ saturation: v })} show={(v) => `%${Math.round(v * 100)}`} />
      </Section>
    </>
  )
}

function TextInspector({ x, upd, total }: { x: TextItem; upd: (v: Partial<TextItem>) => void; total: number }) {
  return (
    <>
      <Tabs items={[['text', 'Metin']]} value="text" onChange={() => undefined} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {x.sticker && stickerOf(x.sticker) ? (
          <Section title="Çıkartma">
            <p className="text-[12px]">
              <b>{stickerOf(x.sticker)!.label}</b> — değiştirmek için soldan Çıkartmalar'dan başka birini seçin.
            </p>
            <Slider label="Boyut" value={x.size} min={20} max={200} step={1} onChange={(v) => upd({ size: v })} />
          </Section>
        ) : null}
        {x.sticker ? null : (<>
        <Section title="Yazı">
          <textarea value={x.text} onChange={(e) => upd({ text: e.target.value.slice(0, 300) })} rows={3} className={inputCls} />
        </Section>
        <Section title="Stil">
          {textPreset(x.preset) ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-cyan-400/60 bg-cyan-400/10 px-2 py-1.5 text-[12px]">
              <span>
                Yazı şablonu: <b>{textPreset(x.preset)!.label}</b>
              </span>
              <button type="button" onClick={() => upd({ preset: undefined })} className="text-[11px] font-semibold text-cyan-700 hover:underline dark:text-cyan-200">
                Şablonu kaldır
              </button>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-1.5">
            {TEXT_STYLES.map((s) => (
              <button key={s} type="button" onClick={() => upd({ style: s, preset: undefined })} className={chip(x.style === s && !x.preset)}>
                {TEXT_STYLE_LABEL[s]}
              </button>
            ))}
          </div>
          <Slider label="Boyut" value={x.size} min={20} max={200} step={1} onChange={(v) => upd({ size: v })} />
          <div className="flex items-center gap-2">
            <span className={lbl}>Renk</span>
            {['#FFFFFF', '#FFD400', '#D90F1C', '#111111', '#22D3EE'].map((col) => (
              <button key={col} type="button" aria-label={col} onClick={() => upd({ color: col })} className={cn('h-6 w-6 rounded-full border-2', x.color === col ? 'border-cyan-400' : 'border-[rgb(var(--color-border))]')} style={{ background: col }} />
            ))}
            <input type="color" value={x.color} onChange={(e) => upd({ color: e.target.value.toUpperCase() })} aria-label="Özel renk" className="h-6 w-8 bg-transparent" />
          </div>
        </Section>
        </>)}
        <Section title="Konum">
          <div className="grid grid-cols-2 gap-2">
            <Slider label="Yatay" value={x.x} min={0} max={1} step={0.01} onChange={(v) => upd({ x: v })} show={(v) => `%${Math.round(v * 100)}`} />
            <Slider label="Dikey" value={x.y} min={0} max={1} step={0.01} onChange={(v) => upd({ y: v })} show={(v) => `%${Math.round(v * 100)}`} />
          </div>
        </Section>
        <Section title="Zaman">
          <Slider label="Başlangıç" value={x.startMs} min={0} max={Math.max(total, x.endMs)} step={100} onChange={(v) => upd({ startMs: Math.min(v, x.endMs - 300) })} show={fmt} />
          <Slider label="Bitiş" value={x.endMs} min={0} max={Math.max(total, x.endMs) + 5000} step={100} onChange={(v) => upd({ endMs: Math.max(v, x.startMs + 300) })} show={fmt} />
        </Section>
      </div>
    </>
  )
}

function AudioInspector({ a, upd, total }: { a: AudioItem; upd: (v: Partial<AudioItem>) => void; total: number }) {
  return (
    <>
      <Tabs items={[['audio', a.kind === 'music' ? 'Müzik' : a.kind === 'sfx' ? 'Ses efekti' : 'Seslendirme']]} value="audio" onChange={() => undefined} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {a.kind === 'music' ? (
          <Section title="Müzik">
            <select value={a.music ?? 'modern'} onChange={(e) => upd({ music: e.target.value as MusicPreset })} className={inputCls}>
              {MUSIC_PRESETS.map((m) => (
                <option key={m} value={m}>
                  {MUSIC_LABEL[m]}
                </option>
              ))}
            </select>
          </Section>
        ) : a.kind === 'sfx' ? (
          <Section title="Ses efekti">
            <select aria-label="Ses efekti" value={a.sfx ?? SFX[0]} onChange={(e) => upd({ sfx: e.target.value as Sfx })} className={inputCls}>
              {SFX.map((s) => <option key={s} value={s}>{SFX_LABEL[s]}</option>)}
            </select>
          </Section>
        ) : (
          <Section title="Okunan metin">
            <p className="text-[12px] leading-relaxed text-[rgb(var(--color-muted))]">{a.text}</p>
            <p className="text-[11px] text-[rgb(var(--color-muted))]">Metni değiştirmek için silip Ses → Seslendirme’den yeniden üretin.</p>
          </Section>
        )}
        <Section title="Ses">
          <Slider label="Ses düzeyi" value={a.volume} min={0} max={2} step={0.05} onChange={(v) => upd({ volume: v })} show={(v) => `%${Math.round(v * 100)}`} />
          {a.kind === 'sfx' ? null : <button type="button" onClick={() => upd({ fade: !a.fade })} className={chip(a.fade)}>
            Yumuşak giriş / çıkış
          </button>}
        </Section>
        <Section title="Zaman">
          <Slider label="Başlangıç" value={a.startMs} min={0} max={Math.max(total, 1000)} step={100} onChange={(v) => upd({ startMs: v, ...(a.endMs !== null && a.kind === 'voice' ? { endMs: v + (a.endMs - a.startMs) } : {}) })} show={fmt} />
        </Section>
      </div>
    </>
  )
}

function ProjectInspector({ p, d, total, change }: { p: EditProject; d: Draft; total: number; change: (fn: (x: Draft) => Draft) => void }) {
  return (
    <>
      <Tabs items={[['info', 'Ayrıntılar']]} value="info" onChange={() => undefined} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title="Proje">
          <dl className="grid grid-cols-[90px_1fr] gap-y-1.5 text-[12px]">
            <dt className="text-[rgb(var(--color-muted))]">Oran</dt>
            <dd>{ASPECT_LABEL[d.aspect]}</dd>
            <dt className="text-[rgb(var(--color-muted))]">Süre</dt>
            <dd className="tabular-nums">
              {fmt(total)}
              {d.closing ? ` + kapanış` : ''}
            </dd>
            <dt className="text-[rgb(var(--color-muted))]">Klip</dt>
            <dd>{d.clips.length}</dd>
            <dt className="text-[rgb(var(--color-muted))]">Kare hızı</dt>
            <dd>30 fps · 1080p</dd>
          </dl>
        </Section>
        <Section title="Paylaşım metni">
          <textarea value={d.caption} onChange={(e) => change((x) => ({ ...x, caption: e.target.value.slice(0, 2000) }))} rows={5} className={inputCls} placeholder="Boş bırakılırsa proje adı kullanılır. Bağlı haber varsa linki eklenir." />
        </Section>
        <Section title="nahaber.com kapanışı">
          {p.newsVideo ? (
            <label className="flex items-center gap-2 text-[12px]">
              <input type="checkbox" checked={d.closing} onChange={(e) => change((x) => ({ ...x, closing: e.target.checked }))} className="accent-[rgb(var(--color-brand))]" />
              Sona kapanış ekle (habere uygulanacak videoda genelde kapalı)
            </label>
          ) : (
            <p className="text-[12px] text-[rgb(var(--color-muted))]">Her videonun sonunda otomatik eklenir.</p>
          )}
        </Section>
        <Section title="İpuçları">
          <ul className="list-disc space-y-1 pl-4 text-[11px] text-[rgb(var(--color-muted))]">
            <li>Boşluk: oynat / duraklat · S: böl · Delete: sil · Ctrl+Z: geri al</li>
            <li>Klipleri sürükleyerek sıralayın, kenarından çekerek kısaltın.</li>
            <li>Önizleme yaklaşıktır; müzik, geçiş ve kapanış dışa aktarmada eklenir.</li>
          </ul>
        </Section>
      </div>
    </>
  )
}

// ── crop dialog ──────────────────────────────────────────────────────────────

function CropDialog({ clip, asset, onClose, onApply }: { clip: VideoClip | null; asset: EditAsset | null; onClose: () => void; onApply: (crop: Crop | null, rotate: number) => void }) {
  const shell = useStudioShell().active
  const [crop, setCrop] = useState<Crop>(clip?.crop ?? { x: 0, y: 0, w: 1, h: 1 })
  const [rotate, setRotate] = useState(clip?.rotate ?? 0)
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null)
  const [preset, setPreset] = useState<CropPreset>('free')
  const imgRef = useRef<HTMLDivElement>(null)
  if (!clip || !asset) return null
  const srcRatio = nat ? nat.w / nat.h : 16 / 9
  const turn = (rotate * Math.PI) / 180
  const fitV2 = () => {
    const c = Math.abs(Math.cos(turn))
    const sn = Math.abs(Math.sin(turn))
    const h = Math.min((Math.min(720, window.innerWidth - 16) - 64) / (srcRatio * c + sn), Math.max(140, window.innerHeight - 340) / (srcRatio * sn + c))
    return { w: h * srcRatio, h }
  }
  const box = shell ? fitV2() : { w: srcRatio >= 1 ? 640 : 380 * srcRatio, h: srcRatio >= 1 ? 640 / srcRatio : 380 }
  const clamp = (c: Crop): Crop => {
    const w = Math.min(1, Math.max(0.05, c.w))
    const h = Math.min(1, Math.max(0.05, c.h))
    return { x: Math.min(1 - w, Math.max(0, c.x)), y: Math.min(1 - h, Math.max(0, c.y)), w, h }
  }
  const applyPreset = (pr: typeof preset) => {
    setPreset(pr)
    if (pr === 'free') return
    const r = RATIO[pr] / srcRatio // width/height in normalised units
    const w = r >= 1 ? 1 : r
    const h = r >= 1 ? 1 / r : 1
    setCrop(clamp({ x: (1 - w) / 2, y: (1 - h) / 2, w, h }))
  }
  const dragCrop = (e: RPointerEvent, mode: 'move' | 'nw' | 'ne' | 'sw' | 'se') => {
    e.preventDefault()
    e.stopPropagation()
    const rect = imgRef.current!.getBoundingClientRect()
    const x0 = e.clientX
    const y0 = e.clientY
    const c0 = crop
    const lock = preset !== 'free' ? c0.w / c0.h : null
    const move = (ev: PointerEvent) => {
      const mx = ev.clientX - x0
      const my = ev.clientY - y0
      // V2: görüntü döndürülmüşse hareket görüntünün kendi eksenine çevrilir
      const dx = shell ? (mx * Math.cos(turn) + my * Math.sin(turn)) / box.w : mx / rect.width
      const dy = shell ? (my * Math.cos(turn) - mx * Math.sin(turn)) / box.h : my / rect.height
      if (mode === 'move') return setCrop(clamp({ ...c0, x: c0.x + dx, y: c0.y + dy }))
      let { x, y, w, h } = c0
      if (mode.includes('w')) (x = c0.x + dx), (w = c0.w - dx)
      if (mode.includes('e')) w = c0.w + dx
      if (mode.includes('n')) (y = c0.y + dy), (h = c0.h - dy)
      if (mode.includes('s')) h = c0.h + dy
      if (lock) {
        h = w / lock
        if (mode.includes('n')) y = c0.y + c0.h - h
      }
      if (x < 0) (w += x), (x = 0)
      if (y < 0) (h += y), (y = 0)
      setCrop(clamp({ x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) }))
    }
    const up = () => (window.removeEventListener('pointermove', move), window.removeEventListener('pointerup', up))
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const reset = () => (setCrop({ x: 0, y: 0, w: 1, h: 1 }), setRotate(0), setPreset('free'))
  const apply = () => onApply(crop.x === 0 && crop.y === 0 && crop.w >= 0.999 && crop.h >= 0.999 ? null : crop, rotate)
  if (shell) return <CropView asset={asset} clip={clip} crop={crop} rotate={rotate} setRotate={setRotate} box={box} imgRef={imgRef} onNat={(w, h) => setNat({ w, h })} preset={preset} applyPreset={applyPreset} drag={dragCrop} onReset={reset} onApply={apply} onClose={onClose} />
  const handle = 'absolute h-3.5 w-3.5 rounded-sm border-2 border-white bg-cyan-400'
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-label="Kırp">
      <div className="flex max-h-full w-[760px] max-w-full flex-col gap-3 rounded-xl bg-[rgb(var(--color-card))] p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <p className="text-[14px] font-bold text-[rgb(var(--color-text))]">Kırp</p>
          <button type="button" onClick={onClose} className="text-[12px] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
            Kapat
          </button>
        </div>
        <div className="flex justify-center bg-[rgb(var(--color-bg))] p-3">
          <div ref={imgRef} className="relative select-none" style={{ width: box.w, height: box.h, transform: `rotate(${rotate}deg)` }}>
            {asset.kind === 'video' ? (
              <video src={`${asset.url}#t=${(clip.inMs / 1000).toFixed(2)}`} muted playsInline preload="auto" onLoadedMetadata={(e) => setNat({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })} className="h-full w-full" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={asset.url} alt="" onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} className="h-full w-full" />
            )}
            <div className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} onPointerDown={(e) => dragCrop(e, 'move')}>
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i} className="border border-white/25" />
                ))}
              </div>
              <span className={cn(handle, '-left-2 -top-2 cursor-nwse-resize')} onPointerDown={(e) => dragCrop(e, 'nw')} />
              <span className={cn(handle, '-right-2 -top-2 cursor-nesw-resize')} onPointerDown={(e) => dragCrop(e, 'ne')} />
              <span className={cn(handle, '-bottom-2 -left-2 cursor-nesw-resize')} onPointerDown={(e) => dragCrop(e, 'sw')} />
              <span className={cn(handle, '-bottom-2 -right-2 cursor-nwse-resize')} onPointerDown={(e) => dragCrop(e, 'se')} />
            </div>
          </div>
        </div>
        <Slider label="Döndürme" value={rotate} min={-180} max={180} step={1} onChange={setRotate} show={(v) => `${v}°`} />
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={lbl}>Kırp:</span>
          {(
            [
              ['free', 'Serbest'],
              ['9:16', '9:16'],
              ['1:1', '1:1'],
              ['4:5', '4:5'],
              ['16:9', '16:9'],
            ] as const
          ).map(([id, l]) => (
            <button key={id} type="button" onClick={() => applyPreset(id)} className={chip(preset === id)}>
              {l}
            </button>
          ))}
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={() => reset()} className="rounded-md border border-[rgb(var(--color-border))] px-3 py-1.5 text-[12px] font-semibold hover:border-zinc-400">
              Sıfırla
            </button>
            <button type="button" onClick={apply} className="rounded-md bg-cyan-500 px-4 py-1.5 text-[12px] font-bold text-black">
              Onayla
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── export / share / news ────────────────────────────────────────────────────

const PNAME = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', youtube: 'YouTube' } as const

function ExportDialog({ p, d, fresh, flush, setP, onClose, gate, locked, hideProblem }: { p: EditProject; d: Draft; fresh: boolean; flush: () => Promise<boolean>; setP: (p: EditProject) => void; onClose: () => void; gate?: ReactNode; locked?: boolean; hideProblem?: boolean }) {
  const shell = useStudioShell().active
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [newsBusy, setNewsBusy] = useState(false)
  const problem = renderProblem({ ...d, assets: p.assets })
  const render = async () => {
    if (!(await flush())) return void toast.error('Önce değişiklikler kaydedilmeli')
    setBusy(true)
    setElapsed(0)
    const r = await runReelJob(`${KURGU_API}/${p.id}/render`, {}, setElapsed, needsSections({ ...p, ...d }) ? LONG_JOB_MAX_MS : undefined)
    const after = await reelsCall<{ project: EditProject }>('GET', `${KURGU_API}/${p.id}`)
    if (after.ok) setP(after.data.project)
    setBusy(false)
    if (!r.ok) toast.error(r.error)
    else toast.success('Video hazır')
  }
  const news = async (action: 'apply' | 'restore') => {
    setNewsBusy(true)
    const r = await reelsCall<{ project: EditProject }>('POST', `${KURGU_API}/${p.id}/news`, { action })
    setNewsBusy(false)
    if (!r.ok) return void toast.error(r.error)
    setP(r.data.project)
    toast.success(action === 'apply' ? 'Haber sayfası artık bu videoyu gösteriyor' : 'Haberin orijinal videosu geri getirildi')
  }
  if (shell)
    return <ExportView gate={gate} locked={locked} hideProblem={hideProblem} project={p} d={d} fresh={fresh} problem={problem} busy={busy} elapsed={elapsed} newsBusy={newsBusy} onRender={() => void render()} onNews={(a) => void news(a)} onClose={onClose} share={<SharePanelK projectId={p.id} renderKey={p.render.key ?? ''} />} />
  return (
    <div className="fixed inset-0 z-[80] flex justify-end bg-black/50" role="dialog" aria-label="Dışa aktar">
      <div className="flex h-full w-[440px] max-w-full flex-col overflow-y-auto bg-[rgb(var(--color-card))] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[rgb(var(--color-border))] px-4 py-3">
          <p className="text-[15px] font-bold text-[rgb(var(--color-text))]">Dışa aktar</p>
          <button type="button" onClick={onClose} className="text-[12px] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
            Kapat
          </button>
        </div>
        <Section title="Video">
          <p className="text-[12px] text-[rgb(var(--color-muted))]">
            {ASPECT_LABEL[d.aspect]} · 1080p · 30 fps · MP4 {d.closing ? '· nahaber.com kapanışı' : ''}
          </p>
          {problem ? <p className="text-[12px] text-amber-700 dark:text-amber-300">{problem}</p> : null}
          {fresh && p.render.outputUrl ? (
            <>
              <video src={p.render.outputUrl} controls playsInline className="max-h-[320px] w-full rounded-md bg-black" />
              <div className="flex gap-2">
                <a href={p.render.outputUrl} download target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[rgb(var(--color-border))] py-2 text-[12px] font-semibold hover:border-zinc-400">
                  <Download className="h-4 w-4" /> İndir ({p.render.seconds ? `${Math.round(p.render.seconds)} sn` : ''})
                </a>
              </div>
            </>
          ) : (
            <button type="button" disabled={busy || !!problem} onClick={render} className="flex items-center justify-center gap-2 rounded-md bg-cyan-500 py-2.5 text-[13px] font-bold text-black disabled:opacity-40">
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Üretiliyor… {elapsedText(elapsed)}
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" /> {p.render.status === 'ready' ? 'Değişikliklerle yeniden üret' : 'Videoyu üret'}
                </>
              )}
            </button>
          )}
          {p.render.status === 'failed' && !busy ? <p className="text-[12px] text-red-700 dark:text-red-400">Son deneme başarısız: {p.render.error}</p> : null}
        </Section>
        {p.newsVideo && p.linkedNewsId ? (
          <Section title="Haberdeki video">
            <p className="text-[12px] text-[rgb(var(--color-muted))]">{p.newsApplied ? 'Haber sayfası bu projenin videosunu gösteriyor. Orijinal saklı.' : 'Haber şu an kendi orijinal videosunu gösteriyor.'}</p>
            <div className="flex gap-2">
              <button type="button" disabled={!fresh || newsBusy} onClick={() => news('apply')} className="flex-1 rounded-md bg-amber-500 py-2 text-[12px] font-bold text-black disabled:opacity-40">
                {newsBusy ? '…' : 'Habere uygula'}
              </button>
              <button type="button" disabled={!p.newsApplied || newsBusy} onClick={() => news('restore')} className="flex-1 rounded-md border border-[rgb(var(--color-border))] py-2 text-[12px] font-semibold disabled:opacity-40">
                Orijinale dön
              </button>
            </div>
          </Section>
        ) : null}
        {fresh ? <SharePanelK projectId={p.id} renderKey={p.render.key ?? ''} /> : <Section title="Paylaş"><p className="text-[12px] text-[rgb(var(--color-muted))]">Önce videoyu üretin.</p></Section>}
      </div>
    </div>
  )
}

function SharePanelK({ projectId, renderKey }: { projectId: string; renderKey: string }) {
  const shell = useStudioShell().active
  const [format, setFormat] = useState<'reel' | 'video_story'>('reel')
  const [accounts, setAccounts] = useState<ShareAccount[] | null>(null)
  const [sel, setSel] = useState<string[]>([])
  const [rows, setRows] = useState<ShareRow[]>([])
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    let off = false
    setAccounts(null)
    setSel([])
    setConfirm(false)
    void reelsCall<{ accounts: ShareAccount[] }>('GET', `${KURGU_API}/${projectId}/share?format=${format}`).then((r) => {
      if (!off) setAccounts(r.ok ? r.data.accounts : [])
    })
    return () => {
      off = true
    }
  }, [projectId, renderKey, format])
  const label = (a: ShareAccount) => `${PNAME[a.platform]} · ${a.displayName}${a.username ? ` (@${a.username})` : ''}`
  const send = async () => {
    setBusy(true)
    setConfirm(false)
    const chosen = (accounts ?? []).filter((a) => sel.includes(a.accountId))
    setRows(chosen.map((a) => ({ accountId: a.accountId, label: label(a), state: 'sending', text: 'gönderiliyor…' })))
    for (const a of chosen) {
      const r = await runReelJob(`${KURGU_API}/${projectId}/share`, { accountId: a.accountId, format })
      const res = r.ok ? ((r.job.result as { result?: { success?: boolean; code?: string; error?: string; ledgerStatus?: string; platformId?: string } } | null)?.result ?? null) : null
      const state: ShareRow['state'] = !r.ok ? 'failed' : res?.success ? 'ok' : res?.ledgerStatus === 'uncertain' ? 'uncertain' : 'failed'
      const text = !r.ok ? r.error : res?.success ? `yayımlandı${res.platformId ? ` · ${res.platformId}` : ''}` : res?.code === 'already_published' ? 'zaten paylaşılmış — tekrar gönderilmedi' : res?.ledgerStatus === 'uncertain' ? 'sonuç belirsiz — platformda kontrol edin; otomatik tekrar yok' : (r.job.error ?? res?.error ?? 'başarısız')
      setRows((cur) => cur.map((x) => (x.accountId === a.accountId ? { ...x, state, text } : x)))
    }
    setBusy(false)
  }
  const toggle = (id: string, on: boolean) => setSel((s) => (on ? [...s, id] : s.filter((x) => x !== id)))
  if (shell) return <ShareView format={format} setFormat={setFormat} accounts={accounts} label={label} sel={sel} toggle={toggle} busy={busy} confirm={confirm} setConfirm={setConfirm} onSend={() => void send()} rows={rows} />
  return (
    <Section title="Paylaş" right={<Share2 className="h-4 w-4 text-[rgb(var(--color-muted))]" />}>
      <div className="flex gap-1.5">
        {(['reel', 'video_story'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFormat(f)} className={chip(format === f)}>
            {f === 'reel' ? 'Reels / video gönderi' : 'Video hikâye'}
          </button>
        ))}
      </div>
      {accounts === null ? <p className="text-[12px] text-[rgb(var(--color-muted))]">Hesaplar yükleniyor…</p> : null}
      {accounts && !accounts.length ? <p className="text-[12px] text-[rgb(var(--color-muted))]">Bu biçim için bağlı hesap yok.</p> : null}
      <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
        {(accounts ?? []).map((a) => (
          <li key={a.accountId}>
            <label className={cn('flex items-start gap-2 rounded-md border border-[rgb(var(--color-border))] px-2 py-1.5 text-[12px]', !a.selectable && 'opacity-50')}>
              <input type="checkbox" disabled={!a.selectable || busy} checked={sel.includes(a.accountId)} onChange={(e) => toggle(a.accountId, e.target.checked)} className="mt-0.5 accent-[rgb(var(--color-brand))]" />
              <span>
                {label(a)}
                {a.reason ? <span className="block text-[11px] text-amber-700 dark:text-amber-300">{a.reason}</span> : null}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {confirm ? (
        <div className="flex flex-col gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[12px] text-amber-700 dark:text-amber-200">
          {sel.length} hesapta yayımlanacak. Emin misiniz?
          <div className="flex gap-2">
            <button type="button" onClick={send} className="rounded-md bg-amber-500 px-3 py-1 font-bold text-black">
              Evet, paylaş
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="rounded-md border border-[rgb(var(--color-border))] px-3 py-1">
              Vazgeç
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={!sel.length || busy} onClick={() => setConfirm(true)} className="flex items-center justify-center gap-2 rounded-md bg-[rgb(var(--color-text))] py-2 text-[12px] font-bold text-[rgb(var(--color-bg))] disabled:opacity-40">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Seçili hesaplarda paylaş
        </button>
      )}
      {rows.map((r) => (
        <p key={r.accountId} className={cn('text-[11px]', r.state === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : r.state === 'failed' ? 'text-red-700 dark:text-red-400' : r.state === 'uncertain' ? 'text-amber-700 dark:text-amber-300' : 'text-[rgb(var(--color-muted))]')}>
          {r.label}: {r.text}
        </p>
      ))}
    </Section>
  )
}
