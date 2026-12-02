'use client'

import { useEffect, useState } from 'react'
import { CrawlerConfirmModal } from '@/components/admin/crawler/CrawlerConfirmModal'

export function AiPublishConfirmModal({
  open,
  count,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean
  count: number
  busy?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const [ack, setAck] = useState(false)

  useEffect(() => {
    if (!open) setAck(false)
  }, [open])

  return (
    <CrawlerConfirmModal
      open={open}
      title="AI ile yaz"
      confirmLabel="AI ile yaz"
      busy={busy}
      onClose={onClose}
      onConfirm={() => ack && onConfirm()}
      body=""
    >
      <div className="space-y-3 text-sm">
        <p>
          <strong>{count}</strong> ham haber seçildi. AI şimdi yazar; siteye kendiliğinden çıkmaz.
          Hazırlananlar <strong>Onay bekleyenler</strong> listesine düşer. Sırada bekleyenler de bu
          turda yazılır.
        </p>
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          Yazım <strong>arka planda</strong> sürer; bu pencere hemen kapanır, sayfadan ayrılabilirsiniz.
          Her haber hazır oldukça sağ altta bildirim gelir. Bitenler{' '}
          <strong>Yayın Odası → Onay Bekliyor</strong> altında görünür.
        </p>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span>AI işleme maliyetini onaylıyorum (bu, yayın onayı değildir).</span>
        </label>
      </div>
    </CrawlerConfirmModal>
  )
}
