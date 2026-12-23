import { Suspense, type ReactNode } from 'react'
import { LegacySocialGate } from '@/components/admin/sosyal/LegacySocialGate'

/** Eski sosyal ekranlar: yeni karşılığı tam olanlar yeni ekrana çevrilir; diğerleri aynen açılır. */
export default function LegacySocialLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <LegacySocialGate>{children}</LegacySocialGate>
    </Suspense>
  )
}
