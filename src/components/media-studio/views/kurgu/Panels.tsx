'use client'

/** KURGU V2 — sol panelin içerikleri. Medya, ses ve avatar işleri kendi bileşenlerinde yürür; buradakiler yalnız görünümdür. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Captions, Check, Cpu, FileText, Film, ImageIcon, Loader2, Mic, Music, Newspaper, Play, Plus, Sparkles, Trash2, Upload, Wand2, X, Zap } from 'lucide-react'
import toast from 'react-hot-toast'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import { audioLenMs, FILTERS, FILTER_LABEL, MAX_TEXTS, MUSIC_LABEL, MUSIC_PRESETS, SFX, SFX_LABEL, TEXT_STYLES, TEXT_STYLE_LABEL, TRANSITIONS, TRANSITION_LABEL, TRANSITION_MAX_MS, TRANSITION_MIN_MS, type EditAsset, type EditProject, type FilterPreset, type MusicPreset, type Sfx, type TextItem, type TextStyle, type Transition, type VideoClip } from '@/lib/edit/editProject'
import { STICKERS, STICKER_CATEGORIES, type Sticker, type StickerCategory } from '@/lib/edit/stickers'
import { TEXT_PRESETS, TEXT_PRESET_CATEGORIES, type TextPreset, type TextPresetCategory } from '@/lib/edit/textPresets'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES, effectPreviewUrl, videoEffect, type VideoEffectCategory } from '@/lib/edit/videoEffects'
import { GALLERY_GROUPS, GALLERY_ITEMS, foldTr, galleryGroupOf, templateClipUrl, templatePreviewUrl, type GalleryGroup, type GalleryItem } from '@/lib/reels/templateGallery'
import { isReelTemplateId, type ReelTemplateId } from '@/lib/reels/reelTemplates'
import { StickerCanvas } from '@/components/admin/video/StickerPanel'
import { PresetThumb, useTextPresetFonts } from '@/components/admin/video/TextPresetPanel'
import { HoverClip } from '@/components/admin/video/HoverClip'
import { Button, Drawer, EmptyState, ErrorState, Field, Note, Pill, Progress, SearchInput, Segmented, Skeleton, Thumb, Toggle } from '../../ui'
import { Range, TextButton } from './controls'
import { listen } from './scoreAudio'
import { buildCaptions, isCaption, splitCaptions } from './captions'
import { CSS_FILTER, fmt, textLook, type ClonePending, type Draft, type NewsHit } from './shared'

export const PANEL = 'flex flex-col gap-3 p-4'
const trIncludes = (hay: string, q: string) => hay.toLocaleLowerCase('tr-TR').includes(q.trim().toLocaleLowerCase('tr-TR'))

/** Arama + kategori: bütün galeriler aynı süzgeci kullanır. */
function Filter<T extends string>({ q, setQ, ph, cat, setCat, cats, label }: { q: string; setQ: (v: string) => void; ph: string; cat: T; setCat: (v: T) => void; cats: ReadonlyArray<{ id: T; label: string }>; label: string }) {
  return (
    <div className="flex flex-col gap-2">
      <SearchInput value={q} onChange={setQ} placeholder={ph} />
      <select aria-label={label} className="st-input" value={cat} onChange={(e) => setCat(e.target.value as T)}>
        {cats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </div>
  )
}
/** Uzun listeler parça parça gösterilir. */
function usePage(size: number, key: string) {
  const [n, setN] = useState(size)
  useEffect(() => setN(size), [key, size])
  return { n, more: () => setN((v) => v + size) }
}
const More = ({ left, onClick }: { left: number; onClick: () => void }) => (left > 0 ? <Button size="sm" onClick={onClick}>{left} tane daha göster</Button> : null)

/* ── Medya ─────────────────────────────────────────────────────────────── */
export type MediaTab = 'project' | 'device' | 'library' | 'news'
export function MediaPanel({ p, visual, sub, setSub, uploads, upload, onAdd, addLibrary, news }: { p: EditProject; visual: EditAsset[]; sub: MediaTab; setSub: (v: MediaTab) => void; uploads: Record<string, number>; upload: (f: FileList | null) => Promise<void>; onAdd: (a: EditAsset) => void; addLibrary: (id: string) => Promise<void>; news: ReactNode }) {
  const file = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const up = Object.entries(uploads)
  return (
    <div className={PANEL}>
      <Segmented label="Medya kaynağı" className="w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1.5" value={sub} onChange={setSub} options={[{ id: 'project', label: 'Projede' }, { id: 'library', label: 'Kütüphane' }, { id: 'device', label: 'Yükle' }]} />
      <button type="button" aria-pressed={sub === 'news'} onClick={() => setSub(sub === 'news' ? 'project' : 'news')} className="st-row"><Newspaper className="h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" /><span className="min-w-0"><span className="block text-[14px] font-semibold text-[rgb(var(--color-text))]">Kaynak haber</span><span className="st-meta block">Haberin görüntüsü ve videosu</span></span></button>
      {up.length ? (
        <ul className="flex flex-col gap-2" aria-label="Yüklenenler">
          {up.map(([n, pct]) => (
            <li key={n}>
              <p className="st-meta mb-1 flex justify-between gap-2"><span className="truncate">{n}</span><span className="tabular-nums">%{pct}</span></p>
              <Progress value={pct} label={`${n} yükleniyor`} />
            </li>
          ))}
        </ul>
      ) : null}
      {sub === 'project' ? (
        visual.length ? (
          <>
            <ul className="grid grid-cols-2 gap-2">
              {visual.map((a) => (
                <li key={a.id}>
                  <button type="button" draggable onDragStart={(e) => (e.dataTransfer.setData('text/kurgu-medya', a.id), (e.dataTransfer.effectAllowed = 'copy'))} onClick={() => onAdd(a)} aria-label={`${a.name} — çizelgeye ekle`} title={`${a.name} — çizelgeye ekle`} className="st-tile group w-full">
                    <Thumb src={a.posterUrl ?? (a.kind === 'image' ? a.url : null)} icon={a.kind === 'video' ? Film : ImageIcon} className="aspect-video w-full">
                      {a.kind === 'video' && !a.posterUrl ? <video src={`${a.url}#t=0.5`} muted preload="metadata" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" /> : null}
                      <span className="absolute bottom-1.5 right-1.5 rounded bg-[rgb(9_16_28/0.8)] px-1.5 text-[12px] font-medium leading-5 tabular-nums text-white">{a.kind === 'video' ? (a.durationMs ? fmt(a.durationMs).replace(/\.\d$/, '') : 'Video') : 'Görsel'}</span>
                      <span className="absolute left-1.5 top-1.5 hidden h-6 w-6 items-center justify-center rounded-md bg-[rgb(var(--color-brand))] text-white group-hover:flex group-focus-visible:flex"><Plus className="h-4 w-4" aria-hidden="true" /></span>
                    </Thumb>
                    <span className="block truncate px-2 py-1.5 text-[12px] text-[rgb(var(--color-body))]">{a.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="st-meta">Tıklayınca sona eklenir; istediğiniz yere eklemek için çizelgeye sürükleyin.</p>
          </>
        ) : (
          <EmptyState compact icon={Film} title="Projede medya yok" text="Cihazdan yükleyin, kütüphaneden ya da bir haberden seçin." action={<Button size="sm" icon={Upload} onClick={() => setSub('device')}>Yükle</Button>} />
        )
      ) : null}
      {sub === 'device' ? (
        <>
          <input ref={file} type="file" accept="video/*,image/*" multiple hidden onChange={(e) => (void upload(e.target.files), (e.target.value = ''))} />
          <button
            type="button"
            onClick={() => file.current?.click()}
            onDragOver={(e) => e.dataTransfer.types.includes('Files') && (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => (e.preventDefault(), setOver(false), void upload(e.dataTransfer.files))}
            className={cn('flex flex-col items-center gap-1.5 rounded-xl border border-dashed px-4 py-10 text-center', over ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-[rgb(var(--border-strong))] hover:border-[rgb(var(--color-brand))]')}
          >
            <Upload className="mb-1 h-6 w-6 text-[rgb(var(--color-muted))]" aria-hidden="true" />
            <span className="text-[14px] font-semibold text-[rgb(var(--color-text))]">Dosya seçin ya da bırakın</span>
            <span className="st-meta">Video en fazla 200 MB, görsel 50 MB</span>
          </button>
        </>
      ) : null}
      {sub === 'library' ? <LibraryList onPick={addLibrary} /> : null}
      {sub === 'news' ? news : null}
      <span className="sr-only">{p.assets.length} medya</span>
    </div>
  )
}

type LibItem = { id: string; title: string; status: string; rightsStatus: string; durationMs: number | null; posterPublicUrl?: string | null; thumbnailUrl?: string | null }
/** ReelsVideoPicker ile aynı ölçüt: yalnız hakkı onaylı ve hazır videolar (sunucu da ayrıca denetler). */
const LIB_STATUS = new Set(['READY', 'PROCESSING', 'PLAYBACK_READY'])
const LIB_RIGHTS = new Set(['OWNED', 'LICENSED', 'PARTNER', 'PERMISSION_GRANTED'])
/** Hakkı onaylı ve hazır kütüphane videoları. */
export function useLibrary() {
  const [items, setItems] = useState<LibItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setError(null)
    setItems(null)
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch('/api/admin/videos/library?pageSize=50', { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      const body = (await res.json()) as { items?: LibItem[]; error?: string }
      if (!res.ok) throw new Error(body.error || 'Video kütüphanesi açılamadı')
      setItems((body.items ?? []).filter((i) => LIB_STATUS.has(i.status) && LIB_RIGHTS.has(i.rightsStatus)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Video kütüphanesi açılamadı')
    }
  }, [])
  useEffect(() => void load(), [load])
  return { items, error, load }
}
function LibraryList({ onPick }: { onPick: (id: string) => Promise<void> }) {
  const { items, error, load } = useLibrary()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  if (error) return <ErrorState compact text={error} onRetry={() => void load()} />
  const shown = items?.filter((i) => trIncludes(i.title ?? '', q))
  return (
    <>
      <SearchInput value={q} onChange={setQ} placeholder="Videolarda ara" />
      {!shown ? <Rows /> : shown.length ? (
        <ul className="flex flex-col gap-1">
          {shown.map((i) => (
            <li key={i.id}>
              <button type="button" disabled={!!busy} onClick={async () => (setBusy(i.id), await onPick(i.id), setBusy(null))} className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-[rgb(var(--color-surface))] disabled:opacity-60">
                <Thumb src={i.posterPublicUrl ?? i.thumbnailUrl} icon={Film} className="h-12 w-20 shrink-0 rounded-md" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13px] font-medium leading-[18px] text-[rgb(var(--color-text))]">{i.title || 'Adsız video'}</span>
                  <span className="st-meta tabular-nums">{i.durationMs ? fmt(i.durationMs).replace(/\.\d$/, '') : 'Süre yok'} · {i.rightsStatus === 'OWNED' ? 'NaHaber' : 'Lisanslı'}</span>
                </span>
                {busy === i.id ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-label="Ekleniyor" /> : <Plus className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact icon={Film} title={q ? 'Eşleşen video yok' : 'Kullanılabilir video yok'} text={q ? undefined : 'Yalnız kullanım hakkı onaylı ve hazır videolar listelenir.'} />
      )}
    </>
  )
}
const Rows = () => <div className="flex flex-col gap-2" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>

export function NewsView({ q, setQ, items, busy, pick }: { q: string; setQ: (v: string) => void; items: NewsHit[] | null; busy: string | null; pick: (id: string) => void }) {
  return (
    <>
      <SearchInput value={q} onChange={setQ} placeholder="Haber ara" />
      {items === null ? <Rows /> : items.length ? (
        <ul className="flex flex-col gap-1">
          {items.map((n) => (
            <li key={n.newsId}>
              <button type="button" disabled={!!busy} onClick={() => pick(n.newsId)} className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-[rgb(var(--color-surface))] disabled:opacity-60">
                <Thumb src={n.imageUrl} icon={Newspaper} className="h-12 w-20 shrink-0 rounded-md" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13px] font-medium leading-[18px] text-[rgb(var(--color-text))]">{n.title}</span>
                  <span className="st-meta">{n.hasVideo ? 'Video ve görsel' : 'Görsel'}</span>
                </span>
                {busy === n.newsId ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-label="Ekleniyor" /> : <Plus className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact icon={Newspaper} title="Haber bulunamadı" />
      )}
    </>
  )
}
/* ── Metin ve çıkartma ─────────────────────────────────────────────────── */
export type TextTab = 'sablon' | 'temel' | 'cikartma'
export function TextPanel({ tab, setTab, selText, onAdd, onPreset, onSticker }: { tab: TextTab; setTab: (t: TextTab) => void; selText: TextItem | null; onAdd: (s: TextStyle) => void; onPreset: (p: TextPreset) => void; onSticker: (s: Sticker) => void }) {
  const fonts = useTextPresetFonts()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<'tumu' | TextPresetCategory>('tumu')
  const [sq, setSq] = useState('')
  const [scat, setScat] = useState<'tumu' | StickerCategory>('tumu')
  const presets = useMemo(() => TEXT_PRESETS.filter((x) => (cat === 'tumu' || x.category === cat) && trIncludes(`${x.label} ${x.sample}`, q)), [cat, q])
  const stickers = useMemo(() => STICKERS.filter((x) => (scat === 'tumu' || x.category === scat) && trIncludes(`${x.label} ${x.tags ?? ''}`, sq)), [scat, sq])
  const a = usePage(24, `${cat}|${q}`)
  const b = usePage(48, `${scat}|${sq}`)
  return (
    <div className={PANEL}>
      {tab === 'cikartma' ? null : <Segmented label="Metin türü" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={tab} onChange={setTab} options={[{ id: 'sablon', label: 'Şablon' }, { id: 'temel', label: 'Temel' }]} />}
      {tab === 'temel' ? (
        <ul className="flex flex-col gap-2">
          {TEXT_STYLES.map((s) => (
            <li key={s}>
              <button type="button" onClick={() => onAdd(s)} className="st-tile flex w-full items-center">
                <span className="flex h-14 w-[132px] shrink-0 items-center justify-center bg-[rgb(var(--st-navy-active))] px-2"><span className="truncate text-[14px]" style={textLook({ style: s, color: '#FFFFFF' })}>{s === 'altbant' ? 'SON DAKİKA' : s === 'etiket' ? 'CANLI' : s === 'altyazi' ? 'Altyazı' : 'Başlık'}</span></span>
                <span className="min-w-0 flex-1 truncate px-3 text-[13px] font-semibold text-[rgb(var(--color-text))]">{TEXT_STYLE_LABEL[s]}</span>
                <Plus className="mr-3 h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : tab === 'sablon' ? (
        <>
          <Filter label="Yazı şablonu kategorisi" q={q} setQ={setQ} ph="Yazı şablonu ara" cat={cat} setCat={setCat} cats={[{ id: 'tumu', label: 'Tüm yazı şablonları' }, ...TEXT_PRESET_CATEGORIES]} />
          <p className="st-meta">{selText && !selText.sticker ? 'Seçili yazıya uygulanır.' : 'Oynatma çizgisine yeni yazı eklenir.'}</p>
          <ul className="grid grid-cols-2 gap-2">
            {presets.slice(0, a.n).map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => onPreset(x)} aria-pressed={selText?.preset === x.id} title={x.label} className="st-tile w-full">
                  <span className="flex h-[84px] items-center justify-center bg-[rgb(var(--st-navy-active))]"><PresetThumb p={x} fontsReady={fonts} /></span>
                  <span className="block truncate px-2 py-1.5 text-[12px] font-medium text-[rgb(var(--color-body))]">{x.label}</span>
                </button>
              </li>
            ))}
          </ul>
          {presets.length ? <More left={presets.length - a.n} onClick={a.more} /> : <EmptyState compact icon={FileText} title="Eşleşen şablon yok" />}
        </>
      ) : (
        <>
          <Filter label="Çıkartma kategorisi" q={sq} setQ={setSq} ph="Çıkartma ara" cat={scat} setCat={setScat} cats={[{ id: 'tumu', label: 'Tüm çıkartmalar' }, ...STICKER_CATEGORIES]} />
          <p className="st-meta">{selText?.sticker ? 'Seçili çıkartma değiştirilir.' : 'Oynatma çizgisine 3 saniyelik eklenir.'}</p>
          <ul className="grid grid-cols-3 gap-2">
            {stickers.slice(0, b.n).map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onSticker(s)} aria-pressed={selText?.sticker === s.id} title={s.label} className="st-tile flex w-full flex-col items-center">
                  <span className="flex h-[72px] w-full items-center justify-center overflow-hidden bg-[rgb(225_230_238)]"><StickerCanvas id={s.id} size={Math.min(52, 72 / (s.w / 100))} fontsReady={fonts} /></span>
                  <span className="w-full truncate px-1.5 py-1 text-center text-[12px] text-[rgb(var(--color-body))]">{s.label}</span>
                </button>
              </li>
            ))}
          </ul>
          {stickers.length ? <More left={stickers.length - b.n} onClick={b.more} /> : <EmptyState compact icon={Sparkles} title="Eşleşen çıkartma yok" />}
        </>
      )}
    </div>
  )
}

/* ── Altyazı ───────────────────────────────────────────────────────────── */
export function CaptionPanel({ d, assets, t, total, selId, onSelect, onAdd, onText, onRemove }: { d: Draft; assets: Map<string, EditAsset>; t: number; total: number; selId: string | null; onSelect: (x: TextItem) => void; onAdd: (items: TextItem[], replace: boolean) => void; onText: (id: string, text: string) => void; onRemove: (id: string) => void }) {
  const [text, setText] = useState('')
  const caps = d.texts.filter(isCaption).sort((a, b) => a.startMs - b.startMs)
  const voices = d.audio.filter((a) => a.kind === 'voice' && a.text)
  const other = d.texts.length - caps.length
  const make = (source: string, from: number, to: number | null, replace: boolean) => {
    const r = buildCaptions(splitCaptions(source), Math.round(from), to === null ? null : Math.round(to), replace ? other : d.texts.length)
    if (!r.items.length) return void toast.error(`Projede en fazla ${MAX_TEXTS} yazı olabilir`)
    onAdd(r.items, replace)
    if (r.dropped) toast(`${r.dropped} satır eklenmedi: projede en fazla ${MAX_TEXTS} yazı olabilir`)
    else toast.success(`${r.items.length} altyazı eklendi`)
  }
  return (
    <div className={PANEL}>
      <Field label="Altyazı metni" hint="Uzun cümleler kelime aralarından bölünür, videonun kalan süresine yayılır.">
        <textarea rows={4} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} className="st-input" placeholder="Metni yazın ya da yapıştırın" />
      </Field>
      <Button icon={Captions} disabled={!text.trim()} onClick={() => (make(text, t, total > t ? total : null, false), setText(''))}>{fmt(t)} anından ekle</Button>
      {voices.length ? (
        <div className="flex flex-col gap-2 border-t border-[rgb(var(--border-subtle))] pt-3">
          <Button icon={Mic} onClick={() => {
            // bölünmüş ya da hızı değişmiş ses: her parça kendi yerine
            const items: TextItem[] = []
            let dropped = 0
            for (const v of [...voices].sort((x, y) => x.startMs - y.startMs)) {
              const len = audioLenMs(v, assets.get(v.assetId ?? '')?.durationMs ?? null)
              const r = buildCaptions(splitCaptions(v.text!), v.startMs, len === null ? null : Math.round(v.startMs + len), other + items.length)
              items.push(...r.items)
              dropped += r.dropped
            }
            if (!items.length) return void toast.error(`Projede en fazla ${MAX_TEXTS} yazı olabilir`)
            onAdd(items, caps.length > 0)
            if (dropped) toast(`${dropped} satır eklenmedi: projede en fazla ${MAX_TEXTS} yazı olabilir`)
            else toast.success(`${items.length} altyazı eklendi`)
          }}>{caps.length ? 'Seslendirmeden yeniden oluştur' : 'Seslendirmeden oluştur'}</Button>
          <p className="st-meta">Zamanlar metnin uzunluğuna göre yaklaşık hesaplanır.</p>
        </div>
      ) : null}
      <div className="flex items-center justify-between border-t border-[rgb(var(--border-subtle))] pt-3">
        <h3 className="st-h3">Altyazılar</h3>
        <span className="st-meta tabular-nums">{caps.length}</span>
      </div>
      {caps.length ? (
        <ul className="flex flex-col gap-1">
          {caps.map((x) => (
            <li key={x.id} className={cn('flex items-start gap-1 rounded-lg p-1.5', selId === x.id ? 'bg-[rgb(var(--st-info-soft))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
              <button type="button" onClick={() => onSelect(x)} aria-label={`${fmt(x.startMs)} anına git`} className="h-9 w-14 shrink-0 rounded-md text-[12px] font-semibold tabular-nums text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--color-text))]">{fmt(x.startMs)}</button>
              <textarea rows={Math.max(1, Math.ceil(x.text.length / 26))} aria-label={`${fmt(x.startMs)} altyazısı`} value={x.text} onFocus={() => onSelect(x)} onChange={(e) => onText(x.id, e.target.value)} className="min-h-9 min-w-0 flex-1 resize-none rounded-md border border-transparent bg-transparent px-2 py-2 text-[13px] leading-[18px] text-[rgb(var(--color-text))] focus:border-[rgb(var(--color-border))] focus:bg-[rgb(var(--color-card))]" />
              <button type="button" onClick={() => onRemove(x.id)} aria-label="Altyazıyı sil" title="Sil" className="st-icon-btn"><Trash2 aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="st-meta">Henüz altyazı yok.</p>
      )}
    </div>
  )
}

/* ── Ses ───────────────────────────────────────────────────────────────── */
export function AudioPanel({ score, noVoice, tab, setTab, music, onMusic, onSfx, text, setText, rate, setRate, pending, dropPending, isClone, busy, t, onVoice, onClone, voices }: { score: ReactNode; noVoice?: boolean; tab: 'music' | 'sfx' | 'voice'; setTab: (v: 'music' | 'sfx' | 'voice') => void; music: MusicPreset | null; onMusic: (m: MusicPreset) => void; onSfx: (s: Sfx) => void; text: string; setText: (v: string) => void; rate: number; setRate: (v: number) => void; pending: ClonePending[]; dropPending: (jobId: string) => void; isClone: boolean; busy: boolean; t: number; onVoice: () => void; onClone: () => void; voices: ReactNode }) {
  const ready = text.trim().length >= 3
  return (
    <div className={PANEL}>
      <Segmented label="Ses türü" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={tab} onChange={setTab} options={[{ id: 'music' as const, label: 'Müzik', icon: Music }, { id: 'sfx' as const, label: 'Efekt', icon: Zap }, ...(noVoice ? [] : [{ id: 'voice' as const, label: 'Seslendirme', icon: Mic }])]} />
      {tab === 'music' ? (
        <>
          {score}
          <h3 className="st-h3">Hazır müzikler</h3>
          <ul className="flex flex-col gap-1">
            {MUSIC_PRESETS.map((m) => {
              const on = music === m
              return (
                <li key={m}>
                  <button type="button" aria-pressed={on} onClick={() => onMusic(m)} className={cn('flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] font-medium', on ? 'bg-[rgb(var(--st-info-soft))] text-[rgb(var(--st-info))]' : 'text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')}>
                    <Music className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1">{MUSIC_LABEL[m]}</span>
                    {on ? <Check className="h-4 w-4" aria-label="Projede" /> : <Plus className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden="true" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      ) : tab === 'sfx' ? (
        <>
          <p className="st-meta">{fmt(t)} anına eklenir.</p>
          <ul className="flex flex-col gap-1">
            {SFX.map((s) => (
              <li key={s} className="flex items-center gap-1">
                <button type="button" onClick={() => listen(`/api/reels/sfx/${s}`)} aria-label={`${SFX_LABEL[s]}: dinle`} title="Dinle" className="st-icon-btn"><Play aria-hidden="true" /></button>
                <button type="button" onClick={() => onSfx(s)} className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 text-left text-[14px] font-medium text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]">
                  <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{SFX_LABEL[s]}</span>
                  <Plus className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <Field label="Okunacak metin" hint={<span className="tabular-nums">{fmt(t)} anından başlar · {text.length} / 1500</span>}>
            <textarea rows={5} value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} className="st-input" placeholder="Antalya’da sabah saatlerinde başlayan yağış…" />
          </Field>
          {isClone ? (
            <Note tone="warn">Klon ses kendi GPU sunucumuzda üretilir. Kapalıysa açılması yaklaşık 5 dakika sürer ve ücretlidir.</Note>
          ) : (
            <Range label="Konuşma hızı" value={rate} min={0.8} max={1.3} step={0.05} digits={2} unit="×" onChange={setRate} />
          )}
          <Button icon={isClone ? Cpu : Mic} busy={busy} disabled={!ready} onClick={isClone ? onClone : onVoice}>{isClone ? 'Klon sesle üret (ücretli)' : 'Seslendir ve ekle'}</Button>
          {pending.length ? (
            <ul className="flex flex-col gap-2" aria-label="Klon seslendirme işleri">
              {pending.map((x) => (
                <li key={x.jobId} className="flex items-start gap-2 rounded-lg bg-[rgb(var(--color-surface))] p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[rgb(var(--color-text))]">{x.text}</p>
                    <p className="st-meta mt-0.5">
                      {x.status === 'sirada' ? 'Sırada; sunucu açılıyor olabilir' : x.status === 'calisiyor' ? `${x.message ?? 'Üretiliyor'} · %${Math.round(x.progress * 100)}` : x.status === 'hazir' ? 'Hazır; ses katmanına ekleniyor' : x.status === 'hata' ? [x.error ?? 'Üretilemedi', x.fix].filter(Boolean).join('. ') : x.status}
                    </p>
                  </div>
                  {x.status === 'hata' ? <button type="button" aria-label="Listeden kaldır" onClick={() => dropPending(x.jobId)} className="st-icon-btn -m-1"><X aria-hidden="true" /></button> : <Loader2 className="mt-0.5 h-4 w-4 animate-spin text-[rgb(var(--color-muted))]" aria-hidden="true" />}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="border-t border-[rgb(var(--border-subtle))] pt-3">{voices}</div>
        </>
      )}
    </div>
  )
}

/* ── Efekt, geçiş, filtre ──────────────────────────────────────────────── */
export type FxTab = 'efekt' | 'gecis' | 'filtre'
const FIRST: Transition[] = ['fade', 'none', 'fadeblack', 'smoothleft']
const ORDERED_TRANSITIONS: Transition[] = [...FIRST, ...TRANSITIONS.filter((t) => !FIRST.includes(t))]
export function EffectsPanel({ ms, onMs, onWatch, before, grave, onNarrate, sound, onSound, tab, clips, target, asset, onEffect, onAuto, onTransition, onFilter }: { /** geçişin süresi */ ms: number; onMs: (ms: number) => void; /** kesimi biraz öncesinden oynatır */ onWatch: () => void; before: EditAsset | null; /** ağır konu: sakin geçiş, ses efekti kendiliğinden kapalı */ grave: boolean; onNarrate: (sound: boolean) => void; /** seçili geçişin sesi */ sound: Sfx | null; onSound: (s: Sfx | null) => void; tab: FxTab; clips: VideoClip[]; target: VideoClip | null; asset: EditAsset | null; onEffect: (id: string | null, all: boolean) => void; onAuto: () => void; onTransition: (t: Transition, all: boolean) => void; onFilter: (f: FilterPreset, all: boolean) => void }) {
  const [withSound, setWithSound] = useState(!grave)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<'tumu' | VideoEffectCategory>('tumu')
  const list = useMemo(() => VIDEO_EFFECTS.filter((e) => (cat === 'tumu' || e.category === cat) && trIncludes(`${e.label} ${e.desc}`, q)), [cat, q])
  const page = usePage(18, `${cat}|${q}`)
  const i = target ? clips.findIndex((c) => c.id === target.id) : -1
  const cur = videoEffect(target?.effect)
  const thumb = asset?.posterUrl ?? (asset?.kind === 'image' ? asset.url : null)
  const where = target ? `${i + 1}. klibe uygulanır.` : 'Önce çizelgeye bir klip ekleyin.'
  return (
    <div className={PANEL}>
      {tab === 'efekt' ? (
        <>
          <Button icon={Wand2} disabled={!clips.length} onClick={onAuto}>Tüm kliplere otomatik efekt</Button>
          <Filter label="Efekt kategorisi" q={q} setQ={setQ} ph="Efekt ara" cat={cat} setCat={setCat} cats={[{ id: 'tumu', label: 'Tüm efektler' }, ...VIDEO_EFFECT_CATEGORIES]} />
          <div className="flex min-h-8 items-center justify-between gap-2">
            <p className="st-meta min-w-0 truncate">{cur ? `${i + 1}. klipte: ${cur.label}` : where}</p>
            {cur ? <TextButton onClick={() => onEffect(null, false)}>Kaldır</TextButton> : null}
          </div>
          {cur && clips.length > 1 ? <Button size="sm" onClick={() => onEffect(cur.id, true)}>Tüm kliplere uygula</Button> : null}
          <ul className="grid grid-cols-3 gap-2">
            {list.slice(0, page.n).map((e) => (
              <li key={e.id}>
                <button type="button" disabled={!target} aria-pressed={target?.effect === e.id} title={e.desc} onClick={() => onEffect(e.id, false)} className="st-tile w-full disabled:opacity-50">
                  <HoverClip poster={effectPreviewUrl(e.id, 'jpg')} clip={effectPreviewUrl(e.id)} alt="" className="aspect-[4/5] w-full bg-[rgb(var(--st-navy))]" />
                  <span className="block truncate px-1.5 py-1 text-[12px] font-medium text-[rgb(var(--color-body))]">{e.label}</span>
                </button>
              </li>
            ))}
          </ul>
          {list.length ? <More left={list.length - page.n} onClick={page.more} /> : <EmptyState compact icon={Zap} title="Eşleşen efekt yok" />}
          {clips.some((c) => c.effect) ? <TextButton onClick={() => onEffect(null, true)}>Tüm efektleri kaldır</TextButton> : null}
        </>
      ) : tab === 'gecis' ? (
        <>
          <section className="flex flex-col gap-2 border-b border-[rgb(var(--border-subtle))] pb-4">
            <Button variant="primary" icon={Wand2} disabled={clips.length < 2} onClick={() => onNarrate(withSound)}>Anlatıma uygun geçişler</Button>
            <Toggle label="Ses efektleri de eklensin" checked={withSound} onChange={setWithSound} />
            <p className="st-meta">{grave ? 'Ağır konu: yalnız sakin geçişler ve kısık, yumuşak sesler kullanılır.' : 'Cümle sürerken düz kesilir; cümle bitince yumuşak, bölüm ya da konu dönünce güçlü geçiş ve ses konur.'} Şu anki geçişlerin yerine geçer, geri alınabilir.</p>
          </section>
          <h3 className="st-h3">Geçiş ayarları</h3>
          {i > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="st-meta">Seçili kesim: {i}. klipten {i + 1}. klibe.</p>
              <div className="grid grid-cols-2 gap-2">
                {([['Önce', before], ['Sonra', asset]] as const).map(([l, a]) => <figure key={l} className="min-w-0"><Thumb src={a?.posterUrl ?? (a?.kind === 'image' ? a.url : null)} icon={a?.kind === 'video' ? Film : ImageIcon} className="aspect-video w-full rounded-lg" /><figcaption className="st-meta mt-1 truncate">{l}: {a?.name ?? 'medya yok'}</figcaption></figure>)}
              </div>
              <Button icon={Play} onClick={onWatch}>Kesimi oynat</Button>
            </div>
          ) : <p className="st-meta">Geçiş için ikinci ya da sonraki bir klibi seçin.</p>}
          <ul className="grid grid-cols-2 gap-2">
            {ORDERED_TRANSITIONS.map((tr) => (
              <li key={tr}>
                <button type="button" disabled={i < 1} aria-pressed={i > 0 && target?.transition === tr} onClick={() => onTransition(tr, false)} className="st-chip h-11 w-full justify-center disabled:opacity-45">{TRANSITION_LABEL[tr]}</button>
              </li>
            ))}
          </ul>
          <Range label="Süre" value={ms} min={TRANSITION_MIN_MS} max={TRANSITION_MAX_MS} step={50} k={0.001} digits={2} unit="sn" disabled={i < 1 || target?.transition === 'none'} onChange={(v) => onMs(Math.round(v))} />
          <p className="st-meta">Geçiş, iki klibin de yarısından uzun olamaz; kısa klipte kendiliğinden kısalır.</p>
          <Button disabled={i < 1 || clips.length < 3} onClick={() => target && onTransition(target.transition, true)}>Tüm kliplere uygula</Button>
          <Field label="Bu geçişin sesi">
            <select className="st-input" disabled={i < 1} value={sound ?? ''} onChange={(e) => { const s = (e.target.value || null) as Sfx | null; onSound(s); if (s) listen(`/api/reels/sfx/${s}`) }}>
              <option value="">Sessiz</option>
              {SFX.map((s) => <option key={s} value={s}>{SFX_LABEL[s]}</option>)}
            </select>
          </Field>
          <p className="st-meta">Önizleme yaklaşıktır; dışa aktarılan videoda geçiş tam çizilir.</p>
        </>
      ) : (
        <>
          <p className="st-meta">{where}</p>
          <ul className="grid grid-cols-3 gap-2">
            {FILTERS.map((f) => (
              <li key={f}>
                <button type="button" disabled={!target} aria-pressed={target?.filter === f} onClick={() => onFilter(f, false)} className="st-tile w-full disabled:opacity-50">
                  <span className="flex aspect-square items-center justify-center bg-[rgb(var(--st-navy-active))]" style={{ backgroundImage: thumb ? `url("${thumb}")` : undefined, backgroundSize: 'cover', backgroundPosition: 'center', filter: CSS_FILTER[f] }} />
                  <span className="block truncate px-1.5 py-1 text-center text-[12px] font-medium text-[rgb(var(--color-body))]">{FILTER_LABEL[f]}</span>
                </button>
              </li>
            ))}
          </ul>
          <Button disabled={!target || clips.length < 2} onClick={() => target && onFilter(target.filter, true)}>Tüm kliplere uygula</Button>
        </>
      )}
    </div>
  )
}

/* ── Şablonlar ─────────────────────────────────────────────────────────── */
type Tpl = GalleryItem & { id: ReelTemplateId }
const TEMPLATES = GALLERY_ITEMS.filter((x): x is Tpl => isReelTemplateId(x.id))
const TPL_GROUPS = GALLERY_GROUPS.filter((g) => TEMPLATES.some((x) => galleryGroupOf(x.id) === g.id))
export function TemplatesPanel({ linkFor }: { linkFor: (id: ReelTemplateId) => string }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<'tumu' | GalleryGroup>('tumu')
  const [open, setOpen] = useState<Tpl | null>(null)
  const list = useMemo(() => TEMPLATES.filter((x) => (cat === 'tumu' || galleryGroupOf(x.id) === cat) && (!q.trim() || foldTr(`${x.label} ${x.description} ${x.tags.join(' ')}`).includes(foldTr(q.trim())))), [cat, q])
  const page = usePage(16, `${cat}|${q}`)
  return (
    <div className={PANEL}>
      <Filter label="Şablon kategorisi" q={q} setQ={setQ} ph="Şablon ara" cat={cat} setCat={setCat} cats={[{ id: 'tumu', label: `Tüm şablonlar (${TEMPLATES.length})` }, ...TPL_GROUPS]} />
      <p className="st-meta">Şablonlar haberden yeni bir Reels hazırlar; bu projeyi değiştirmez.</p>
      <ul className="grid grid-cols-2 gap-2">
        {list.slice(0, page.n).map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => setOpen(x)} title={x.description} className="st-tile w-full">
              <HoverClip poster={templatePreviewUrl(x.id)} clip={templateClipUrl(x.id)} alt="" className="aspect-[9/16] w-full bg-[rgb(var(--st-navy))]" />
              <span className="block truncate px-2 py-1.5 text-[12px] font-medium text-[rgb(var(--color-text))]">{x.label}</span>
            </button>
          </li>
        ))}
      </ul>
      {list.length ? <More left={list.length - page.n} onClick={page.more} /> : <EmptyState compact icon={Film} title="Eşleşen şablon yok" />}
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.label ?? ''} side="left" width={400} footer={open ? <a href={linkFor(open.id)} className="st-btn st-btn-primary">Bu şablonla Reels hazırla <ArrowUpRight aria-hidden="true" /></a> : null}>
        {open ? (
          <div className="flex flex-col gap-4">
            <HoverClip autoPlay poster={templatePreviewUrl(open.id)} clip={templateClipUrl(open.id)} alt={`${open.label} şablonunun örneği`} className="mx-auto aspect-[9/16] w-60 rounded-xl bg-[rgb(var(--st-navy))]" />
            <p className="st-text">{open.description}</p>
            <div className="flex flex-wrap gap-2">
              <Pill>{open.original ? 'Orijinal ses' : open.voice ? 'Seslendirmeli' : 'Müzikli'}</Pill>
              {open.needsVideo ? <Pill tone="warn">Haberin videosu gerekir</Pill> : null}
            </div>
            <p className="st-meta">Projeniz kaydedilir; Hızlı Reels bu şablonla açılır.</p>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}

/* ── AI araçları ───────────────────────────────────────────────────────── */
export type AiTab = 'gorsel' | 'video' | 'avatar'
const AI_LINKS = [
  ['/admin/video?sekme=reels', Zap, 'Hızlı Reels', 'Haberi seçin, şablon ve sesle Reels hazırlayın.'],
  ['/admin/video?start=news', Newspaper, 'Haberden video', 'Anlatımı yazar, fotoğraf ve videoları dizer.'],
  ['/admin/video?start=text', FileText, 'Metinden video', 'Konudan ya da hazır metinden 1–10 dakika.'],
  ['/admin/video?start=digest', Film, 'Günün bülteni', '2–7 haberi tek videoda toplar.'],
] as const
export function AiPanel({ tab, setTab, avatar, draw, only }: { tab: AiTab; setTab: (t: AiTab) => void; avatar: ReactNode; draw: ReactNode; /** MERCEK projesi: yalnız çizim */ only?: boolean }) {
  if (only) return <div className={PANEL}>{draw}</div>
  return (
    <div className={PANEL}>
      <Segmented label="AI aracı" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={tab} onChange={setTab} options={[{ id: 'gorsel', label: 'Görsel çiz' }, { id: 'video', label: 'AI video' }, { id: 'avatar', label: 'AI sunucu' }]} />
      {tab === 'gorsel' ? draw : tab === 'avatar' ? avatar : (
        <>
          <p className="st-meta">Yeni bir video projesi açar. Bu proje kaydedilir ve Projelerim’de kalır.</p>
          <ul className="flex flex-col gap-1">
            {AI_LINKS.map(([href, Icon, label, text]) => (
              <li key={href}>
                <a href={href} className="flex items-center gap-3 rounded-lg p-2 hover:bg-[rgb(var(--color-surface))]">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]"><Icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-[rgb(var(--color-text))]">{label}</span>
                    <span className="st-meta block">{text}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
