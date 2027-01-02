'use client'

/**
 * AI VİDEO PROJESİ — tam ekran sahne editörü.
 * Kayıt, plan, çizim, üretim ve paylaşım useStoryStudio'dadır; açılış ve çıkış VideoEditor'dadır.
 * Üst çubuk · tezgâh (araçlar / önizleme / sahne özellikleri) · zaman çizelgesi ayrı satırlardır.
 */
import { useEffect, useState } from 'react'
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Download, Film, Loader2, Pause, Play, RefreshCw, Save, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FramePreview, type StoryStudio } from '@/components/admin/social/StoryStudioPro'
import { type StoryFormat } from '@/lib/story/storyProject'
import { btn, Button, Drawer, EmptyState, ErrorState, IconButton, Note, OverflowMenu, Pill, Popover, Progress, Segmented } from '../../ui'
import { Workbench, type Pane } from '../../ui/Workbench'
import { AskDialog, clock, EditorFrame, EditorTitle, FrameStage, StagePanel, type Ask } from './parts'
import { StoryTools, type StoryTool } from './StoryTools'
import { SceneProps } from './SceneProps'
import { StudioHelp } from './StudioHelp'
import { ScenePlan } from './ScenePlan'
import { StoryTimeline } from './StoryTimeline'
import { PhoneStory } from './PhoneStory'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'
import { StoryShareV2, type ShareCtl } from './StoryShareV2'

const FORMATS = [{ id: 'vertical', label: '9:16' }, { id: 'horizontal', label: '16:9' }] as const
const SPEEDS = [{ id: '1', label: 'Normal' }, { id: '1.1', label: 'Hızlı' }, { id: '1.2', label: 'Çok hızlı' }] as const

export interface StoryEditorCtl extends ShareCtl {
  S: StoryStudio
  /** Açılış denemesi bitti (proje yoksa hata gösterilir). */
  opened: boolean
  /** Projenin güncel hâli sunucudan alınıyor; bitmeden düzenleme açılmaz. */
  opening: boolean
  unsaved: boolean
  save: () => Promise<void>
  onExit: () => void
  /** Aynı sahnelerle açılan Kurgu projesine geçer */
  onPro: (editId: string) => void
  view: 'edit' | 'share'
  setView: (v: 'edit' | 'share') => void
  showVideo: boolean
  setShowVideo: (v: boolean) => void
}

export function StoryEditorV2(c: StoryEditorCtl) {
  const { S, unsaved, showVideo, setShowVideo } = c
  const { p, draft, scenes, cur, selIdx, timing, total, busy, progress, problem, fresh } = S
  const [tool, setTool] = useState<StoryTool>('media')
  const [pane, setPane] = useState<Pane>('center')
  const [playing, setPlaying] = useState(false)
  const [guide, setGuide] = useState(false)
  /** Telefon: sahne listesi yerine katmanlı çizelge */
  const [layers, setLayers] = useState(false)
  // «1 dakikalık sürüm»: plan, yeni hedef süre taslağa işlendikten sonra başlar (yoksa eski süreyle planlanır).
  const [shorten, setShorten] = useState(false)
  useEffect(() => {
    if (!shorten || draft.targetMin !== 1) return
    setShorten(false)
    void S.plan()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shorten, draft.targetMin])
  const [ask, setAsk] = useState<Ask | null>(null)
  const output = p?.render.outputUrl ?? null
  const ratio = draft.format === 'vertical' ? 9 / 16 : 16 / 9
  const rate = draft.voice.rate ?? 1
  const over = total > S.maxSec

  // Sessiz sahne gösterimi: her sahne tahmini süresi kadar ekranda kalır.
  useEffect(() => {
    if (!playing) return
    const now = timing[selIdx]
    if (!now || showVideo) return setPlaying(false)
    const t = setTimeout(() => {
      const next = scenes[selIdx + 1]
      if (next) S.setSel(next.id)
      else setPlaying(false)
    }, (now.len / rate) * 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, selIdx, showVideo])
  const play = () => {
    if (playing) return setPlaying(false)
    setShowVideo(false)
    if (selIdx < 0 || selIdx >= scenes.length - 1) S.setSel(scenes[0]?.id ?? null)
    setPlaying(true)
  }
  const step = (d: -1 | 1) => {
    const s = scenes[selIdx + d]
    if (s) (setPlaying(false), S.setSel(s.id))
  }
  const exit = () => {
    if (!unsaved) return c.onExit()
    setAsk({
      title: 'Kaydedilmemiş değişiklikler var',
      text: 'Kaydetmeden çıkarsanız son değişiklikleriniz kaybolur.',
      confirm: 'Kaydet ve çık',
      run: () => void S.saveAll().then((ok) => ok && c.onExit()),
      extra: <Button variant="danger" onClick={c.onExit}>Kaydetmeden çık</Button>,
    })
  }
  const sharing = c.view === 'share'
  const phone = useIsMobileAdminViewport() === true

  if (!p || c.opening)
    return (
      <EditorFrame label="Video düzenleyici" header={<EditorTitle value="" onChange={() => undefined} label="AI video projesi" onBack={c.onExit} backLabel="Geri" status={null} />}>
        <div className="st-panel flex h-full items-center justify-center">
          {c.opened && !busy && !p ? (
            <ErrorState title="Proje açılamadı" text="Proje silinmiş olabilir ya da haber alınamadı. Geri dönüp yeniden deneyin." />
          ) : (
            <div role="status" className="flex flex-col items-center gap-3 px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[rgb(var(--color-brand))]" aria-hidden="true" />
              <p className="st-text">{progress?.text ?? 'Proje açılıyor…'}</p>
            </div>
          )}
        </div>
      </EditorFrame>
    )

  const header = (
    <>
      <EditorTitle
        value={draft.title}
        onChange={(title) => S.setD({ title })}
        label="Video başlığı"
        onBack={sharing ? () => c.setView('edit') : exit}
        backLabel={sharing ? 'Düzenlemeye dön' : 'Stüdyoya dön'}
        status={unsaved ? <Pill tone="warn">Kaydedilmedi</Pill> : <Pill tone="ok">Kaydedildi</Pill>}
      />
      <div className={cn('flex flex-wrap items-center gap-2', !phone && 'max-sm:w-full')}>
        {unsaved ? <Button icon={Save} busy={busy === 'meta' || busy === 'scenes'} disabled={Boolean(busy)} onClick={() => void c.save()}>Kaydet</Button> : null}
        {phone ? null : sharing ? (
          <Button onClick={() => c.setView('edit')}>Düzenlemeye dön</Button>
        ) : (
          <>
            <Segmented label="Biçim" options={FORMATS} value={draft.format} onChange={(f: StoryFormat) => S.setD({ format: f })} />
            <span className={cn('px-1 text-[13px] font-semibold tabular-nums max-sm:hidden', over ? 'text-[rgb(var(--st-err))]' : 'text-[rgb(var(--text-secondary))]')} title={`Tahmini süre. Hedef ${draft.targetMin} dk, en fazla ${clock(S.maxSec)}`}>{clock(total)} / {draft.targetMin}:00</span>
            <Button icon={playing ? Pause : Play} className="max-sm:hidden" disabled={!scenes.length && !output} onClick={() => (setPane('center'), fresh && output && !playing ? setShowVideo(true) : play())}>{playing ? 'Durdur' : 'Önizle'}</Button>
            {fresh ? (
              <Button variant="primary" onClick={() => c.setView('share')}>Paylaş <ArrowRight aria-hidden="true" /></Button>
            ) : (
              <Popover
                label="Üretim seçenekleri"
                className="w-[320px] max-w-[calc(100vw-16px)] p-4"
                trigger={({ open, toggle, ref }) => (
                  <button ref={ref} type="button" aria-expanded={open} aria-haspopup="dialog" disabled={Boolean(busy) || !scenes.length || Boolean(problem)} title={problem ?? undefined} onClick={toggle} className={btn('primary')}>
                    {busy === 'render' || busy === 'images' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Film aria-hidden="true" />} Videoyu üret
                  </button>
                )}
              >
                {(close) => (
                  <div className="space-y-4">
                    <div>
                      <span className="st-label">Anlatım hızı</span>
                      <Segmented label="Anlatım hızı" options={SPEEDS} value={(SPEEDS.find((s) => Math.abs(Number(s.id) - rate) < 0.01)?.id ?? '') as '1'} onChange={(v) => S.setD({ voice: { ...draft.voice, rate: Number(v) } })} className="flex w-full [&>button]:flex-1 [&>button]:justify-center" />
                      <p className="st-meta mt-2">Tahmini süre {clock((total * 1.05) / rate)}</p>
                    </div>
                    <Button variant="primary" icon={Film} className="w-full" onClick={() => (close(), void S.render())}>Bu hâliyle üret</Button>
                    <Button className="w-full" onClick={() => (close(), void S.changeTarget(1), setShorten(true))}>1 dakikalık sürüm hazırla</Button>
                    <p className="st-meta">Kısa sürümde AI anlatımı kısaltır ve sahneleri yeniden kurar.</p>
                  </div>
                )}
              </Popover>
            )}
          </>
        )}
        <OverflowMenu
          items={[
            phone && !sharing ? { label: draft.format === 'vertical' ? 'Yatay (16:9) yap' : 'Dikey (9:16) yap', icon: RefreshCw, onSelect: () => S.setD({ format: draft.format === 'vertical' ? 'horizontal' : 'vertical' }) } : null,
            output ? { label: 'MP4 indir', icon: Download, onSelect: () => void window.open(output, '_blank', 'noopener') } : null,
            fresh && !busy ? { label: 'Yeniden üret', icon: RefreshCw, onSelect: () => void S.render() } : null,
            { label: 'Stüdyo rehberi', icon: BookOpen, onSelect: () => setGuide(true) },
          ]}
        />
      </div>
    </>
  )
  const notices = (
    <>
      {progress ? (
        <div role="status" className="flex min-h-11 shrink-0 items-center gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[rgb(var(--color-brand))]" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[13px]">{progress.text}</span>
          {progress.pct != null ? <span className="w-40 shrink-0 max-sm:w-20"><Progress value={progress.pct} label="Üretim ilerlemesi" /></span> : null}
        </div>
      ) : null}
      {S.conflict ? (
        <Note tone="warn" className="mx-3 mt-3 shrink-0">
          Bu proje başka bir pencerede değiştirildi; buradaki son değişiklikler kaydedilmedi.
          <button type="button" className="ml-2 min-h-11 font-semibold underline" onClick={() => void S.reopen()}>Güncel hâlini aç</button>
        </Note>
      ) : null}
      {problem && scenes.length && !sharing ? <Note tone="warn" className="mx-3 mt-3 shrink-0">Üretmeden önce: {problem}</Note> : null}
      {p.render.status === 'failed' && p.render.error && !progress ? <Note tone="err" className="mx-3 mt-3 shrink-0">Son üretim tamamlanamadı: {p.render.error}</Note> : null}
    </>
  )
  const extras = (
    <>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
      <Drawer open={guide} onClose={() => setGuide(false)} title="Stüdyo rehberi" width={560}><StudioHelp /></Drawer>
    </>
  )
  if (sharing)
    return (
      <EditorFrame label="Videoyu paylaş" header={header} notices={notices}>
        <StoryShareV2 {...c} ratio={ratio} />
        {extras}
      </EditorFrame>
    )

  if (phone)
    return (
      <EditorFrame flush label="Video düzenleyici" locked={busy === 'meta' || busy === 'scenes'} header={header} notices={notices}>
        <PhoneStory S={S} playing={playing} play={play} stop={() => setPlaying(false)} showVideo={showVideo} setShowVideo={setShowVideo} onShare={() => c.setView('share')} onPro={c.onPro} story={S.shareFmt === 'video_story'} />
        {extras}
      </EditorFrame>
    )

  const stageHead = (
    <>
      {output ? (
        <Segmented label="Önizleme" value={showVideo ? 'video' : 'sahne'} onChange={(v) => (setPlaying(false), setShowVideo(v === 'video'))} options={[{ id: 'sahne', label: 'Sahneler' }, { id: 'video', label: fresh ? 'Video' : 'Önceki video' }]} />
      ) : (
        <h2 className="st-h3">Önizleme</h2>
      )}
      {scenes.length && !showVideo ? (
        <div className="ml-auto flex items-center gap-1">
          <span className={cn('mr-2 text-[13px] tabular-nums', over ? 'text-[rgb(var(--st-err))]' : 'text-[rgb(var(--color-muted))]')}>{clock(timing[selIdx]?.start ?? 0)} / {clock(total)}</span>
          <IconButton icon={ChevronLeft} label="Önceki sahne" disabled={selIdx <= 0} onClick={() => step(-1)} />
          <IconButton icon={playing ? Pause : Play} label={playing ? 'Durdur' : 'Sahneleri sessiz oynat'} aria-pressed={playing} onClick={play} />
          <IconButton icon={ChevronRight} label="Sonraki sahne" disabled={selIdx >= scenes.length - 1} onClick={() => step(1)} />
        </div>
      ) : output && p.render.seconds ? <span className="st-meta ml-auto">{Math.round(p.render.seconds)} sn</span> : null}
    </>
  )
  return (
    <EditorFrame label="Video düzenleyici" locked={busy === 'meta' || busy === 'scenes'} header={header} notices={notices} timeline={
      <>
        <div className={cn('flex min-h-0 flex-1 flex-col', layers && 'max-lg:hidden', 'lg:hidden')}><ScenePlan S={S} onOpen={() => (setPlaying(false), setPane('right'))} onLayers={() => setLayers(true)} /></div>
        {layers ? <button type="button" onClick={() => setLayers(false)} className="min-h-11 shrink-0 border-b border-[rgb(var(--border-subtle))] px-4 text-left text-[14px] font-semibold text-[rgb(var(--text-link))] lg:hidden">Sahne planına dön</button> : null}
        <div className={cn('flex min-h-0 flex-1 flex-col', !layers && 'max-lg:hidden')}><StoryTimeline S={S} onSelect={() => setPlaying(false)} /></div>
      </>
    }>
      <Workbench
        id="metin-editor"
        pane={pane}
        onPane={setPane}
        left={{ title: 'Araçlar', size: [348, 300, 480], content: <StoryTools S={S} tool={tool} setTool={setTool} /> }}
        center={{
          title: 'Önizleme',
          content: (
            <StagePanel head={stageHead}>
              {showVideo && output ? (
                <FrameStage ratio={ratio}>{() => <video key={output} src={output} controls playsInline className="h-full w-full bg-black object-contain" />}</FrameStage>
              ) : scenes.length ? (
                <FrameStage ratio={ratio}>
                  {(w) => <FramePreview scene={cur} asset={cur ? S.assetOf(cur.visual) : undefined} thumb={cur ? S.thumbOf(cur.visual) : null} format={draft.format} style={draft.style} series={draft.seriesLabel} title={draft.title} width={w} />}
                </FrameStage>
              ) : (
                <EmptyState
                  icon={Sparkles}
                  className="h-full"
                  title={busy ? 'Sahneler hazırlanıyor' : 'Henüz sahne yok'}
                  text={busy ? 'Hazır olunca burada görünür.' : S.ai && !S.ai.text ? 'AI editör kapalı; metniniz cümlelere bölünerek sahne yapılır.' : 'AI anlatımı yazar ve görüntülerinizi sahnelere yerleştirir.'}
                  action={busy ? null : <><Button variant="primary" icon={Sparkles} onClick={() => void S.plan()}>Sahneleri hazırla</Button><Button onClick={S.addScene}>Boş sahne ekle</Button></>}
                />
              )}
            </StagePanel>
          ),
        }}
        right={{
          title: cur ? `Sahne ${selIdx + 1} / ${scenes.length}` : 'Sahne',
          size: [344, 300, 480],
          content: cur ? <SceneProps S={S} /> : <EmptyState compact icon={Film} title="Sahne seçilmedi" text="Zaman çizelgesinden bir sahne seçin." />,
        }}
      />
      {extras}
    </EditorFrame>
  )
}
