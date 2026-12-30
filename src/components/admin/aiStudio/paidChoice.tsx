'use client'

/** Ücretli servis seçimi: yalnız bütçesi onaylı model varsa görünür, toplam tutar üretimden önce sunucudan gelir. İçerik değişirse onay düşer. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { Field, Note } from '@/components/media-studio/ui'
import type { EngineStatus } from '@/lib/apiCenter/media'
import { paidKind, usdText } from '@/lib/aiStudio/paid'
import type { AiJobInput, AiJobType } from '@/lib/aiStudio/model'

export type Paid = { provider: string; model: string; maxUsd: number }
export type PaidChoice = {
  /** Ücretli servis seçili mi? Tutar gelmeden de doğrudur; ücretsiz yola sessizce dönülmez. */
  on: boolean
  /** Tutarı hesaplanmış, gönderilebilir seçim */
  paid: Paid | null
  kind: ReturnType<typeof paidKind>
  reason: string | null
  cost: string | null
  /** Seçili servis ve model adı */
  name: string | null
  node: ReactNode
}

export function usePaidChoice(engine: EngineStatus | null | undefined, body: Record<string, unknown> & { type: AiJobType }): PaidChoice {
  const kind = paidKind(body.type, body as Pick<AiJobInput, 'musicKind'>)
  const options = engine?.on && kind ? (engine.paid ?? []).filter((p) => p.kind === kind) : []
  const [pick, setPick] = useState('')
  const [quote, setQuote] = useState<{ key: string; usd?: number; calls?: number; error?: string } | null>(null)
  const option = options.find((o) => `${o.provider}|${o.model}` === pick)
  const key = JSON.stringify([body, pick])
  const latest = useRef(key)
  latest.current = key
  const on = Boolean(option)
  useEffect(() => {
    if (!on) return
    const t = setTimeout(async () => {
      const [content] = JSON.parse(key) as [Record<string, unknown>]
      const [provider, ...model] = pick.split('|')
      const r = await reelsCall<{ usd: number; calls: number }>('POST', '/api/admin/ai-studio', { ...content, action: 'quote', paid: { provider, model: model.join('|') } })
      if (latest.current === key) setQuote({ key, ...(r.ok ? r.data : { error: r.error }) })
    }, 500)
    return () => clearTimeout(t)
  }, [key, on, pick])
  const q = quote?.key === key ? quote : null
  const paid = option && q?.usd !== undefined ? { provider: option.provider, model: option.model, maxUsd: q.usd } : null
  const cost = paid ? `Toplam en çok ${usdText(paid.maxUsd)}, ${q!.calls} üretim.` : null
  return {
    on, paid, kind, cost, name: option ? `${option.providerName}, ${option.modelName}` : null,
    reason: !on ? null : q?.error ?? (paid ? null : 'Tutar hesaplanıyor.'),
    node: options.length ? (
      <div className="space-y-2">
        <Field label="Üretim servisi"><select data-paid-choice value={option ? pick : ''} onChange={(e) => setPick(e.target.value)} className="st-input"><option value="">Ücretsiz servis</option>{options.map((o) => <option key={`${o.provider}|${o.model}`} value={`${o.provider}|${o.model}`}>{o.providerName}, {o.modelName} (ücretli)</option>)}</select></Field>
        {on ? <Note tone={q?.error ? 'err' : 'warn'}>{q?.error ?? (cost ? `${cost} Bakiyenizden harcanır.` : 'Tutar hesaplanıyor.')}</Note> : null}
      </div>
    ) : null,
  }
}
