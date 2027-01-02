'use client'

/**
 * KURGU V2 — profesyonel editör yerleşimi (tam ekran odak modu).
 *   Üst çubuk · solda araç sekmeleri + panel · orta oynatıcı · sağ özellikler · altta tam genişlik çizelge.
 * Durum, kayıt, geri alma ve sunucu işlemleri KurguEditor'dedir; burada yalnız yerleşim ve pencere tercihleri tutulur.
 * 1024 px altında: tuval üstte, çizelge altta, araçlar en altta; araç ve özellik panelleri alttan açılır.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type MouseEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { ArrowLeft, Blend, Captions, Check, ChevronDown, Download, FileSearch, Frame, Moon, Sun, Eye, Film, LayoutTemplate, Loader2, Music, ListOrdered, PanelLeftClose, PanelRightClose, Pause, Play, PanelRightOpen, Redo2, ScrollText, Search, Scissors, Shuffle, SlidersHorizontal, Smile, Sparkles, Type, Undo2, X, Zap, type LucideIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import type { SaverState } from '@/lib/drafts/draftSaver'
import { ASPECTS, ASPECT_LABEL, TITLE_MAX, clipMs, TRANSITION_MS, type Aspect, type AudioKind, type EditAsset, type EditProject, type MusicPreset, type TextItem, type TextStyle, type VideoClip } from '@/lib/edit/editProject'
import type { Sticker } from '@/lib/edit/stickers'
import type { TextPreset } from '@/lib/edit/textPresets'
import { shotsOf } from '@/lib/mercek/shots'
import { cutSound, setCutSound } from '@/lib/edit/narration'
import { autoEffects } from '@/lib/edit/videoEffects'
import type { ReelTemplateId } from '@/lib/reels/reelTemplates'
import { DraftNotice, DraftStatusText } from '@/components/admin/drafts/DraftStatus'
import { Button, IconButton, OverflowMenu, Pill, Popover } from '../../ui'
import { Transport, type CanvasOptions } from './Canvas'
import { Inspector, inspectorTitle, type Edit } from './Inspector'
import { AiPanel, CaptionPanel, EffectsPanel, TemplatesPanel, TextPanel, type AiTab, type FxTab, type TextTab } from './Panels'
import { FindPanel, GuidePanel, ScriptPanel, SlotCard, VoicePanel, type MercekCtl } from './MercekStudio'
import { chapterAt, chaptersOf } from './chapters'
import { ClipView } from './ClipView'
import { DrawPanel, type DrawStyle } from './DrawPanel'
import { MercekStart } from './MercekStart'
import { CutPanel, LayersPanel, PhoneFooter, type PhoneCtl } from './PhoneTools'
import { Timeline } from './Timeline'
import { useTheme } from '@/store/themeContext'
import { RATIO, fmt, withEffect, type Draft, type Sel, type TL } from './shared'
import { NewsContextMenu } from '@/components/media-studio/shell/NewsContextMenu'
import { NewsContextLink } from '@/components/media-studio/shell/NewsContextLink'

export interface KurguCtl {
  p: EditProject
  d: Draft
  assets: Map<string, EditAsset>
  tl: TL
  total: number
  hold: number
  t: number
  setT: (ms: number) => void
  playing: boolean
  setPlaying: (f: boolean | ((x: boolean) => boolean)) => void
  sel: Sel
  setSel: (s: Sel) => void
  targetClip: VideoClip | null
  save: SaverState
  leaving: boolean
  onLeave: () => void
  notice: { onRetry: () => void; onKeepMine: () => void; onLoadOther: () => void; onLeave: () => void }
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  change: (fn: (x: Draft) => Draft) => void
  audioSpeed: (id: string, speed: number, follow: boolean) => void
  /** anlatıma uygun geçiş ve sesler */
  narrate: (grave: boolean, sound: boolean) => void
  setAspect: (a: Draft['aspect']) => void
  edit: Edit
  live: (d: Draft) => void
  pushHistory: (d: Draft) => void
  split: () => void
  trimTo: (side: 'left' | 'right') => void
  removeSel: () => void
  duplicate: () => void
  addClip: (a: EditAsset, at?: number) => void
  /** bilgisayardan çizelgeye bırakılan dosyalar */
  dropFiles: (files: File[], at: number) => void
  uploads: Record<string, number>
  /** ücretsiz görsel çizer, projeye ve çizelgeye ekler */
  draw: (prompt: string, style: DrawStyle) => Promise<boolean>
  /** MERCEK sekmesinde hazırlanan projeyi bu ekranda açar */
  startMercek: (projectId: string) => void
  addText: (s: TextStyle) => void
  pickPreset: (p: TextPreset) => void
  pickSticker: (s: Sticker) => void
  addMusic: (m: MusicPreset) => void
  crop: (clipId: string) => void
  openExport: () => void
  /** başka ekrana giden bağlantı: önce kaydeder */
  goTo: (href: string) => void
  templateLink: (id: ReelTemplateId) => string
  player: (o: CanvasOptions) => ReactNode
  mediaPanel: ReactNode
  audioPanel: ReactNode
  avatarPanel: ReactNode
  mercek?: MercekCtl | null
  dialogs: ReactNode
}

type Tool = 'cut' | 'layers' | 'mercek' | 'guide' | 'media' | 'script' | 'audio' | 'text' | 'sticker' | 'effect' | 'transition' | 'caption' | 'filter' | 'template' | 'ai'
const ALL_TOOLS: Array<{ id: Tool; label: string; icon: LucideIcon; only?: 'mercek' | 'plain' }> = [
  { id: 'guide', label: 'Bölüm', icon: ListOrdered, only: 'mercek' },
  { id: 'media', label: 'Medya', icon: Film },
  { id: 'audio', label: 'Ses', icon: Music },
  { id: 'text', label: 'Metin', icon: Type },
  { id: 'caption', label: 'Altyazı', icon: Captions },
  { id: 'effect', label: 'Efekt', icon: Zap },
  { id: 'transition', label: 'Geçiş', icon: Shuffle },
  { id: 'ai', label: 'AI', icon: Sparkles },
  { id: 'script', label: 'Senaryo', icon: ScrollText, only: 'mercek' },
  { id: 'mercek', label: 'MERCEK', icon: FileSearch, only: 'plain' },
  { id: 'sticker', label: 'Çıkartma', icon: Smile },
  { id: 'filter', label: 'Filtre', icon: Blend },
  { id: 'template', label: 'Şablon', icon: LayoutTemplate, only: 'plain' },
]
/** Telefon: en sık kullanılan altı araç önde, kalanlar sağa kaydırınca */
const PHONE_FIRST: Array<(typeof ALL_TOOLS)[number]> = [{ id: 'cut', label: 'Kes', icon: Scissors }, ...(['text', 'audio', 'caption', 'template', 'ai', 'media'] as const).map((id) => ALL_TOOLS.find((x) => x.id === id)!)]
const PANEL_TITLE: Record<Tool, string> = { cut: 'Kes ve sırala', layers: 'Katmanlar',  guide: 'Bölüm rehberi', media: 'Medya kaynakları', audio: 'Ses katmanları', text: 'Metin ve başlık', caption: 'Altyazı', effect: 'Efektler', transition: 'Geçişler', ai: 'AI ile üret', script: 'Senaryo', mercek: 'MERCEK', sticker: 'Çıkartmalar', filter: 'Filtreler', template: 'Şablonlar' }
const FX: Record<'effect' | 'transition' | 'filter', FxTab> = { effect: 'efekt', transition: 'gecis', filter: 'filtre' }

interface Prefs {
  inspector: boolean
  /** 0 = ekran yüksekliğine göre */
  tl: number
  guides: boolean
  snap: boolean
}
const PREFS: Prefs = { inspector: true, tl: 0, guides: false, snap: true }
const PREFS_KEY = 'nh_studio_kurgu'
const TL_MIN = 168
/** Tuvale her zaman en az ~190 px kalır. */
const tlMax = () => Math.max(TL_MIN, window.innerHeight - 56 - 8 - 48 - 190)
/** «Genişlet»: çizelge ekranın yarısından fazlasını alır, tuval küçülür ama görünür kalır. */
const tlTall = () => Math.min(tlMax(), Math.round(window.innerHeight * 0.56))
const wide = () => window.matchMedia('(min-width: 1024px)').matches

export function KurguEditorV2(c: KurguCtl) {
  const { p, d, sel, t, playing, mercek: m } = c
  const tools = ALL_TOOLS.filter((x) => x.only !== (m ? 'plain' : 'mercek'))
  const phoneTools = [...(m ? tools.slice(0, 1) : []), ...PHONE_FIRST, ...tools.filter((x) => x.id !== 'guide' && !PHONE_FIRST.some((f) => f.id === x.id))]
  const root = useRef<HTMLDivElement>(null)
  const [prefs, setPrefs] = useState<Prefs>(PREFS)
  const [tool, setTool] = useState<Tool>(c.mercek ? 'guide' : 'media')
  const [panelOpen, setPanelOpen] = useState(true)
  const [sheet, setSheet] = useState<null | 'tool' | 'inspect'>(null)
  const [preview, setPreview] = useState(false)
  const [tlZoom, setTlZoom] = useState(c.mercek ? 34 : 60)
  const [zoom, setZoom] = useState(1)
  const [volume, setVolume] = useState(1)
  /** yalnız önizleme: tek ses katmanı dinlenir */
  const [solo, setSolo] = useState<AudioKind | null>(null)
  const [textTab, setTextTab] = useState<TextTab>('sablon')
  const [aiTab, setAiTab] = useState<AiTab>('gorsel')
  const { resolvedTheme, setTheme } = useTheme()
  /** telefonda çizelge yüksekliği (0 = kendiliğinden) */
  const [phoneTl, setPhoneTl] = useState(0)
  const [opened, setOpened] = useState<string | null>(null)
  /** Son çizimdeki işlevler: oynatma sırasında paneller yeniden çizilmeden güncel işleve ulaşır. */
  const act = useRef(c)
  act.current = c

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<Prefs> | null
      if (v) setPrefs((x) => ({ inspector: v.inspector ?? x.inspector, tl: Number(v.tl) || 0, guides: v.guides === true, snap: v.snap !== false }))
    } catch {
      /* saklama kapalı */
    }
  }, [])
  const prefer = useCallback((v: Partial<Prefs>) => {
    setPrefs((x) => {
      const next = { ...x, ...v }
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      } catch {
        /* yok say */
      }
      return next
    })
  }, [])

  const openTool = useCallback((id: Tool) => {
    setTool(id)
    setPanelOpen(true)
    if (!wide()) setSheet('tool')
  }, [])
  const pickTool = (id: Tool) => {
    if (!wide() && sheet === 'tool' && id === tool) setSheet(null)
    else openTool(id)
  }
  const seek = useCallback((ms: number) => {
    const a = act.current
    a.setPlaying(false)
    a.setT(Math.max(0, Math.min(a.total + a.hold, ms)))
  }, [])

  // ek kısayollar (Boşluk, S, Delete, Ctrl+Z KurguEditor'dedir)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el?.closest('input,textarea,select,[contenteditable=true],[role=separator]') || document.querySelector('[role=dialog][aria-modal=true]:not([data-kurgu-v2])')) return
      if (e.key === 'Escape') return preview ? setPreview(false) : setSheet(null)
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // CapCut'taki gibi: Q çizginin solunu, W sağını kırpar
      if (e.key.toLowerCase() === 'q' || e.key.toLowerCase() === 'w') return act.current.trimTo(e.key.toLowerCase() === 'q' ? 'left' : 'right')
      const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (!dir) return
      e.preventDefault()
      seek(act.current.t + dir * (e.shiftKey ? 1000 : 1000 / 30))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [preview, seek])
  useEffect(() => root.current?.focus(), [])
  /** Odak editörün içinde kalır (altta kalan stüdyo menüsüne geçmez). */
  const trap = (e: RKeyboardEvent) => {
    if (e.key !== 'Tab' || !root.current?.contains(e.target as Node)) return
    const f = [...root.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter((x) => x.offsetParent)
    const at = document.activeElement
    if (e.shiftKey ? at === f[0] || at === root.current : at === f[f.length - 1]) (e.preventDefault(), f[e.shiftKey ? f.length - 1 : 0]?.focus())
  }

  const resize = (e: RPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const el = e.currentTarget
    const y0 = e.clientY
    const h0 = el.nextElementSibling!.getBoundingClientRect().height
    el.setPointerCapture(e.pointerId)
    let h = h0
    const set = (v: number) => (wide() ? setPrefs((x) => ({ ...x, tl: v })) : setPhoneTl(v))
    const move = (ev: PointerEvent) => {
      h = Math.round(Math.min(tlMax(), Math.max(TL_MIN, h0 + y0 - ev.clientY)))
      set(h)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      if (wide() && h !== h0) prefer({ tl: h })
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  const nudge = (e: RKeyboardEvent<HTMLDivElement>) => {
    const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const h = e.currentTarget.nextElementSibling!.getBoundingClientRect().height
    const v = Math.min(tlMax(), Math.max(TL_MIN, Math.round(h + dir * 24)))
    if (wide()) prefer({ tl: v })
    else setPhoneTl(v)
  }

  const openFx = useCallback((tab: FxTab) => openTool(tab === 'gecis' ? 'transition' : tab === 'filtre' ? 'filter' : 'effect'), [openTool])
  const openText = useCallback((tab: TextTab) => (tab === 'cikartma' ? openTool('sticker') : (setTextTab(tab), openTool('text'))), [openTool])
  const transition = useCallback((id: string) => (act.current.setSel({ kind: 'clip', id }), openFx('gecis')), [openFx])

  const find = (key: string) => {
    act.current.mercek!.go(key)
    act.current.mercek!.setFinding(true)
    if (wide()) prefer({ inspector: true })
    else setSheet('inspect')
  }
  const chapters = useMemo(() => (m ? chaptersOf(d.clips, c.tl) : []), [!!m, d.clips, c.tl]) // eslint-disable-line react-hooks/exhaustive-deps
  const chapter = chapterAt(chapters, t)
  /** Seçili klibin senaryodaki yeri; kaynak kimliği senaryonun çekim listesinden okunur. */
  const picked = sel?.kind === 'clip' ? d.clips.find((x) => x.id === sel.id) : undefined
  const scenes = m?.studio.data?.content.meta.scenes
  const origin = useMemo(() => {
    const s = picked?.slot
    if (!s) return null
    const ch = chapters.find((x) => x.keys.includes(s.key))
    const id = scenes?.flatMap(shotsOf).find((x) => x.add.slice(0, 300) === s.add)?.source
    const a = act.current.assets.get(picked.assetId)
    return {
      chapter: ch ? `${String(ch.no).padStart(2, '0')} ${ch.title}` : s.part,
      scene: ch ? `${ch.keys.indexOf(s.key) + 1} / ${ch.keys.length}` : '—',
      source: s.source,
      rights: a?.source === 'slot' ? 'Görüntü yok' : a?.source === 'library' ? 'Kütüphanede izinli kayıt' : s.kind === 'REPRESENTATIVE' ? 'Temsilî; videoda belirtilmeli' : 'Kaydı yok; izni siz denetleyin',
      onSource: id && p.mercek ? () => act.current.goTo(`/admin/mercek/arastirma/${p.mercek!.researchId}?bolum=kaynaklar&kaynak=${encodeURIComponent(id)}`) : null,
    }
  }, [picked, chapters, scenes, p.mercek])
  /** önizlemede görünen klip: kaynağı ya da temsilî olduğu tuvalin üstünde yazar */
  const shown = m ? d.clips.find((_, i) => t >= c.tl.starts[i]! && t < c.tl.ends[i]!)?.slot : undefined
  const selText = sel?.kind === 'text' ? d.texts.find((x) => x.id === sel.id) ?? null : null
  const target = c.targetClip
  // oynatma her karede çizer; ağır paneller yalnız içeriği değişince yenilenir
  const shownT = (tool === 'audio' || tool === 'caption') && !playing ? t : 0
  const panel = useMemo(() => {
    const a = () => act.current
    const clips = (id: string | undefined, fn: (x: VideoClip, i: number) => VideoClip, all: boolean) => a().change((x) => ({ ...x, clips: x.clips.map((k, i) => (all || k.id === id ? fn(k, i) : k)) }))
    switch (tool) {
      case 'media':
        return <>{a().mediaPanel}<div className="px-3 pb-3"><button type="button" onClick={() => openTool('ai')} className="st-row"><Sparkles className="h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" /><span className="min-w-0"><span className="block text-[14px] font-semibold text-[rgb(var(--color-text))]">AI ile üret</span><span className="st-meta block">Önce plan ve maliyet gösterilir</span></span></button></div></>
      case 'guide':
        return m ? <GuidePanel m={m.studio} maker={m.maker} finish={m.finish} d={d} assets={a().assets} tl={a().tl} empty={m.empty} current={m.current} t={chapter?.start ?? 0} onChapter={(x) => seek(x.start + 1)} uploads={m.uploads} onPick={(k) => a().mercek!.go(k)} onFind={(k) => find(k)} onFiles={(k, f) => a().mercek!.placeFiles(k, f)} onSkip={(k) => a().mercek!.skip(k)} onVoice={() => openTool('audio')} onExport={() => a().openExport()} /> : null
      case 'script':
        return m ? <ScriptPanel m={m.studio} researchHref={m.researchHref} /> : null
      case 'audio':
        return m ? <VoicePanel m={m.studio} music={a().audioPanel} /> : a().audioPanel
      case 'text':
      case 'sticker':
        return <TextPanel tab={tool === 'sticker' ? 'cikartma' : textTab} setTab={setTextTab} selText={selText} onAdd={(s) => a().addText(s)} onPreset={(x) => a().pickPreset(x)} onSticker={(x) => a().pickSticker(x)} />
      case 'caption':
        return (
          <CaptionPanel
            d={d}
            assets={a().assets}
            t={a().t}
            total={a().total}
            selId={selText?.id ?? null}
            onSelect={(x: TextItem) => (a().setSel({ kind: 'text', id: x.id }), seek(x.startMs + 1))}
            onAdd={(items, replace) => a().change((x) => ({ ...x, texts: [...(replace ? x.texts.filter((k) => k.style !== 'altyazi' || k.sticker || k.preset) : x.texts), ...items] }))}
            onText={(id, text) => a().edit(`${id}:text`, (x) => ({ ...x, texts: x.texts.map((k) => (k.id === id ? { ...k, text } : k)) }))}
            onRemove={(id) => (a().change((x) => ({ ...x, texts: x.texts.filter((k) => k.id !== id) })), a().setSel(null))}
          />
        )
      case 'effect':
      case 'transition':
      case 'filter':
        return (
          <EffectsPanel
            grave={!!m?.studio.data?.grave}
            onNarrate={(sound) => a().narrate(!!a().mercek?.studio.data?.grave, sound)}
            sound={target ? cutSound(d, d.clips.indexOf(target))?.sfx ?? null : null}
            onSound={(s) => a().change((x) => ({ ...x, ...setCutSound(x, x.clips.findIndex((k) => k.id === target?.id), s) }))}
            tab={FX[tool]}
            clips={d.clips}
            target={target}
            asset={target ? a().assets.get(target.assetId) ?? null : null}
            onEffect={(id, all) => clips(target?.id, (k) => withEffect(k, id), all)}
            onAuto={() => {
              const cur = a()
              const ids = autoEffects(cur.d.clips.map((k) => ({ transition: k.transition, kind: cur.assets.get(k.assetId)?.kind === 'image' ? 'image' : 'video' })))
              clips(undefined, (k, i) => withEffect(k, ids[i] ?? null), true)
              toast.success(`${ids.filter(Boolean).length} klibe efekt kondu`)
            }}
            onTransition={(tr, all) => clips(target?.id, (k, i) => (i ? { ...k, transition: tr, ...(all && target?.transitionMs ? { transitionMs: target.transitionMs } : {}) } : k), all)}
            ms={target?.transitionMs ?? TRANSITION_MS}
            onMs={(ms) => a().edit(`${target?.id}:gecis-sure`, (x) => ({ ...x, clips: x.clips.map((k) => (k.id === target?.id ? { ...k, transitionMs: ms } : k)) }))}
            onWatch={() => { const cur = a(); const i = cur.d.clips.findIndex((k) => k.id === target?.id); if (i > 0) (cur.setT(Math.max(0, cur.tl.starts[i]! - 900)), cur.setPlaying(true)) }}
            before={target ? a().assets.get(d.clips[d.clips.indexOf(target) - 1]?.assetId ?? '') ?? null : null}
            onFilter={(f, all) => clips(target?.id, (k) => ({ ...k, filter: f }), all)}
          />
        )
      case 'mercek':
        return <MercekStart projectId={p.id} open={(id) => a().startMercek(id)} />
      case 'template':
        return <TemplatesPanel linkFor={a().templateLink} />
      case 'ai':
        return <AiPanel tab={aiTab} setTab={setAiTab} avatar={a().avatarPanel} draw={<DrawPanel onDraw={(t, s) => a().draw(t, s)} />} only={!!m} />
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, d, p, selText, target, textTab, aiTab, shownT, seek, chapter?.no, m?.current, m?.uploads, m?.maker.plans, m?.maker.ask, m?.maker.run, m?.maker.quote, m?.studio.data, m?.studio.status, m?.studio.busy, m?.studio.error])
  const props = useMemo(
    () => <Inspector p={p} d={d} assets={act.current.assets} sel={sel} total={act.current.total} edit={(k, fn) => act.current.edit(k, fn)} onCrop={(id) => act.current.crop(id)} onOpenEffects={openFx} onOpenTexts={openText} synced={!!m} origin={origin} onSpeed={(id, v, follow) => act.current.audioSpeed(id, v, follow)} />,
    [p, d, sel, openFx, openText, !!m, origin],
  )
  const used = useMemo(() => new Set(d.clips.map((x) => x.assetId)), [d.clips])
  const visual = useMemo(() => p.assets.filter((x) => x.kind !== 'audio' && x.source !== 'slot'), [p.assets])
  const onSlot = m && m.slot && (!sel || sel.kind === 'clip') && (m.currentEmpty || m.finding) ? m.slot : null
  const finder = useMemo(
    () => onSlot ? <FindPanel key={onSlot.key} slot={onSlot} ms={onSlot.ms} visual={visual} used={used} onAsset={(x) => act.current.mercek!.place(onSlot.key, x)} onLibrary={(id) => act.current.mercek!.placeLibrary(onSlot.key, id)} onNews={(h) => act.current.mercek!.placeNews(onSlot.key, h)} onFiles={(f) => act.current.mercek!.placeFiles(onSlot.key, f)} onClose={m!.currentEmpty ? null : () => act.current.mercek!.setFinding(false)} /> : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onSlot?.key, onSlot?.ms, visual, used, m?.currentEmpty],
  )
  const go = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest?.('a[href^="/"]')
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    c.goTo(a.getAttribute('href')!)
  }

  const o: CanvasOptions = {
    zoom,
    guides: prefs.guides,
    volume,
    solo,
    onSelect: (s) => c.setSel(s),
    onMoveClip: (id, posX, posY) => c.edit(`${id}:yer`, (x) => ({ ...x, clips: x.clips.map((k) => (k.id === id ? { ...k, posX, posY } : k)) })),
    onSizeText: (id, size) => c.edit(`${id}:size`, (x) => ({ ...x, texts: x.texts.map((k) => (k.id === id ? { ...k, size } : k)) })),
    onAddMedia: () => openTool('media'),
    onAddText: () => (c.addText('baslik'), openText('temel')),
    slotCard: (k) => (m && k.slot ? <SlotCard slot={k.slot} ms={m.slot?.key === k.slot.key ? m.slot.ms : clipMs(k)} small={!wide()} onFind={() => find(k.slot!.key)} onFiles={(f) => m.placeFiles(k.slot!.key, f)} /> : null),
  }
  const toolName = PANEL_TITLE[tool]
  const phone: PhoneCtl = { d, assets: c.assets, tl: c.tl, sel, setSel: c.setSel, seek, change: c.change, split: c.split, trimTo: c.trimTo, duplicate: c.duplicate, removeSel: c.removeSel, cropTarget: target ? () => c.crop(target.id) : null, synced: !!m }
  /** Boş çizelge dışa aktarılamaz; nedeni düğmenin yanında yazar. Sunucu da aynı kuralı uygular. */
  const blocked = d.clips.length ? null : 'Dışa aktarmak için önce klip ekleyin'
  const sheetCls = 'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[72] max-lg:h-[min(54dvh,520px)] max-lg:rounded-t-2xl max-lg:border-t max-lg:shadow-[0_-12px_32px_rgb(9_16_28/0.28)] max-lg:pb-[env(safe-area-inset-bottom)]'

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Video düzenleyici" data-kurgu-v2="" onKeyDown={trap} className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[rgb(var(--bg-muted))] text-[rgb(var(--color-text))] !outline-none max-lg:pt-[env(safe-area-inset-top)] max-lg:pl-[env(safe-area-inset-left)] max-lg:pr-[env(safe-area-inset-right)]">
      <header data-kurgu="ust" className="flex h-14 shrink-0 items-center gap-1 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 sm:gap-2 sm:px-3">
        {preview ? (
          <>
            <p className="min-w-0 flex-1 truncate px-2 text-[15px] font-semibold">{d.title}</p>
            <Button icon={X} onClick={() => setPreview(false)}>Önizlemeyi kapat</Button>
          </>
        ) : (
          <>
            <button type="button" onClick={c.onLeave} aria-label="Geri dön" title="Geri dön" className="st-btn st-btn-ghost px-2.5 max-lg:min-w-11">
              <ArrowLeft aria-hidden="true" /> <span className="max-md:hidden">{m ? 'MERCEK' : 'Geri dön'}</span>
            </button>
            <span aria-hidden="true" className="h-6 w-px bg-[rgb(var(--color-border))] max-md:hidden" />
            <div className="flex min-w-0 flex-1 items-center gap-x-3 max-md:flex-col max-md:items-start">
              <input
                value={d.title}
                maxLength={TITLE_MAX}
                onChange={(e) => c.edit('title', (x) => ({ ...x, title: e.target.value }))}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                aria-label="Proje adı"
                style={{ width: `${Math.min(40, Math.max(8, Math.round(d.title.length * 0.95) + 2))}ch` }}
                className="h-9 min-w-0 max-w-full truncate rounded-lg border border-transparent bg-transparent px-2 text-[15px] font-semibold text-[rgb(var(--color-text))] hover:border-[rgb(var(--color-border))] focus:border-[rgb(var(--border-strong))] max-md:-my-2.5 max-lg:h-11"
              />
              <span className="flex shrink-0 items-center gap-1.5 max-md:px-2">
                {c.save.status === 'saving' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[rgb(var(--color-muted))]" aria-hidden="true" /> : c.save.status === 'saved' && c.save.created ? <Check className="h-3.5 w-3.5 text-[rgb(var(--st-ok))]" aria-hidden="true" /> : null}
                <DraftStatusText state={c.save} className="text-[12px] leading-4 sm:text-[13px]" />
              </span>
              {p.mercek ? <span className="st-meta shrink-0 max-lg:hidden">senaryo v{p.mercek.revision}</span> : null}
              {p.newsVideo ? <Pill tone="warn" className="max-lg:hidden">Haberin videosu</Pill> : null}
              <NewsContextLink newsId={p.linkedNewsId} label="Haberi aç" className="max-xl:hidden" />
              <NewsContextMenu newsId={p.linkedNewsId} />
            </div>
            <IconButton icon={resolvedTheme === 'dark' ? Sun : Moon} label={resolvedTheme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'} onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')} className="max-lg:hidden" />
            <span aria-hidden="true" className="mx-1 h-6 w-px bg-[rgb(var(--color-border))] max-md:hidden" />
            <div className="contents max-md:hidden">
              <RatioMenu value={d.aspect} onChange={c.setAspect} />
              <Button icon={Eye} onClick={() => setPreview(true)} disabled={!d.clips.length} className="max-md:hidden">Önizleme</Button>
            </div>
            <span className="md:hidden">
              <OverflowMenu items={[{ label: 'Önizleme', icon: Eye, disabled: !d.clips.length, onSelect: () => setPreview(true) }, { label: 'Oran ve proje ayarları', icon: SlidersHorizontal, onSelect: () => (c.setSel(null), setSheet('inspect')) }, { label: prefs.guides ? 'Güvenli alanı gizle' : 'Güvenli alanı göster', icon: Frame, onSelect: () => prefer({ guides: !prefs.guides }) }, { label: resolvedTheme === 'dark' ? 'Açık tema' : 'Koyu tema', icon: resolvedTheme === 'dark' ? Sun : Moon, onSelect: () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark') }]} />
            </span>
            {blocked ? <span id="kurgu-disa-neden" className="whitespace-nowrap text-[13px] text-[rgb(var(--st-warn))] max-lg:hidden">{blocked}</span> : null}
            <button type="button" onClick={c.openExport} disabled={!!blocked} aria-describedby={blocked ? 'kurgu-disa-neden' : undefined} title={blocked ?? undefined} aria-label="Dışa aktar" className="st-btn st-btn-primary max-lg:hidden">
              <Download aria-hidden="true" /> <span>Dışa aktar</span>
            </button>
          </>
        )}
      </header>
      <DraftNotice state={c.save} leaving={c.leaving} {...c.notice} />

      <div className="flex min-h-0 flex-1 max-lg:flex-col-reverse">
        {preview || sheet ? null : <PhoneFooter c={phone} undo={c.undo} redo={c.redo} canUndo={c.canUndo} canRedo={c.canRedo} onLayers={() => openTool('layers')} onInspect={() => setSheet('inspect')} onExport={c.openExport} blocked={blocked} />}
        <ToolRail tools={tools} tool={tool} open={panelOpen} onPick={(id) => (id === tool ? setPanelOpen((x) => !x) : (setPanelOpen(true), openTool(id)))} className={cn('max-lg:hidden', preview && '!hidden')} />
        <ToolNav tools={phoneTools} tool={tool} open={sheet === 'tool'} onPick={pickTool} className={cn('bg-[rgb(var(--color-card))] lg:hidden', sheet && 'pb-[env(safe-area-inset-bottom)]', preview && 'hidden')} />

        {/* telefonda tabaka açıkken çizelge gizlenir, tuval tabakanın üstünde tam görünür */}
        <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:flex-row', sheet && 'max-lg:pb-[calc(min(54dvh,520px)-56px)]')}>
          <div className="flex min-h-0 flex-1">
            <section aria-label={toolName} data-kurgu="panel" className={cn('min-h-0 shrink-0 flex-col border-r border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] lg:w-[272px] min-[1440px]:w-[300px]', panelOpen ? 'lg:flex' : 'lg:hidden', sheet === 'tool' ? 'flex' : 'hidden', preview && '!hidden', sheetCls)}>
              <PaneHead title={toolName} icon={PanelLeftClose} label="Sol paneli kapat" onHide={() => setPanelOpen(false)} onClose={() => setSheet(null)} />
              <div key={tool} onClickCapture={go} className="st-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">{tool === 'cut' ? <CutPanel {...phone} /> : tool === 'layers' ? <LayersPanel {...phone} /> : panel}</div>
            </section>

            <section aria-label="Tuval" data-kurgu="orta" className="flex min-h-0 min-w-0 flex-1 flex-col">
              {preview ? null : (
                <div data-kurgu="baslik" className="flex h-8 shrink-0 items-center justify-center gap-2 overflow-hidden px-3 text-[13px] text-[rgb(var(--color-body))] max-lg:hidden">
                  <span className="truncate font-semibold">Önizleme • {d.aspect === 'original' ? 'Orijinal oran' : d.aspect}{chapter ? ` • bölüm ${String(chapter.no).padStart(2, '0')}` : ''}</span>
                  {shown?.kind === 'REPRESENTATIVE' ? <Pill tone="warn">Temsilî görüntü</Pill> : shown?.source ? <span className="st-pill st-pill-info min-w-0"><span className="truncate">Kaynak: {shown.source}</span></span> : null}
                </div>
              )}
              {c.player(o)}
              <Transport t={t} total={c.total + c.hold} playing={playing} disabled={!d.clips.length} onToggle={() => c.setPlaying((x) => !x)} onSeek={seek} o={o} onFull={() => setPreview(true)} onZoom={setZoom} onGuides={() => prefer({ guides: !prefs.guides })} onVolume={setVolume} />
            </section>

            <section aria-label="Özellikler" data-kurgu="ozellik" className={cn('min-h-0 shrink-0 flex-col border-l border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]', prefs.inspector ? 'lg:w-[280px] min-[1440px]:w-[300px]' : 'lg:w-12', sheet === 'inspect' ? 'flex' : 'hidden', preview ? '!hidden' : 'lg:flex', sheetCls)}>
              {prefs.inspector ? null : (
                <div className="flex justify-center pt-1.5 max-lg:hidden">
                  <IconButton icon={PanelRightOpen} label="Özellikler panelini aç" aria-expanded={false} onClick={() => prefer({ inspector: true })} />
                </div>
              )}
              <div className={cn('flex min-h-0 flex-1 flex-col', !prefs.inspector && 'lg:hidden')}>
                <PaneHead title={onSlot ? 'Uygun görüntüler' : inspectorTitle(d, sel)} icon={PanelRightClose} label="Özellikler panelini daralt" onHide={() => prefer({ inspector: false })} onClose={() => setSheet(null)} />
                <div className="st-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  {finder ?? (
                    <>
                      {m?.current && sel?.kind === 'clip' ? <div className="border-b border-[rgb(var(--border-subtle))] px-4 py-3"><Button size="sm" icon={Search} onClick={() => m.setFinding(true)}>Görüntüyü değiştir</Button></div> : null}
                      {props}
                    </>
                  )}
                </div>
              </div>
            </section>
          </div>

          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Çizelge yüksekliği"
            aria-valuenow={Math.round(prefs.tl)}
            tabIndex={0}
            title="Sürükleyerek yüksekliği ayarlayın; çift tıklayınca sıfırlanır"
            onPointerDown={resize}
            onKeyDown={nudge}
            onDoubleClick={() => (wide() ? prefer({ tl: 0 }) : setPhoneTl(0))}
            className={cn('max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:hidden group flex h-4 shrink-0 cursor-row-resize touch-none items-center justify-center border-y border-[rgb(var(--color-border))] bg-[rgb(var(--bg-subtle))] lg:h-3', sheet && 'max-lg:hidden', preview && '!hidden')}
          >
            <span className="h-1 w-14 rounded-full bg-[rgb(var(--border-strong))] group-hover:bg-[rgb(var(--color-brand))]" />
          </div>
          <section
            aria-label="Zaman çizelgesi"
            data-kurgu="cizelge"
            className={cn('flex shrink-0 flex-col max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:!h-auto max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:w-[54%] max-lg:[@media(max-height:640px)]:!h-[132px] max-lg:h-[clamp(168px,var(--mtl),max(168px,calc(100dvh-366px)))] lg:h-[clamp(168px,var(--tl),max(168px,calc(100dvh-302px)))]', sheet && 'max-lg:hidden', preview && '!hidden')}
            style={{ '--mtl': phoneTl ? `${phoneTl}px` : 'clamp(186px, 33dvh, 286px)', '--tl': prefs.tl ? `${prefs.tl}px` : 'clamp(264px, 31dvh, 340px)' } as CSSProperties}
          >
            <Timeline
              lead={(
                <>
                  <IconButton icon={playing ? Pause : Play} label={playing ? 'Duraklat (Boşluk)' : 'Oynat (Boşluk)'} disabled={!d.clips.length} onClick={() => c.setPlaying((x) => !x)} />
                  <span className="mr-1 whitespace-nowrap text-[13px] tabular-nums text-[rgb(var(--color-body))]">{fmt(t)} / {fmt(c.total + c.hold)}</span>
                  <button type="button" onClick={c.undo} disabled={!c.canUndo} title="Geri al (Ctrl+Z)" className="st-btn st-btn-ghost st-btn-sm px-2"><Undo2 aria-hidden="true" /><span className="max-2xl:sr-only">Geri al</span></button>
                  <button type="button" onClick={c.redo} disabled={!c.canRedo} title="Yinele (Ctrl+Shift+Z)" className="st-btn st-btn-ghost st-btn-sm px-2"><Redo2 aria-hidden="true" /><span className="max-2xl:sr-only">İleri al</span></button>
                </>
              )}
              chapters={chapters}
              solo={solo}
              onSolo={setSolo}
              d={d}
              assets={c.assets}
              tl={c.tl}
              hold={c.hold}
              t={t}
              playing={playing}
              zoom={tlZoom}
              setZoom={setTlZoom}
              snap={prefs.snap}
              setSnap={(snap) => prefer({ snap })}
              sel={sel}
              setSel={c.setSel}
              onSeek={seek}
              change={c.change}
              live={c.live}
              pushHistory={c.pushHistory}
              onSplit={c.split}
              onTrim={c.trimTo}
              onDuplicate={c.duplicate}
              onDelete={c.removeSel}
              onCrop={() => target && c.crop(target.id)}
              canCrop={!!target}
              onTransition={transition}
              onDropAsset={(id, at) => {
                const a = c.assets.get(id)
                if (a) c.addClip(a, at)
              }}
              onDropFiles={c.dropFiles}
              uploads={c.uploads}
              onOpenClip={setOpened}
              tall={wide() ? prefs.tl > 420 : phoneTl > 300}
              onTall={(on) => (wide() ? prefer({ tl: on ? tlTall() : 0 }) : setPhoneTl(on ? tlTall() : 0))}
              onAddMedia={() => openTool('media')}
              slots={m ? { empty: m.empty, current: m.current, grave: m.studio.data?.grave ?? null, onNext: m.next, onFill: (key, id) => { const x = c.assets.get(id); if (x) m.place(key, x) }, onFiles: m.placeFiles, onSwap: m.swap } : null}
              onInspect={() => setSheet((x) => (x === 'inspect' ? null : 'inspect'))}
            />
          </section>
        </div>
      </div>
      {(() => {
        const k = opened ? d.clips.find((x) => x.id === opened) : null
        const a = k ? c.assets.get(k.assetId) : null
        return k && a && a.source !== 'slot' ? <ClipView key={k.id} clip={k} asset={a} fixed={!!m && !!k.slot} onClose={() => setOpened(null)} onApply={(inMs, outMs) => c.change((x) => ({ ...x, clips: x.clips.map((v) => (v.id === k.id ? { ...v, inMs, outMs } : v)) }))} /> : null
      })()}
      {c.dialogs}
    </div>
  )
}

/** Masaüstünde panel daralır, telefonda alttan açılan tabaka kapanır. */
function ToolNav({ tools, tool, open, onPick, className }: { tools: typeof ALL_TOOLS; tool: Tool; open: boolean; onPick: (id: Tool) => void; className?: string }) {
  return (
    <nav aria-label="Araçlar" data-kurgu="ray" className={cn('shrink-0 overflow-x-auto scrollbar-hide', className)}>
      <ul className="flex min-w-full w-max px-1">
        {tools.map(({ id, label, icon: Icon }) => {
          const on = open && tool === id
          return (
            <li key={id} className="flex-1">
              <button type="button" onClick={() => onPick(id)} aria-pressed={on} className={cn('relative flex h-14 w-full flex-col items-center justify-center gap-1 whitespace-nowrap px-[3px] text-[12px] tracking-[-0.01em] font-medium leading-4 max-lg:min-w-[60px]', on ? 'text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
                <Icon className={cn('h-5 w-5', on && 'text-[rgb(var(--st-brand-ink))]')} aria-hidden="true" />
                {label}
                {on ? <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[rgb(var(--color-brand))]" /> : null}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
/** Geniş ekranda dikey araç şeridi (Master Talimat s.13). Etkin araca yeniden basınca panel kapanır, tuval genişler. */
function ToolRail({ tools, tool, open, onPick, className }: { tools: typeof ALL_TOOLS; tool: Tool; open: boolean; onPick: (id: Tool) => void; className?: string }) {
  return (
    <nav aria-label="Araçlar" data-kurgu="ray" className={cn('w-[68px] shrink-0 overflow-y-auto border-r border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] scrollbar-hide', className)}>
      <ul className="flex flex-col gap-0.5 p-1">
        {tools.map(({ id, label, icon: Icon }) => {
          const on = tool === id
          return (
            <li key={id}>
              <button type="button" onClick={() => onPick(id)} aria-pressed={on} aria-expanded={on ? open : undefined} className={cn('flex h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-lg text-[12px] font-medium leading-4 [@media(max-height:800px)]:h-11', on ? 'bg-[rgb(var(--color-brand))] text-white' : 'text-[rgb(var(--color-body))] hover:bg-[rgb(var(--color-surface))]')}>
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                {label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
function PaneHead({ title, icon, label, onHide, onClose }: { title: string; icon?: LucideIcon; label?: string; onHide?: () => void; onClose: () => void }) {
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[rgb(var(--border-subtle))] pl-4 pr-1.5">
      <h2 className="min-w-0 truncate text-[15px] font-semibold text-[rgb(var(--color-text))]">{title}</h2>
      {icon ? <IconButton icon={icon} label={label ?? ''} aria-expanded onClick={onHide} className="max-lg:hidden" /> : null}
      <IconButton icon={X} label="Kapat" onClick={onClose} className="lg:hidden" />
    </div>
  )
}

function RatioIcon({ a }: { a: Aspect }) {
  const r = a === 'original' ? 1 : RATIO[a]
  return <span aria-hidden="true" className={cn('shrink-0 rounded-[3px] border-[1.5px] border-current', a === 'original' && 'border-dashed')} style={{ height: r >= 1 ? 18 / r : 18, width: r >= 1 ? 18 : 18 * r }} />
}
function RatioMenu({ value, onChange }: { value: Aspect; onChange: (a: Aspect) => void }) {
  return (
    <Popover
      label="Video oranı"
      trigger={({ open, toggle, ref }) => (
        <button ref={ref} type="button" onClick={toggle} aria-haspopup="listbox" aria-expanded={open} aria-label={`Video oranı: ${ASPECT_LABEL[value]}`} title="Video oranı" className="st-btn st-btn-secondary px-3 max-md:hidden">
          <RatioIcon a={value} /> {value === 'original' ? 'Orijinal' : value} <ChevronDown className="!h-4 !w-4 text-[rgb(var(--color-muted))]" aria-hidden="true" />
        </button>
      )}
    >
      {(close) => (
        <div role="listbox" aria-label="Video oranı" className="w-56">
          {ASPECTS.map((a) => (
            <button key={a} type="button" role="option" aria-selected={a === value} onClick={() => (onChange(a), close())} className="st-menu-item">
              <span className="flex w-5 justify-center"><RatioIcon a={a} /></span>
              <span className="flex-1">{ASPECT_LABEL[a]}</span>
              {a === value ? <Check className="!text-[rgb(var(--color-brand))]" aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}
