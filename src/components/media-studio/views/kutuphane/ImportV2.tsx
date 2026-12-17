'use client'

/** LİNKTEN İÇE AKTAR — tek bağlantı alanı, inceleme sonucu ve indirmeler. Komutlar ImportScreen / useStudioActions'tadır. */
import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Download, FileText, FileVideo, Film, Image as ImageIcon, Images, Link2, Plus, RotateCcw, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AnalysisItem, AssetChoice } from '@/media-studio/types'
import { parseImportText } from '@/media-studio/urlInput'
import { useStudio } from '@/media-studio/useStudio'
import { useStudioActions } from '../../studioActions'
import { useStudioLinks } from '../../studioLinks'
import { Button, EmptyState, Note, Skeleton } from '../../ui'
import { JobPanel, isActiveJob, isDoneJob } from './JobsV2'
import { useAction } from './parts'

const ORDER: AssetChoice[] = ['video', 'images', 'description', 'thumbnail', 'metadata', 'subtitle', 'audio']
const ICON: Partial<Record<AssetChoice, LucideIcon>> = { video: Film, images: Images, thumbnail: ImageIcon }
const LABEL: Partial<Record<AssetChoice, string>> = { metadata: 'Bilgi dosyası' }

function UrlForm({ text, setText, pending, error, quiet, onAnalyze, onClearError }: { text: string; quiet: boolean; setText: (v: string) => void; pending: boolean; error: string | null; onAnalyze: () => void; onClearError: () => void }) {
  const draft = parseImportText(text)
  const [hot, setHot] = useState(false)
  const [touched, setTouched] = useState(false)
  const lines = text.split('\n').length
  const bad = touched && draft.invalidCount > 0
  const go = () => {
    setTouched(true)
    if (draft.urlCount) onAnalyze()
    else document.getElementById('media-studio-urls')?.focus()
  }
  return (
    <section aria-label="Bağlantı ekle" className="st-panel p-4">
      <label htmlFor="media-studio-urls" className="st-label">Bağlantı</label>
      <div className="flex gap-3 max-sm:flex-col">
        <div className="relative min-w-0 flex-1">
          <Link2 className="pointer-events-none absolute left-4 top-[15px] h-[18px] w-[18px] text-[rgb(var(--color-muted))]" aria-hidden="true" />
          <textarea
            id="media-studio-urls"
            value={text}
            rows={Math.min(8, lines)}
            spellCheck={false}
            aria-invalid={bad || undefined}
            aria-describedby="media-studio-urls-hint"
            placeholder="https://…"
            onChange={(e) => (setText(e.target.value), setTouched(false), error && onClearError())}
            onBlur={() => text.trim() && setTouched(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) (e.preventDefault(), go())
            }}
            onDragOver={(e) => (e.preventDefault(), setHot(true))}
            onDragLeave={() => setHot(false)}
            onDrop={(e) => {
              e.preventDefault()
              setHot(false)
              const v = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')).trim()
              if (v) setText(text.trim() ? `${text.trim()}\n${v}` : v)
            }}
            className={cn('st-input block min-h-12 resize-none py-[13px] pl-11 text-[15px]', hot && 'border-[rgb(var(--color-brand))]', bad && 'border-[rgb(var(--st-err))]')}
          />
        </div>
        <Button variant={quiet ? 'secondary' : 'primary'} busy={pending} onClick={go} className="h-12 px-6">{pending ? 'İnceleniyor' : 'İncele'}{pending ? null : <ArrowRight aria-hidden="true" />}</Button>
      </div>
      <div id="media-studio-urls-hint" className="st-meta mt-2 flex flex-wrap gap-x-4 gap-y-1" aria-live="polite">
        <span>Video ya da görsel dosyası veya bunları içeren açık bir sayfa. Birden çok bağlantı için her satıra bir tane yazın.</span>
        {draft.urlCount > 1 ? <b className="text-[rgb(var(--color-text))]">{draft.urlCount} bağlantı</b> : null}
        {draft.duplicateCount ? <span className="text-[rgb(var(--st-warn))]">{draft.duplicateCount} tekrar sayılmadı</span> : null}
      </div>
      {bad ? <Note tone="err" className="mt-3">Geçerli bir adres değil: <span className="break-all">{draft.lines.filter((l) => !l.valid).slice(0, 3).map((l) => l.raw).join(', ')}</span>. Adres http:// ya da https:// ile başlamalı.</Note> : null}
      {error ? (
        <Note tone="err" className="mt-3">
          <p className="font-semibold">Bağlantı incelenemedi</p>
          <p>{error}</p>
          <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" icon={RotateCcw} onClick={onAnalyze}>Yeniden dene</Button><Button size="sm" icon={Plus} onClick={() => (setText(''), onClearError(), document.getElementById('media-studio-urls')?.focus())}>Yeni bağlantı ekle</Button></div>
        </Note>
      ) : null}
    </section>
  )
}

function ResultRow({ item, busy, onRetry }: { item: AnalysisItem; busy: boolean; onRetry: () => void }) {
  const s = useStudio()
  const actions = useStudioActions()
  const ready = item.status === 'READY'
  const on = s.selectedAnalysisIds.includes(item.id)
  const picked = s.assetSelection[item.id] ?? []
  const choices = ORDER.flatMap((k) => item.assets.filter((a) => a.key === k && a.available))
  return (
    <li className="flex gap-4 px-4 py-4">
      <span className="flex h-10 w-4 shrink-0 items-center">{ready ? <input type="checkbox" className="st-check" checked={on} aria-label={`${item.title} seç`} onChange={() => actions.toggleAnalysis(item.id)} /> : null}</span>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', ready ? 'bg-[rgb(var(--color-surface))] text-[rgb(var(--text-secondary))]' : 'bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]')}>
        {ready ? (choices.some((c) => c.key === 'video') ? <FileVideo className="h-5 w-5" aria-hidden="true" /> : choices.some((c) => c.key === 'images') ? <ImageIcon className="h-5 w-5" aria-hidden="true" /> : <FileText className="h-5 w-5" aria-hidden="true" />) : <AlertTriangle className="h-5 w-5" aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="st-h3 break-words">{item.title}</p>
        <p className="st-meta [overflow-wrap:anywhere]">{[item.source, item.durationLabel, item.qualityLabel].filter(Boolean).join(' · ')}</p>
        {ready ? (
          <div role="group" aria-label={`${item.title}: indirilecek parçalar`} className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
            {choices.map((a) => {
              const Icon = ICON[a.key] ?? FileText
              return (
                <label key={a.key} className="flex min-h-9 cursor-pointer items-center gap-2 text-[14px] text-[rgb(var(--color-body))]">
                  <input type="checkbox" className="st-check" checked={picked.includes(a.key)} onChange={() => actions.toggleAsset(item.id, a.key)} />
                  <Icon className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden="true" />{LABEL[a.key] ?? a.label}
                </label>
              )
            })}
          </div>
        ) : (
          <>
            <p className="mt-1 text-[13px] text-[rgb(var(--st-err))]">{item.errorTitle ?? 'Bağlantıdan dosya alınamadı.'}</p>
            {item.errorDetail && item.errorDetail !== item.errorTitle ? <p className="st-meta">{item.errorDetail}</p> : null}
            <div className="mt-3"><Button size="sm" icon={RotateCcw} busy={busy} onClick={onRetry}>Yeniden dene</Button></div>
          </>
        )}
      </div>
    </li>
  )
}

export function ImportV2({ text, setText, pending, error, onClearError, analyze }: { text: string; setText: (v: string) => void; pending: boolean; error: string | null; onClearError: () => void; analyze: (text: string) => void }) {
  const s = useStudio()
  const actions = useStudioActions()
  const links = useStudioLinks()
  const { busy, run } = useAction()
  const items = s.analyses
  const ready = items.filter((i) => i.status === 'READY').length
  const active = s.jobs.filter(isActiveJob)
  const done = s.jobs.filter(isDoneJob)
  const failed = s.jobs.filter((j) => j.status === 'FAILED')
  const all = (path: string) => <Link prefetch={false} href={links.href(path)} className="st-link">Tümü <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
  // eski sonuçlar sunucuda kalıp ikinci kez listelenmesin diye önce temizlenir
  const retry = () => {
    const urls = items.map((x) => x.url).join('\n')
    void run('clear', () => actions.clearAnalyses()).then((ok) => ok && analyze(urls))
  }
  return (
    <div className="space-y-6">
      <UrlForm text={text} setText={setText} pending={pending} error={error} quiet={ready > 0} onAnalyze={() => analyze(text)} onClearError={onClearError} />
      {items.length ? (
        <section aria-label="İnceleme sonucu" className="st-panel">
          <div className="st-panel-head flex-wrap py-2">
            <h2 className="st-h2">{items.length} içerik bulundu{ready ? <span className="ml-2 text-[14px] font-medium text-[rgb(var(--color-muted))]">{s.selectedAnalysisIds.length} seçili</span> : null}</h2>
            <div className="flex flex-wrap gap-2">
              {ready > 1 ? <Button size="sm" variant="ghost" onClick={() => actions.selectAll()}>Tümünü seç</Button> : null}
              <Button size="sm" variant="ghost" busy={busy === 'clear'} onClick={() => void run('clear', () => actions.clearAnalyses())}>Listeyi temizle</Button>
            </div>
          </div>
          {pending ? <div className="p-4"><Skeleton className="h-16" /></div> : <ul className="divide-y divide-[rgb(var(--border-subtle))]">{items.map((i) => <ResultRow key={i.id} item={i} busy={pending} onRetry={retry} />)}</ul>}
          {ready ? (
            <div className="flex flex-wrap items-center gap-3 border-t border-[rgb(var(--border-subtle))] px-4 py-3">
              <p className="st-meta min-w-0 flex-1 basis-60">İndirmek yayın izni vermez. Yayınlamadan önce kullanım hakkını doğrulayın.</p>
              <Button variant="primary" icon={Download} busy={busy === 'enqueue'} disabled={!s.selectedAnalysisIds.length} onClick={() => void run('enqueue', async () => (await actions.enqueue(), setText('')))}>Seçilenleri indir</Button>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <JobPanel title="Etkin indirmeler" jobs={active} action={all('/admin/media-studio/jobs')} empty={<p className="st-meta px-4 py-6">Süren ya da bekleyen indirme yok.</p>} />
          {failed.length ? <JobPanel title="Başarısız" jobs={failed.slice(0, 3)} action={all('/admin/media-studio/failed')} explain /> : null}
        </div>
        <JobPanel title="Tamamlanan" jobs={done.slice(0, 5)} action={all('/admin/media-studio/library')} empty={<EmptyState compact icon={Download} title="Tamamlanan indirme yok" />} />
      </div>
    </div>
  )
}
