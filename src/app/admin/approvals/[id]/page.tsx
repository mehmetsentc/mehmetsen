'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { MobileApprovalReview } from '@/components/admin/mobile/MobileApprovalReview'

function ReviewInner() {
  const { id } = useParams<{ id: string }>()
  if (!id) return null
  return <MobileApprovalReview id={id} />
}

/**
 * Tek haber onay incelemesi. Küçük ekranda bileşen olduğu gibi (tam ekran) açılır.
 * Masaüstünde (lg+) aynı bileşen ortalanmış dar bir panelde çalışır — onay mantığı kopyalanmaz.
 * Paneldeki `transform`, bileşenin `fixed` parçalarını (alt eylem çubuğu, alt sayfalar, bildirim)
 * ekrana değil bu panele hizalar; böylece sol menünün üstüne binmezler.
 */
export default function AdminApprovalDetailPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-[rgb(var(--color-muted))]">Yükleniyor…</div>}>
      <div className="lg:mx-auto lg:flex lg:h-full lg:max-w-2xl lg:flex-col lg:border-x lg:border-[rgb(var(--color-border))] lg:[transform:translateZ(0)]">
        <div className="hidden shrink-0 border-b border-[rgb(var(--color-border))] px-4 py-2 lg:block">
          <Link href="/admin/news?filter=pending" className="text-sm font-semibold text-[rgb(var(--color-brand))] hover:underline">
            ← Onay bekleyenlere dön
          </Link>
        </div>
        <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          <ReviewInner />
        </div>
      </div>
    </Suspense>
  )
}
