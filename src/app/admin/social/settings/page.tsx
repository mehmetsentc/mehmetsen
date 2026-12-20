'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { SocialStudioHub } from '@/components/admin/social/SocialStudioHub'

/** Faz 01 — Sosyal medya ayarlarının bulunduğu gerçek ekranlar (tek yerden erişim). */
export default function SocialSettingsPage() {
  return (
    <AdminOsPageShell title="Ayarlar" subtitle="Sosyal medya ayarlarının bulunduğu yerler">
      <SocialAdminNav />
      <SocialStudioHub
        status={{ tone: 'info', text: 'Sosyal medya ayarları şu an ilgili ekranlarında duruyor. Bu sayfa onları tek yerde toplar; ayar değerleri burada değiştirilmez.' }}
        links={[
          { href: '/admin/social/accounts', label: 'Hesap bağlantıları ve yayın kapsamı', description: 'Hesap bağla / yeniden bağla, il-kategori kapsamı, biçimler', requiredPermissions: ['social:view'] },
          { href: '/admin/social/automation', label: 'Otomasyon kuralları', description: 'Kural başına tetik, limit ve eski yol devri', requiredPermissions: ['system:settings'] },
          { href: '/admin/social/inbox', label: 'Otomatik cevap ayarları', description: 'Gelen kutusu otomatik cevap ve AI taslak tercihleri', requiredPermissions: ['system:settings'] },
          { href: '/admin/social/sound', label: 'İl ses ve renk profilleri', description: 'Video üretiminde il başına renk, ses ve müzik', requiredPermissions: ['system:settings'] },
          { href: '/admin/social/places', label: 'Konum etiketleri', description: 'IG/FB konum eşleme', requiredPermissions: ['system:settings'] },
          { href: '/admin/media-studio/reels/ayarlar', label: 'Seslendirme Stüdyosu', description: 'Ses, müzik ve görünüm ayarları, müzik deposu, ses kotaları', requiredPermissions: ['social:view'] },
          { href: '/admin/social', label: 'Paylaşım Masası gelişmiş ayarları', description: 'Eski yol (Onyeditivi) otomasyon anahtarları ve Facebook uygulaması', requiredPermissions: ['system:settings'] },
          { href: '/admin/settings', label: 'Global Ayarlar', description: 'Site geneli ayarlar', requiredPermissions: ['system:settings'] },
        ]}
      />
    </AdminOsPageShell>
  )
}
