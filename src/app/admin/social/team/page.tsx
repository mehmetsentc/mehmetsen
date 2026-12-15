'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { SocialStudioHub } from '@/components/admin/social/SocialStudioHub'
import { CMS_ROLE_LABELS, CMS_STAFF_ROLES, ROLE_PERMISSIONS } from '@/types/cms'

const COLUMNS: Array<{ perm: 'social:view' | 'system:settings' | 'social:manage'; label: string; meaning: string }> = [
  { perm: 'social:view', label: 'Sosyal ekranları görür', meaning: 'Genel Bakış, hesap listesi, yayın geçmişi, takvim, il ağı' },
  { perm: 'system:settings', label: 'Hesap ve otomasyon yönetir', meaning: 'Bağlantı, gelen kutusu, yorumlar, otomasyon, kreatif stüdyo (yalnız il/kategori kapsamı olmayan personel)' },
  { perm: 'social:manage', label: 'Tam sosyal yetki', meaning: 'Henüz hesap yönetiminde kullanılmıyor' },
]

/** Faz 01 — Ekip ve Yetkiler: rol → sosyal yetki tablosu, koddaki ROLE_PERMISSIONS'tan (uydurma yok). */
export default function SocialTeamPage() {
  return (
    <AdminOsPageShell title="Ekip ve Yetkiler" subtitle="Sosyal medya ekranlarına hangi rolün erişebildiği">
      <SocialAdminNav />
      <SocialStudioHub
        status={{ tone: 'info', text: 'NaHaber kurumsal yetkileri CMS rolleriyle belirlenir (tablo canlı rol tanımlarından üretilir). Müşteri çalışma alanlarının üyeleri ve rolleri Çalışma Alanları sayfasında yönetilir.' }}
        links={[
          { href: '/admin/social/workspace', label: 'Çalışma Alanları', description: 'Müşteri alanları, üyeler, davetler', requiredPermissions: ['social:view'] },
          { href: '/admin/users', label: 'Kullanıcılar ve roller', description: 'CMS kullanıcılarına rol atama', requiredPermissions: ['users:read', 'roles:manage'] },
          { href: '/admin/ekip', label: 'İl ekipleri', description: 'İl / kategori kapsamlı personel', requiredPermissions: ['users:assign_role'] },
        ]}
      >
        <div className="overflow-x-auto rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-[rgb(var(--color-border))] text-xs uppercase tracking-wide text-[rgb(var(--color-muted))]">
              <tr>
                <th className="px-4 py-2 font-semibold">Rol</th>
                {COLUMNS.map((c) => (
                  <th key={c.perm} className="px-4 py-2 font-semibold" title={c.meaning}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CMS_STAFF_ROLES.map((role) => (
                <tr key={role} className="border-b border-[rgb(var(--color-border))] last:border-0">
                  <td className="px-4 py-2 font-medium text-[rgb(var(--color-text))]">{CMS_ROLE_LABELS[role]}</td>
                  {COLUMNS.map((c) => {
                    const has = role === 'super_admin' || ROLE_PERMISSIONS[role].includes(c.perm)
                    return (
                      <td key={c.perm} className="px-4 py-2">
                        <span className={has ? 'font-semibold text-emerald-600' : 'text-[rgb(var(--color-muted))]'}>{has ? 'Evet' : 'Hayır'}</span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-[rgb(var(--color-border))] px-4 py-2 text-xs text-[rgb(var(--color-muted))]">
            İl veya kategori kapsamlı personel sosyal ekranlara erişemez (yalnız kendi haber bölümü). «Site Hesapları ve Mesajlar» yalnız Süper Admin içindir.
          </p>
        </div>
      </SocialStudioHub>
    </AdminOsPageShell>
  )
}
