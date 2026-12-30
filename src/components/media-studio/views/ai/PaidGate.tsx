'use client'

/**
 * ÜRETİM DÜĞMESİ — ücretsiz işte tek düğme; ücretli işte iki ayrı karar: önce plan (ya da metin) onaylanır, sonra ücretli üretim başlatılır.
 * Onay içeriğe bağlıdır; içerik değişirse düşer. Tek dokunuşla ücretli iş açılmaz (Master Talimat s.3, s.10, s.23–24).
 */
import { useState } from 'react'
import { Check, type LucideIcon } from 'lucide-react'
import { Button } from '../../ui'
import { LockNote, ReasonButton } from '../../ui/Columns'

export function PaidGate({ planKey, approveLabel, submitLabel, icon, busy, disabled, reason, cost, free, onApprove, onSubmit }: {
  /** Onaylanan içeriğin özeti */
  planKey: string
  approveLabel: string
  submitLabel: string
  icon: LucideIcon
  busy: boolean
  disabled: boolean
  /** Eksik bilgi varsa neden; onay da üretim de kapalı kalır */
  reason: string | null
  /** «Tahmini 4 dk, 0,05 $» ya da neden bilinmediği */
  cost: string
  /** Ücretsiz servisle üretilecekse onay adımı yoktur */
  free?: boolean
  onApprove?: () => void
  onSubmit: () => void
}) {
  const [key, setKey] = useState<string | null>(null)
  // Ücretsiz üretimde harcama kararı yoktur: tek düğme (kullanıcı onaylı stüdyo tasarımı, 30 Ara 2026).
  if (free) return <div className="space-y-2">{cost ? <p className="st-meta">{cost}</p> : null}<ReasonButton variant="primary" icon={icon} busy={busy} disabled={disabled} reason={reason} onClick={onSubmit}>{submitLabel}</ReasonButton></div>
  const approved = key === planKey && !reason
  return (
    <div className="space-y-3">
      {approved ? <p role="status" className="flex items-start gap-2 rounded-lg bg-[rgb(var(--st-warn-soft))] p-3 text-[13px] text-[rgb(var(--st-warn))]"><Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>Plan onaylandı. Sonraki düğme ücretli işi başlatır. {cost}</span></p> : <LockNote title="Ücretli işlem başlamadı">Onay gerektiren adım kilitli. {cost}</LockNote>}
      {approved ? (
        <div className="flex flex-col gap-2">
          <Button variant="primary" icon={icon} busy={busy} disabled={disabled} onClick={onSubmit} className="w-full">{submitLabel}</Button>
          <Button disabled={busy} onClick={() => setKey(null)} className="w-full">Onayı geri al</Button>
        </div>
      ) : (
        <ReasonButton variant="primary" icon={Check} disabled={disabled} reason={reason} onClick={() => (setKey(planKey), onApprove?.())}>{approveLabel}</ReasonButton>
      )}
    </div>
  )
}
