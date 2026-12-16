'use client'

import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useStudioShell } from './StudioShellContext'

/** Ekranın ana işlemleri: sayfa başlığının sağında görünür. */
export function StudioActions({ children }: { children: ReactNode }) {
  const { actionsEl } = useStudioShell()
  return actionsEl ? createPortal(children, actionsEl) : null
}
