'use client'

/** Haber ayrıntısı: haberin durumu ve her paylaşım biçiminin gerçek sonucu tek ekranda. */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, CircleDashed, ExternalLink, Pencil, Send } from 'lucide-react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { getMobileCategoryLabel } from '@/lib/mobileAdminCategory'
import { formatWord, platformWord, type ShareStatus } from '@/lib/social/shareStatus'
import { cn } from '@/lib/utils'
import { adminNewsService } from '@/services/adminNewsService'
import type { Post } from '@/types/post'
import { M_BAR, M_PRIMARY, M_SECONDARY, MInfo, MRow, MSection } from './mobileUi'
import { newsIdOf, recordState, type LedgerRecord } from './shareCenter'
import { fetchShareStatus } from './shareSummary'

const KINDS = [['post', 'Post'], ['reel', 'Reels'], ['story', 'Hikâye'], ['video_story', 'Video hikâye']] as const
const STATUS: Record<string, string> = { published: 'Yayında', pending: 'Onay bekliyor', draft: 'Taslak', removed: 'Kaldırıldı', archived: 'Arşiv' }

export function MobileNewsDetail({ id }: { id: string }) {
  const { can } = useCmsAuth()
  const [post, setPost] = useState<Post | null | 'error'>()
  const [share, setShare] = useState<ShareStatus | null>()
  const [ledger, setLedger] = useState<LedgerRecord[] | null>()
  const load = useCallback(() => {
    setPost(undefined)
    adminNewsService.getById(id).then(setPost, () => setPost('error'))
    void fetchShareStatus([id]).then((s) => setShare(s ? s[id] ?? { shared: [], videos: 0 } : null))
    void reelsCall<{ records: LedgerRecord[] }>('GET', '/api/social/history').then((r) => setLedger(r.ok ? (r.data.records ?? []).filter((x) => newsIdOf(x.newsId) === id) : null))
  }, [id])
  useEffect(load, [load])

  if (post === undefined) return <p role="status" className="p-8 text-center text-[15px] text-[rgb(var(--color-muted))]">Haber yükleniyor</p>
  if (!post || post === 'error') {
    return (
      <div role="alert" className="px-4 py-12 text-center text-[15px]">
        <p>{post === 'error' ? 'Haber okunamadı. Bağlantını kontrol et.' : 'Bu haber bulunamadı.'}</p>
        {post === 'error' ? <button type="button" onClick={load} className={cn(M_SECONDARY, 'mt-4')}>Yeniden dene</button> : <Link href="/admin/news?filter=published" className={cn(M_SECONDARY, 'mt-4')}>Yayındaki haberler</Link>}
      </div>
    )
  }
  const live = post.status === 'published'
  const now = Date.now()
  const share1 = `/admin/news/${encodeURIComponent(id)}/paylas`
  const line = (f: string): { text: string; tone?: 'ok' | 'warn' | 'err'; icon: typeof Send; href: string } => {
    const rows = (ledger ?? []).filter((r) => r.format === f)
    const unsure = rows.filter((r) => recordState(r, now) === 'belirsiz').length
    const failed = rows.filter((r) => recordState(r, now) === 'basarisiz').length
    const ok = share?.shared.filter((e) => e.format === f) ?? []
    if (unsure) return { text: `${unsure} sonuç belirsiz, platformda kontrol et`, tone: 'warn', icon: AlertTriangle, href: '/admin/social/shares?sekme=uyarilar' }
    if (ok.length) return { text: `${[...new Set(ok.map((e) => (e.platform ? platformWord(e.platform) : 'Sosyal medya')))].join(', ')} · ${ok.length} yayımlandı${failed ? `, ${failed} başarısız` : ''}`, tone: 'ok', icon: CheckCircle2, href: `${share1}?tur=${f}` }
    if (failed) return { text: `${failed} gönderim başarısız`, tone: 'err', icon: AlertTriangle, href: '/admin/social/shares?sekme=uyarilar' }
    return { text: share === null ? 'Paylaşım bilgisi okunamadı' : share === undefined ? 'Okunuyor' : 'Henüz paylaşılmadı', icon: CircleDashed, href: `${share1}?tur=${f}` }
  }
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-4 pb-28">
      <div>
        {post.coverImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.coverImageUrl} alt="Haber görseli" className="aspect-video w-full rounded-xl object-cover" />
        ) : null}
        <h2 className="mt-3 text-[20px] font-semibold leading-snug">{post.title}</h2>
        <p className="mt-1 text-[13px] text-[rgb(var(--color-muted))]">{[STATUS[post.status ?? ''] ?? 'Taslak', post.city, post.categoryId ? getMobileCategoryLabel(post.categoryId) : null].filter(Boolean).join(' · ')}</p>
      </div>
      <MRow href={`/admin/news/${encodeURIComponent(id)}/edit`} icon={Pencil} title="Haberi düzenle" desc="Başlık, spot, metin ve medya" />
      {live && can('social:view') ? (
        <MSection title="Sosyal medya">
          <div className="space-y-2">
            {KINDS.map(([f, label]) => {
              const l = line(f)
              return <MRow key={f} href={l.href} icon={l.icon} tone={l.tone} title={label} desc={l.text} />
            })}
          </div>
          {ledger === null ? <p className="mt-2 text-[13px] text-[rgb(var(--color-muted))]">Başarısız ve belirsiz sonuçlar okunamadı.</p> : null}
        </MSection>
      ) : !live ? <MInfo title="Haber yayında değil" tone="warn">Paylaşmak için önce haberi yayımla.</MInfo> : null}
      <MSection title="Kaynak ve yayın geçmişi">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px] [&>dt]:text-[rgb(var(--color-muted))]">
          <dt>Kaynak</dt><dd className="break-words">{post.source || 'Belirtilmemiş'}</dd>
          <dt>Yayın</dt><dd>{post.publishedAt ? new Date(post.publishedAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' }) : 'Yayımlanmadı'}</dd>
        </dl>
        {share?.shared.length ? <ul className="mt-2 divide-y divide-[rgb(var(--color-border))] text-[14px]">{share.shared.map((e, i) => <li key={i} className="py-2">{formatWord(e.format)} · {e.platform ? platformWord(e.platform) : 'Sosyal medya'} · {e.account ?? 'Ana hesap'}</li>)}</ul> : null}
        {post.sourceUrl ? <a href={post.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 flex min-h-11 items-center gap-2 text-[14px] font-medium text-[rgb(var(--text-link))]"><ExternalLink className="h-4 w-4" aria-hidden /> Kaynağı gör</a> : null}
      </MSection>
      {live && can('social:view') ? (
        <div className={M_BAR}>
          <Link href={share1} className={cn(M_PRIMARY, 'w-full')}><Send className="h-4 w-4" aria-hidden /> Yeni paylaşım oluştur</Link>
        </div>
      ) : null}
    </div>
  )
}
