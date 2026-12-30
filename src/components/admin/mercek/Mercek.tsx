'use client'

import { AdminOsErrorState, AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { ReauthDialog } from '@/components/admin/apiMerkezi/ui'
import { useAuth } from '@/hooks/useAuth'
import { mercekSection, type MercekSectionId } from '@/lib/mercek/nav'
import { hasPermission, type CmsRole } from '@/types/cms'
import { Butce } from './Butce'
import { Merkez } from './Merkez'
import { Kontrol } from './Kontrol'
import { Arsiv, Belgeler, Iliskiler, Reels, Yorum } from './Listeler'
import { Arastirma } from './Arastirma'
import { Ayarlar } from './Ayarlar'
import { Takip } from './Takip'

const VIEWS: Record<MercekSectionId, () => React.ReactNode> = { merkez: Merkez, arsiv: Arsiv, belgeler: Belgeler, iliskiler: Iliskiler, yorum: Yorum, reels: Reels, dogrulama: Kontrol, butce: Butce, takip: Takip, ayarlar: Ayarlar }

const HEAD: Partial<Record<MercekSectionId, [string, string]>> = {
  merkez: ['Yeni video ya da yazı hazırlayın', 'Malzemenizi ekleyin; her adımda ne yapacağınız ekranda yazar.'],
  arsiv: ['Araştırma dosyaları', 'Dosya durumu, kanıt yeterliliği, senaryo ve medya bağlantısını ayrı takip edin.'],
  reels: ['Uzun videolar', 'Araştırma dosyasına bağlı çıktı ve sürümler. Bir çıktı onayı, yayın onayı değildir.'],
  yorum: ['Araştırma yazıları', 'Araştırma dosyasına bağlı yazılar ve sürümler. Metin onayı, yayın onayı değildir.'],
  dogrulama: ['Doğrulama ve editoryal kontrol', 'İddia, kaynağa dayanan bulgu ve yayın onayı birbirinden ayrı.'],
}

export function Mercek({ section, researchId }: { section: MercekSectionId; researchId?: string }) {
  const { user } = useAuth()
  const s = mercekSection(section)!
  const View = VIEWS[section]
  // Yalnız görünüm: asıl denetim her istekte sunucudadır.
  const denied = user && !hasPermission(user.role as CmsRole, s.need)
  // Dosya kendi başlığını taşır; üstte ikinci kez yazılmaz.
  if (researchId && !denied) return <div className="p-4 text-[rgb(var(--color-text))] md:p-6"><Arastirma key={researchId} id={researchId} /><ReauthDialog /></div>
  const [title, subtitle] = HEAD[section] ?? [s.label]
  return (
    <AdminOsPageShell title={title} subtitle={subtitle}>
      {denied ? <AdminOsErrorState title="Yetkiniz yok" description="Bu bölümü açma yetkiniz bulunmuyor." /> : <div className="min-w-0 text-[rgb(var(--color-text))]"><View /></div>}
      <ReauthDialog />
    </AdminOsPageShell>
  )
}
