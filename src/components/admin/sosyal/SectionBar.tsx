'use client'

/**
 * Ekran içi bölüm sekmesi. Seçili bölüm ADRESTE durur (`?bolum=`): yenileme, geri / ileri, yeni sekme ve eski
 * adresten yönlendirme aynı bölüme iner; hesap ve diğer süzgeçler korunur. Seçilmeyen bölüm hiç kurulmaz,
 * yani kendi verisini de okumaz (açılışta ek istek yoktur).
 */
import { useRouter, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'
import { Segmented } from './ui'

export function useSection<T extends string>(ids: readonly T[], fallback: T): [T, (id: T) => void] {
  const router = useRouter()
  const sp = useSearchParams()
  const raw = sp?.get('bolum') ?? ''
  const value = (ids as readonly string[]).includes(raw) ? (raw as T) : fallback
  const set = (next: T) => {
    const q = new URLSearchParams(sp?.toString() ?? '')
    if (next === fallback) q.delete('bolum')
    else q.set('bolum', next)
    const str = q.toString()
    router.replace(str ? `?${str}` : '?', { scroll: false })
  }
  return [value, set]
}

export function SectionBar<T extends string>({ value, onChange, options, children }: { value: T; onChange: (id: T) => void; options: Array<{ id: T; label: string }>; children?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[1500px] shrink-0 flex-wrap items-center gap-2 px-3 pt-3 sm:px-5" data-section-bar>
      <Segmented value={value} onChange={onChange} label="Bölüm" options={options} />
      {children}
    </div>
  )
}

/** Eski panellerin yeni ekran içindeki ortak çerçevesi (kenar boşluğu ve genişlik). */
export const SectionBody = ({ children }: { children: ReactNode }) => <div className="mx-auto w-full max-w-[1500px] space-y-4 px-3 py-4 sm:px-5">{children}</div>
