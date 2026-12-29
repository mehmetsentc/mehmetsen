'use client'

/** Kaydedilen haber videoları: süzgeçler, etkileşim ve yeniden paylaşım. */
import { Bookmark, Download, Eye, FileText, Film, Heart, Image as ImageIcon, MessageCircle, Play, RefreshCw, Repeat2, SearchX, Send, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { formatCountTr, PLATFORM_TR, type EngagementMetricKey, type EngagementMetrics } from '@/lib/social/engagement/model'
import { isItemShared, type LibraryItem, type LibrarySort } from '@/components/admin/social/ReelLibraryPanel'
import { Button, Drawer, EmptyState, ErrorState, OverflowMenu, Pill, SearchInput, Segmented, Skeleton, Thumb } from '../../ui'
import { whenTr } from './parts'
import { SHARE_SKIN } from './skin'

const ICON: Array<[EngagementMetricKey, typeof Eye, string]> = [['views', Eye, 'görüntülenme'], ['likes', Heart, 'beğeni'], ['comments', MessageCircle, 'yorum'], ['saves', Bookmark, 'kaydetme'], ['shares', Repeat2, 'paylaşım']]
const SORT: Array<[LibrarySort, string]> = [['newest', 'En yeni'], ['views', 'En çok görüntülenen'], ['likes', 'En çok beğenilen'], ['comments', 'En çok yorumlanan'], ['saves', 'En çok kaydedilen'], ['shares', 'En çok paylaşılan']]

export interface LibraryCtl {
  items: LibraryItem[] | null
  list: LibraryItem[]
  error: string | null
  load: () => void
  f: { q: string; cat: string; city: string; shared: '' | 'yes' | 'no'; sort: LibrarySort }
  set: (p: Partial<LibraryCtl['f']>) => void
  cats: Array<[string, string]>
  cities: Array<[string, string]>
  sum: EngagementMetrics
  metricsOf: (i: LibraryItem) => EngagementMetrics
  queue: ReactNode
  share: { item: LibraryItem; mode: 'reel' | 'video_story' } | null
  setShare: (s: { item: LibraryItem; mode: 'reel' | 'video_story' } | null) => void
  shareFlow: ReactNode
  tiktok: LibraryItem | null
  /** HATALI VİDEO (28 Ara 2026): kaydı sil (dosya + kapak); haber «Paylaş» ile yeniden üretir */
  remove: LibraryItem | null
  setRemove: (it: LibraryItem | null) => void
  removing: boolean
  doRemove: () => void
  setTiktok: (i: LibraryItem | null) => void
  tiktokForm: ReactNode
}

const FORMAT_TR = (f: string) => (f === 'reel' ? 'Video' : f === 'video_story' ? 'Hikâye' : f === 'story' ? 'Hikâye' : 'Gönderi')

/** Paylaşım durumu: yayın kaydındaki hesaplar (anında) + okunduysa etkileşim sayıları. */
function ShareStatus({ it, posts, hasViews }: { it: LibraryItem; posts: NonNullable<LibraryItem['engagement']>['platforms']; hasViews: boolean }) {
  const shares = it.shares ?? []
  if (!shares.length && !posts.length) return <span><Pill>Paylaşılmadı</Pill></span>
  const ok = shares.filter((s) => s.status === 'succeeded')
  const unsure = shares.filter((s) => s.status === 'uncertain')
  const failed = shares.filter((s) => s.status === 'failed')
  // Yayın kaydında olmayan ama etkileşimi okunan eski gönderiler de listede kalır.
  const extra = posts.filter((p) => !shares.some((s) => s.platform === p.platform && s.format === p.format && (s.accountName ?? '') === (p.accountName ?? '')))
  const count = ok.length + extra.length
  return (
    <details className="text-[13px]">
      <summary className="cursor-pointer list-none">
        {count ? <Pill tone="ok">Paylaşıldı · {count} hesap</Pill> : null}
        {unsure.length ? <Pill tone="warn" className={count ? 'ml-1' : ''}>{unsure.length} sonucu belirsiz</Pill> : null}
        {failed.length ? <Pill tone="err" className={count || unsure.length ? 'ml-1' : ''}>{failed.length} başarısız</Pill> : null}
        {!hasViews && count ? <span className="st-meta ml-1">sayılar bekleniyor</span> : null}
      </summary>
      <ul className="mt-1 space-y-1">
        {shares.map((s, i) => {
          const name = `${PLATFORM_TR[s.platform as keyof typeof PLATFORM_TR] ?? s.platform} ${s.accountName ?? ''}`
          const post = posts.find((p) => p.platform === s.platform && p.format === s.format && (p.accountName ?? '') === (s.accountName ?? ''))
          return (
            <li key={`s${i}`}>
              {s.permalink ? <a href={s.permalink} target="_blank" rel="noopener noreferrer" className="st-link">{name}</a> : name}
              <span className="st-meta block">{FORMAT_TR(s.format)}{s.status === 'uncertain' ? ' · sonucu belirsiz, doğrulanmadı' : s.status === 'failed' ? ' · son deneme başarısız' : ''}{s.at ? ` · ${whenTr(s.at)}` : ''}{post ? ICON.filter(([k]) => typeof post.metrics[k] === 'number').map(([k, , l]) => ` · ${formatCountTr(post.metrics[k]!)} ${l}`) : ''}</span>
            </li>
          )
        })}
        {extra.map((p, i) => <li key={`e${i}`}>{p.permalink ? <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="st-link">{PLATFORM_TR[p.platform]} {p.accountName ?? ''}</a> : `${PLATFORM_TR[p.platform]} ${p.accountName ?? ''}`}<span className="st-meta block">{FORMAT_TR(p.format)}{ICON.filter(([k]) => typeof p.metrics[k] === 'number').map(([k, , l]) => ` · ${formatCountTr(p.metrics[k]!)} ${l}`)}{p.missing.length ? ' · ek izin gerekir' : ''}</span></li>)}
      </ul>
    </details>
  )
}

export function LibraryV2({ c }: { c: LibraryCtl }) {
  const router = useRouter() // baştan yükleme yok: dönünce arama ve süzgeçler durur
  const [play, setPlay] = useState<LibraryItem | null>(null)
  const { f } = c
  const dirty = !!(f.q || f.cat || f.city || f.shared || f.sort !== 'newest')
  const clear = () => c.set({ q: '', cat: '', city: '', shared: '', sort: 'newest' })
  return (
    <div className="space-y-4">
      {c.queue}
      <div role="search" className="grid grid-cols-2 gap-2 md:grid-cols-3 min-[1400px]:grid-cols-[minmax(200px,1fr)_180px_180px_200px_200px_auto]">
        <SearchInput value={f.q} onChange={(q) => c.set({ q })} placeholder="Başlıkta ara" className="max-md:col-span-2" />
        <select aria-label="Kategori" value={f.cat} onChange={(e) => c.set({ cat: e.target.value })} className="st-input"><option value="">Bütün kategoriler</option>{c.cats.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
        <select aria-label="Konum" value={f.city} onChange={(e) => c.set({ city: e.target.value })} className="st-input"><option value="">Bütün konumlar</option><option value="__none">İl bilgisi olmayanlar</option>{c.cities.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
        <select aria-label="Paylaşım durumu" value={f.shared} onChange={(e) => c.set({ shared: e.target.value as '' })} className="st-input"><option value="">Paylaşım: hepsi</option><option value="yes">Paylaşılanlar</option><option value="no">Paylaşılmayanlar</option></select>
        <select aria-label="Sıralama" value={f.sort} onChange={(e) => c.set({ sort: e.target.value as LibrarySort })} className="st-input">{SORT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <Button icon={RefreshCw} onClick={c.load}>Yenile</Button>
      </div>
      {c.items ? (
        <div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[14px] font-semibold">{c.list.length} video</span>
          {ICON.filter(([k]) => typeof c.sum[k] === 'number').map(([k, , l]) => <span key={k} className="st-meta">{formatCountTr(c.sum[k]!)} {l}</span>)}
          {dirty ? <Button size="sm" variant="ghost" onClick={clear}>Süzgeçleri temizle</Button> : null}
        </div>
      ) : null}
      {c.error ? <ErrorState title="Kaydedilen videolar yüklenemedi" text={c.error} onRetry={c.load} /> : !c.items ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7" aria-busy="true">{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="aspect-[9/16]" />)}</div>
      ) : !c.list.length ? (
        c.items.length ? <EmptyState icon={SearchX} title="Süzgeçlere uyan video yok" action={<Button onClick={clear}>Süzgeçleri temizle</Button>} /> : <EmptyState icon={Film} title="Henüz kayıtlı video yok" text="«Tek haber» bölümünde ürettiğiniz videolar burada saklanır." />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7">
          {c.list.map((it) => {
            const m = c.metricsOf(it)
            const posts = it.engagement?.platforms ?? []
            const views = ICON.filter(([k]) => typeof m[k] === 'number')
            return (
              <li key={it.newsId} className="st-panel flex flex-col overflow-hidden">
                <button type="button" onClick={() => setPlay(it)} aria-label={`Oynat: ${it.headline}`} className="group relative block">
                  <Thumb src={it.coverUrl} icon={Film} className="aspect-[4/5] w-full">
                    <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30"><Play aria-hidden="true" className="h-11 w-11 rounded-full bg-black/60 p-3 text-white" /></span>
                    {it.seconds ? <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 text-[12px] font-medium tabular-nums text-white">{it.seconds.toFixed(0)} sn</span> : null}
                  </Thumb>
                </button>
                <div className="flex flex-1 flex-col gap-1.5 p-3">
                  <p className="line-clamp-2 text-[14px] font-semibold leading-snug">{it.headline}</p>
                  <p className="st-meta truncate">{[it.categoryName, it.digest?.count ? `${it.digest.count} haber` : null, it.cityName, it.districtName, it.updatedAt ? whenTr(Date.parse(it.updatedAt)) : null, it.renders > 1 ? `${it.renders}. sürüm` : null].filter(Boolean).join(' · ')}</p>
                  {views.length ? <p aria-label="Sosyal medya etkileşimi" className="flex flex-wrap gap-x-3 text-[13px] tabular-nums">{views.map(([k, I, l]) => <span key={k} title={l} className="inline-flex items-center gap-1"><I aria-hidden="true" className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />{formatCountTr(m[k]!)}</span>)}</p> : null}
                  <ShareStatus it={it} posts={posts} hasViews={views.length > 0} />
                  <div className="mt-auto flex items-center gap-1 pt-1">
                    <Button size="sm" icon={Send} className="min-w-0 flex-1" onClick={() => c.setShare({ item: it, mode: 'reel' })}>Paylaş</Button>
                    <OverflowMenu items={[
                      it.digest ? null : { label: 'TikTok’ta paylaş', icon: Send, onSelect: () => c.setTiktok(it) },
                      { label: 'MP4 aç', icon: Download, onSelect: () => void window.open(it.url, '_blank', 'noreferrer') },
                      it.coverUrl ? { label: 'Kapağı aç', icon: ImageIcon, onSelect: () => void window.open(it.coverUrl!, '_blank', 'noreferrer') } : null,
                      it.digest ? null : { label: 'Haberi düzenle', icon: FileText, onSelect: () => router.push(`/admin/news/${it.newsId}/edit`) },
                      { label: 'Hatalı videoyu sil', icon: Trash2, onSelect: () => c.setRemove(it) },
                    ]} />
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Drawer open={!!play} onClose={() => setPlay(null)} title={play?.headline ?? ''} width={460}>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        {play ? <video src={play.url} poster={play.coverUrl ?? undefined} controls autoPlay playsInline className="mx-auto max-h-[78dvh] rounded-xl bg-black" /> : null}
      </Drawer>
      <Drawer open={!!c.share} onClose={() => c.setShare(null)} title="Videoyu paylaş" width={520}>
        {c.share ? (
          <div className="space-y-4">
            <p className="text-[15px] font-semibold">{c.share.item.headline}</p>
            {c.share.item.digest ? null : <Segmented label="Paylaşım biçimi" options={[{ id: 'reel', label: 'Reels' }, { id: 'video_story', label: 'Video hikâye' }]} value={c.share.mode} onChange={(mode) => c.setShare({ item: c.share!.item, mode })} className="w-full [&>button]:flex-1 [&>button]:justify-center" />}
            {c.shareFlow}
          </div>
        ) : null}
      </Drawer>
      <Drawer open={!!c.remove} onClose={() => (c.removing ? undefined : c.setRemove(null))} title="Hatalı videoyu sil" width={460}>
        {c.remove ? (
          <div className="space-y-3">
            <p className="text-[15px] font-semibold">{c.remove.headline}</p>
            <p className="text-[13px]">Video ve kapak dosyası silinir, kayıt Kaydedilenler'den kalkar. Sosyal medyadaki paylaşımlar silinmez.</p>
            {c.remove.digest ? null : <p className="st-meta">Yeniden üretmek için haberde «Paylaş»a basın; video sıfırdan üretilir. Aynı hesaplara göndermek için paylaşırken «Daha önce paylaşılan hesaplara yeniden gönder» kutusunu işaretleyin.</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" disabled={c.removing} onClick={() => c.setRemove(null)}>Vazgeç</Button>
              <Button variant="primary" icon={Trash2} busy={c.removing} onClick={c.doRemove}>Sil</Button>
            </div>
          </div>
        ) : null}
      </Drawer>
      <Drawer open={!!c.tiktok} onClose={() => c.setTiktok(null)} title="TikTok’ta paylaş" width={520}>
        {c.tiktok ? <div className="space-y-3"><p className="text-[15px] font-semibold">{c.tiktok.headline}</p><div className={SHARE_SKIN}>{c.tiktokForm}</div></div> : null}
      </Drawer>
    </div>
  )
}

export function TikTokQueueV2({ error, items, busy, onOpen, onSkip, open, onClose, form }: { error: string | null; items: Array<{ jobId: string; title: string; meta: string }>; busy: string | null; onOpen: (id: string) => void; onSkip: (id: string) => void; open: string | null; onClose: () => void; form: ReactNode }) {
  return (
    <>
      {error ? <ErrorState compact title="TikTok onay listesi yüklenemedi" text={error} /> : items.length ? (
        <section className="st-panel" aria-label="TikTok onayı bekleyenler">
          <div className="st-panel-head"><h2 className="st-h2">TikTok onayı bekleyen {items.length} video</h2></div>
          <ul className="divide-y divide-[rgb(var(--border-subtle))]">
            {items.map((i) => (
              <li key={i.jobId} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-56"><p className="truncate text-[14px] font-medium">{i.title}</p><p className="st-meta">{i.meta}</p></div>
                <Button size="sm" onClick={() => onOpen(i.jobId)}>İncele ve onayla</Button>
                <Button size="sm" variant="ghost" busy={busy === i.jobId} onClick={() => onSkip(i.jobId)}>Atla</Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Drawer open={!!open} onClose={onClose} title="TikTok’ta paylaş" width={520}><div className="space-y-3"><p className="text-[15px] font-semibold">{open}</p><div className={SHARE_SKIN}>{form}</div></div></Drawer>
    </>
  )
}
