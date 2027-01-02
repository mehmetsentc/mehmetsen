'use client'

import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Şablon kartının köşesindeki yıldız; kartın kendisini seçmez. */
export function FavoriteButton({ on, name, onToggle, className }: { on: boolean; name: string; onToggle: () => void; className?: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={on ? `${name}: favorilerden çıkar` : `${name}: favorilere ekle`} onClick={onToggle} className={cn('flex h-11 w-11 items-center justify-center', className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"><Star aria-hidden className={cn('h-4 w-4', on && 'fill-current text-[#EDB64F]')} /></span>
    </button>
  )
}
