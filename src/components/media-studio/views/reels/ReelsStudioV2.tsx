'use client'

/**
 * Reels ve Shorts · Günün bülteni · Kendi videon — V2 görünümü.
 * Durum ve işlevler ReelsStudio'dan `c` ile gelir; burada yalnız yerleşim ve adım gösterimi vardır.
 * Ekranda tek ana üretim düğmesi alt çubuktadır; paylaşım ayrı bölümdür ve kendi onay adımlarını kullanır.
 */
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Clapperboard, Gauge, RefreshCw, RotateCcw, Send, SlidersHorizontal, Sparkles, Star } from 'lucide-react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import type { Mode } from '@/components/admin/social/ReelsStudio'
import { TIER_TEXT } from '@/components/admin/social/reelsApi'
import { shortChars } from '@/components/admin/social/TtsUsageMeters'
import { developmentSeconds } from '@/lib/reels/developmentStory'
import { reelTemplate } from '@/lib/reels/reelTemplates'
import { Button, EmptyState, OverflowMenu, Popover, Progress, StepBar, Tabs, btn } from '../../ui'
import { Fact, LockNote } from '../../ui/Columns'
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
type StepId = 'kaynak' | 'plan' | 'duzenle' | 'kontrol'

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

const LANG: Record<string, string> = { tr: 'Türkçe', en: 'İngilizce', ru: 'Rusça', de: 'Almanca' }

/** Üretilecek dosyanın özeti; değerler aşağıdaki ayarlardan gelir. */
function OutputFacts({ c }: { c: ReelsCtl }) {
  const digest = c.mode === 'digest'
  const n = c.selected.length
  const segs = c.selected.flatMap((x) => c.dev.segments[x.newsId] ?? [])
  const music = digest ? c.text.music[c.dMusic]?.[0] ?? 'Depodan parça' : c.musicTrackId ? c.tracks.find((t) => t.id === c.musicTrackId)?.name ?? 'Depodan parça' : c.text.music[c.music]?.[0] ?? c.music
  return (
    <section aria-label="Çıktı özeti" className="space-y-2 border-b border-[rgb(var(--border-subtle))] p-4">
      {digest ? (
        <>
          <Fact label="Tahmini süre">{n >= 2 ? c.dev.on ? `yaklaşık ${segs.length === n ? developmentSeconds(segs) : n * 20} sn` : `${n * 30}–${n * 40} sn` : 'haber seçilince hesaplanır'}</Fact>
          <Fact label="Hedef">hesap seçilmedi</Fact>
          <Fact label="Anlatım">{c.dev.on || c.dPersonaMode === 'single' ? 'tek ses' : 'haber türüne göre'}</Fact>
        </>
      ) : (
        <>
          <Fact label="Biçim">9:16, 1080p</Fact>
          <Fact label="Anlatım">{`${LANG[c.videoLang] ?? c.videoLang}, ${c.voiced ? (c.voiceOverride ? 'seçilen ses' : 'kategorinin sesi') : 'seslendirme yok'}`}</Fact>
          <Fact label="Müzik">{music}</Fact>
        </>
      )}
      <LockNote title="Üretim yayın değildir">Video hazır olunca hesap seçilir; seçmeden hiçbir yere gönderilmez.</LockNote>
    </section>
  )
}

/** Yayından önce görülen kontroller. Yalnız bilinen durum yazılır; ölçülmeyen «kontrol edin» der. */
function Checks({ c, url, stale }: { c: ReelsCtl; url: string; stale: boolean }) {
  const blocked = (c.mode === 'digest' ? c.selected : c.picked ? [c.picked] : []).filter((n) => n.imageUrl && !n.mediaOk).length
  return (
    <section aria-label="Kontrol" className="space-y-2">
      <h3 className="st-h3">Önizleme ve kontrol</h3>
      <Fact label="Kaynak ve hak" tone={blocked ? 'warn' : 'ok'}>{blocked ? `${blocked} haberin görselinde hak onayı yok; marka arka planı kullanıldı` : 'görsel kullanımı açık'}</Fact>
      <Fact label="Altyazı ve güvenli alan">ortadaki videodan gözle kontrol edin</Fact>
      <Fact label="Dosya" tone={stale ? 'warn' : 'ok'}>{stale ? 'ayarlar değişti, bu dosya eski' : <a href={url} target="_blank" rel="noreferrer" className="underline">üretildi, aç</a>}</Fact>
    </section>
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
  // Plan onayı kaynağa ve metne bağlıdır: ikisinden biri değişirse yeniden onay ister; ses, müzik gibi ayarlar onayı düşürmez
  const dev = digest && c.dev.on
  // gelişme haberinde onay metne de bağlıdır; metni olmayan plan onaylanamaz
  const planKey = digest ? dev ? JSON.stringify(c.selected.map((n) => c.dev.segments[n.newsId] ?? n.newsId)) : c.selected.map((n) => n.newsId).join() : `${c.picked?.newsId ?? ''}|${c.ownVideo?.id ?? ''}|${c.script.trim()}`
  const [approvedKey, setApproved] = useState<string | null>(null)
  const unwritten = dev && !c.selected.every((n) => c.dev.segments[n.newsId])
  const approved = ready && !unwritten && approvedKey === planKey
  const auto: StepId = rendering ? 'duzenle' : url && !stale ? 'kontrol' : !ready ? 'kaynak' : approved ? 'duzenle' : 'plan'
  useEffect(() => setManual(null), [auto])
  useEffect(() => {
    if (rendering || url) setPane('center')
  }, [rendering, url])
  const step = manual ?? auto
  const go = (id: string) => {
    const s = id as StepId
    setManual(s)
    c.setTab('settings')
    setPane(s === 'kaynak' ? 'left' : s === 'duzenle' ? 'right' : 'center')
  }
  const openShare = () => (c.setTab('share'), setPane('right'))
  const approve = () => (setApproved(planKey), setPane('right'))
  const name = c.customTpl ? c.customTpl.name : c.usedTpl ?? c.effectiveTpl ? reelTemplate((c.usedTpl ?? c.effectiveTpl)!).label : c.template === 'none' ? 'Şablonsuz düzen' : 'Kategori kartı'
  const status = digest
    ? c.selected.length ? `${c.selected.length} / ${c.dev.max} haber seçili` : 'Haber seçilmedi'
    : upload && !c.ownVideo ? 'Video seçilmedi' : c.picked ? c.picked.title : 'Haber seçilmedi'
  const detail = rendering ? 'Üretim sürüyor' : stale ? 'Ayarlar değişti; güncel sonuç için yeniden üretin' : url ? 'Video hazır' : digest ? (c.selected.length < 2 ? 'En az 2 haber seçin' : approved ? c.dTitle : c.busy === 'write' ? 'Gelişme metni yazılıyor' : unwritten ? 'Önce gelişme metnini hazırlayın' : dev ? 'Metni okuyup onaylayın' : 'Akışı okuyup onaylayın') : !ready ? (upload && !c.ownVideo ? 'Soldan video seçin ya da yükleyin' : 'Soldan bir haber seçin') : approved ? name : 'Planı okuyup onaylayın; üretim onaydan sonra açılır'
  const produce = () => (digest ? c.buildDigest() : c.render(false))
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <StepBar
        steps={[
          { id: 'kaynak', label: 'Kaynak', done: ready },
          { id: 'plan', label: 'Plan', done: approved || (!!url && !stale), disabled: !ready || rendering },
          { id: 'duzenle', label: 'Düzenle', done: !!url && !stale, disabled: !ready },
          { id: 'kontrol', label: 'Kontrol', disabled: !url || rendering },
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
        left={{ title: upload ? 'Video ve haber' : digest ? 'Seçili haberler' : 'Haber seçimi', content: <SourcePanel c={c} />, size: [288, 260, 460] }}
        center={{ title: digest ? 'Bülten akışı' : 'Kurgulanmış plan', content: <PreviewPanel c={c} showPlan={step === 'plan'} onEdit={() => go('duzenle')} /> }}
        right={{
          title: share ? 'Çıktı ve yayın kontrolü' : digest ? 'Yayın hedefi' : 'Çıktı ayarları',
          actions: share ? <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => (c.setTab('settings'), setManual(null))}>Ayarlar</Button> : undefined,
          size: [336, 300, 520],
          content: share ? (url ? <div className="space-y-4 p-4"><Checks c={c} url={url} stale={stale} /><div><h3 className="st-h3 mb-2">Yayın hedefleri</h3>{c.share}</div></div> : <EmptyState icon={Send} title="Önce videoyu üretin" text="Hazır olan video buradan paylaşılır." />) : <><OutputFacts c={c} />{digest ? <SettingsDigest c={c} /> : <SettingsSingle c={c} />}</>,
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
                {share ? null : <Button variant="primary" icon={Send} onClick={openShare}>Yayın kontrolüne geç</Button>}
              </>
            ) : ready && unwritten && !rendering ? (
              <Button variant="primary" icon={Sparkles} busy={c.busy === 'write'} disabled={!!c.busy} onClick={c.dev.write}>{c.busy === 'write' ? 'Metin yazılıyor' : 'Gelişme metnini hazırla'}</Button>
            ) : ready && !approved && !rendering ? (
              <Button variant="primary" icon={Check} disabled={!!c.busy} onClick={approve}>{dev ? 'Metni onayla' : 'Planı onayla'}</Button>
            ) : (
              <Button variant="primary" icon={Clapperboard} busy={rendering} disabled={!ready || !!c.busy} onClick={produce}>{rendering ? 'Üretiliyor' : digest ? (c.selected.length >= 2 ? `Önizleme hazırla (${c.selected.length} haber)` : 'Önizleme hazırla') : 'Videoyu üret'}</Button>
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
