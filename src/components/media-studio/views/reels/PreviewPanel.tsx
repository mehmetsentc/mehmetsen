'use client'

/** Orta alan: gerçek 9:16 oranında önizleme, üretim adımları ve sonuç. */
import { useEffect, useState } from 'react'
import { Clapperboard, Download, Image as ImageIcon, Newspaper } from 'lucide-react'
import { cn } from '@/lib/utils'
import { voiceLabel } from '@/components/admin/social/reelsApi'
import { LOOK_LABEL } from '@/lib/reels/categoryLook'
import { lookPreviewUrl, templateClipUrl, templatePreviewUrl } from '@/lib/reels/templateGallery'
import { reelTemplate } from '@/lib/reels/reelTemplates'
import { categoryLabel } from '@/lib/social/automation/match'
import { Button, btn, EmptyState, Note, Pill, PreviewStage, Segmented, Thumb } from '../../ui'
import { JobProgress, useRunningJob } from './JobProgress'
import { DevelopmentPlanPanel } from './DevelopmentPlanPanel'
import { PlanPanel } from './PlanPanel'
import type { ReelsCtl } from './types'

type View = 'plan' | 'video' | 'kapak' | 'haber' | 'sablon'

export function PreviewPanel({ c, showPlan, onEdit }: { c: ReelsCtl; showPlan: boolean; onEdit: () => void }) {
  const digest = c.mode === 'digest'
  const url = digest ? c.digest?.url ?? null : c.result?.url ?? null
  const cover = (digest ? c.digest?.coverUrl : c.result?.coverUrl) ?? null
  const rendering = c.busy === 'render' || c.busy === 'digest'
  const jobId = useRunningJob(rendering)
  const [view, setView] = useState<View>('plan')
  const [askRights, setAskRights] = useState(false)
  useEffect(() => setView(url ? 'video' : 'plan'), [url])
  useEffect(() => { if (showPlan) setView('plan') }, [showPlan])
  useEffect(() => setAskRights(false), [c.picked?.newsId])
  const has = digest ? c.selected.length > 0 : !!c.picked
  const shown = c.usedTpl ?? c.effectiveTpl
  const sample = digest ? null : shown ? { name: reelTemplate(shown).label, jpg: templatePreviewUrl(shown), mp4: templateClipUrl(shown) } : c.lookId ? { name: `Kategori kartı · ${c.lookLabel ?? LOOK_LABEL[c.lookId as keyof typeof LOOK_LABEL] ?? ''}`, jpg: lookPreviewUrl(c.lookId), mp4: lookPreviewUrl(c.lookId, 'mp4') } : null
  const views = [has ? { id: 'plan' as const, label: digest ? (c.dev.on ? 'Gelişme akışı' : 'Bülten akışı') : 'Plan' } : null, url ? { id: 'video' as const, label: 'Video' } : null, cover ? { id: 'kapak' as const, label: 'Kapak' } : null, has && (digest || !url) ? { id: 'haber' as const, label: 'Önizleme' } : null, sample && !c.customTpl ? { id: 'sablon' as const, label: 'Şablon' } : null].filter((x): x is { id: View; label: string } => !!x)
  const at = views.some((x) => x.id === view) ? view : views[0]?.id ?? 'haber'
  const r = c.result
  const tplName = digest ? null : c.customTpl ? c.customTpl.name : shown ? reelTemplate(shown).label : c.template === 'none' ? 'Şablonsuz düzen' : sample?.name ?? 'Kategori kartı'
  return (
    <div className="st-panel flex min-h-0 flex-1 flex-col max-lg:min-h-[70dvh]">
      <div className="st-panel-head shrink-0 gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {views.length > 1 && !rendering ? <Segmented label="Önizleme" options={views} value={at} onChange={setView} /> : <h2 className="st-h3">{rendering ? 'Üretim' : digest ? 'Bülten akışı' : 'Kurgulanmış plan'}</h2>}
        </div>
        {rendering ? null : url ? <Pill tone="ok">Video hazır</Pill> : has ? <Pill tone="info">Taslak · 9:16</Pill> : null}
      </div>
      {rendering ? (
        <div className="st-scroll flex min-h-0 flex-1 overflow-y-auto"><JobProgress jobId={jobId} title={digest ? (c.dev.on ? 'Gelişme videosu hazırlanıyor' : 'Bülten hazırlanıyor') : 'Video hazırlanıyor'} hint={digest ? 'Genellikle 1–3 dakika sürer' : 'Genellikle 20–60 saniye; videolu haberde birkaç dakika'} /></div>
      ) : !has && !url && at !== 'sablon' ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <EmptyState icon={digest ? Clapperboard : Newspaper} title={digest ? `2–${c.dev.max} haber seçin` : c.mode === 'upload' ? 'Video ve haber seçin' : 'Haber seçin'} text={digest ? 'Seçtiğiniz haberler tek dikey videoda, belirlediğiniz sırayla okunur.' : c.mode === 'upload' ? 'Görüntü videonuzdan, başlık ve metin haberden alınır.' : 'Soldaki listeden bir haber seçtiğinizde önizlemesi burada açılır.'} />
        </div>
      ) : at === 'plan' ? (
        c.mode === 'digest' && c.dev.on ? <DevelopmentPlanPanel c={c} /> : <PlanPanel c={c} onEdit={onEdit} />
      ) : (
        <div className="min-h-0 flex-1 bg-[rgb(var(--bg-subtle))] p-4 max-lg:h-[62dvh] max-lg:flex-none">
          <PreviewStage
            ratio={9 / 16}
            footer={
              !digest && c.picked && !url ? (
                <dl className="flex w-full max-w-[420px] flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[13px]">
                  <div className="flex min-w-0 items-center gap-1.5"><dt className="st-meta">Haber</dt><dd className="max-w-[180px] truncate font-semibold text-[rgb(var(--color-text))]" title={c.picked.title}>{[c.picked.category && categoryLabel(c.picked.category), c.picked.city].filter(Boolean).join(' · ') || 'Seçili'}</dd></div>
                  {tplName ? <div className="flex min-w-0 items-center gap-1.5"><dt className="st-meta">Şablon</dt><dd className="max-w-[220px] truncate font-semibold text-[rgb(var(--color-text))]" title={tplName}>{tplName}</dd></div> : null}
                </dl>
              ) : undefined
            }
          >
            {at === 'video' && url ? (
              // eslint-disable-next-line jsx-a11y/media-has-caption
              <video key={url} src={url} poster={cover ?? undefined} controls playsInline className="h-full w-full object-contain" />
            ) : at === 'kapak' && cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt="Instagram kapağı" className="h-full w-full object-contain" />
            ) : at === 'sablon' && sample ? (
              <video key={sample.mp4} src={sample.mp4} poster={sample.jpg} muted loop autoPlay playsInline aria-label={`${sample.name} örneği`} className="h-full w-full object-cover" />
            ) : digest ? (
              <div className="flex h-full flex-col p-[8%]">
                <p className="pt-[10%] text-center text-[15px] font-bold">{c.dTitle || 'Başlıksız bülten'}</p>
                <ol className="mt-[8%] min-h-0 flex-1 space-y-2.5 overflow-hidden">
                  {c.selected.map((n, i) => <li key={n.newsId} className="flex gap-2 text-[12px] leading-snug"><b className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[rgb(var(--color-brand))]">{i + 1}</b><span className="line-clamp-2">{n.title}</span></li>)}
                </ol>
              </div>
            ) : c.picked ? (
              <>
                <Thumb src={(c.mode === 'upload' ? c.ownVideo?.poster : null) ?? c.picked.imageUrl} icon={Newspaper} className={cn('h-full w-full', !c.picked.mediaOk && c.mode !== 'upload' && 'opacity-50 grayscale')} />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[rgb(var(--st-navy))] via-[rgb(var(--st-navy)/0.9)] to-transparent p-4 pt-8 text-[13px] font-bold leading-snug">
                  {c.picked.category ? <span className="mb-2 inline-flex h-5 items-center rounded bg-[rgb(var(--color-brand))] px-1.5 text-[11px] font-bold uppercase tracking-wide">{categoryLabel(c.picked.category)}</span> : null}
                  <span className="line-clamp-4 block">{c.picked.title}</span>
                </span>
              </>
            ) : null}
          </PreviewStage>
        </div>
      )}
      {!rendering && (url || c.error || has || at === 'sablon') ? (
        <div className="st-scroll max-h-[38%] shrink-0 space-y-2 overflow-y-auto border-t border-[rgb(var(--border-subtle))] px-4 py-3 empty:hidden">
          {c.error ? <Note tone="err">{c.error}</Note> : null}
          {url ? (
            <div className="-mx-2 flex flex-wrap gap-1">
              <a href={url} target="_blank" rel="noreferrer" className={btn('ghost', 'sm')}><Download aria-hidden="true" />MP4’ü aç</a>
              {cover ? <a href={cover} target="_blank" rel="noreferrer" className={btn('ghost', 'sm')}><ImageIcon aria-hidden="true" />Kapağı aç</a> : null}
            </div>
          ) : null}
          {at === 'sablon' && sample ? <p className="st-meta">{sample.name}: örnek haberle üretilmiş gerçek şablon çıktısı.</p> : null}
          {at === 'haber' && has && !url ? <p className="st-meta">{digest ? 'Haberlerin videodaki sırası. Kesin görünüm üretimden sonra oluşur.' : 'Haberin görseli. Kesin görünüm üretimden sonra oluşur.'}</p> : null}
          {!digest && r && at !== 'sablon' ? (
            <div className="flex flex-wrap gap-1.5">
              {r.reused ? <Pill tone="info">Kayıtlı video</Pill> : null}
              <Pill>{r.media === 'video' ? 'Haber videosu' : r.media === 'image' ? 'Haber görseli' : 'Marka arka planı'}</Pill>
              {r.seconds ? <Pill>{r.seconds.toFixed(1)} sn</Pill> : null}
              {r.voice || r.engine === 'gemini' ? <Pill>{r.engine === 'gemini' ? 'Gemini sesi' : voiceLabel(r.voice ?? '')}</Pill> : null}
              {r.musicTrack || r.music ? <Pill>{r.musicTrack?.name ?? c.text.music[r.music!]?.[0] ?? r.music}</Pill> : null}
              {r.outro ? <Pill>{c.text.outro[r.outro]?.[0] ?? r.outro}</Pill> : null}
              {r.editor ? <Pill>{r.editor === 'ai' ? 'AI metni' : r.editor === 'studio' ? 'Sizin metniniz' : 'Kural metni'}</Pill> : null}
            </div>
          ) : null}
          {digest && c.digest ? <div className="flex flex-wrap gap-1.5"><Pill>{c.digest.newsIds.length} haber</Pill><Pill>{c.digest.seconds.toFixed(0)} sn</Pill><Pill>{c.digest.title}</Pill></div> : null}
          {!digest && r?.note ? <Note tone="warn">{r.note}</Note> : null}
          {!digest && c.picked?.imageUrl && !c.picked.mediaOk ? (
            <Note tone="warn">
              <p>Görsel başka bir kaynaktan. Hak onayı verilmezse videoda marka arka planı kullanılır.</p>
              {askRights ? (
                <div className="mt-2 space-y-2">
                  <p className="font-semibold">Bu haberin görselini ve videosunu kullanma hakkımız olduğunu onaylıyor musunuz? Onay sizin adınıza kaydedilir.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" busy={c.busy === 'approve'} onClick={() => c.approveMedia(true)}>Onaylıyorum</Button>
                    <Button size="sm" variant="ghost" onClick={() => setAskRights(false)}>Vazgeç</Button>
                  </div>
                </div>
              ) : (
                <Button size="sm" className="mt-2" onClick={() => setAskRights(true)}>Hakkımız var, görseli kullan</Button>
              )}
            </Note>
          ) : null}
          {!digest && c.picked?.approved ? (
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="st-meta">Görsel kullanımı onaylandı.</span><Button size="sm" variant="ghost" busy={c.busy === 'approve'} onClick={() => c.approveMedia(false)}>Onayı kaldır</Button></div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
