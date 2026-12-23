'use client'

/**
 * Liste süzgeci hafızası: ekrandan çıkıp dönünce arama ve süzgeçler durur. Yalnız açık sekmenin belleğindedir;
 * tam yenilemede ya da 30 dakika sonra varsayılana döner. Kişisel veri ya da taslak saklamak için DEĞİLDİR.
 */
import { useCallback, useState, type Dispatch, type SetStateAction } from 'react'
import { LIST_MEMORY_TTL_MS } from './listMemory'

const kept = new Map<string, { value: unknown; at: number }>()

export function readKept<T>(key: string, initial: T, now = Date.now()): T {
  const k = kept.get(key)
  return k && now >= k.at && now - k.at <= LIST_MEMORY_TTL_MS ? (k.value as T) : initial
}
export function writeKept(key: string, value: unknown, now = Date.now()): void {
  if (typeof window !== 'undefined') kept.set(key, { value, at: now }) // sunucuda kullanıcılar arası paylaşılmasın
}

export function useKeptState<T extends string>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => readKept(key, initial))
  const set = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    setValue((cur) => {
      const v = typeof next === 'function' ? next(cur) : next
      writeKept(key, v)
      return v
    })
  }, [key])
  return [value, set]
}
