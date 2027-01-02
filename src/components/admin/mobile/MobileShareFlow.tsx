'use client'

/**
 * Haber paylaşımı (tam ekran): tür → şablon ve hesaplar → son onay → hesap bazlı sonuç.
 * Gönderim masaüstüyle aynı uçlardan geçer: aynı uygunluk denetimi, aynı defter, aynı yetki. Seçilen tür adreste durur; yenileme ve geri kaybettirmez.
 */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Clapperboard, Film, Image as ImageIcon, LayoutTemplate, Smartphone, type LucideIcon } from 'lucide-react'
import { ReelTemplateGallery } from '@/components/admin/social/ReelTemplateGallery'
import { NewsCardPanel } from '@/components/admin/news/NewsCardPanel'
import { getMobileCategoryLabel } from '@/lib/mobileAdminCategory'
import { formatWord, platformWord, type ShareStatus } from '@/lib/social/shareStatus'
import { cn } from '@/lib/utils'
import { adminNewsService } from '@/services/adminNewsService'
import type { Post } from '@/types/post'
import { M_BAR, M_CARD, M_PRIMARY, M_SECONDARY, MInfo, MRow, MSteps } from './mobileUi'
import { MobileStillShare } from './MobileStillShare'
import { fetchShareStatus } from './shareSummary'

type Kind = 'post' | 'reel' | 'story' | 'video_story' | 'kart'
const KINDS: Array<{ id: Exclude<Kind, 'kart'>; label: string; size: string; icon: LucideIcon; needsImage: boolean }> = [
  { id: 'post', label: 'Post', size: '4:5 veya 1:1 görsel', icon: ImageIcon, needsImage: true },
  { id: 'reel', label: 'Reels', size: '9:16 video', icon: Clapperboard, needsImage: false },
  { id: 'story', label: 'Hikâye', size: '9:16 görsel', icon: Smartphone, needsImage: true },
  { id: 'video_story', label: 'Video hikâye', size: '9:16 video', icon: Film, needsImage: false },
]
const isKind = (v: string | null): v is Kind => v === 'kart' || KINDS.some((k) => k.id === v)

export function MobileShareFlow({ id }: { id: string }) {
  const router = useRouter()
  const param = useSearchParams().get('tur')
  const kind = isKind(param) ? param : null
  const [post, setPost] = useState<Post | null | 'error'>()
  const [attempt, setAttempt] = useState(0)
  const [share, setShare] = useState<ShareStatus | null | undefined>()
  const [pick, setPick] = useState<Exclude<Kind, 'kart'> | null>(null)
  const [stepTitle, setStepTitle] = useState<string | null>(null)

  const readShare = useCallback(() => {
    void fetchShareStatus([id]).then((s) => setShare(s ? s[id] ?? { shared: [], videos: 0 } : null))
  }, [id])
  useEffect(() => {
    let alive = true
    setPost(undefined)
    adminNewsService.getById(id).then((p) => alive && setPost(p), () => alive && setPost('error'))
    return () => {
      alive = false
    }
  }, [id, attempt])
  useEffect(readShare, [readShare])

  const base = `/admin/news/${encodeURIComponent(id)}/paylas`
  const toKinds = () => {
    setStepTitle(null)
    router.replace(base)
    readShare()
  }
  const leave = () => (window.history.length > 1 ? router.back() : router.push('/admin/news?filter=published'))
  const current = KINDS.find((k) => k.id === kind)

  const head = (
    <header className="sticky top-0 z-20 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <div className="mx-auto flex h-14 max-w-2xl items-center gap-1 px-1">
        <button type="button" aria-label={kind ? 'Paylaşım türüne dön' : 'Geri'} onClick={kind ? toKinds : leave} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px]">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-[19px] font-semibold">{current ? stepTitle ?? `${current.label} paylaş` : 'Paylaşım türü seçimi'}</h1>
      </div>
    </header>
  )

  if (post === undefined) return <>{head}<div className="mx-auto max-w-2xl space-y-3 p-4" role="status" aria-label="Haber yükleniyor"><div className="h-20 animate-pulse rounded-xl bg-[rgb(var(--color-surface))]" /><div className="h-48 animate-pulse rounded-xl bg-[rgb(var(--color-surface))]" /></div></>
  if (post === null || post === 'error' || post.status !== 'published') {
    return (
      <>
        {head}
        <div role="alert" className="mx-auto max-w-2xl px-4 py-12 text-center">
          <p className="text-[15px]">{post === 'error' ? 'Haber okunamadı. Bağlantını kontrol et.' : post === null ? 'Bu haber bulunamadı.' : 'Bu haber yayında değil. Paylaşmak için önce yayımla.'}</p>
          {post === 'error' ? (
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={cn(M_SECONDARY, 'mt-4')}>Yeniden dene</button>
          ) : (
            <Link href={post === null ? '/admin/news?filter=published' : `/admin/news/${id}/edit`} className={cn(M_SECONDARY, 'mt-4')}>{post === null ? 'Yayındaki haberler' : 'Haberi aç'}</Link>
          )}
        </div>
      </>
    )
  }

  const media = post.mediaItems ?? []
  const images = media.filter((m) => m.type === 'image' && m.url?.trim())
  const cover = post.coverImageUrl || images[0]?.url || null
  const hasImage = Boolean(cover)
  const countOf = (f: string) => share?.shared.filter((e) => e.format === f).length ?? 0
  const news = {
    id: post.id,
    title: post.title ?? '',
    imageUrl: cover || media.find((m) => m.type === 'video')?.thumbnailUrl || null,
    category: post.categoryId ? getMobileCategoryLabel(post.categoryId) : null,
    videos: media.filter((m) => m.type === 'video').length,
    photos: images.length,
    categoryId: post.categoryId ?? null,
    breaking: Boolean(post.isBreaking),
    summary: post.summary ?? null,
    city: post.city ?? null,
  }

  return (
    <>
      {head}
      <div className="mx-auto w-full max-w-2xl space-y-5 p-4 pb-28">
        {/* Düzenleme ve sonrasında ekran önizlemeye kalır */}
        <div hidden={!!stepTitle && !/şablonları$/.test(stepTitle)} className={cn(M_CARD, 'flex gap-3 p-3 [&[hidden]]:hidden')}>
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="h-16 w-20 shrink-0 rounded-lg object-cover" />
          ) : null}
          <div className="min-w-0">
            <p className="line-clamp-3 text-[15px] font-semibold leading-snug">{post.title}</p>
            <p className="mt-1 text-[13px] text-[rgb(var(--color-muted))]">{[post.city, news.category, 'Yayında'].filter(Boolean).join(' · ')}</p>
          </div>
        </div>

        {current && (kind === 'post' || kind === 'story') ? (
          <MobileStillShare key={kind} newsId={post.id} newsTitle={post.title ?? ''} image={cover} kind={kind} earlier={(share?.shared ?? []).filter((e) => e.format === kind).map((e) => `${platformWord(e.platform)} · ${e.account ?? 'Ana hesap'}`)} onVideo={() => { setStepTitle(null); router.replace(`${base}?tur=video_story`) }} onExit={toKinds} onFinished={readShare} onTitle={setStepTitle} />
        ) : (
          <>
            <MSteps at={1} label="Paylaşım türü" />
            <section>
              <h2 className="mb-2 text-[17px] font-semibold">Ne oluşturmak istiyorsun?</h2>
              <div role="radiogroup" aria-label="Paylaşım türü" className="grid grid-cols-2 gap-2.5">
                {KINDS.map((k) => {
                  const Icon = k.icon
                  const blocked = k.needsImage && !hasImage
                  const n = countOf(k.id)
                  return (
                    <button key={k.id} type="button" role="radio" aria-checked={pick === k.id} disabled={blocked} onClick={() => setPick(k.id)} className={cn(M_CARD, pick === k.id && 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]', 'flex min-h-32 flex-col items-start p-3 text-left active:bg-[rgb(var(--color-surface))] disabled:opacity-60')}>
                      <Icon className="h-6 w-6 text-[rgb(var(--text-link))]" aria-hidden />
                      <span className="mt-2 text-[17px] font-semibold">{k.label}</span>
                      <span className="text-[13px] text-[rgb(var(--color-muted))]">{k.size}</span>
                      <span className={cn('mt-auto pt-1 text-[13px]', n ? 'text-emerald-700 dark:text-[#39B98A]' : 'text-[rgb(var(--color-muted))]')}>
                        {blocked ? 'Haberde görsel yok' : !share ? '' : n ? `${n} hesapta paylaşıldı` : 'Henüz paylaşılmadı'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
            <MInfo title="Format sabitlenir">Şablonlar, güvenli alanlar ve uygun platformlar bu seçime göre süzülür.</MInfo>
            <section>
              <h2 className="mb-2 text-[17px] font-semibold">Paylaşıldığı hesaplar</h2>
              {share?.shared.length ? (
                <ul className={cn(M_CARD, 'divide-y divide-[rgb(var(--color-border))] px-3')}>
                  {share.shared.map((e, i) => (
                    <li key={`${e.platform}-${e.format}-${e.account}-${i}`} className="py-2.5 text-[14px]">
                      <p className="break-words">{e.platform ? platformWord(e.platform) : 'Sosyal medya'} · {e.account ?? 'Ana hesap'}</p>
                      <p className="text-[13px] text-[rgb(var(--color-muted))]">{formatWord(e.format)}{e.at ? ` · ${new Date(e.at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[14px] text-[rgb(var(--color-muted))]">{share === undefined ? 'Paylaşım bilgisi yükleniyor' : share === null ? 'Paylaşım bilgisi okunamadı.' : 'Bu haber henüz hiçbir hesapta paylaşılmadı.'}</p>}
            </section>
            <div className="space-y-2">
              <MRow href={`${base}?tur=kart`} icon={LayoutTemplate} title="Kart şablonuyla hazırla" desc="Skor, hava, sağlık, vefat ve diğer kartlar" />
              <MRow href={`/admin/news/${post.id}/edit`} icon={ImageIcon} title="Haberi düzenle" desc="Başlık, metin ve görseller" />
            </div>
            <div className={M_BAR}>
              <button type="button" disabled={!pick} onClick={() => pick && router.replace(`${base}?tur=${pick}`)} className={cn(M_PRIMARY, 'w-full')}>Şablonları göster</button>
            </div>
          </>
        )}
      </div>
      {kind === 'reel' || kind === 'video_story' ? <ReelTemplateGallery key={kind} news={news} initialFormat={kind} templateFirst onClose={toKinds} /> : null}
      {kind === 'kart' ? <NewsCardPanel newsId={post.id} onClose={toKinds} /> : null}
    </>
  )
}
