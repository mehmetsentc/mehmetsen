'use client'

/** Sol panel: haber (ve «Video yükle»de video) seçimi; bültende 2–7 haber sıralı seçilir. */
import { ArrowDown, ArrowUp, Check, Newspaper, RefreshCw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { categoryLabel } from '@/lib/social/automation/match'
import type { NewsPick } from '@/components/admin/social/ReelsStudio'
import { ReelsVideoPicker } from '@/components/admin/social/ReelsVideoPicker'
import { Button, EmptyState, ErrorState, IconButton, Note, Pill, SearchInput, Skeleton, Thumb } from '../../ui'
import { Fact } from '../../ui/Columns'
import { NewsContextLink } from '../../shell/NewsContextLink'
import { whenTr } from './parts'
import type { NewsFilter, ReelsCtl } from './types'

const FILTERS: Array<[NewsFilter, string]> = [
  ['all', 'Son yayınlar'],
  ['video', 'Videolu haberler'],
  ['media', 'Görseli hazır olanlar'],
  ['canakkale', 'Çanakkale'],
  ['featured', 'Öne çıkanlar'],
]

function Badges({ n }: { n: NewsPick }) {
  const ext = n.videoKind === 'youtube' || n.videoKind === 'embed'
  return (
    <>
      {n.hasVideo ? (
        <Pill tone={ext ? 'warn' : 'info'}>
          <span title={ext ? 'Dış oynatıcıdaki video indirilmez; haber fotoğraflarıyla hazırlanır.' : 'Haberin kendi videosu kullanılır.'}>{n.videoKind === 'youtube' ? 'YouTube' : ext ? 'Dış video' : 'Video'}</span>
        </Pill>
      ) : null}
      {n.mediaOk ? (
        n.rightsOk === false ? <Pill><span title="Başka kaynaktan; «her zaman kullan» ayarıyla kullanılıyor">Kaynak görseli</span></Pill> : <Pill tone="ok">Görsel hazır</Pill>
      ) : n.imageUrl ? (
        <Pill tone="warn">Hak onayı</Pill>
      ) : null}
    </>
  )
}

function Row({ n, index, multi, on, full, onClick }: { n: NewsPick; index: number; multi: boolean; on: boolean; full: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" aria-pressed={on} disabled={multi && !on && full} onClick={onClick} className={cn('flex w-full gap-3 rounded-lg p-2 text-left transition-colors disabled:opacity-45', on ? 'bg-[rgb(var(--st-info-soft))] ring-1 ring-[rgb(var(--st-focus))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
        <span className="relative h-14 w-[76px] shrink-0">
          <Thumb src={n.imageUrl} icon={Newspaper} className="h-full w-full rounded-lg" />
          {on ? (
            <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] px-1 text-[12px] font-bold text-white">
              {multi ? index + 1 : <Check className="h-4 w-4" aria-hidden="true" />}
            </span>
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[rgb(var(--color-text))]">{n.title}</span>
          <span className="st-meta mt-1 block truncate">{[n.category && categoryLabel(n.category), n.city, n.publishedAt ? whenTr(n.publishedAt) : null].filter(Boolean).join(' · ')}</span>
          <span className="mt-1 flex flex-wrap gap-1"><Badges n={n} /></span>
        </span>
      </button>
    </li>
  )
}

export function SourcePanel({ c }: { c: ReelsCtl }) {
  const multi = c.mode === 'digest'
  const full = c.selected.length >= c.dev.max
  return (
    <div className="flex min-h-full flex-col">
      {c.mode === 'upload' ? (
        <section className="border-b border-[rgb(var(--border-subtle))] p-4">
          <h3 className="st-h3 mb-2.5">Video</h3>
          <ReelsVideoPicker value={c.ownVideo} onChange={c.setOwnVideo} />
        </section>
      ) : null}
      {multi && c.selected.length ? (
        <section className="border-b border-[rgb(var(--border-subtle))] p-4">
          <h3 className="st-h3 mb-2">{c.dev.on ? 'Gelişme sırası' : 'Bülten sırası'}</h3>
          <ol className="space-y-1">
            {c.selected.map((n, i) => (
              <li key={n.newsId} className="st-inset flex items-center gap-2 py-1 pl-2.5 pr-1">
                <span className="w-4 shrink-0 text-center text-[13px] font-bold tabular-nums text-[rgb(var(--color-brand))]">{i + 1}</span>
                <span className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug font-medium" title={n.title}>{n.title}</span>
                <IconButton icon={ArrowUp} label={`${i + 1}. haberi yukarı taşı`} disabled={i === 0} onClick={() => c.move(i, -1)} className="!h-9 !w-8" />
                <IconButton icon={ArrowDown} label={`${i + 1}. haberi aşağı taşı`} disabled={i === c.selected.length - 1} onClick={() => c.move(i, 1)} className="!h-9 !w-8" />
                <IconButton icon={X} label={`${i + 1}. haberi çıkar`} onClick={() => c.toggleDigest(n)} className="!h-9 !w-8" />
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {!multi && c.picked ? (
        <section aria-label="Seçilen haber" className="space-y-2 border-b border-[rgb(var(--border-subtle))] p-4">
          <Fact label="Kaynak haber">{c.picked.title}</Fact>
          <Fact label="Hak kontrolü" tone={c.picked.imageUrl && !c.picked.mediaOk ? 'warn' : 'ok'}>{!c.picked.imageUrl ? 'görsel yok, marka arka planı kullanılır' : !c.picked.mediaOk ? 'görsel için onay gerekiyor' : c.picked.rightsOk === false ? 'kaynak görseli, genel kuralla kullanılıyor' : 'görsel kullanılabilir'}</Fact>
          <NewsContextLink newsId={c.picked.newsId} label="Kaynak bağlantısı" />
        </section>
      ) : null}
      <div className="sticky top-0 z-10 space-y-2 border-b border-[rgb(var(--border-subtle))] bg-[rgb(var(--color-card))] p-4">
        {c.mode === 'upload' ? <h3 className="st-h3">Videonun haberi</h3> : null}
        <form onSubmit={(e) => (e.preventDefault(), c.searchNow())}>
          <SearchInput value={c.q} onChange={c.setQ} placeholder="Haber başlığında ara" />
        </form>
        <div className="flex gap-2">
          <select aria-label="Haber süzgeci" value={c.filter} onChange={(e) => c.pickFilter(e.target.value as NewsFilter)} className="st-input min-w-0 flex-1">
            {FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <IconButton icon={RefreshCw} label="Listeyi yenile" disabled={c.newsLoading} onClick={c.searchNow} className={cn(c.newsLoading && '[&>svg]:animate-spin')} />
        </div>
      </div>
      {c.newsError && !c.news.length ? (
        <ErrorState compact title="Haberler yüklenemedi" text={c.newsError} onRetry={c.searchNow} />
      ) : (c.newsLoading || !c.ready) && !c.news.length ? (
        <div className="space-y-3 p-4" aria-busy="true" aria-label="Haberler yükleniyor">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex gap-3"><Skeleton className="h-14 w-[76px]" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-3 w-2/3" /></div></div>)}
        </div>
      ) : !c.news.length ? (
        <EmptyState compact icon={Newspaper} title="Haber bulunamadı" text={c.q.trim() || c.filter !== 'all' ? 'Başka bir kelime ya da süzgeç deneyin.' : 'Yayımlanan haberler burada listelenir.'} action={c.newsMore ? <Button onClick={c.loadMore} busy={c.newsLoading}>Daha eski haberlere bak</Button> : undefined} />
      ) : (
        <ul className="space-y-1 p-2">
          {c.newsError ? <li><Note tone="err">Liste yenilenemedi. {c.newsError}</Note></li> : null}
          {c.news.map((n) => {
            const index = c.selected.findIndex((x) => x.newsId === n.newsId)
            return <Row key={n.newsId} n={n} index={index} multi={multi} full={full} on={multi ? index >= 0 : c.picked?.newsId === n.newsId} onClick={() => (multi ? c.toggleDigest(n) : c.pickSingle(n))} />
          })}
          {c.newsMore ? <li className="p-2"><Button className="w-full" busy={c.newsLoading} onClick={c.loadMore}>Daha eski haberler</Button></li> : null}
        </ul>
      )}
    </div>
  )
}
