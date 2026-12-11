'use client'

/**
 * MOBILE-ADMIN-1 Faz 3 — «Paylaşım» tab: what needs a decision (shares with an unknown
 * platform result), how to share, recent reels and the share history. Reuses the
 * desktop panels (same APIs, same permissions); heavy setup stays on desktop.
 */
import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Clapperboard, ChevronRight, Newspaper, Play, Send, Settings2 } from 'lucide-react'
import { MobileSocialShareSheet } from './MobileSocialShareSheet'
import { UncertainPublishPanel } from '@/components/admin/social/UncertainPublishPanel'
import { ShareHistory } from '@/components/social/ShareHistory'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { useCmsAuth } from '@/hooks/useCmsAuth'

type SavedReel = { newsId: string; headline: string; url: string; coverUrl: string | null; updatedAt: string | null }

/**
 * Son reels videoları — Instagram'daki gibi büyük dikey kapaklar. Kapağa dokunmak paylaşım penceresini
 * (hesap seçimi → onay) açar; ▶ videoyu izletir. Paylaşımı her zaman kullanıcı onaylar.
 */
function RecentReels({ onShare }: { onShare: (r: SavedReel) => void }) {
  const [items, setItems] = useState<SavedReel[] | null>(null)
  useEffect(() => {
    let alive = true
    void reelsCall<{ items: SavedReel[] }>('GET', '/api/admin/social/reels/library?limit=9').then((r) => {
      if (alive) setItems(r.ok ? r.data.items : [])
    })
    return () => {
      alive = false
    }
  }, [])
  if (!items || items.length === 0) return null
  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-0.5">
        <h2 className="text-[13px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Son reels videoları</h2>
        <Link href="/admin/media-studio/reels" className="text-xs font-semibold text-[rgb(var(--color-brand))]">
          Stüdyo
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-5">
        {items.map((it) => (
          <div key={it.newsId} className="relative min-w-0">
            <button type="button" onClick={() => onShare(it)} className="block w-full text-left active:scale-[0.98]" aria-label={`${it.headline} — paylaş`}>
              <span className="relative block aspect-[9/16] overflow-hidden rounded-xl bg-[rgb(var(--color-surface))]">
                {it.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.coverUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : null}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-1.5 pt-8">
                  <span className="line-clamp-2 text-[11px] font-semibold leading-snug text-white">{it.headline}</span>
                </span>
                <span className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-white shadow">
                  <Send className="h-3.5 w-3.5" />
                </span>
              </span>
            </button>
            <a href={it.url} target="_blank" rel="noreferrer" aria-label="Videoyu izle" className="absolute left-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white">
              <Play className="h-3.5 w-3.5" />
            </a>
          </div>
        ))}
      </div>
    </section>
  )
}

function Row({ href, icon, title, desc }: { href: string; icon: React.ReactNode; title: string; desc: string }) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 active:bg-[rgb(var(--color-surface))]">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[rgb(var(--color-text))]">{title}</span>
        <span className="block text-[11px] text-[rgb(var(--color-muted))]">{desc}</span>
      </span>
      <ChevronRight className="h-4 w-4 text-[rgb(var(--color-muted))]" />
    </Link>
  )
}

export function MobileShares() {
  const { can } = useCmsAuth()
  // central social-account managers (same rule as the APIs: system:settings)
  const manager = can('system:settings')
  const [share, setShare] = useState<SavedReel | null>(null)
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[rgb(var(--color-text))]">Paylaşım</h1>
        <p className="text-sm text-[rgb(var(--color-muted))]">Sosyal medya paylaşımları ve reels</p>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] divide-y divide-[rgb(var(--color-border))]">
        <Row href="/admin/news?filter=published" icon={<Newspaper className="h-4 w-4" />} title="Haber paylaş" desc="Habere dokun → ⋯ → Post, Hikâye, Reels, Video hikâye" />
        {can('video:read') ? (
          <Row href="/admin/media-studio/reels" icon={<Clapperboard className="h-4 w-4" />} title="Reels stüdyosu" desc="Video üret, kapak ve sunucu seç" />
        ) : null}
        <Row href="/admin/social" icon={<Settings2 className="h-4 w-4" />} title="Hesaplar ve otomatik paylaşım" desc="Kurulum ayrıntıları büyük ekranda daha rahat" />
      </section>

      {/* önce görsel: hazır videolar (dokun → paylaş) */}
      {manager ? <RecentReels onShare={setShare} /> : null}

      {/* sonucu belirsiz paylaşımlar: kalabalık yapmasın diye katlanır */}
      {manager ? (
        <details className="group rounded-2xl border border-amber-500/40 bg-amber-500/5">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-[rgb(var(--color-text))] [&::-webkit-details-marker]:hidden">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span className="flex-1">Sonucu belirsiz paylaşımları kontrol et</span>
            <ChevronRight className="h-4 w-4 text-[rgb(var(--color-muted))] transition group-open:rotate-90" />
          </summary>
          <div className="px-2 pb-2">
            <UncertainPublishPanel />
          </div>
        </details>
      ) : null}

      <section>
        <h2 className="mb-2 px-0.5 text-[13px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Paylaşım geçmişi</h2>
        <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
          <Suspense fallback={null}>
            <ShareHistory />
          </Suspense>
        </div>
      </section>
      <MobileSocialShareSheet open={!!share} mode="reel" postId={share?.newsId ?? ''} newsTitle={share?.headline} isAlreadyPublished onClose={() => setShare(null)} />
    </div>
  )
}
