'use client'

/**
 * Gelen kutusu — e-posta istemcisi düzeni:
 *   sol: (birleşik kutuda) hesap seçimi + konuşma listesi · orta: yazışma ve cevap · sağ: kişi ve konuşma bilgisi
 * Telefonda tek sütun (liste → yazışma → geri). Hesap kutusunda sunucu yalnız o hesabın konuşmalarını
 * okur; açık konuşma başka hesaba aitse sunucu 404 döner. Geç gelen eski yanıt yeni seçime yazılmaz.
 * Özel mesajlar AI'ya gönderilmez (bu ekranda taslak üretme düğmesi yoktur).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Archive, ArrowLeft, ArrowDownUp, CheckCheck, ExternalLink, Inbox, Info, MessageCircle, Paperclip, PanelRightClose, PanelRightOpen, RefreshCw, RotateCcw, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DM_MAX } from '@/lib/social/inbox/model'
import { capOf, handle, studioCall, useStudioData, useStudioQuery, type Platform } from '../data'
import { AccountAvatar, Empty, ErrorBox, NoAccess, PLATFORM, PlatformBadge, Pill, SearchBox, Segmented, Skeleton, btnGhost, btnSecondary, focus, fmtAgo, fmtDateTime, muted } from '../ui'
import { ReplyBox, ReplyState, type ReplySummaryView } from '../ReplyBox'
import { useAccountParam } from '../useAccountParam'

type Win = 'open' | 'human_agent' | 'closed'
type Conv = {
  conversationId: string
  accountId: string
  platform: Platform
  participantId: string
  participantName: string | null
  participantUsername: string | null
  lastMessageAt: number
  lastInboundAt: number | null
  preview: string
  unread: number
  status: 'open' | 'done' | 'archived'
  window: Win
  accountName: string | null
  reply?: ReplySummaryView
  draft?: { text: string } | null
}
type Msg = { messageId: string; direction: 'in' | 'out'; text: string; attachments: string[]; at: number; deleted?: boolean; source?: string }

type Filter = 'all' | 'unread' | 'awaiting' | 'answered' | 'done' | 'archived'
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'unread', label: 'Okunmamış' },
  { id: 'awaiting', label: 'Cevap bekleyen' },
  { id: 'answered', label: 'Cevaplanan' },
  { id: 'done', label: 'Tamamlanan' },
  { id: 'archived', label: 'Arşiv' },
]
const SERVER_STATUS: Record<Filter, string> = { all: 'all', unread: 'open', awaiting: 'open', answered: 'all', done: 'done', archived: 'archived' }
const awaiting = (c: Conv) => (c.lastInboundAt ?? 0) > 0 && (c.lastInboundAt ?? 0) >= c.lastMessageAt
function keep(c: Conv, f: Filter): boolean {
  if (f === 'all') return c.status !== 'archived'
  if (f === 'unread') return c.unread > 0
  if (f === 'awaiting') return awaiting(c)
  if (f === 'answered') return c.status !== 'archived' && !awaiting(c)
  return true
}
const WINDOW_TEXT: Record<Win, string> = { open: '24 saatlik pencere açık', human_agent: 'Yalnız insan temsilci cevabı (7 gün)', closed: 'Mesaj penceresi kapalı — kişi yazana kadar cevap gönderilemez' }
const ATTACH: Record<string, string> = { image: 'Görsel', video: 'Video', audio: 'Ses', file: 'Dosya', share: 'Paylaşım', story_mention: 'Hikâyede bahsetme', ig_reel: 'Reels', reel: 'Reels', sticker: 'Çıkartma' }
const who = (c: Conv) => c.participantName ?? (c.participantUsername ? `@${c.participantUsername}` : 'Adı okunamayan kişi')

export function InboxView({ accountId: fixedAccount }: { accountId?: string }) {
  const { accounts, byId, central, reload: reloadAccounts, loading: accountsLoading, error: accountsError } = useStudioData()
  const [pickAccount, setPickAccount] = useAccountParam()
  const accountId = fixedAccount ?? (pickAccount || null)
  const [filter, setFilter] = useState<Filter>('awaiting')
  const [q, setQ] = useState('')
  const [asc, setAsc] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [info, setInfo] = useState(true)
  useEffect(() => setSel(null), [accountId])

  const listPath = `/api/admin/social/inbox/conversations?status=${SERVER_STATUS[filter]}${accountId ? `&accountId=${encodeURIComponent(accountId)}` : ''}`
  const list = useStudioQuery<{ conversations: Conv[] }>(listPath)
  const convs = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR').replace(/^@/, '')
    const rows = (list.data?.conversations ?? []).filter((c) => keep(c, filter) && (!f || `${c.participantName ?? ''} ${c.participantUsername ?? ''} ${c.preview}`.toLocaleLowerCase('tr-TR').includes(f)))
    return asc ? [...rows].reverse() : rows
  }, [list.data, filter, q, asc])

  const threadPath = sel ? `/api/admin/social/inbox/conversations?id=${encodeURIComponent(sel)}${accountId ? `&accountId=${encodeURIComponent(accountId)}` : ''}` : null
  const thread = useStudioQuery<{ conversation: Conv; messages: Msg[] }>(threadPath)
  const conv = thread.data?.conversation ?? null
  // Konuşma açılınca en yeni mesaj görünür (yazışma alttan okunur)
  const msgsRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = msgsRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [thread.data])
  const account = conv ? byId.get(conv.accountId) : accountId ? byId.get(accountId) : undefined

  const messageAccounts = useMemo(() => accounts.filter((a) => a.platform === 'instagram' || a.platform === 'facebook'), [accounts])
  const fixed = fixedAccount ? byId.get(fixedAccount) : undefined
  const fixedCap = fixed ? capOf(fixed, 'messages') : null

  const setStatus = async (action: 'done' | 'reopen' | 'archive') => {
    if (!conv) return
    const r = await studioCall<{ ok: boolean }>('/api/admin/social/inbox/conversations', { method: 'POST', body: JSON.stringify({ action, id: conv.conversationId }) })
    if (!r.ok) return toast.error('Kaydedilemedi.')
    toast.success(action === 'done' ? 'Tamamlandı olarak işaretlendi.' : action === 'archive' ? 'Arşive kaldırıldı.' : 'Yeniden açıldı.')
    void thread.reload()
    void list.reload()
  }

  if (!central && accounts.length) return <NoAccess what="Gelen kutusu" />
  if (list.status === 401 || list.status === 403) return <NoAccess what="Gelen kutusu" />
  if (fixed && (fixed.platform === 'threads' || fixed.platform === 'youtube' || fixed.platform === 'tiktok'))
    return <Empty icon={<MessageCircle />} title={`${PLATFORM[fixed.platform].label} özel mesajları desteklenmiyor`} text="NaHaber yalnız Instagram ve Facebook özel mesajlarını okuyabilir; bu platformun resmî API'si mesaj kutusuna erişim vermiyor." />

  const listCol = (
    <div className={cn('flex min-h-0 min-w-0 flex-col border-r border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]', sel ? 'max-md:hidden' : 'max-md:flex-1')}>
      <div className="space-y-2 border-b border-[rgb(var(--color-border))] p-2.5">
        {!fixedAccount ? (
          <label className="block">
            <span className="sr-only">Hesap</span>
            <select value={pickAccount} onChange={(e) => setPickAccount(e.target.value)} className={cn('h-9 w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px] font-semibold', focus)}>
              {/* UI-OS-1: hesaplar yüklenmeden ya da okunamadıysa sahte «(0)» gösterilmez */}
              <option value="">{accountsLoading ? 'Tüm hesaplar (yükleniyor…)' : accountsError ? 'Tüm hesaplar (okunamadı)' : `Tüm hesaplar (${messageAccounts.length})`}</option>
              {messageAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {handle(a)} · {PLATFORM[a.platform].label}
                  {a.workload?.awaitingMessages ? ` (${a.workload.awaitingMessages})` : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="flex items-center gap-1.5">
          <SearchBox value={q} onChange={setQ} placeholder="Kişi veya mesaj ara" className="flex-1" />
          <button type="button" onClick={() => setAsc((v) => !v)} className={cn(btnGhost, 'w-9 px-0')} title={asc ? 'Eskiden yeniye' : 'Yeniden eskiye'} aria-label="Tarih sırasını değiştir">
            <ArrowDownUp className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" onClick={() => (void list.reload(), void reloadAccounts())} className={cn(btnGhost, 'w-9 px-0')} title="Yenile" aria-label="Konuşmaları yenile">
            <RefreshCw className={cn('h-4 w-4', list.loading && 'animate-spin')} aria-hidden />
          </button>
        </div>
        <Segmented size="sm" wrap value={filter} onChange={setFilter} label="Konuşma süzgeci" options={FILTERS} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.loading && !list.data ? (
          <Skeleton rows={7} />
        ) : list.error ? (
          <ErrorBox error={list.error} status={list.status} onRetry={() => void list.reload()} />
        ) : convs.length === 0 ? (
          <Empty icon={<Inbox />} title={filter === 'awaiting' ? 'Cevap bekleyen mesaj yok' : 'Bu görünümde konuşma yok'} text={fixedCap === 'missing' ? 'Bu hesapta mesaj izni verilmemiş; yeni mesajlar gelmez. Hesap Ayarları’ndan izni görün.' : undefined} />
        ) : (
          <ul>
            {convs.map((c) => {
              const a = byId.get(c.accountId)
              const active = c.conversationId === sel
              return (
                <li key={c.conversationId}>
                  <button type="button" onClick={() => setSel(c.conversationId)} aria-current={active ? 'true' : undefined} className={cn('flex w-full gap-2.5 border-b border-[rgb(var(--color-border)/0.6)] px-3 py-2.5 text-left hover:bg-[rgb(var(--color-surface))]', active && 'bg-[rgb(var(--color-brand)/0.07)] shadow-[inset_3px_0_0_rgb(var(--color-brand))]', focus)}>
                    <span className="relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-card))] text-[13px] font-bold text-[rgb(var(--color-muted))] ring-1 ring-[rgb(var(--color-border))]">
                      {who(c).replace(/^@/, '').slice(0, 1).toLocaleUpperCase('tr-TR')}
                      <PlatformBadge p={c.platform} className="absolute -bottom-0.5 -right-0.5 h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cn('min-w-0 flex-1 truncate text-[13.5px]', c.unread ? 'font-bold' : 'font-semibold')}>{who(c)}</span>
                        <span className={cn('shrink-0 text-[11.5px]', muted)}>{fmtAgo(c.lastMessageAt)}</span>
                      </span>
                      <span className={cn('block truncate text-[12.5px]', c.unread ? 'text-[rgb(var(--color-text))]' : muted)}>{c.preview || '—'}</span>
                      <span className="mt-1 flex items-center gap-1.5">
                        {!fixedAccount && a ? <span className={cn('truncate text-[11.5px]', muted)}>{handle(a)}</span> : null}
                        {c.unread ? <span className="rounded-full bg-[rgb(var(--color-brand))] px-1.5 text-[10.5px] font-bold text-white">{c.unread}</span> : null}
                        {c.status === 'done' ? <CheckCheck className="h-3.5 w-3.5 text-emerald-600" aria-label="Tamamlandı" /> : null}
                        {c.reply?.status === 'uncertain' || c.reply?.status === 'failed' ? <span className="text-[11px] font-semibold text-red-600">Gönderim sorunu</span> : null}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )

  const threadCol = (
    <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col bg-[rgb(var(--color-bg))]', !sel && 'max-md:hidden')}>
      {!sel ? (
        <Empty icon={<MessageCircle />} title="Bir konuşma seçin" text="Soldaki listeden bir konuşma açın. Cevap, konuşmanın geldiği hesaptan gönderilir." />
      ) : thread.loading && !thread.data ? (
        <Skeleton rows={5} />
      ) : thread.error ? (
        <ErrorBox error={thread.status === 404 ? 'Konuşma bulunamadı ya da bu hesaba ait değil.' : thread.error} status={thread.status === 404 ? 500 : thread.status} onRetry={() => void thread.reload()} />
      ) : conv ? (
        <>
          <div className="flex h-14 shrink-0 items-center gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3">
            <button type="button" onClick={() => setSel(null)} className={cn(btnGhost, 'w-9 px-0 md:hidden')} aria-label="Listeye dön">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold">{who(conv)}</p>
              <p className={cn('truncate text-[12px]', muted)}>
                {conv.participantUsername ? `@${conv.participantUsername} · ` : ''}
                {PLATFORM[conv.platform].label} · {account ? handle(account) : conv.accountName}
              </p>
            </div>
            {conv.status === 'archived' ? <Pill>Arşivde</Pill> : null}
            {conv.status === 'done' ? (
              <button type="button" onClick={() => void setStatus('reopen')} className={btnSecondary}>
                <RotateCcw className="h-4 w-4" aria-hidden /> <span className="max-sm:hidden">Yeniden aç</span>
              </button>
            ) : (
              <button type="button" onClick={() => void setStatus('done')} className={btnSecondary}>
                <CheckCheck className="h-4 w-4" aria-hidden /> <span className="max-sm:hidden">Tamamlandı</span>
              </button>
            )}
            {conv.status !== 'archived' ? (
              <button type="button" onClick={() => void setStatus('archive')} className={cn(btnGhost, 'w-9 px-0')} title="Arşivle" aria-label="Arşivle">
                <Archive className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
            <button type="button" onClick={() => setInfo((v) => !v)} className={cn(btnGhost, 'w-9 px-0 max-xl:hidden')} aria-label={info ? 'Bilgi panelini kapat' : 'Bilgi panelini aç'} aria-pressed={info}>
              {info ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
            </button>
          </div>
          <ol ref={msgsRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-4 sm:px-5" aria-label="Mesajlar">
            {(thread.data?.messages ?? []).map((m) => (
              <li key={m.messageId} className={cn('flex', m.direction === 'out' ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[78%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-5 shadow-sm', m.direction === 'out' ? 'rounded-br-md bg-[rgb(var(--admin-sidebar))] text-white dark:bg-[rgb(var(--color-brand)/0.85)]' : 'rounded-bl-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]')}>
                  {m.deleted ? <em className="opacity-70">Kişi bu mesajı sildi</em> : <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                  {m.attachments?.length ? (
                    <p className="mt-1 flex flex-wrap gap-1 text-[11.5px] opacity-80">
                      {m.attachments.map((t, i) => (
                        <span key={i} className="inline-flex items-center gap-1">
                          <Paperclip className="h-3 w-3" aria-hidden /> {ATTACH[t] ?? 'Ek'}
                        </span>
                      ))}
                    </p>
                  ) : null}
                  <p className={cn('mt-0.5 text-right text-[10.5px]', m.direction === 'out' ? 'text-white/60' : muted)}>
                    {fmtDateTime(m.at)}
                    {m.direction === 'out' && m.source && m.source !== 'platform' ? ' · NaHaber' : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <ReplyBox
            endpoint="/api/admin/social/inbox/conversations"
            body={{ id: conv.conversationId }}
            ackBody={{ id: conv.conversationId }}
            maxLength={DM_MAX}
            reply={conv.reply}
            draft={conv.draft ?? null}
            placeholder={`${who(conv)} kişisine cevap yazın…`}
            sendingAs={<>Gönderen hesap: <b>{account ? handle(account) : conv.accountName}</b> ({PLATFORM[conv.platform].label}) · Yalnız metin gönderilebilir</>}
            disabledReason={conv.window === 'closed' ? WINDOW_TEXT.closed : account && capOf(account, 'messages') === 'missing' ? 'Bu hesapta mesaj cevaplama izni yok.' : null}
            onDone={() => (void thread.reload(), void list.reload())}
          />
        </>
      ) : null}
    </div>
  )

  const infoCol =
    sel && conv && info ? (
      <aside aria-label="Konuşma bilgisi" className="hidden w-[300px] shrink-0 overflow-y-auto border-l border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 xl:block">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[rgb(var(--color-surface))] text-[22px] font-bold text-[rgb(var(--color-muted))] ring-1 ring-[rgb(var(--color-border))]">{who(conv).replace(/^@/, '').slice(0, 1).toLocaleUpperCase('tr-TR')}</span>
          <p className="mt-2 text-[15px] font-bold">{who(conv)}</p>
          {conv.participantUsername && conv.platform === 'instagram' ? (
            <a href={`https://www.instagram.com/${encodeURIComponent(conv.participantUsername)}/`} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] text-[rgb(var(--color-brand))] hover:underline">
              @{conv.participantUsername} <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          ) : null}
        </div>
        <dl className="mt-5 space-y-3 text-[13px]">
          <InfoRow k="Gönderen hesap" v={account ? <span className="flex items-center gap-2"><AccountAvatar account={account} size={22} />{handle(account)}</span> : conv.accountName ?? '—'} />
          <InfoRow k="Platform" v={PLATFORM[conv.platform].label} />
          <InfoRow k="Durum" v={conv.status === 'done' ? 'Tamamlandı' : conv.status === 'archived' ? 'Arşivde' : awaiting(conv) ? 'Cevap bekliyor' : 'Cevaplandı'} />
          <InfoRow k="Mesaj penceresi" v={WINDOW_TEXT[conv.window]} />
          <InfoRow k="Son gelen mesaj" v={fmtDateTime(conv.lastInboundAt)} />
          <InfoRow k="Son hareket" v={fmtDateTime(conv.lastMessageAt)} />
          <InfoRow k="Mesaj sayısı" v={String(thread.data?.messages.length ?? 0)} />
          {conv.reply ? <InfoRow k="Son NaHaber cevabı" v={<ReplyState reply={conv.reply} />} /> : null}
        </dl>
        <p className={cn('mt-5 flex gap-1.5 text-[11.5px]', muted)}>
          <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /> Özel mesajlar yalnız merkez sosyal medya yöneticilerine görünür, 90 gün saklanır ve AI'ya gönderilmez. Okundu bilgisi platformdan alınmıyor.
        </p>
      </aside>
    ) : null

  return (
    <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <div className={cn('flex min-h-0 w-full flex-col md:w-[340px] md:shrink-0 lg:w-[360px]', sel && 'max-md:hidden')}>{listCol}</div>
      {threadCol}
      {infoCol}
      {!sel ? null : <span className="sr-only" aria-live="polite">{conv ? `${who(conv)} ile konuşma açıldı` : ''}</span>}
    </div>
  )
}

function InfoRow({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className={cn('flex items-center gap-1 text-[11.5px] font-semibold uppercase tracking-wide', muted)}>
        <Info className="h-3 w-3" aria-hidden /> {k}
      </dt>
      <dd className="mt-0.5">{v}</dd>
    </div>
  )
}
