'use client'

/**
 * KURGU (telefon) — «Kes» ve «Katmanlar» panelleri ile alttaki sabit bölüm.
 * Çizelgede sürükleyerek yapılan işlerin düğmeli karşılığıdır; durum ve kurallar KurguEditor'dedir.
 */
import { ArrowLeft, ArrowLeftToLine, ArrowRight, ArrowRightToLine, Captions, Copy, Crop, Film, Layers, Music, Redo2, Scissors, SlidersHorizontal, Trash2, Type, Undo2, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { clipMs, MUSIC_LABEL, type AudioKind, type EditAsset } from '@/lib/edit/editProject'
import { fmt, type Draft, type Sel, type TL } from './shared'
import { isMuted, muteTrack } from './trackSound'

const AUDIO: Record<AudioKind, string> = { voice: 'Seslendirme', music: 'Müzik', sfx: 'Ses efekti' }
/** Susturmadan önceki düzeyler (panel kapanıp açılınca da hatırlanır) */
const levels = new Map<string, number>()
const swap = <T,>(list: T[], a: number, b: number): T[] => {
  const next = [...list]
  ;[next[a], next[b]] = [next[b]!, next[a]!]
  return next
}

export interface PhoneCtl {
  d: Draft
  assets: Map<string, EditAsset>
  tl: TL
  sel: Sel
  setSel: (s: Sel) => void
  seek: (ms: number) => void
  change: (fn: (x: Draft) => Draft) => void
  split: () => void
  trimTo: (side: 'left' | 'right') => void
  duplicate: () => void
  removeSel: () => void
  cropTarget: (() => void) | null
  /** MERCEK: sıra anlatıma bağlı, elle değişmez */
  synced: boolean
}

export const selName = ({ d, sel, assets }: Pick<PhoneCtl, 'd' | 'sel' | 'assets'>): { kind: string; name: string; ms: number | null } | null => {
  if (!sel) return null
  if (sel.kind === 'clip') {
    const i = d.clips.findIndex((x) => x.id === sel.id)
    const c = d.clips[i]
    return c ? { kind: `${i + 1}. klip`, name: assets.get(c.assetId)?.name ?? 'Medya', ms: clipMs(c) } : null
  }
  if (sel.kind === 'text') {
    const x = d.texts.find((k) => k.id === sel.id)
    return x ? { kind: x.style === 'altyazi' ? 'Altyazı' : 'Metin', name: x.text, ms: x.endMs - x.startMs } : null
  }
  const a = d.audio.find((k) => k.id === sel.id)
  return a ? { kind: AUDIO[a.kind], name: a.text ?? (a.music ? MUSIC_LABEL[a.music] : AUDIO[a.kind]), ms: null } : null
}

function Act({ icon: Icon, label, off, danger, onClick }: { icon: LucideIcon; label: string; off?: boolean; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={off} onClick={onClick} className={cn('flex min-h-[52px] items-center gap-2.5 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 text-left text-[14px] font-medium leading-tight disabled:opacity-40', danger && 'text-[rgb(var(--st-err))]')}>
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" /> {label}
    </button>
  )
}

export function CutPanel(c: PhoneCtl) {
  const now = selName(c)
  const i = c.sel?.kind === 'clip' ? c.d.clips.findIndex((x) => x.id === c.sel!.id) : -1
  const move = (to: number) => c.change((x) => ({ ...x, clips: swap(x.clips, i, to) }))
  return (
    <div className="space-y-3 p-4">
      <p className="text-[14px] text-[rgb(var(--color-body))]">{now ? <><b>{now.kind}</b> · {now.name}</> : 'Seçili parça yok; işlemler oynatma çizgisindeki klibe uygulanır.'}</p>
      <div className="grid grid-cols-2 gap-2">
        <Act icon={Scissors} label="Çizgiden böl" off={!c.d.clips.length} onClick={c.split} />
        <Act icon={Crop} label="Çerçeveyi kırp" off={!c.cropTarget} onClick={() => c.cropTarget?.()} />
        <Act icon={ArrowLeftToLine} label="Çizginin solunu kırp" off={!c.d.clips.length} onClick={() => c.trimTo('left')} />
        <Act icon={ArrowRightToLine} label="Çizginin sağını kırp" off={!c.d.clips.length} onClick={() => c.trimTo('right')} />
        <Act icon={ArrowLeft} label="Klibi öne al" off={i <= 0 || c.synced} onClick={() => move(i - 1)} />
        <Act icon={ArrowRight} label="Klibi sona al" off={i < 0 || i >= c.d.clips.length - 1 || c.synced} onClick={() => move(i + 1)} />
        <Act icon={Copy} label="Çoğalt" off={!c.sel} onClick={c.duplicate} />
        <Act icon={Trash2} label="Sil" danger off={!c.sel} onClick={c.removeSel} />
      </div>
    </div>
  )
}

export function LayersPanel(c: PhoneCtl) {
  const mute = (kind: AudioKind, on: boolean) => {
    if (on) for (const a of c.d.audio) if (a.kind === kind && a.volume) levels.set(a.id, a.volume)
    c.change((x) => ({ ...x, audio: muteTrack(x.audio, kind, on, levels) }))
  }
  const row = (key: string, Icon: LucideIcon, name: string, at: number, end: number, s: NonNullable<Sel>) => (
    <li key={key}>
      <button type="button" aria-pressed={c.sel?.id === s.id} onClick={() => (c.setSel(s), c.seek(at + 1))} className={cn('flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left', c.sel?.id === s.id && 'bg-[rgb(var(--color-surface))] shadow-[inset_3px_0_0_rgb(var(--color-brand))]')}>
        <Icon className="h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
        <span className="min-w-0 flex-1"><span className="block truncate text-[14px]">{name}</span><span className="block text-[13px] tabular-nums text-[rgb(var(--color-muted))]">{fmt(at)} – {fmt(end)}</span></span>
      </button>
    </li>
  )
  const texts = (caption: boolean) => c.d.texts.filter((x) => (x.style === 'altyazi') === caption).map((x) => row(x.id, caption ? Captions : Type, x.text, x.startMs, x.endMs, { kind: 'text', id: x.id }))
  const total = c.tl.total
  const groups: Array<{ name: string; rows: ReactNode[]; audio?: AudioKind }> = [
    { name: 'Klipler', rows: c.d.clips.map((x, i) => row(x.id, Film, `${i + 1}. ${c.assets.get(x.assetId)?.name ?? 'Medya'}`, c.tl.starts[i]!, c.tl.ends[i]!, { kind: 'clip', id: x.id })) },
    { name: 'Metin ve üst katman', rows: texts(false) },
    { name: 'Altyazı', rows: texts(true) },
    ...(['voice', 'music', 'sfx'] as const).map((k) => ({ name: AUDIO[k], audio: k, rows: c.d.audio.filter((x) => x.kind === k).map((x) => row(x.id, Music, x.text ?? (x.music ? MUSIC_LABEL[x.music] : AUDIO[k]), x.startMs, x.endMs ?? total, { kind: 'audio' as const, id: x.id })) })),
  ]
  return (
    <div className="pb-4">
      {groups.filter((g) => g.rows.length).map((g) => {
        const muted = g.audio ? isMuted(c.d.audio, g.audio) : false
        return (
          <section key={g.name} className="border-b border-[rgb(var(--border-subtle))] last:border-0">
            <div className="flex min-h-11 items-center gap-2 pl-4 pr-2">
              <h3 className="flex-1 text-[13px] font-semibold text-[rgb(var(--color-muted))]">{g.name} · {g.rows.length}</h3>
              {g.audio ? (
                <button type="button" aria-pressed={muted} onClick={() => mute(g.audio!, !muted)} className="flex min-h-11 items-center gap-2 px-2 text-[14px] font-medium">
                  {muted ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />} {muted ? 'Sesi aç' : 'Sustur'}
                </button>
              ) : null}
            </div>
            <ul>{g.rows}</ul>
          </section>
        )
      })}
      {c.d.clips.length + c.d.texts.length + c.d.audio.length ? null : <p className="p-4 text-[14px] text-[rgb(var(--color-muted))]">Projede henüz katman yok.</p>}
    </div>
  )
}

/** Çipler, seçili parça ve sabit ana eylem. */
export function PhoneFooter({ c, undo, redo, canUndo, canRedo, onLayers, onInspect, onExport, blocked }: { c: PhoneCtl; undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean; onLayers: () => void; onInspect: () => void; onExport: () => void; blocked: string | null }) {
  const now = selName(c)
  const chip = 'flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[rgb(var(--color-surface))] px-2.5 text-[14px] font-medium disabled:opacity-40'
  return (
    <div data-kurgu="alt" className="shrink-0 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] lg:hidden max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:flex max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:items-center max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:gap-2">
      <div className="mb-2 flex items-center gap-1.5 max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:mb-0 max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:min-w-0 max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:flex-1">
        <button type="button" onClick={undo} disabled={!canUndo} aria-label="Geri al" className={cn(chip, 'min-w-11 justify-center')}><Undo2 className="h-5 w-5" aria-hidden="true" /><span className="max-[359px]:sr-only">Geri al</span></button>
        <button type="button" onClick={redo} disabled={!canRedo} aria-label="İleri al" className={cn(chip, 'min-w-11 justify-center')}><Redo2 className="h-5 w-5" aria-hidden="true" /></button>
        <button type="button" onClick={onLayers} className={chip}><Layers className="h-5 w-5" aria-hidden="true" /> Katmanlar</button>
        <button type="button" onClick={onInspect} aria-label={now ? `Seçili: ${now.kind}. Özellikleri aç` : 'Proje ayarları'} className={cn(chip, 'min-w-0 flex-1 justify-between')}>
          <span className="truncate">{now ? `${now.kind}${now.ms ? ` · ${(now.ms / 1000).toFixed(1).replace('.', ',')} sn` : ''}` : 'Ayarlar'}</span><SlidersHorizontal className="h-5 w-5 shrink-0" aria-hidden="true" />
        </button>
      </div>
      {blocked ? <p id="kurgu-tel-neden" className="mb-1.5 max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:mb-0 text-[13px] text-[rgb(var(--st-warn))]">{blocked}</p> : null}
      <button type="button" onClick={onExport} disabled={!!blocked} aria-describedby={blocked ? 'kurgu-tel-neden' : undefined} className="h-12 w-full max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:w-auto max-lg:[@media(orientation:landscape)_and_(max-height:480px)]:px-6 rounded-xl bg-[rgb(var(--color-brand))] text-[16px] font-semibold text-white disabled:opacity-45">Önizle / dışa aktar</button>
    </div>
  )
}
