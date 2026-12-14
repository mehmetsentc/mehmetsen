'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { SocialStudioHub } from '@/components/admin/social/SocialStudioHub'

/** Faz 01 — Analiz ve Raporlar: sosyal metrik ekranı Faz 15'te. Olmayan metrik 0 gösterilmez. */
export default function SocialAnalyticsPage() {
  return (
    <AdminOsPageShell title="Analiz ve Raporlar" subtitle="Sosyal hesap ve gönderi metrikleri">
      <SocialAdminNav />
      <SocialStudioHub
        status={{
          tone: 'planned',
          text: 'Sosyal medya analiz ekranı henüz yok (Faz 15). Görüntülenme, erişim ve etkileşim metrikleri için platform izinleri (ör. instagram_business_manage_insights) Advanced Access almadı; bu yüzden burada sayı gösterilmiyor. Aşağıdaki ekranlar bugün gerçek veriyle çalışıyor.',
        }}
        links={[
          { href: '/admin/social/overview', label: 'Genel Bakış', description: 'Bağlı hesap, yayına hazır, son 24 saat yayın, belirsiz sonuç sayaçları', requiredPermissions: ['social:view'] },
          { href: '/admin/social/history', label: 'Yayın Geçmişi', description: 'Hesaplarda yayımlanan ve başarısız paylaşım kayıtları', requiredPermissions: ['social:view'] },
          { href: '/admin/social/network', label: 'İl Ağı', description: '81 il bağlantı ve yayın izni haritası', requiredPermissions: ['social:view'] },
          { href: '/admin/analytics', label: 'Site Analitiği', description: 'nahaber.com trafik ve okuma metrikleri (sosyal değil)', requiredPermissions: ['analytics:read'] },
        ]}
      />
    </AdminOsPageShell>
  )
}
