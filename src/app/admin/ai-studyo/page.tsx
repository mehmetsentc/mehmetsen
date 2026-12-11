'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { AiStudio } from '@/components/admin/aiStudio/AiStudio'

export default function AiStudioPage() {
  return (
    <AdminOsPageShell title="AI Stüdyo" subtitle="Kendi GPU sunucumuzda konuşan avatar, seslendirme ve görsel üretimi — GPU yalnız iş varken açık">
      <AiStudio />
    </AdminOsPageShell>
  )
}
