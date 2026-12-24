'use client'

/**
 * Kaydedilmemiş değişiklik koruması (Sosyal Stüdyo). Formu açık olan ekran bir soru bırakır; menü, sekme ve hesap
 * değiştirici ayrılmadan önce bu soruyu sorar. Sekme kapatma / yenileme tarayıcının kendi uyarısıyla korunur.
 */
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

let ask: (() => Promise<boolean>) | null = null

/** Ayrılmak güvenli mi? Kaydedilmemiş değişiklik yoksa sormadan «evet». */
export const canLeave = async (): Promise<boolean> => (ask ? ask() : true)

export function useLeaveGuard(dirty: boolean, question: () => Promise<boolean>): void {
  const router = useRouter()
  const q = useRef(question)
  q.current = question
  useEffect(() => {
    if (!dirty) return
    const mine = () => q.current()
    ask = mine
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    // Yakalama evresinde: bağlantı kendi geçişini başlatmadan önce sorulur.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download') || link.origin !== window.location.origin) return
      e.preventDefault()
      e.stopPropagation()
      const to = link.pathname + link.search + link.hash
      void mine().then((ok) => {
        if (ok) router.push(to)
      })
    }
    window.addEventListener('beforeunload', onUnload)
    window.addEventListener('click', onClick, true)
    return () => {
      if (ask === mine) ask = null
      window.removeEventListener('beforeunload', onUnload)
      window.removeEventListener('click', onClick, true)
    }
  }, [dirty, router])
}
