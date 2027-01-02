'use client'

/** Haber / metin videosu, sahne editörü, skor ve kes-böl ekranlarının ortak parçaları. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { categoryLabel } from '@/lib/social/automation/match'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { MUSIC_LABEL, STORY_MUSIC, STORY_STYLES, STYLE_THEME, type StoryMusic, type StoryStyle } from '@/lib/story/storyProject'
import { Button, Drawer, Field, IconButton, PreviewStage } from '../../ui'

/* ── Önizleme ── */
/** Gerçek oranlı kare: kendi hücresine sığar, ölçülen genişliği çocuğa verir (çizim aynı ölçekte kalır). */
export function FrameStage({ ratio, children, footer, className }: { ratio: number; children: (width: number) => ReactNode; footer?: ReactNode; className?: string }) {
  const [w, setW] = useState(0)
  const ro = useRef<ResizeObserver | null>(null)
  const measure = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect()
    if (!el) return
    setW(Math.ceil(el.getBoundingClientRect().width))
    ro.current = new ResizeObserver(() => setW(Math.ceil(el.getBoundingClientRect().width)))
    ro.current.observe(el)
  }, [])
  return (
    <PreviewStage ratio={ratio} footer={footer} className={className}>
      <div ref={measure} data-preview-frame="" className="absolute inset-0 [&_.text-\[11px\]]:!text-[13px] [&_.text-\[11px\]]:!text-white/75">
        {w ? children(w) : null}
      </div>
    </PreviewStage>
  )
}

/* ── Tam ekran editör çerçevesi ── */
/** Satırlar: üst çubuk · bildirimler · tezgâh · zaman çizelgesi. Hepsi ayrı satırdır; hiçbiri diğerinin üstüne binmez. */
export function EditorFrame({ label, header, notices, children, timeline, locked, flush }: { /** Telefon: kenar boşluğu yok */ flush?: boolean; label: string; /** Kayıt sürerken düzenleme kapalıdır: dönen kayıt yeni değişikliği ezmesin. */ locked?: boolean; header: ReactNode; notices?: ReactNode; children: ReactNode; timeline?: ReactNode }) {
  return (
    <div role="dialog" aria-label={label} className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[rgb(var(--color-bg))] text-[rgb(var(--color-text))] max-lg:pt-[env(safe-area-inset-top)] max-lg:pl-[env(safe-area-inset-left)] max-lg:pr-[env(safe-area-inset-right)]">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2">{header}</header>
      {notices}
      <div inert={locked} className={cn('min-h-0 flex-1', !flush && 'p-3')}>{children}</div>
      {timeline ? (
        <section inert={locked} aria-label="Zaman çizelgesi" data-timeline="" className="st-panel mx-3 mb-3 flex h-[218px] shrink-0 flex-col overflow-hidden [@media(max-height:780px)]:h-[176px] max-lg:!h-[236px]">
          {timeline}
        </section>
      ) : null}
    </div>
  )
}
export function EditorTitle({ value, onChange, onBack, backLabel, status, maxLength, label }: { value: string; onChange: (v: string) => void; onBack: () => void; backLabel: string; status: ReactNode; maxLength?: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 basis-[300px] items-center gap-2 max-sm:basis-[200px]">
      <IconButton icon={ArrowLeft} label={backLabel} onClick={onBack} />
      <input value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={label} className="h-10 max-lg:h-11 min-w-0 max-w-[480px] flex-1 truncate rounded-lg border border-transparent bg-transparent px-2 text-[16px] font-bold hover:border-[rgb(var(--color-border))] focus:border-[rgb(var(--border-strong))]" />
      {status}
    </div>
  )
}
/** Görüntü alanı: başlık satırı + kalan yüksekliği dolduran sahne. */
export function StagePanel({ head, children, className }: { head?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('st-panel flex h-full min-h-0 flex-1 flex-col overflow-hidden', className)}>
      {head ? <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b border-[rgb(var(--border-subtle))] px-3 py-1.5">{head}</div> : null}
      <div data-stage="" className="min-h-0 flex-1 bg-[rgb(var(--bg-subtle))] p-3">{children}</div>
    </div>
  )
}

/* ── Form ── */
/** Haber kategorisinin adı; listede olmayan kısa ad («hava-durumu») okunur biçime çevrilir. */
export const newsCategory = (id: string) => {
  const t = categoryLabel(id)
  if (t !== id) return t
  const w = id.replace(/[-_]+/g, ' ').trim()
  return w.charAt(0).toLocaleUpperCase('tr') + w.slice(1)
}
export function Fold({ title, hint, children, defaultOpen }: { title: string; hint?: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  // yalnız ilk açılışta geçerli: içindeki seçim değişince bölüm kendiliğinden kapanmasın
  const [first] = useState(defaultOpen)
  return (
    <details open={first} className="group border-t border-[rgb(var(--border-subtle))]">
      <summary onClick={(e) => { const d = e.currentTarget.parentElement as HTMLDetailsElement; if (!d.open) window.setTimeout(() => d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60) }} className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-[14px] font-semibold [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {hint ? <span className="st-meta shrink-0">{hint}</span> : null}
        <ChevronDown className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))] transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-4 pb-4 pt-1">{children}</div>
    </details>
  )
}
/** Video türü: ses, müzik, başlık ve anlatım dilini birlikte belirler. */
export function StylePicker({ value, onChange, plain }: { value: StoryStyle; onChange: (s: StoryStyle) => void; /** Dar panel: açılır liste; sade çizim görünümleri de seçilebilir. */ plain?: boolean }) {
  const chip = (s: StoryStyle) => (
    <button key={s} type="button" role="radio" aria-checked={value === s} title={STYLE_THEME[s].hint} onClick={() => onChange(s)} className={cn('st-chip h-9 min-w-0 justify-start gap-1.5 px-2 text-[13px]', value === s && 'font-semibold')}>
      <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: STYLE_THEME[s].colors?.[0] ?? STYLE_THEME[s].labelBg }} />
      <span className="truncate">{STYLE_THEME[s].label}</span>
    </button>
  )
  const hint = <p className="st-meta mt-2">{STYLE_THEME[value].hint}</p>
  const options = (genre: boolean) => STORY_STYLES.filter((s) => Boolean(STYLE_THEME[s].genre) === genre).map((s) => <option key={s} value={s}>{STYLE_THEME[s].label}</option>)
  if (plain)
    return (
      <div>
        <span className="st-label">Video türü</span>
        <select aria-label="Video türü" className="st-input" value={value} onChange={(e) => onChange(e.target.value as StoryStyle)}>
          <optgroup label="Türler">{options(true)}</optgroup>
          <optgroup label="Sade çizim görünümleri">{options(false)}</optgroup>
        </select>
        {hint}
      </div>
    )
  return (
    <div>
      <span className="st-label">Video türü</span>
      <div role="radiogroup" aria-label="Video türü" className="grid grid-cols-2 gap-2">{STORY_STYLES.filter((s) => STYLE_THEME[s].genre).map(chip)}</div>
      {hint}
    </div>
  )
}

export interface VoiceOption { name: string; gender: string; tier: string }
export const voiceName = (n: string) => n.replace('tr-TR-', '').replace('Chirp3-HD-', '')
/** Ses listesi (ücretsiz katalog); alınamazsa boş kalır ve türün sesi kullanılır. */
export function useVoiceList(): VoiceOption[] {
  const [v, setV] = useState<VoiceOption[]>([])
  useEffect(() => {
    let live = true
    void reelsCall<{ voices: VoiceOption[] }>('GET', '/api/admin/social/reels/voices').then((r) => live && r.ok && setV(r.data.voices ?? []))
    return () => void (live = false)
  }, [])
  return v
}
export function VoiceSelect({ voices, value, onChange, auto }: { voices: readonly VoiceOption[]; value: string; onChange: (v: string) => void; /** Boş seçeneğin adı; verilmezse gösterilmez. */ auto?: string }) {
  const hd = voices.filter((v) => v.tier === 'chirp')
  const group = (label: string, g: (x: string) => boolean) => {
    const xs = hd.filter((v) => g(v.gender))
    return xs.length ? <optgroup label={label}>{xs.map((v) => <option key={v.name} value={v.name}>{voiceName(v.name)}</option>)}</optgroup> : null
  }
  return (
    <select className="st-input" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Seslendiren">
      {auto !== undefined ? <option value="">{auto}</option> : null}
      {value && !hd.some((v) => v.name === value) ? <option value={value}>{voiceName(value)}</option> : null}
      {group('Kadın', (g) => g === 'FEMALE')}
      {group('Erkek', (g) => g === 'MALE')}
      {group('Diğer', (g) => g !== 'FEMALE' && g !== 'MALE')}
    </select>
  )
}
export function MusicField({ value, onChange, auto, hint }: { value: StoryMusic | ''; onChange: (v: StoryMusic | '') => void; auto?: string; hint?: string }) {
  return (
    <Field label="Müzik" hint={hint}>
      <select className="st-input" value={value} onChange={(e) => onChange(e.target.value as StoryMusic | '')}>
        {auto !== undefined ? <option value="">{auto}</option> : null}
        {STORY_MUSIC.map((m) => <option key={m} value={m}>{MUSIC_LABEL[m]}</option>)}
      </select>
    </Field>
  )
}

/* ── Onay ── */
export interface Ask { title: string; text: string; confirm: string; run: () => void; danger?: boolean; extra?: ReactNode }
export function AskDialog({ ask, onClose }: { ask: Ask | null; onClose: () => void }) {
  return (
    <Drawer
      open={Boolean(ask)}
      onClose={onClose}
      title={ask?.title ?? ''}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          {ask?.extra}
          <Button variant={ask?.danger ? 'danger' : 'primary'} onClick={() => (onClose(), ask?.run())}>{ask?.confirm}</Button>
        </>
      }
    >
      <p className="st-text">{ask?.text}</p>
    </Drawer>
  )
}

interface Question { title: string; text: string; action: string; danger?: boolean }
/** Uygulama içi onay: «Vazgeç» ya da kapatma false döner (tarayıcının confirm penceresinin karşılığı). */
export function useConfirm() {
  const [q, setQ] = useState<(Question & { done: (yes: boolean) => void }) | null>(null)
  const ask = useCallback((x: Question) => new Promise<boolean>((resolve) => setQ((old) => (old?.done(false), { ...x, done: resolve }))), [])
  const answer = (yes: boolean) => (setQ(null), q?.done(yes))
  const node = (
    <Drawer
      open={Boolean(q)}
      onClose={() => answer(false)}
      title={q?.title ?? ''}
      width={400}
      footer={
        <>
          <Button onClick={() => answer(false)}>Vazgeç</Button>
          <Button variant={q?.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{q?.action}</Button>
        </>
      }
    >
      <p className="st-text">{q?.text}</p>
    </Drawer>
  )
  return [ask, node] as const
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
