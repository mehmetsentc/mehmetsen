'use client'

import { AdminOsErrorState, AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { ReauthDialog } from '@/components/admin/apiMerkezi/ui'
import { useAuth } from '@/hooks/useAuth'
import { mercekSection, type MercekSectionId } from '@/lib/mercek/nav'
import { hasPermission, type CmsRole } from '@/types/cms'
import { Butce } from './Butce'
import { Merkez } from './Merkez'
import { Arsiv, Belgeler, Dogrulama, Iliskiler, Reels, Yorum } from './Listeler'
import { Arastirma } from './Arastirma'
import { Ayarlar } from './Ayarlar'
import { Takip } from './Takip'

const VIEWS: Record<MercekSectionId, () => React.ReactNode> = { merkez: Merkez, arsiv: Arsiv, belgeler: Belgeler, iliskiler: Iliskiler, yorum: Yorum, reels: Reels, dogrulama: Dogrulama, butce: Butce, takip: Takip, ayarlar: Ayarlar }

export function Mercek({ section, researchId }: { section: MercekSectionId; researchId?: string }) {
  const { user } = useAuth()
  const s = mercekSection(section)!
  const View = VIEWS[section]
  // Yalnız görünüm: asıl denetim her istekte sunucudadır.
  const denied = user && !hasPermission(user.role as CmsRole, s.need)
  // Merkez kartı kendi başlığını taşır; üstte ikinci kez yazılmaz.
  if (section === 'merkez' && !researchId && !denied) return <div className="p-4 text-[rgb(var(--color-text))] md:p-6"><Merkez /><ReauthDialog /></div>
  return (
    <AdminOsPageShell title="NaHaber MERCEK" subtitle={researchId ? 'Araştırma dosyası' : s.label}>
      {denied ? <AdminOsErrorState title="Yetkiniz yok" description="Bu bölümü açma yetkiniz bulunmuyor." /> : <div className="min-w-0 text-[rgb(var(--color-text))]">{researchId ? <Arastirma id={researchId} /> : <View />}</div>}
      <ReauthDialog />
    </AdminOsPageShell>
  )
}
