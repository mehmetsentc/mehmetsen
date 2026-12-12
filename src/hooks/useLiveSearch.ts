'use client'

import { useEffect, useRef } from 'react'

/**
 * CANLI ARAMA: kutuya 2+ harf yazılınca (ya da kutu boşaltılınca) kısa bir beklemeden sonra arama kendiliğinden çalışır;
 * Enter beklenmez. İlk açılışta çalışmaz (sayfa listesini zaten yükler).
 */
/** Dönen fonksiyon: Enter / «Ara» düğmesi için hemen arar (aynı arama ardından ikinci kez çalışmaz). */
export function useLiveSearch(q: string, run: (q: string) => unknown, opts: { min?: number; delayMs?: number } = {}): (q: string) => void {
  const min = opts.min ?? 2
  const delay = opts.delayMs ?? 400
  const last = useRef(q.trim())
  const runRef = useRef(run)
  runRef.current = run
  useEffect(() => {
    const v = q.trim()
    if (v === last.current) return
    if (v.length > 0 && v.length < min) return
    const t = setTimeout(() => {
      last.current = v
      void runRef.current(v)
    }, delay)
    return () => clearTimeout(t)
  }, [q, min, delay])
  return (value: string) => {
    last.current = value.trim()
    void runRef.current(value)
  }
}
