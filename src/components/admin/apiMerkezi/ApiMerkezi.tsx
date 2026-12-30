'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AdminOsErrorState, AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { AiServisleri } from './AiServisleri'
import { Ayarlar, Guvenlik, IslemGecmisi, Maliyet, Servisler, Uyarilar, Yonlendirme } from './Diger'
import { GenelBakis } from './Genel'
import { GorselVideo } from './GorselVideo'
import { Kasa } from './Kasa'
import { Kotalar } from './Kotalar'
import { Modeller } from './Modeller'
import { API_MERKEZI_ROOT, API_SECTIONS, type ApiSectionId } from './nav'
import { Saglayicilar } from './Saglayicilar'
import { FIELD, ReauthDialog } from './ui'

const VIEWS: Record<ApiSectionId, () => React.ReactNode> = {
  'genel-bakis': GenelBakis, 'ai-servisleri': AiServisleri, saglayicilar: Saglayicilar, kasa: Kasa, 'gorsel-video': GorselVideo, modeller: Modeller, kotalar: Kotalar, maliyet: Maliyet, yonlendirme: Yonlendirme, servisler: Servisler, 'islem-gecmisi': IslemGecmisi, uyarilar: Uyarilar, guvenlik: Guvenlik, ayarlar: Ayarlar,
}

export function ApiMerkezi({ section }: { section: ApiSectionId }) {
  const router = useRouter()
  const { user } = useAuth()
  const current = API_SECTIONS.find((s) => s.id === section)!
  const View = VIEWS[section]
  // Yalnız görünüm: asıl denetim her istekte sunucudadır.
  const denied = user && user.role !== 'super_admin'
  return (
    <AdminOsPageShell title="API Merkezi" subtitle={current.label}>
      {denied ? <AdminOsErrorState title="Yetkiniz yok" description="Bu bölümü yalnız süper yönetici açabilir." /> : (
        <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-6">
          <div className="mb-4 lg:hidden"><select aria-label="Bölüm" className={FIELD} value={section} onChange={(e) => router.push(`${API_MERKEZI_ROOT}/${e.target.value}`)}>{API_SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
          <nav aria-label="API Merkezi bölümleri" className="hidden space-y-0.5 lg:block">
            {API_SECTIONS.map((s) => <Link key={s.id} href={`${API_MERKEZI_ROOT}/${s.id}`} aria-current={s.id === section ? 'page' : undefined} className={cn('flex items-center gap-2 rounded-lg px-3 py-2 text-sm', s.id === section ? 'bg-slate-500/10 font-semibold text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))] hover:bg-slate-500/5')}><s.icon className="h-4 w-4 shrink-0" aria-hidden />{s.label}</Link>)}
          </nav>
          <div className="min-w-0 text-[rgb(var(--color-text))]"><View /></div>
          <ReauthDialog />
        </div>
      )}
    </AdminOsPageShell>
  )
}
