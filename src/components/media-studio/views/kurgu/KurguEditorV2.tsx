'use client'

/**
 * KURGU V2 — profesyonel editör yerleşimi (tam ekran odak modu).
 *   Üst çubuk · sol araç rayı + panel · orta tuval · sağ özellikler · alt çok katmanlı çizelge.
 * Durum, kayıt, geri alma ve sunucu işlemleri KurguEditor'dedir; burada yalnız yerleşim ve pencere tercihleri tutulur.
 * 1024 px altında: tuval üstte, çizelge altta, araçlar en altta; araç ve özellik panelleri alttan açılır.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type MouseEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { ArrowLeft, Captions, Check, ChevronDown, Download, Eye, Film, LayoutTemplate, Loader2, Music, PanelLeftClose, PanelRightClose, PanelRightOpen, Redo2, SlidersHorizontal, Sparkles, Type, Undo2, X, Zap, type LucideIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import type { SaverState } from '@/lib/drafts/draftSaver'
import { ASPECTS, ASPECT_LABEL, TITLE_MAX, type Aspect, type EditAsset, type EditProject, type MusicPreset, type TextItem, type TextStyle, type VideoClip } from '@/lib/edit/editProject'
import type { Sticker } from '@/lib/edit/stickers'
import type { TextPreset } from '@/lib/edit/textPresets'
import { autoEffects } from '@/lib/edit/videoEffects'
import type { ReelTemplateId } from '@/lib/reels/reelTemplates'
import { DraftNotice, DraftStatusText } from '@/components/admin/drafts/DraftStatus'
import { Button, IconButton, OverflowMenu, Pill, Popover } from '../../ui'
import { Transport, type CanvasOptions } from './Canvas'
import { Inspector, inspectorTitle, type Edit } from './Inspector'
import { AiPanel, CaptionPanel, EffectsPanel, TemplatesPanel, TextPanel, type AiTab, type FxTab, type TextTab } from './Panels'
import { Timeline } from './Timeline'
import { RATIO, withEffect, type Draft, type Sel, type TL } from './shared'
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
  edit: Edit
  live: (d: Draft) => void
  pushHistory: (d: Draft) => void
  split: () => void
  trimTo: (side: 'left' | 'right') => void
  removeSel: () => void
  duplicate: () => void
  addClip: (a: EditAsset, at?: number) => void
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
  dialogs: ReactNode
}

type Tool = 'media' | 'text' | 'caption' | 'audio' | 'template' | 'effect' | 'ai'
const TOOLS: Array<{ id: Tool; label: string; short?: string; icon: LucideIcon }> = [
  { id: 'media', label: 'Medya', icon: Film },
  { id: 'text', label: 'Metin', icon: Type },
  { id: 'caption', label: 'Altyazı', icon: Captions },
  { id: 'audio', label: 'Ses', icon: Music },
  { id: 'template', label: 'Şablonlar', short: 'Şablon', icon: LayoutTemplate },
  { id: 'effect', label: 'Efektler', short: 'Efekt', icon: Zap },
  { id: 'ai', label: 'AI araçları', short: 'AI', icon: Sparkles },
]

interface Prefs {
  panel: boolean
  inspector: boolean
  /** 0 = ekran yüksekliğine göre */
  tl: number
  guides: boolean
  snap: boolean
}
const PREFS: Prefs = { panel: true, inspector: true, tl: 0, guides: false, snap: true }
const PREFS_KEY = 'nh_studio_kurgu'
const TL_MIN = 168
/** Tuvale her zaman en az ~190 px kalır. */
const tlMax = () => Math.max(TL_MIN, window.innerHeight - 56 - 8 - 48 - 190)
const wide = () => window.matchMedia('(min-width: 1024px)').matches

export function KurguEditorV2(c: KurguCtl) {
  const { p, d, sel, t, playing } = c
  const root = useRef<HTMLDivElement>(null)
  const [prefs, setPrefs] = useState<Prefs>(PREFS)
  const [tool, setTool] = useState<Tool>('media')
  const [sheet, setSheet] = useState<null | 'tool' | 'inspect'>(null)
  const [preview, setPreview] = useState(false)
  const [tlZoom, setTlZoom] = useState(60)
  const [zoom, setZoom] = useState(1)
  const [volume, setVolume] = useState(1)
  const [textTab, setTextTab] = useState<TextTab>('sablon')
  const [fxTab, setFxTab] = useState<FxTab>('efekt')
  const [aiTab, setAiTab] = useState<AiTab>('video')
  /** Son çizimdeki işlevler: oynatma sırasında paneller yeniden çizilmeden güncel işleve ulaşır. */
  const act = useRef(c)
  act.current = c

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<Prefs> | null
      if (v) setPrefs((x) => ({ panel: v.panel ?? x.panel, inspector: v.inspector ?? x.inspector, tl: Number(v.tl) || 0, guides: v.guides === true, snap: v.snap !== false }))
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
    if (wide()) prefer({ panel: true })
    else setSheet('tool')
  }, [prefer])
  const pickTool = (id: Tool) => {
    if (wide()) {
      if (id === tool) prefer({ panel: !prefs.panel })
      else openTool(id)
    } else if (sheet === 'tool' && id === tool) setSheet(null)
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
    const move = (ev: PointerEvent) => {
      h = Math.round(Math.min(tlMax(), Math.max(TL_MIN, h0 + y0 - ev.clientY)))
      setPrefs((x) => ({ ...x, tl: h }))
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      prefer({ tl: h })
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
    prefer({ tl: Math.min(tlMax(), Math.max(TL_MIN, Math.round(h + dir * 24))) })
  }

  const openFx = useCallback((tab: FxTab) => (setFxTab(tab), openTool('effect')), [openTool])
  const openText = useCallback((tab: TextTab) => (setTextTab(tab), openTool('text')), [openTool])
  const transition = useCallback((id: string) => (act.current.setSel({ kind: 'clip', id }), openFx('gecis')), [openFx])

  const selText = sel?.kind === 'text' ? d.texts.find((x) => x.id === sel.id) ?? null : null
  const target = c.targetClip
  // oynatma her karede çizer; ağır paneller yalnız içeriği değişince yenilenir
  const shownT = (tool === 'audio' || tool === 'caption') && !playing ? t : 0
  const panel = useMemo(() => {
    const a = () => act.current
    const clips = (id: string | undefined, fn: (x: VideoClip, i: number) => VideoClip, all: boolean) => a().change((x) => ({ ...x, clips: x.clips.map((k, i) => (all || k.id === id ? fn(k, i) : k)) }))
    switch (tool) {
      case 'media':
        return a().mediaPanel
      case 'audio':
        return a().audioPanel
      case 'text':
        return <TextPanel tab={textTab} setTab={setTextTab} selText={selText} onAdd={(s) => a().addText(s)} onPreset={(x) => a().pickPreset(x)} onSticker={(x) => a().pickSticker(x)} />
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
        return (
          <EffectsPanel
            tab={fxTab}
            setTab={setFxTab}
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
            onTransition={(tr, all) => clips(target?.id, (k, i) => (i ? { ...k, transition: tr } : k), all)}
            onFilter={(f, all) => clips(target?.id, (k) => ({ ...k, filter: f }), all)}
          />
        )
      case 'template':
        return <TemplatesPanel linkFor={a().templateLink} />
      case 'ai':
        return <AiPanel tab={aiTab} setTab={setAiTab} avatar={a().avatarPanel} />
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, d, p, selText, target, textTab, fxTab, aiTab, shownT, seek])
  const props = useMemo(
    () => <Inspector p={p} d={d} assets={act.current.assets} sel={sel} total={act.current.total} edit={(k, fn) => act.current.edit(k, fn)} onCrop={(id) => act.current.crop(id)} onOpenEffects={openFx} onOpenTexts={openText} />,
    [p, d, sel, openFx, openText],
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
    onSelect: (s) => c.setSel(s),
    onMoveClip: (id, posX, posY) => c.edit(`${id}:yer`, (x) => ({ ...x, clips: x.clips.map((k) => (k.id === id ? { ...k, posX, posY } : k)) })),
    onSizeText: (id, size) => c.edit(`${id}:size`, (x) => ({ ...x, texts: x.texts.map((k) => (k.id === id ? { ...k, size } : k)) })),
    onAddMedia: () => openTool('media'),
    onAddText: () => (c.addText('baslik'), openText('temel')),
  }
  const toolName = TOOLS.find((x) => x.id === tool)!.label
  const hideIf = (v: boolean) => (v ? 'lg:hidden' : 'lg:flex')
  const sheetCls = 'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[72] max-lg:h-[min(54dvh,520px)] max-lg:rounded-t-2xl max-lg:border-t max-lg:shadow-[0_-12px_32px_rgb(9_16_28/0.28)] max-lg:pb-[env(safe-area-inset-bottom)]'

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Video düzenleyici" data-kurgu-v2="" onKeyDown={trap} className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[rgb(var(--bg-muted))] text-[rgb(var(--color-text))] !outline-none">
      <header data-kurgu="ust" className="flex h-14 shrink-0 items-center gap-1 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 sm:gap-2 sm:px-3">
        {preview ? (
          <>
            <p className="min-w-0 flex-1 truncate px-2 text-[15px] font-semibold">{d.title}</p>
            <Button icon={X} onClick={() => setPreview(false)}>Önizlemeyi kapat</Button>
          </>
        ) : (
          <>
            <button type="button" onClick={c.onLeave} aria-label="Geri dön" title="Geri dön" className="st-btn st-btn-ghost px-2.5">
              <ArrowLeft aria-hidden="true" /> <span className="max-md:hidden">Geri dön</span>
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
                className="h-9 min-w-0 max-w-full truncate rounded-lg border border-transparent bg-transparent px-2 text-[15px] font-semibold text-[rgb(var(--color-text))] hover:border-[rgb(var(--color-border))] focus:border-[rgb(var(--border-strong))] max-md:h-6"
              />
              <span className="flex shrink-0 items-center gap-1.5 max-md:px-2">
                {c.save.status === 'saving' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[rgb(var(--color-muted))]" aria-hidden="true" /> : c.save.status === 'saved' && c.save.created ? <Check className="h-3.5 w-3.5 text-[rgb(var(--st-ok))]" aria-hidden="true" /> : null}
                <DraftStatusText state={c.save} className="text-[12px] leading-4 sm:text-[13px]" />
              </span>
              {p.newsVideo ? <Pill tone="warn" className="max-lg:hidden">Haberin videosu</Pill> : null}
              <NewsContextLink newsId={p.linkedNewsId} label="Haberi aç" className="max-xl:hidden" />
              <NewsContextMenu newsId={p.linkedNewsId} />
            </div>
            <IconButton icon={Undo2} label="Geri al (Ctrl+Z)" disabled={!c.canUndo} onClick={c.undo} />
            <IconButton icon={Redo2} label="Yinele (Ctrl+Shift+Z)" disabled={!c.canRedo} onClick={c.redo} />
            <span aria-hidden="true" className="mx-1 h-6 w-px bg-[rgb(var(--color-border))] max-md:hidden" />
            <div className="contents max-md:hidden">
              <RatioMenu value={d.aspect} onChange={(aspect) => c.change((x) => (x.aspect === aspect ? x : { ...x, aspect }))} />
              <Button icon={Eye} onClick={() => setPreview(true)} disabled={!d.clips.length} className="max-md:hidden">Önizleme</Button>
            </div>
            <span className="md:hidden">
              <OverflowMenu items={[{ label: 'Önizleme', icon: Eye, disabled: !d.clips.length, onSelect: () => setPreview(true) }, { label: 'Oran ve proje ayarları', icon: SlidersHorizontal, onSelect: () => (c.setSel(null), setSheet('inspect')) }]} />
            </span>
            <button type="button" onClick={c.openExport} aria-label="Dışa aktar" className="st-btn st-btn-primary max-sm:w-10 max-sm:px-0">
              <Download aria-hidden="true" /> <span className="max-sm:hidden">Dışa aktar</span>
            </button>
          </>
        )}
      </header>
      <DraftNotice state={c.save} leaving={c.leaving} {...c.notice} />

      <div className="flex min-h-0 flex-1 max-lg:flex-col-reverse">
        <nav aria-label="Araçlar" data-st-nav="" data-kurgu="ray" className={cn('shrink-0 bg-[rgb(var(--st-navy))] max-lg:pb-[env(safe-area-inset-bottom)] lg:w-[84px] lg:overflow-y-auto lg:py-2', preview && 'hidden')}>
          <ul className="grid grid-cols-7 lg:flex lg:flex-col lg:gap-1 lg:px-2">
            {TOOLS.map(({ id, label, short, icon: Icon }) => {
              const on = tool === id
              return (
                <li key={id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => pickTool(id)}
                    aria-label={label}
                    aria-pressed={on}
                    data-off={(!prefs.panel && on) || undefined}
                    className={cn('relative flex h-14 w-full flex-col items-center justify-center gap-1 whitespace-nowrap text-[12px] font-medium leading-4 lg:h-[60px] lg:rounded-lg', on ? cn('text-white lg:bg-[rgb(var(--st-navy-active))]', sheet === 'tool' && 'max-lg:bg-[rgb(var(--st-navy-active))]') : 'text-[rgb(var(--st-navy-text))] hover:bg-[rgb(var(--st-navy-hover))]')}
                  >
                    {on ? <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-[rgb(var(--color-brand))] max-lg:hidden" /> : null}
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    <span className="lg:hidden">{short ?? label}</span>
                    <span className="max-lg:hidden">{label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* telefonda tabaka açıkken çizelge gizlenir, tuval tabakanın üstünde tam görünür */}
        <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', sheet && 'max-lg:pb-[calc(min(54dvh,520px)-56px)]')}>
          <div className="flex min-h-0 flex-1">
            <section aria-label={toolName} data-kurgu="panel" className={cn('min-h-0 shrink-0 flex-col border-r border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] lg:w-[300px] min-[1440px]:w-[328px]', sheet === 'tool' ? 'flex' : 'hidden', preview ? '!hidden' : hideIf(!prefs.panel), sheetCls)}>
              <PaneHead title={toolName} icon={PanelLeftClose} label={`${toolName} panelini daralt`} onHide={() => prefer({ panel: false })} onClose={() => setSheet(null)} />
              <div key={tool} onClickCapture={go} className="st-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">{panel}</div>
            </section>

            <section aria-label="Tuval" data-kurgu="orta" className="flex min-h-0 min-w-0 flex-1 flex-col">
              {c.player(o)}
              <Transport t={t} total={c.total + c.hold} playing={playing} disabled={!d.clips.length} onToggle={() => c.setPlaying((x) => !x)} onSeek={seek} o={o} onZoom={setZoom} onGuides={() => prefer({ guides: !prefs.guides })} onVolume={setVolume} />
            </section>

            <section aria-label="Özellikler" data-kurgu="ozellik" className={cn('min-h-0 shrink-0 flex-col border-l border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]', prefs.inspector ? 'lg:w-[300px] min-[1440px]:w-[320px]' : 'lg:w-12', sheet === 'inspect' ? 'flex' : 'hidden', preview ? '!hidden' : 'lg:flex', sheetCls)}>
              {prefs.inspector ? null : (
                <div className="flex justify-center pt-1.5 max-lg:hidden">
                  <IconButton icon={PanelRightOpen} label="Özellikler panelini aç" aria-expanded={false} onClick={() => prefer({ inspector: true })} />
                </div>
              )}
              <div className={cn('flex min-h-0 flex-1 flex-col', !prefs.inspector && 'lg:hidden')}>
                <PaneHead title={inspectorTitle(d, sel)} icon={PanelRightClose} label="Özellikler panelini daralt" onHide={() => prefer({ inspector: false })} onClose={() => setSheet(null)} />
                <div className="st-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">{props}</div>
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
            onDoubleClick={() => prefer({ tl: 0 })}
            className={cn('group hidden h-2 shrink-0 cursor-row-resize touch-none items-center justify-center border-y border-[rgb(var(--color-border))] bg-[rgb(var(--bg-subtle))]', !preview && 'lg:flex')}
          >
            <span className="h-0.5 w-10 rounded-full bg-[rgb(var(--border-strong))] group-hover:bg-[rgb(var(--color-brand))]" />
          </div>
          <section
            aria-label="Zaman çizelgesi"
            data-kurgu="cizelge"
            className={cn('flex shrink-0 flex-col max-lg:h-[min(236px,38dvh)] max-lg:border-t max-lg:border-[rgb(var(--color-border))] lg:h-[clamp(168px,var(--tl),max(168px,calc(100dvh-302px)))]', sheet && 'max-lg:hidden', preview && '!hidden')}
            style={{ '--tl': prefs.tl ? `${prefs.tl}px` : 'clamp(264px, 31dvh, 340px)' } as CSSProperties}
          >
            <Timeline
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
              onAddMedia={() => openTool('media')}
              onInspect={() => setSheet((x) => (x === 'inspect' ? null : 'inspect'))}
            />
          </section>
        </div>
      </div>
      {c.dialogs}
    </div>
  )
}

/** Masaüstünde panel daralır, telefonda alttan açılan tabaka kapanır. */
function PaneHead({ title, icon, label, onHide, onClose }: { title: string; icon: LucideIcon; label: string; onHide: () => void; onClose: () => void }) {
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[rgb(var(--border-subtle))] pl-4 pr-1.5">
      <h2 className="min-w-0 truncate text-[15px] font-semibold text-[rgb(var(--color-text))]">{title}</h2>
      <IconButton icon={icon} label={label} aria-expanded onClick={onHide} className="max-lg:hidden" />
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
