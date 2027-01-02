'use client'

/**
 * Yorumlar — iki görünüm: gönderiye göre (gönderi kartı altında yorumlar) ve hesaba göre (zaman
 * sırasıyla). Her yorumda gönderinin başlığı/görseli ve bağlantıları vardır; teknik haber kimliği
 * gösterilmez. Platformda cevap / gizleme ile NaHaber sitesinde yayın onayı AYRI işlemlerdir.
 * Platformda doğrudan yapılan (NaHaber dışı) gönderilerin yorumları «Paylaşımlar» sekmesinde,
 * gönderi açılınca platformdan okunur.
 */
import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { EyeOff, Eye, ExternalLink, Globe, MessageSquare, RefreshCw, Check, X as XIcon, ImageOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { REPLY_MAX } from '@/lib/social/inbox/model'
import { capOf, handle, studioCall, useStudioData, useStudioQuery, type Platform, type StudioAccount } from '../data'
import { AccountAvatar, Empty, ErrorBox, NoAccess, PLATFORM, PlatformBadge, Pill, SearchBox, Segmented, Skeleton, btnGhost, btnSecondary, card, focus, fmtAgo, fmtDateTime, muted } from '../ui'
import { ReplyBox, ReplyState } from '../ReplyBox'
import { useAccountParam } from '../useAccountParam'

type Comment = {
  id: string
  accountId: string
  platform: Platform
  author: string | null
  text: string
  at: number | null
  siteStatus: 'pending' | 'approved' | 'rejected' | 'removed'
  hidden: boolean
  reply: { status: string; text: string; at: number; errorCode: string | null } | null
  draft: { text: string } | null
  post: { ledgerId: string; newsId: string; title: string | null; imageUrl: string | null; newsUrl: string | null; permalink: string | null }
}
type Filter = 'awaiting' | 'answered' | 'hidden' | 'all'
const SITE_TEXT: Record<Comment['siteStatus'], { t: string; tone: 'warn' | 'ok' | 'neutral' | 'bad' }> = {
  pending: { t: 'Sitede onay bekliyor', tone: 'warn' },
  approved: { t: 'Sitede yayında', tone: 'ok' },
  rejected: { t: 'Sitede gösterilmiyor', tone: 'neutral' },
  removed: { t: 'Platformda silinmiş', tone: 'bad' },
}

export function PostThumb({ src, size = 56, className }: { src: string | null; size?: number; className?: string }) {
  const [bad, setBad] = useState(false)
  return src && !bad ? (
    // eslint-disable-next-line @next/next/no-img-element -- haber görseli / platform CDN
    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className={cn('shrink-0 rounded-lg object-cover ring-1 ring-[rgb(var(--color-border))]', className)} style={{ width: size, height: size }} />
  ) : (
    <span className={cn('flex shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--color-surface))] ring-1 ring-[rgb(var(--color-border))]', muted, className)} style={{ width: size, height: size }} aria-hidden>
      <ImageOff className="h-4 w-4" />
    </span>
  )
}

export function CommentsView({ accountId: fixedAccount }: { accountId?: string }) {
  const { byId, central, accounts } = useStudioData()
  const [view, setView] = useState<'post' | 'account'>('post')
  const [filter, setFilter] = useState<Filter>('awaiting')
  const [pick, setPick] = useAccountParam()
  const [q, setQ] = useState('')
  const accountId = fixedAccount ?? (pick || null)
  const path = `/api/admin/social/studio/comments?filter=${filter}&limit=200${accountId ? `&accountId=${encodeURIComponent(accountId)}` : ''}`
  const data = useStudioQuery<{ items: Comment[]; truncated: boolean; generatedAt: number }>(path)
  const items = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR')
    return (data.data?.items ?? []).filter((c) => !f || `${c.author ?? ''} ${c.text} ${c.post.title ?? ''}`.toLocaleLowerCase('tr-TR').includes(f))
  }, [data.data, q])
  const groups = useMemo(() => {
    const m = new Map<string, Comment[]>()
    for (const c of items) {
      const k = c.post.ledgerId || `${c.accountId}|${c.post.newsId}`
      const l = m.get(k)
      if (l) l.push(c)
      else m.set(k, [c])
    }
    return [...m.values()]
  }, [items])
  const fixed = fixedAccount ? byId.get(fixedAccount) : undefined

  if ((!central && accounts.length) || data.status === 401 || data.status === 403) return <NoAccess what="Yorumlar" />
  return (
    <div className="mx-auto w-full max-w-[1200px] px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} label="Görünüm" options={[{ id: 'post', label: 'Gönderiye göre' }, { id: 'account', label: fixedAccount ? 'Zaman sırası' : 'Hesaba göre' }]} />
        {!fixedAccount ? (
          <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Hesap" className={cn('h-9 max-w-[240px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
            <option value="">Tüm hesaplar</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {handle(a)} · {PLATFORM[a.platform].label}
                {a.workload?.awaitingComments ? ` (${a.workload.awaitingComments})` : ''}
              </option>
            ))}
          </select>
        ) : null}
        <SearchBox value={q} onChange={setQ} placeholder="Yorum, kişi veya haber ara" className="w-full sm:w-[260px]" />
        <button type="button" onClick={() => void data.reload()} className={cn(btnGhost, 'ml-auto')} aria-label="Yorumları yenile">
          <RefreshCw className={cn('h-4 w-4', data.loading && 'animate-spin')} aria-hidden /> Yenile
        </button>
      </div>
      <div className="mt-3">
        <Segmented size="sm" value={filter} onChange={setFilter} label="Yorum süzgeci" options={[{ id: 'awaiting', label: 'Cevap bekleyen' }, { id: 'answered', label: 'Cevaplanan' }, { id: 'hidden', label: 'Gizlenen / silinen' }, { id: 'all', label: 'Tümü' }]} />
      </div>
      {fixed && capOf(fixed, 'comments_read') === 'missing' ? (
        <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-[12.5px] text-amber-900 dark:text-amber-200">Bu hesapta yorum okuma izni verilmemiş; yeni yorumlar toplanamaz. Aşağıdakiler izin öncesinden kalanlardır.</p>
      ) : null}
      <div className="mt-3 space-y-3">
        {data.loading && !data.data ? (
          <div className={card}><Skeleton rows={6} /></div>
        ) : data.error ? (
          <ErrorBox error={data.error} status={data.status} onRetry={() => void data.reload()} />
        ) : items.length === 0 ? (
          <div className={card}>
            <Empty icon={<MessageSquare />} title={filter === 'awaiting' ? 'Cevap bekleyen yorum yok' : 'Bu görünümde yorum yok'} text="NaHaber’den yapılan paylaşımların yorumları otomatik toplanır. Platformda doğrudan yapılan gönderilerin yorumları Paylaşımlar sekmesinde gönderi açılınca okunur." />
          </div>
        ) : view === 'post' ? (
          groups.map((g) => <PostGroup key={g[0].post.ledgerId || g[0].id} comments={g} account={byId.get(g[0].accountId)} showAccount={!fixedAccount} onChanged={() => void data.reload()} />)
        ) : (
          <div className={cn(card, 'divide-y divide-[rgb(var(--color-border))]')}>
            {items.map((c) => (
              <CommentItem key={c.id} c={c} account={byId.get(c.accountId)} withPost onChanged={() => void data.reload()} />
            ))}
          </div>
        )}
        {data.data?.truncated ? <p className={cn('text-[12px]', muted)}>En yeni yorumlar gösteriliyor; daha eskileri için hesaba göre süzün.</p> : null}
      </div>
    </div>
  )
}

function PostHead({ c, account, showAccount }: { c: Comment; account?: StudioAccount; showAccount: boolean }) {
  return (
    <div className="flex min-w-0 gap-3">
      <PostThumb src={c.post.imageUrl} size={64} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[14px] font-bold leading-5">{c.post.title ?? 'Başlığı okunamayan haber'}</p>
        <p className={cn('mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]', muted)}>
          {showAccount && account ? (
            <span className="flex items-center gap-1.5">
              <AccountAvatar account={account} size={18} badge={false} />
              {handle(account)}
            </span>
          ) : null}
          <span className="flex items-center gap-1">
            <PlatformBadge p={c.platform} className="h-4 w-4 ring-0" /> {PLATFORM[c.platform]?.label}
          </span>
          {c.post.permalink ? (
            <a href={c.post.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline max-lg:min-h-11 max-lg:min-w-11">
              Gönderiyi aç <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          ) : null}
          {c.post.newsUrl ? (
            <a href={c.post.newsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline max-lg:min-h-11 max-lg:min-w-11">
              Haber <Globe className="h-3 w-3" aria-hidden />
            </a>
          ) : null}
        </p>
      </div>
    </div>
  )
}

function PostGroup({ comments, account, showAccount, onChanged }: { comments: Comment[]; account?: StudioAccount; showAccount: boolean; onChanged: () => void }) {
  return (
    <article className={card}>
      <div className="flex flex-wrap items-start gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface)/0.45)] p-3">
        <div className="min-w-0 flex-1">
          <PostHead c={comments[0]} account={account} showAccount={showAccount} />
        </div>
        <span className={cn('shrink-0 pt-0.5 text-[12px] tabular-nums', muted)}>
          {comments.length} yorum
          {comments.filter((c) => !c.reply && !c.hidden && c.siteStatus !== 'removed').length ? (
            <b className="ml-1.5 text-[rgb(var(--color-brand))]">· {comments.filter((c) => !c.reply && !c.hidden && c.siteStatus !== 'removed').length} cevap bekliyor</b>
          ) : null}
        </span>
      </div>
      <div className="divide-y divide-[rgb(var(--color-border))]">
        {comments.map((c) => (
          <CommentItem key={c.id} c={c} account={account} onChanged={onChanged} />
        ))}
      </div>
    </article>
  )
}

function CommentItem({ c, account, withPost, onChanged }: { c: Comment; account?: StudioAccount; withPost?: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const canHide = c.platform === 'instagram' || c.platform === 'facebook' || c.platform === 'threads'
  const replyCap = account ? capOf(account, 'comments_reply') : 'unknown'
  const hide = async (hidden: boolean) => {
    setBusy(true)
    const r = await studioCall('/api/admin/social/inbox/comments', { method: 'POST', body: JSON.stringify({ action: hidden ? 'hide' : 'unhide', id: c.id }) })
    setBusy(false)
    if (!r.ok) return toast.error(r.code === 'unsupported' ? 'Bu platform gizlemeyi desteklemiyor.' : 'Platformda değiştirilemedi.')
    toast.success(hidden ? 'Yorum platformda gizlendi.' : 'Yorum yeniden gösteriliyor.')
    onChanged()
  }
  const site = async (action: 'approve' | 'reject') => {
    setBusy(true)
    const r = await studioCall('/api/admin/social/comments', { method: 'POST', body: JSON.stringify({ action, ids: [c.id] }) })
    setBusy(false)
    if (!r.ok) return toast.error('Kaydedilemedi.')
    toast.success(action === 'approve' ? 'Yorum NaHaber sitesinde gösterilecek.' : 'Yorum NaHaber sitesinde gösterilmeyecek.')
    onChanged()
  }
  const s = SITE_TEXT[c.siteStatus] ?? SITE_TEXT.pending
  const small = 'h-7 px-2 text-[12.5px]'
  return (
    <div className={cn('p-3 transition-colors', open && 'bg-[rgb(var(--color-brand)/0.035)] shadow-[inset_3px_0_0_rgb(var(--color-brand))]')}>
      {withPost ? (
        <div className="mb-2.5">
          <PostHead c={c} account={account} showAccount />
        </div>
      ) : null}
      <div className={cn('flex gap-2.5', withPost && 'ml-2 border-l-2 border-[rgb(var(--color-border))] pl-3')}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-surface))] text-[12px] font-bold ring-1 ring-[rgb(var(--color-border))]">{(c.author ?? '?').replace(/^@/, '').slice(0, 1).toLocaleUpperCase('tr-TR')}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
            <b className="truncate">{c.author ?? 'Kullanıcı adı alınamadı'}</b>
            <span className={cn('text-[12px]', muted)} title={fmtDateTime(c.at)}>
              {fmtAgo(c.at)}
            </span>
            {c.hidden ? <Pill tone="neutral">Platformda gizli</Pill> : null}
            <Pill tone={s.tone}>{s.t}</Pill>
          </p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-[13.5px] leading-5">{c.text}</p>
          {c.reply ? (
            <div className="mt-2 flex gap-2 border-l-2 border-[rgb(var(--admin-sidebar)/0.5)] pl-3 dark:border-[rgb(var(--color-brand)/0.6)]">
              {account ? <AccountAvatar account={account} size={22} badge={false} /> : null}
              <div className="min-w-0 flex-1 rounded-lg bg-[rgb(var(--color-surface))] px-3 py-2 text-[13px]">
                <p className={cn('mb-0.5 text-[11.5px] font-semibold', muted)}>{account ? handle(account) : 'Hesap'} · NaHaber cevabı</p>
                <p className="whitespace-pre-wrap break-words">{c.reply.text}</p>
                <div className="mt-1">
                  <ReplyState reply={c.reply} />
                </div>
              </div>
            </div>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={cn(btnSecondary, small, open && 'border-[rgb(var(--color-brand))] text-[rgb(var(--color-brand))]')} disabled={c.siteStatus === 'removed' || c.platform === 'tiktok'}>
              <MessageSquare className="h-3.5 w-3.5" aria-hidden /> {c.reply?.status === 'sent' ? 'Yeniden cevapla' : 'Cevapla'}
            </button>
            {canHide ? (
              <button type="button" disabled={busy} onClick={() => void hide(!c.hidden)} className={cn(btnGhost, small)}>
                {c.hidden ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />} {c.hidden ? 'Platformda göster' : 'Platformda gizle'}
              </button>
            ) : null}
            <span className={cn('mx-1 h-4 w-px bg-[rgb(var(--color-border))]', 'max-sm:hidden')} aria-hidden />
            <span className={cn('text-[11.5px] font-semibold uppercase tracking-wide', muted)}>Sitede</span>
            {c.siteStatus !== 'approved' && c.siteStatus !== 'removed' ? (
              <button type="button" disabled={busy} onClick={() => void site('approve')} className={cn(btnGhost, small)} aria-label="Sitede göster" title="NaHaber haber sayfasında göster (platformu etkilemez)">
                <Check className="h-3.5 w-3.5" aria-hidden /> Göster
              </button>
            ) : null}
            {c.siteStatus === 'approved' || c.siteStatus === 'pending' ? (
              <button type="button" disabled={busy} onClick={() => void site('reject')} className={cn(btnGhost, small)} aria-label="Sitede gösterme" title="NaHaber haber sayfasında gösterme (platformu etkilemez)">
                <XIcon className="h-3.5 w-3.5" aria-hidden /> Gösterme
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {open ? (
        <div className="mt-2 overflow-hidden rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] sm:ml-[42px]">
          <ReplyBox
            compact
            endpoint="/api/admin/social/inbox/comments"
            body={{ id: c.id }}
            ackBody={{ id: c.id }}
            maxLength={REPLY_MAX[c.platform] || 2000}
            reply={c.reply}
            draft={c.draft}
            placeholder={`${c.author ?? 'Kişiye'} cevap yazın…`}
            sendingAs={<>Gönderen: <b>{account ? handle(account) : c.accountId}</b> · herkese açık cevap</>}
            disabledReason={replyCap === 'missing' ? 'Bu hesapta yorumlara cevap izni yok.' : null}
            onDone={() => {
              onChanged()
              setOpen(false)
            }}
          />
        </div>
      ) : null}
    </div>
  )
}
