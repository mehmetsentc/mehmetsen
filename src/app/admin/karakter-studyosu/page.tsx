'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { CharacterStudio } from '@/components/admin/characters/CharacterStudio'

export default function CharacterStudioPage() {
  return (
    <AdminOsPageShell title="Karakter Stüdyosu" subtitle="Metinden karakter oluşturun, onaylayın; hikâye, video ve haber sunucusu olarak kullanın">
      <CharacterStudio />
    </AdminOsPageShell>
  )
}
