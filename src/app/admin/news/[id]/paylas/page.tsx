'use client'

import { useParams } from 'next/navigation'
import { MobileOnly } from '@/components/admin/mobile/MobileOnly'
import { MobileShareFlow } from '@/components/admin/mobile/MobileShareFlow'

export default function AdminNewsSharePage() {
  const { id } = useParams<{ id: string }>()
  return (
    <MobileOnly desktopHref="/admin/news?filter=published">
      <MobileShareFlow id={decodeURIComponent(id)} />
    </MobileOnly>
  )
}
