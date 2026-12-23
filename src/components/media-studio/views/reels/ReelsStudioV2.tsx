'use client'

/**
 * Reels ve Shorts · Günün bülteni · Kendi videon — V2 görünümü.
 * Durum ve işlevler ReelsStudio'dan `c` ile gelir; burada yalnız yerleşim ve adım gösterimi vardır.
 * Ekranda tek ana üretim düğmesi alt çubuktadır; paylaşım ayrı bölümdür ve kendi onay adımlarını kullanır.
 */
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Clapperboard, Gauge, RefreshCw, RotateCcw, Send, SlidersHorizontal, Star } from 'lucide-react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import type { Mode } from '@/components/admin/social/ReelsStudio'
import { TIER_TEXT } from '@/components/admin/social/reelsApi'
import { shortChars } from '@/components/admin/social/TtsUsageMeters'
import { reelTemplate } from '@/lib/reels/reelTemplates'
import { Button, EmptyState, OverflowMenu, Popover, Progress, StepBar, Tabs, btn } from '../../ui'
import { Workbench, type Pane } from '../../ui/Workbench'
import { StudioActions } from '../../shell/StudioActions'
import { STUDIO_WORK } from '../../shell/layout'
import { PreviewPanel } from './PreviewPanel'
import { SettingsDigest } from './SettingsDigest'
import { SettingsSingle } from './SettingsSingle'
import { SourcePanel } from './SourcePanel'
import type { ReelsCtl } from './types'
import { NewsContextMenu } from '@/components/media-studio/shell/NewsContextMenu'
import { NewsContextLink } from '@/components/media-studio/shell/NewsContextLink'

const MODES: Array<{ id: Mode; label: string }> = [
  { id: 'single', label: 'Tek haber' },
  { id: 'digest', label: 'Günün öne çıkanları' },
  { id: 'upload', label: 'Video yükle' },
  { id: 'media', label: 'Medya projesi' },
  { id: 'story', label: 'Metinden video' },
  { id: 'library', label: 'Kaydedilenler' },
]
type StepId = 'kaynak' | 'icerik' | 'onizleme' | 'uretim' | 'paylasim'

function Quota({ c }: { c: ReelsCtl }) {
  if (!c.usage) return null
  const g = c.pv?.gemini
  return (
    <Popover label="Seslendirme kotası" className="w-80 p-4" trigger={({ open, toggle, ref }) => <button ref={ref} type="button" aria-expanded={open} aria-label="Ses kotası" onClick={toggle} className={btn('secondary')}><Gauge aria-hidden="true" /><span className="max-md:hidden">Ses kotası</span></button>}>
      {() => (
        <div className="space-y-3">
          <p className="st-h3">Bu ay kalan seslendirme hakkı</p>
          {c.usage!.tiers.map((t) => (
            <div key={t.tier}>
              <p className="mb-1 flex justify-between text-[13px]"><span className="font-medium">{TIER_TEXT[t.tier] ?? t.tier}</span><span className="st-meta tabular-nums">{shortChars(Math.max(0, t.cap - t.used))} / {shortChars(t.cap)}</span></p>
              <Progress value={t.cap ? (t.used / t.cap) * 100 : 0} label={`${TIER_TEXT[t.tier] ?? t.tier} kullanımı`} />
            </div>
          ))}
          {g?.enabled ? <p className="st-meta">Gemini sesi: {g.usedUsd.toFixed(2)} $ / {g.monthlyUsd} $</p> : null}
          <p className="st-meta">{c.usage!.overageApproved ? 'Bu ay ücretli kullanım onaylı.' : 'Hak dolunca durur; ücretli kullanıma onaysız geçilmez.'}</p>
        </div>
      )}
    </Popover>
  )
}

function Bench({ c, madeKey }: { c: ReelsCtl; madeKey: string | null }) {
  const digest = c.mode === 'digest'
  const upload = c.mode === 'upload'
  const url = digest ? c.digest?.url : c.result?.url
  const ready = digest ? c.selected.length >= 2 : !!c.picked && (!upload || !!c.ownVideo)
  const rendering = c.busy === 'render' || c.busy === 'digest'
  const stale = !!url && madeKey !== null && madeKey !== c.optsKey
  const [pane, setPane] = useState<Pane>('left')
  const [manual, setManual] = useState<StepId | null>(null)
  const share = c.tab === 'share'
  const auto: StepId = rendering ? 'uretim' : share && url ? 'paylasim' : url && !stale ? 'onizleme' : ready ? 'icerik' : 'kaynak'
  useEffect(() => setManual(null), [auto])
  useEffect(() => {
    if (rendering || url) setPane('center')
  }, [rendering, url])
  const step = manual ?? auto
  const go = (id: string) => {
    const s = id as StepId
    setManual(s)
    if (s === 'paylasim') return c.setTab('share'), setPane('right')
    c.setTab('settings')
    setPane(s === 'kaynak' ? 'left' : s === 'icerik' ? 'right' : 'center')
  }
  const name = c.customTpl ? c.customTpl.name : c.usedTpl ?? c.effectiveTpl ? reelTemplate((c.usedTpl ?? c.effectiveTpl)!).label : c.template === 'none' ? 'Şablonsuz düzen' : 'Kategori kartı'
  const status = digest
    ? c.selected.length ? `${c.selected.length} / 7 haber seçili` : 'Haber seçilmedi'
    : upload && !c.ownVideo ? 'Video seçilmedi' : c.picked ? c.picked.title : 'Haber seçilmedi'
  const detail = rendering ? 'Üretim sürüyor' : stale ? 'Ayarlar değişti; güncel sonuç için yeniden üretin' : url ? 'Video hazır' : digest ? (c.selected.length < 2 ? 'En az 2 haber seçin' : c.dTitle) : !ready ? (upload && !c.ownVideo ? 'Soldan video seçin ya da yükleyin' : 'Soldan bir haber seçin') : name
  const produce = () => (digest ? c.buildDigest() : c.render(false))
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <StepBar
        steps={[
          { id: 'kaynak', label: 'Kaynak', done: ready },
          { id: 'icerik', label: 'İçerik ve şablon', done: !!url && !stale, disabled: !ready },
          { id: 'onizleme', label: 'Önizleme', done: !!url && !stale, disabled: !ready || rendering },
          { id: 'uretim', label: 'Üretim', done: !!url && !stale, disabled: !rendering },
          { id: 'paylasim', label: 'Paylaşım', disabled: !url || rendering },
        ]}
        current={step}
        onStep={go}
        className="shrink-0"
      />
      <Workbench
        id="reels"
        className="min-h-0 flex-1 max-lg:h-auto max-lg:[&>.st-panel:last-child]:sticky max-lg:[&>.st-panel:last-child]:bottom-2 max-lg:[&>.st-panel:last-child]:z-20 max-lg:[&>.st-panel:last-child]:shadow-lg"
        pane={pane}
        onPane={setPane}
        left={{ title: upload ? 'Video ve haber' : digest ? 'Haberler' : 'Haber seçimi', content: <SourcePanel c={c} />, size: [304, 260, 460], step: 1 }}
        center={{ title: 'Önizleme', content: <PreviewPanel c={c} /> }}
        right={{
          title: share ? 'Paylaşım' : 'İçerik ve tasarım',
          actions: share ? <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => (c.setTab('settings'), setManual(null))}>Ayarlar</Button> : undefined,
          size: [352, 320, 520],
          step: share ? 5 : 2,
          content: share ? (url ? <div className="p-4">{c.share}</div> : <EmptyState icon={Send} title="Önce videoyu üretin" text="Hazır olan video buradan paylaşılır." />) : digest ? <SettingsDigest c={c} /> : <SettingsSingle c={c} />,
        }}
        footer={
          <>
            <div className="min-w-0 flex-1 basis-24 sm:basis-40">
              <p className="truncate text-[14px] font-semibold" title={status}>{status}</p>
              <p className={cn('st-meta truncate', stale && '!text-[rgb(var(--st-warn))]')}>{detail}</p>
              {!digest && !upload && c.picked ? <span className="mt-0.5 flex flex-wrap gap-x-4"><NewsContextLink newsId={c.picked.newsId} label="Haberi aç" /><NewsContextMenu newsId={c.picked.newsId} current="reels" /></span> : null}
            </div>
            <OverflowMenu
              label="Üretim seçenekleri"
              items={[
                { label: 'Seçimleri varsayılan yap', icon: Star, onSelect: () => void c.saveDefaults().then((ok) => (ok ? toast.success('Varsayılan olarak kaydedildi') : toast.error('Kaydedilemedi'))) },
                !digest && !url && { label: 'Kayıtlı videoyu kullanmadan üret', icon: RotateCcw, disabled: !ready || !!c.busy, onSelect: () => c.render(true) },
              ]}
            />
            {url && !stale && !rendering ? (
              <>
                <Button icon={RefreshCw} disabled={!ready || !!c.busy} onClick={() => (digest ? c.buildDigest() : c.render(true))}>Yeniden üret</Button>
                {share ? null : <Button variant="primary" icon={Send} onClick={() => go('paylasim')}>Paylaşıma geç</Button>}
              </>
            ) : (
              <Button variant="primary" icon={Clapperboard} busy={rendering} disabled={!ready || !!c.busy} onClick={produce}>{rendering ? 'Üretiliyor' : digest ? (c.selected.length >= 2 ? `${c.selected.length} haberle bülten üret` : 'Bülteni üret') : 'Videoyu üret'}</Button>
            )}
          </>
        }
      />
    </div>
  )
}

export function ReelsStudioV2({ c }: { c: ReelsCtl }) {
  const bench = c.mode === 'single' || c.mode === 'upload' || c.mode === 'digest'
  // hangi seçimlerle üretildi: sonuçtan sonra ayar değişirse ekran yeniden üretim ister
  const [made, setMade] = useState<{ reel: string | null; digest: string | null }>({ reel: null, digest: null })
  useEffect(() => {
    setMade((m) => ({ ...m, reel: c.result ? c.optsKey : null }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.result])
  useEffect(() => {
    setMade((m) => ({ ...m, digest: c.digest ? c.optsKey : null }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.digest])
  // telefonda sekme şeridi kayar: seçili sekme görünür başlar
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const t = root.current?.querySelector<HTMLElement>('[role=tablist] [aria-selected=true]')
    if (t?.parentElement) t.parentElement.scrollLeft = t.offsetLeft - t.parentElement.offsetLeft - 16
  }, [c.mode])
  return (
    <div
      ref={root}
      data-reels-v2={c.mode}
      className={cn(
        'flex min-w-0 flex-col gap-3',
        // Video Merkezi bu ekranı kenar boşluklu sayfa kabına koyar (yükseklik vermez): kalan yükseklik burada hesaplanır
        c.lockedMode ? 'w-full lg:-mb-4 lg:h-[calc(100dvh-144px)]' : cn(STUDIO_WORK, !bench && c.mode !== 'media' && 'lg:!h-auto'),
      )}
    >
      <StudioActions>
        <Quota c={c} />
        <Link href="/admin/media-studio/reels/ayarlar" aria-label="Seslendirme stüdyosu" className={btn('secondary')}><SlidersHorizontal aria-hidden="true" /><span className="max-md:hidden">Seslendirme stüdyosu</span></Link>
      </StudioActions>
      {c.lockedMode ? null : <Tabs label="Üretim türü" options={MODES} value={c.mode} onChange={c.setMode} className="shrink-0" />}
      {bench ? <Bench key={c.mode} c={c} madeKey={c.mode === 'digest' ? made.digest : made.reel} /> : c.mode === 'media' ? c.mediaProject : <div className="min-w-0 pb-4">{c.mode === 'library' ? c.library : c.story}</div>}
      {c.builder}
    </div>
  )
}
