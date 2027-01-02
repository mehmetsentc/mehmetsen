'use client'

/** Paylaşım bölümü görünümleri: biçim seçimi ve bülten paylaşımı (onay penceresi yerine satır içi onay). */
import { useState, type ReactNode } from 'react'
import { Send, Users } from 'lucide-react'
import { SHARE_PLATFORM_NAME, type SharePlatform } from '@/lib/listStudio/listModel'
import { youtubeHiddenLabel } from '@/lib/reels/digestShare'
import { Button, EmptyState, ErrorState, Note, Segmented, Skeleton } from '../../ui'

export type ShareFmt = 'reel' | 'video_story' | 'carousel' | 'tiktok'
export function ShareFrame({ fmt, onFmt, children }: { fmt: ShareFmt; onFmt: (f: ShareFmt) => void; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <Segmented<ShareFmt> label="Paylaşım biçimi" options={[{ id: 'reel', label: 'Reels' }, { id: 'video_story', label: 'Video hikâye' }, { id: 'carousel', label: 'Kaydırmalı video' }, { id: 'tiktok', label: 'TikTok' }]} value={fmt} onChange={onFmt} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
      {fmt === 'tiktok' ? <Note>TikTok’ta gizlilik her gönderide elle seçilir; toplu gönderime dahil değildir.</Note> : null}
      {children}
    </div>
  )
}

export interface DigestShareCtl {
  fmt: 'reel' | 'video_story'
  setFmt: (f: 'reel' | 'video_story') => void
  /** Süzgeç seçenekleri: ilgili hesaplar, tümü, kategori hesapları */
  filters: Array<{ id: string; label: string; count: number }>
  filter: string
  setFilter: (id: string) => void
  /** Videodaki haberlerin kategorileri */
  storyCategories: string[]
  youtubePrivacy: string | null
  accounts: Array<{ accountId: string; platform: SharePlatform; displayName: string; username: string | null; categories?: Array<{ id: string; label: string }> }>
  state: 'loading' | 'ready' | 'error'
  reload: () => void
  sel: string[]
  setSel: (s: string[]) => void
  rows: Array<{ id: string; ok: boolean; text: string }>
  busy: boolean
  send: () => void
  caption: string
}

export function DigestShareV2({ c }: { c: DigestShareCtl }) {
  const [ask, setAsk] = useState(false)
  const all = c.accounts.length > 0 && c.sel.length === c.accounts.length
  const hiddenOnYouTube = youtubeHiddenLabel(c.youtubePrivacy)
  return (
    <div className="space-y-4">
      <Segmented label="Paylaşım biçimi" options={[{ id: 'reel', label: 'Reels', disabled: c.busy }, { id: 'video_story', label: 'Video hikâye', disabled: c.busy }]} value={c.fmt} onChange={(f) => (setAsk(false), c.setFmt(f))} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
      {c.state === 'ready' && c.filters.length > 1 ? (
        <label className="block">
          <span className="mb-1 block text-[14px] font-medium">Hangi hesaplar</span>
          <select className="st-input w-full" value={c.filter} disabled={c.busy} onChange={(e) => (setAsk(false), c.setFilter(e.target.value))}>
            {c.filters.map((f) => <option key={f.id} value={f.id}>{f.label} ({f.count})</option>)}
          </select>
          {c.storyCategories.length ? <span className="st-meta mt-1 block">Videodaki haberler: {c.storyCategories.join(', ')}</span> : null}
        </label>
      ) : null}
      {c.state === 'loading' ? <div className="space-y-2" aria-busy="true"><Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div>
        : c.state === 'error' ? <ErrorState compact title="Hesaplar yüklenemedi" onRetry={c.reload} />
        : !c.accounts.length ? <EmptyState compact icon={Users} title="Uygun hesap yok" text="Bu biçimi destekleyen bağlı bir merkez hesap bulunamadı." />
        : (
          <div>
            <div className="mb-1 flex items-center justify-between"><h3 className="st-h3">Hesaplar</h3>{c.accounts.length > 1 ? <Button size="sm" variant="ghost" disabled={c.busy} onClick={() => (setAsk(false), c.setSel(all ? [] : c.accounts.map((a) => a.accountId)))}>{all ? 'Seçimi kaldır' : 'Hepsini seç'}</Button> : null}</div>
            <ul className="divide-y divide-[rgb(var(--border-subtle))]">
              {c.accounts.map((a) => (
                <li key={a.accountId}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
                    <input type="checkbox" className="st-check" disabled={c.busy} checked={c.sel.includes(a.accountId)} onChange={() => (setAsk(false), c.setSel(c.sel.includes(a.accountId) ? c.sel.filter((x) => x !== a.accountId) : [...c.sel, a.accountId]))} />
                    <span className="min-w-0"><span className="block truncate text-[14px] font-medium">{a.displayName}</span><span className="st-meta">{SHARE_PLATFORM_NAME[a.platform]}{a.username ? ` · @${a.username.replace(/^@/, '')}` : ''}{a.categories?.length ? ` · ${a.categories.slice(0, 3).map((x) => x.label).join(', ')}${a.categories.length > 3 ? ` +${a.categories.length - 3}` : ''}` : ''}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
      {hiddenOnYouTube && c.accounts.some((a) => a.platform === 'youtube' && c.sel.includes(a.accountId)) ? <Note>YouTube videosu {hiddenOnYouTube} yüklenir; herkese açmak için YouTube Studio’dan görünürlüğü değiştirin.</Note> : null}
      {ask ? (
        <Note tone="warn">
          <p>Bülten {c.sel.length} hesapta {c.fmt === 'reel' ? 'Reels' : 'video hikâye'} olarak yayımlanacak.</p>
          <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="primary" onClick={() => (setAsk(false), c.send())}>Onayla ve paylaş</Button><Button size="sm" variant="ghost" onClick={() => setAsk(false)}>Vazgeç</Button></div>
        </Note>
      ) : (
        <Button variant="primary" icon={Send} busy={c.busy} disabled={!c.sel.length} onClick={() => setAsk(true)} className="w-full">{c.busy ? `Gönderiliyor ${c.rows.length}/${c.sel.length}` : c.sel.length ? `${c.sel.length} hesapta paylaş` : 'Hesap seçin'}</Button>
      )}
      {c.rows.length ? <ul className="space-y-2" aria-live="polite">{c.rows.map((r) => <li key={r.id}><Note tone={r.ok ? 'neutral' : 'err'}>{r.text}</Note></li>)}</ul> : null}
      <details><summary className="cursor-pointer text-[14px] font-medium">Açıklama metni</summary><p className="st-inset mt-2 whitespace-pre-wrap p-3 text-[13px]">{c.caption}</p></details>
    </div>
  )
}
