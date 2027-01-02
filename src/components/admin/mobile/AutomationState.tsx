'use client'

/** Otomatik AI durumunun salt okunur özeti. Buradan hiçbir ayar açılmaz; değer okunamazsa «Okunamadı» yazar, kapalı varsaymaz. */
import { makeApi, useApiWith } from '@/components/admin/apiMerkezi/client'
import { cn } from '@/lib/utils'
import { M_CARD } from './mobileUi'

const adminApi = makeApi('/api/admin')
type Policy = { crawlerAiDispatchEnabled: boolean; legacyDirectAiEnabled: boolean }

export function AutomationState({ paid }: { /** Ücretli yönlendirme: yalnız API Merkezi özetinden bilinir */ paid?: boolean }) {
  const { data, error } = useApiWith<Policy>(adminApi, 'ai-policy')
  const text = (v: boolean | undefined) => (v === undefined ? (error ? 'Okunamadı' : '…') : v ? 'Açık' : 'Kapalı')
  const rows: Array<[string, boolean | undefined]> = [['Otomatik haber yapay zekâsı', data?.crawlerAiDispatchEnabled], ['Eski doğrudan yapay zekâ', data?.legacyDirectAiEnabled]]
  if (paid !== undefined) rows.unshift(['Ücretli yedek servis', paid])
  return (
    <dl className={cn(M_CARD, 'divide-y divide-[rgb(var(--color-border))] px-3')}>
      {rows.map(([l, v]) => <div key={l} className="flex min-h-12 items-center justify-between gap-3 text-[15px]"><dt>{l}</dt><dd className={cn('font-semibold', v ? 'text-amber-700 dark:text-amber-300' : 'text-[rgb(var(--color-muted))]')}>{text(v)}</dd></div>)}
    </dl>
  )
}
