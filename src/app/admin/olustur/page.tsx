'use client'

import { MobileCreate } from '@/components/admin/mobile/MobileCreate'
import { MobileOnly } from '@/components/admin/mobile/MobileOnly'

export default function AdminCreatePage() {
  return (
    <MobileOnly desktopHref="/admin/news/create">
      <MobileCreate />
    </MobileOnly>
  )
}
