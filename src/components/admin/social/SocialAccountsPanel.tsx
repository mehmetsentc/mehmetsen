'use client'

/**
 * Shared social-account labels + the «Hesaplar» pointer card for the legacy
 * Onyeditivi desk (/admin/social).
 *
 * Görev 18: account connection lives in ONE place — /admin/social/accounts
 * («Yeni hesap ekle»: platform → sahiplik Merkez / İl ekibi / Kişisel → içerik
 * kapsamı → platform girişi). The old inline form on this desk (platform +
 * mandatory «Sahip il») is removed; it could not connect central accounts.
 */
import { RESULT_MESSAGES } from '@/lib/social/accounts/connect/resultMessages'
import Link from 'next/link'
import { Link2 } from 'lucide-react'
import type { SocialAccountPlatform, SocialAccountPublic } from '@/lib/social/accounts/types'
import { publishableKinds, type ContentKind } from '@/lib/social/accounts/capabilities'

export const PLATFORM_LABEL: Record<SocialAccountPlatform, string> = {
  facebook: 'Facebook Sayfası',
  instagram: 'Instagram (Instagram Login)',
  threads: 'Threads',
  youtube: 'YouTube kanalı',
  tiktok: 'TikTok hesabı',
}

const KIND_LABEL: Record<ContentKind, string> = {
  image_post: 'Görselli gönderi',
  carousel_post: 'Kaydırmalı',
  story: 'Hikâye',
  reel: 'Reels',
  video: 'Video',
}

/**
 * Hesap bazında yayımlanabilir biçimler = platform yeteneği ∩ NaHaber adaptörü
 * (sunucudaki publishableKinds ile aynı fonksiyon). Reels/video adaptörde
 * olmadığından hiçbir hesapta listelenmez.
 */
export function accountFormatsLabel(a: Pick<SocialAccountPublic, 'platform' | 'connectionMethod' | 'platformAccountType'>): string {
  const kinds = publishableKinds(a)
  return kinds.length ? kinds.map((k) => KIND_LABEL[k]).join(' · ') : 'Yayımlanabilir biçim yok'
}


/** Callback result codes → Turkish messages (no Meta error text is ever shown). */
export { RESULT_MESSAGES }

/**
 * Pointer card on the legacy desk. Describes the CURRENT behaviour:
 *   - connected accounts are manual-share targets (explicit choice, never preselected);
 *   - automatic sharing per account only via that account's own rule, created closed;
 *   - Onyeditivi's old automatic path keeps running until handed off per account.
 */
export function SocialAccountsPanel() {
  return (
    <section className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3 text-sm shadow-sm" aria-label="Sosyal hesaplar">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-[rgb(var(--color-text))]">Sosyal hesaplar</h2>
        <Link href="/admin/social/accounts" className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white">
          <Link2 className="h-3.5 w-3.5" aria-hidden /> Hesapları yönet / yeni hesap ekle
        </Link>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[rgb(var(--color-muted))]">
        <li>Hesap ekleme yalnız «Hesaplar» sayfasındaki ortak formdan yapılır: platform → sahiplik (Merkez / İl ekibi / Kişisel) → içerik kapsamı → platformun kendi giriş ekranı.</li>
        <li>Bağlanan hesaplar manuel paylaşımda açıkça seçilen hedef olarak kullanılır; hiçbir hesap varsayılan seçili gelmez.</li>
        <li>Bağlanan hesaba otomatik paylaşım yalnız o hesabın kendi otomasyon kuralıyla yapılır; kurallar kapalı oluşturulur ve ayrıca açılır.</li>
        <li>Onyeditivi’nin eski otomatik paylaşım yolu, «Otomasyon → Eski yol devri» ile hesap bazında devredilene kadar aynen çalışır; aynı haber aynı hesaba ortak kilit nedeniyle bir kez gider.</li>
      </ul>
    </section>
  )
}
