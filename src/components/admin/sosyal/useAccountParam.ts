'use client'

/**
 * Seçili hesap ADRESTE durur (`?hesap=<id>`): yenileme, geri / ileri, yeni sekme ve ekran değiştirme aynı hesabı
 * korur. Gelen Kutusu, Yorumlar, Paylaşımlar, Takvim, Analiz ve Otomasyonlar aynı parametreyi okur; kabuktaki
 * sekmeler de onu taşır (adminNav.carryAccountContext). Hesap bir kez seçilir.
 */
import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

export function useAccountParam(): [string, (id: string) => void] {
  const router = useRouter()
  const sp = useSearchParams()
  const raw = sp?.get('hesap') ?? ''
  const id = /^[a-z]+_[A-Za-z0-9_-]{1,64}$/.test(raw) ? raw : ''
  const set = useCallback(
    (next: string) => {
      const q = new URLSearchParams(sp?.toString() ?? '')
      if (next) q.set('hesap', next)
      else q.delete('hesap')
      const str = q.toString()
      router.replace(str ? `?${str}` : '?', { scroll: false })
    },
    [router, sp],
  )
  return [id, set]
}
