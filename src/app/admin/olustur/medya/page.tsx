'use client'

import { MobileOnly } from '@/components/admin/mobile/MobileOnly'
import { MobileMediaPick } from '@/components/admin/mobile/MobileMediaPick'

export default function AdminMediaPickPage() {
  return (
    <MobileOnly desktopHref="/admin/news/create">
      <MobileMediaPick />
    </MobileOnly>
  )
}
