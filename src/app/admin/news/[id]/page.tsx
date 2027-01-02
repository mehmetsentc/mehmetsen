'use client'

import { useParams } from 'next/navigation'
import { MobileNewsDetail } from '@/components/admin/mobile/MobileNewsDetail'
import { MobileOnly } from '@/components/admin/mobile/MobileOnly'

export default function AdminNewsDetailPage() {
  const { id: raw } = useParams<{ id: string }>()
  const id = decodeURIComponent(raw)
  return (
    <MobileOnly desktopHref={`/admin/news/${encodeURIComponent(id)}/edit`}>
      <MobileNewsDetail id={id} />
    </MobileOnly>
  )
}
