'use client'

/**
 * Paylaşımlar — bir hesabın gönderi kitaplığı.
 *  · «NaHaber’den»: yayın kaydı (yayımlanan, başarısız, belirsiz…) + son okunan metrikler.
 *  · «Platformda»: hesabın platformdaki son gönderileri (doğrudan platformda yapılanlar dahil),
 *    istek üzerine okunur, 5 dk önbellek. Gönderi açılınca yorumları platformdan okunur.
 * Belirsiz yayınlar buradan yeniden gönderilmez (K75/K80): yalnız bilgi ve platform bağlantısı.
 */
import { useMemo, useState } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { AlertTriangle, ExternalLink, Eye, EyeOff, Film, Globe, Heart, ImageIcon, LayoutGrid, List, MessageSquare, RefreshCw, Type, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { REPLY_MAX } from '@/lib/social/inbox/model'
import { capOf, handle, studioCall, useStudioData, useStudioQuery, type StudioAccount } from '../data'
import { Empty, ErrorBox, NoAccess, Num, PLATFORM, Pill, Segmented, Skeleton, SourceNote, btnGhost, btnSecondary, card, focus, fmtAgo, fmtDateTime, muted } from '../ui'
import { BASE } from '../nav'
import { PostThumb } from './CommentsView'
import { ReplyBox } from '../ReplyBox'

type Metrics = Partial<Record<'views' | 'likes' | 'comments' | 'shares' | 'saves', number>>
type LedgerPost = { id: string; newsId: string; format: string; status: string; title: string | null; imageUrl: string | null; newsUrl: string | null; externalPostId: string | null; permalink: string | null; trigger: string | null; updatedAt: number; publishedAt: number | null; errorCode: string | null; metrics: Metrics | null; metricsState: string | null; metricsAt: number | null; missing: string[] }
type PlatformPost = { id: string; kind: 'image' | 'video' | 'reel' | 'carousel' | 'story' | 'text' | 'unknown'; caption: string; mediaUrl: string | null; thumbnailUrl: string | null; permalink: string | null; at: number | null; likes: number | null; comments: number | null }
type ReadState = 'ok' | 'permission_missing' | 'unsupported' | 'account_unavailable' | 'error'
type PlatformComment = { id: string; author: string | null; text: string; at: number | null; replies: Array<{ id: string; author: string | null; text: string; at: number | null }> }

const FORMAT: Record<string, string> = { post: 'Gönderi', story: 'Hikâye', reel: 'Reels', video: 'Video', video_story: 'Video hikâye', text: 'Metin', short: 'Shorts' }
const KIND: Record<PlatformPost['kind'], string> = { image: 'Fotoğraf', video: 'Video', reel: 'Reels', carousel: 'Albüm', story: 'Hikâye', text: 'Metin', unknown: 'Gönderi' }
const STATUS: Record<string, { t: string; tone: 'ok' | 'bad' | 'warn' | 'info' | 'neutral' }> = {
  succeeded: { t: 'Yayımlandı', tone: 'ok' },
  failed: { t: 'Başarısız', tone: 'bad' },
  uncertain: { t: 'Belirsiz', tone: 'warn' },
  publishing: { t: 'Gönderiliyor', tone: 'info' },
}
const READ_TEXT: Record<Exclude<ReadState, 'ok'>, string> = {
  permission_missing: 'Bu hesapta platformdaki gönderileri okuma izni yok.',
  unsupported: 'Bu platform, gönderi listesini resmî API ile vermiyor.',
  account_unavailable: 'Hesabın bağlantısı kullanılamıyor (yeniden bağlanmalı ya da duraklatıldı).',
  error: 'Platform şu an yanıt vermedi; biraz sonra yeniden deneyin.',
}

type Lib = 'nahaber' | 'platform'
type Kind = 'all' | 'photo' | 'video' | 'story' | 'text' | 'failed' | 'uncertain'

function ledgerKind(p: LedgerPost): Kind {
  if (p.format === 'story' || p.format === 'video_story') return 'story'
  if (p.format === 'reel' || p.format === 'video' || p.format === 'short') return 'video'
  if (p.format === 'text') return 'text'
  return 'photo'
}

export function PostsView({ account }: { account: StudioAccount }) {
  const { central } = useStudioData()
  const [lib, setLib] = useState<Lib>('nahaber')
  const [kind, setKind] = useState<Kind>('all')
  const [grid, setGrid] = useState(true)
  const ledger = useStudioQuery<{ items: LedgerPost[]; generatedAt: number }>(central && lib === 'nahaber' ? `/api/admin/social/studio/posts?accountId=${encodeURIComponent(account.id)}` : null)
  const [cursor, setCursor] = useState<string | null>(null)
  const plat = useStudioQuery<{ state: ReadState; items: PlatformPost[]; next: string | null; cachedAt: number }>(central && lib === 'platform' ? `/api/admin/social/studio/posts?accountId=${encodeURIComponent(account.id)}&source=platform${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}` : null)
  const [open, setOpen] = useState<PlatformPost | null>(null)

  const items = useMemo(() => {
    const all = ledger.data?.items ?? []
    if (kind === 'all') return all
    if (kind === 'failed') return all.filter((p) => p.status === 'failed')
    if (kind === 'uncertain') return all.filter((p) => p.status === 'uncertain')
    return all.filter((p) => ledgerKind(p) === kind)
  }, [ledger.data, kind])
  const counts = useMemo(() => {
    const all = ledger.data?.items ?? []
    const c = (f: (p: LedgerPost) => boolean) => all.filter(f).length
    return { all: all.length, photo: c((p) => ledgerKind(p) === 'photo'), video: c((p) => ledgerKind(p) === 'video'), story: c((p) => ledgerKind(p) === 'story'), text: c((p) => ledgerKind(p) === 'text'), failed: c((p) => p.status === 'failed'), uncertain: c((p) => p.status === 'uncertain') }
  }, [ledger.data])

  if (!central) return <NoAccess what="Hesap gönderi kitaplığı" />
  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={lib} onChange={(v) => (setLib(v), setCursor(null))} label="Kaynak" options={[{ id: 'nahaber', label: 'NaHaber’den paylaşılan' }, { id: 'platform', label: `${PLATFORM[account.platform].label}’daki gönderiler` }]} />
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => void (lib === 'nahaber' ? ledger.reload() : plat.reload())} className={btnGhost} aria-label="Yenile">
            <RefreshCw className={cn('h-4 w-4', (ledger.loading || plat.loading) && 'animate-spin')} aria-hidden />
          </button>
          <button type="button" onClick={() => setGrid((v) => !v)} className={cn(btnGhost, 'w-9 px-0')} aria-label={grid ? 'Liste görünümü' : 'Izgara görünümü'}>
            {grid ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {lib === 'nahaber' ? (
        <>
          <div className="mt-3">
            <Segmented
              size="sm"
              value={kind}
              onChange={setKind}
              label="Tür"
              options={[
                { id: 'all', label: 'Tümü', count: counts.all },
                { id: 'photo', label: 'Fotoğraf', count: counts.photo },
                { id: 'video', label: 'Video / Reels', count: counts.video },
                { id: 'story', label: 'Hikâye', count: counts.story },
                { id: 'text', label: 'Metin', count: counts.text },
                { id: 'failed', label: 'Başarısız', count: counts.failed },
                { id: 'uncertain', label: 'Belirsiz', count: counts.uncertain },
              ]}
            />
          </div>
          {kind === 'uncertain' && counts.uncertain ? (
            <p className="mt-3 flex gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[12.5px] text-amber-900 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Belirsiz yayınlar platformda gerçekten yayımlanmış olabilir. Kendiliğinden yeniden gönderilmez; platformda kontrol edin. <Link href={`${BASE}/paylasimlar?durum=belirsiz&hesap=${encodeURIComponent(account.id)}`} className="font-semibold underline">Bu hesabın belirsiz kayıtlarını aç</Link>
            </p>
          ) : null}
          <div className="mt-3">
            {ledger.loading && !ledger.data ? (
              <div className={card}><Skeleton rows={6} /></div>
            ) : ledger.error ? (
              <ErrorBox error={ledger.error} status={ledger.status} onRetry={() => void ledger.reload()} />
            ) : items.length === 0 ? (
              <div className={card}><Empty icon={<ImageIcon />} title="Bu görünümde paylaşım yok" text="Planlı paylaşımlar Yayın Takvimi sekmesinde, taslaklar İçerik Oluştur ekranında görünür." /></div>
            ) : grid ? (
              <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr))]">
                {items.map((p) => (
                  <LedgerCard key={p.id} p={p} />
                ))}
              </ul>
            ) : (
              <div className={cn(card, 'divide-y divide-[rgb(var(--color-border))]')}>
                {items.map((p) => (
                  <LedgerRow key={p.id} p={p} />
                ))}
              </div>
            )}
          </div>
          <div className="mt-3">
            <SourceNote source="NaHaber yayın kaydı; metrikler etkileşim okuyucusunun son turundan" at={ledger.data?.generatedAt} />
          </div>
        </>
      ) : (
        <div className="mt-3">
          {plat.loading && !plat.data ? (
            <div className={card}><Skeleton rows={6} /></div>
          ) : plat.error ? (
            <ErrorBox error={plat.error} status={plat.status} onRetry={() => void plat.reload()} />
          ) : plat.data && plat.data.state !== 'ok' ? (
            <div className={card}><Empty icon={<AlertTriangle />} title="Gönderiler okunamadı" text={READ_TEXT[plat.data.state]} /></div>
          ) : (plat.data?.items.length ?? 0) === 0 ? (
            <div className={card}><Empty icon={<ImageIcon />} title="Platformda gönderi bulunamadı" /></div>
          ) : (
            <>
              <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr))]">
                {plat.data!.items.map((p) => (
                  <li key={p.id} className={cn(card, 'overflow-hidden')}>
                    <button type="button" onClick={() => setOpen(p)} className={cn('block w-full text-left', focus)}>
                      <div className="relative aspect-square bg-[rgb(var(--color-surface))]">
                        {p.thumbnailUrl ? <PostThumb src={p.thumbnailUrl} size={400} className="!h-full !w-full rounded-none ring-0" /> : <span className={cn('flex h-full items-center justify-center p-4 text-center text-[13px]', muted)}>{p.caption.slice(0, 140) || KIND[p.kind]}</span>}
                        <span className="absolute left-2 top-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">{KIND[p.kind]}</span>
                      </div>
                      <div className="p-2.5">
                        <p className="line-clamp-2 min-h-[2.5em] text-[12.5px] leading-[1.25em]">{p.caption || '—'}</p>
                        <p className={cn('mt-1.5 flex items-center gap-3 text-[12px]', muted)}>
                          <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-hidden /> <Num v={p.likes} /></span>
                          <span className="flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" aria-hidden /> <Num v={p.comments} /></span>
                          <span className="ml-auto">{fmtAgo(p.at)}</span>
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {cursor ? <button type="button" className={btnSecondary} onClick={() => setCursor(null)}>İlk sayfa</button> : null}
                {plat.data?.next ? <button type="button" className={btnSecondary} onClick={() => setCursor(plat.data!.next)}>Daha eski gönderiler</button> : null}
                <span className="ml-auto"><SourceNote source={`${PLATFORM[account.platform].label} API (salt okuma)`} at={plat.data?.cachedAt} /></span>
              </div>
            </>
          )}
        </div>
      )}
      {open ? <PlatformPostDrawer account={account} post={open} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}

function Metric({ icon, v }: { icon: React.ReactNode; v: number | null | undefined }) {
  return <span className="flex items-center gap-1">{icon} <Num v={v} /></span>
}

function LedgerCard({ p }: { p: LedgerPost }) {
  const s = STATUS[p.status] ?? { t: p.status, tone: 'neutral' as const }
  return (
    <li className={cn(card, 'flex flex-col overflow-hidden')}>
      <div className="relative aspect-[4/3] bg-[rgb(var(--color-surface))]">
        <PostThumb src={p.imageUrl} size={400} className="!h-full !w-full rounded-none ring-0" />
        <span className="absolute left-2 top-2 flex gap-1">
          <span className="rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">{FORMAT[p.format] ?? p.format}</span>
        </span>
        <span className="absolute right-2 top-2"><Pill tone={s.tone} className="bg-[rgb(var(--color-card))]">{s.t}</Pill></span>
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-2 text-[13.5px] font-semibold leading-5">{p.title ?? 'Başlığı okunamayan haber'}</p>
        <p className={cn('mt-1 text-[12px]', muted)}>{fmtDateTime(p.publishedAt ?? p.updatedAt)}</p>
        <div className={cn('mt-2 flex items-center gap-3 text-[12px]', muted)}>
          <Metric icon={<Eye className="h-3.5 w-3.5" aria-hidden />} v={p.metrics?.views} />
          <Metric icon={<Heart className="h-3.5 w-3.5" aria-hidden />} v={p.metrics?.likes} />
          <Metric icon={<MessageSquare className="h-3.5 w-3.5" aria-hidden />} v={p.metrics?.comments} />
        </div>
        <div className="mt-auto flex gap-3 pt-2 text-[12px]">
          {p.permalink ? <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[rgb(var(--color-brand))] hover:underline">Gönderi <ExternalLink className="h-3 w-3" aria-hidden /></a> : null}
          {p.newsUrl ? <a href={p.newsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">Haber <Globe className="h-3 w-3" aria-hidden /></a> : null}
        </div>
      </div>
    </li>
  )
}

function LedgerRow({ p }: { p: LedgerPost }) {
  const s = STATUS[p.status] ?? { t: p.status, tone: 'neutral' as const }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
      <PostThumb src={p.imageUrl} size={52} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-semibold">{p.title ?? 'Başlığı okunamayan haber'}</p>
        <p className={cn('text-[12px]', muted)}>
          {FORMAT[p.format] ?? p.format} · {fmtDateTime(p.publishedAt ?? p.updatedAt)}
        </p>
      </div>
      <div className={cn('flex items-center gap-3 text-[12px]', muted)}>
        <Metric icon={<Eye className="h-3.5 w-3.5" aria-hidden />} v={p.metrics?.views} />
        <Metric icon={<Heart className="h-3.5 w-3.5" aria-hidden />} v={p.metrics?.likes} />
        <Metric icon={<MessageSquare className="h-3.5 w-3.5" aria-hidden />} v={p.metrics?.comments} />
      </div>
      <Pill tone={s.tone}>{s.t}</Pill>
      {p.permalink ? (
        <a href={p.permalink} target="_blank" rel="noopener noreferrer" className={cn(btnGhost, 'h-8 w-8 px-0')} aria-label="Gönderiyi platformda aç">
          <ExternalLink className="h-4 w-4" />
        </a>
      ) : null}
    </div>
  )
}

/** Platform gönderisi: büyük önizleme + platformdan okunan yorumlar, cevap ve gizleme. */
function PlatformPostDrawer({ account, post, onClose }: { account: StudioAccount; post: PlatformPost; onClose: () => void }) {
  const q = useStudioQuery<{ state: ReadState; items: PlatformComment[]; missing: string[]; cachedAt: number }>(`/api/admin/social/studio/platform-comments?accountId=${encodeURIComponent(account.id)}&postId=${encodeURIComponent(post.id)}`)
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set())
  const canHide = account.platform === 'instagram' || account.platform === 'facebook' || account.platform === 'threads'
  const hide = async (c: PlatformComment, hidden: boolean) => {
    setBusy(c.id)
    const r = await studioCall('/api/admin/social/studio/platform-comments', { method: 'POST', body: JSON.stringify({ action: hidden ? 'hide' : 'unhide', accountId: account.id, commentId: c.id }) })
    setBusy(null)
    if (!r.ok) return toast.error('Platformda değiştirilemedi.')
    toast.success(hidden ? 'Yorum platformda gizlendi.' : 'Yorum yeniden gösteriliyor.')
    setHiddenIds((m) => {
      const n = new Set(m)
      if (hidden) n.add(c.id)
      else n.delete(c.id)
      return n
    })
  }
  return (
    <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-modal="true" aria-label="Gönderi ayrıntısı">
      <div className="absolute inset-0 bg-[rgb(9_16_28/0.5)]" onClick={onClose} aria-hidden />
      <div className="relative flex h-full w-full max-w-[560px] flex-col bg-[rgb(var(--color-card))] shadow-2xl">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-[rgb(var(--color-border))] px-3">
          <p className="min-w-0 flex-1 truncate text-[14px] font-bold">{KIND[post.kind]} · {fmtDateTime(post.at)}</p>
          {post.permalink ? (
            <a href={post.permalink} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              Platformda aç <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : null}
          <button type="button" onClick={onClose} className={cn(btnGhost, 'w-9 px-0')} aria-label="Kapat">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {post.thumbnailUrl ? (
            <div className="bg-black">
              <PostThumb src={post.thumbnailUrl} size={560} className="!h-auto !max-h-[50vh] !w-full rounded-none object-contain ring-0" />
            </div>
          ) : null}
          <p className="whitespace-pre-wrap break-words p-4 text-[13.5px] leading-5">{post.caption || <span className={muted}>Açıklama yok</span>}</p>
          <div className={cn('flex gap-4 border-y border-[rgb(var(--color-border))] px-4 py-2 text-[13px]', muted)}>
            <Metric icon={<Heart className="h-4 w-4" aria-hidden />} v={post.likes} />
            <Metric icon={<MessageSquare className="h-4 w-4" aria-hidden />} v={post.comments} />
            {post.kind === 'video' || post.kind === 'reel' ? <Film className="ml-auto h-4 w-4" aria-hidden /> : post.kind === 'text' ? <Type className="ml-auto h-4 w-4" aria-hidden /> : null}
          </div>
          <h3 className="px-4 pb-1 pt-3 text-[13px] font-bold">Yorumlar</h3>
          {q.loading && !q.data ? (
            <Skeleton rows={4} />
          ) : q.error ? (
            <ErrorBox error={q.error} status={q.status} onRetry={() => void q.reload()} />
          ) : q.data && q.data.state !== 'ok' ? (
            <p className={cn('px-4 py-3 text-[13px]', muted)}>{READ_TEXT[q.data.state]}</p>
          ) : (q.data?.items.length ?? 0) === 0 ? (
            <p className={cn('px-4 py-3 text-[13px]', muted)}>Bu gönderide yorum yok.</p>
          ) : (
            <ul className="divide-y divide-[rgb(var(--color-border))]">
              {q.data!.items.map((c) => (
                <li key={c.id} className="px-4 py-2.5">
                  <p className="flex items-center gap-2 text-[13px]">
                    <b className="truncate">{c.author ?? 'Kullanıcı adı alınamadı'}</b>
                    <span className={cn('text-[12px]', muted)}>{fmtAgo(c.at)}</span>
                    {hiddenIds.has(c.id) ? <Pill>Gizlendi</Pill> : null}
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px]">{c.text}</p>
                  {c.replies.length ? (
                    <ul className="ml-3 mt-1.5 space-y-1 border-l-2 border-[rgb(var(--color-border))] pl-3">
                      {c.replies.map((r) => (
                        <li key={r.id} className="text-[12.5px]">
                          <b>{r.author ?? 'Kullanıcı adı alınamadı'}</b> <span className={muted}>{fmtAgo(r.at)}</span>
                          <p className="whitespace-pre-wrap break-words">{r.text}</p>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="mt-1.5 flex gap-1.5">
                    {account.platform !== 'tiktok' ? (
                      <button type="button" onClick={() => setReplyTo(replyTo === c.id ? null : c.id)} className={cn(btnGhost, 'h-7 px-2 text-[12px]')}>
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden /> Cevapla
                      </button>
                    ) : null}
                    {canHide ? (
                      <button type="button" disabled={busy === c.id} onClick={() => void hide(c, !hiddenIds.has(c.id))} className={cn(btnGhost, 'h-7 px-2 text-[12px]')}>
                        {hiddenIds.has(c.id) ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />} {hiddenIds.has(c.id) ? 'Göster' : 'Gizle'}
                      </button>
                    ) : null}
                  </div>
                  {replyTo === c.id ? (
                    <div className="mt-2 overflow-hidden rounded-lg border border-[rgb(var(--color-border))]">
                      <ReplyBox
                        compact
                        endpoint="/api/admin/social/studio/platform-comments"
                        body={{ accountId: account.id, postId: post.id, commentId: c.id }}
                        maxLength={REPLY_MAX[account.platform] || 2000}
                        placeholder="Herkese açık cevap yazın…"
                        sendingAs={<>Gönderen: <b>{handle(account)}</b></>}
                        disabledReason={capOf(account, 'comments_reply') === 'missing' ? 'Bu hesapta yorumlara cevap izni yok.' : null}
                        onDone={() => (setReplyTo(null), void q.reload())}
                      />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {q.data ? <div className="px-4 py-3"><SourceNote source={`${PLATFORM[account.platform].label} API (salt okuma, 2 dk önbellek)`} at={q.data.cachedAt} /></div> : null}
        </div>
      </div>
    </div>
  )
}
