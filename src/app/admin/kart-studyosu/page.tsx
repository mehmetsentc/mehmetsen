'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { CardStudio } from '@/components/admin/cards/CardStudio'

export default function CardStudioPage() {
  return (
    <AdminOsPageShell title="Kart / Post" subtitle="Haber kartı şablonları — Instagram ve Facebook için görsel gönderi ve kaydırmalı set">
      <CardStudio />
    </AdminOsPageShell>
  )
}
