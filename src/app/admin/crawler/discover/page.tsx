'use client'

/**
 * KAYNAK KEŞFİ (3 Ara 2026): ham JSON yerine «Yeni kaynak ekle» sihirbazı — site taranır, örnek
 * haberler okunur hâliyle gösterilir; onaylanınca kaynak başlar ve hemen canlı denenir
 * (zamanı beklemeden haber çekilip Ham Haberler'e yazılır). AI çağrısı yok.
 */
import { useEffect, useState } from 'react'
import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { CrawlerSubnav } from '@/components/admin/crawler/CrawlerSubnav'
import { SourceAddWizard } from '@/components/admin/crawler/SourceAddWizard'
import { auth } from '@/lib/firebase/auth'

export default function CrawlerDiscoverPage() {
  /** null = okunamadı ya da henüz okunmadı (0 yazılmaz). */
  const [registryCount, setRegistryCount] = useState<number | null>(null)

  useEffect(() => {
    const unsub = auth.onAuthStateChanged(async (u) => {
      if (!u) return
      const token = await u.getIdToken()
      const res = await fetch('/api/admin/crawler/discover', { headers: { Authorization: `Bearer ${token}` } })
      const body = await res.json().catch(() => ({}))
      const n = (body as { registryCount?: number }).registryCount
      if (res.ok && typeof n === 'number') setRegistryCount(n)
    })
    return () => unsub()
  }, [])

  return (
    <AdminOsPageShell title="Kaynak Keşfi" subtitle="Site adresini yazın, tarayın, onaylayın — kaynak hemen canlı denenir ve haberleri Ham Haberler'e düşer.">
      <CrawlerSubnav />
      <SourceAddWizard onAdded={() => undefined} />
      <p className="text-xs text-[rgb(var(--color-muted))]">
        Türkiye kaynak listesi: {registryCount === null ? 'sayı okunamadı' : `${registryCount} kaynak`}. Kayıtlı bir kaynağı denemek için «Kaynaklar» sekmesinde satırdaki «Şimdi dene»ye basın.
      </p>
    </AdminOsPageShell>
  )
}
