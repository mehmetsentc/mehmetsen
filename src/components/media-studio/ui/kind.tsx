'use client'

/**
 * TÜR BLOĞU — kapağı olmayan içerik siyah kutu yerine türünün sade renk bloğuyla görünür; tür adı yazıyla da durur
 * (renk tek işaret değildir). Kapak varsa gerçek görsel gösterilir.
 */
import type { CSSProperties, ReactNode } from 'react'
import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Beyaz yazıyla en az 5:1 karşıtlık veren sade tonlar (geçiş ve neon yok). */
export const KIND_COLOR = {
  blue: '36 76 98',
  purple: '88 68 106',
  green: '52 86 72',
  brick: '116 68 58',
  indigo: '54 58 104',
  olive: '104 84 46',
  slate: '66 76 88',
} as const
export type KindColor = keyof typeof KIND_COLOR

export function KindThumb({ src, label, icon: Icon, color, className, children, compact }: { src?: string | null; label: string; icon: LucideIcon; color: KindColor; className?: string; children?: ReactNode; compact?: boolean }) {
  const [bad, setBad] = useState<string | null>(null)
  const shown = src && bad !== src
  return (
    <span className={cn('st-kind', className)} style={{ ['--k' as string]: KIND_COLOR[color] } as CSSProperties}>
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBad(src)} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <Icon className={compact ? 'h-5 w-5' : 'mb-6 h-8 w-8 opacity-80'} aria-hidden="true" />
          {compact ? null : <span className="absolute inset-x-0 bottom-0 truncate bg-black/45 px-3 py-1.5 text-left text-[13px] font-semibold">{label}</span>}
        </>
      )}
      {children}
    </span>
  )
}
