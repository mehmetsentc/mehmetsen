'use client'

/**
 * Kaydedilmemiş değişiklik koruması (Sosyal Stüdyo). Formu açık olan ekran bir soru bırakır; menü, sekme ve hesap
 * değiştirici ayrılmadan önce bu soruyu sorar. Sekme kapatma / yenileme tarayıcının kendi uyarısıyla korunur.
 *
 * Tarayıcının «Geri» tuşu durdurulamaz; bu yüzden form değişince geçmişe aynı adresle ikinci bir kayıt eklenir.
 * «Geri» önce bu kaydı tüketir: ekran yerinde kalır, soru sorulur. Kaydettikten sonra fazladan kayıt kendiliğinden atlanır.
 */
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

let ask: (() => Promise<boolean>) | null = null

/** Ayrılmak güvenli mi? Kaydedilmemiş değişiklik yoksa sormadan «evet». */
export const canLeave = async (): Promise<boolean> => (ask ? ask() : true)

const BASE = 'leaveBase'
const TOP = 'leaveTop'

type Win = Pick<Window, 'addEventListener' | 'removeEventListener'> & { history: Pick<History, 'state' | 'pushState' | 'replaceState' | 'back'>; location: Pick<Location, 'pathname'> }

/**
 * «Geri» koruması. `pending` o an sorulacak soruyu verir; kaydedilmemiş değişiklik yoksa null.
 *
 * Next, sayfa verisi tazelenince kaydın durumunu baştan yazar ve işaretlerimizi silebilir. Bu yüzden üst kayıtta
 * olduğumuz bellekte de tutulur: oradan aynı ekrana dönen «Geri», işaret olmasa da alt kayda dönmüştür.
 */
export function createBackGuard(win: Win, pending: () => (() => Promise<boolean>) | null) {
  let armed = false
  let onTop = false
  let asking = false
  let path = ''
  const mark = () => (win.history.state ?? {}) as Record<string, unknown>
  const pushTop = () => {
    win.history.pushState({ [TOP]: true }, '')
    onTop = true
    path = win.location.pathname
  }
  const disarm = () => {
    armed = false
    win.removeEventListener('popstate', onPop)
  }
  const leave = () => {
    disarm()
    win.history.back()
  }
  function onPop() {
    const m = mark()
    const cameFromTop = onTop
    onTop = m[TOP] === true
    const atBase = m[BASE] === true || (cameFromTop && !onTop && win.location.pathname === path)
    if (!atBase || asking) return
    const question = pending()
    if (!question) {
      if (cameFromTop) leave()
      return
    }
    asking = true
    void question()
      .catch(() => false)
      .then((ok) => {
        asking = false
        if (ok) leave()
        else pushTop()
      })
  }
  return {
    arm() {
      if (!armed) {
        armed = true
        win.addEventListener('popstate', onPop)
      }
      if (onTop && win.location.pathname === path) return
      if (mark()[TOP] === true) {
        onTop = true
        path = win.location.pathname
        return
      }
      win.history.replaceState({ [BASE]: true }, '')
      pushTop()
    },
    /** Ekrandan çıkıldı: bellekteki konum artık geçerli değil. */
    left() {
      onTop = false
    },
  }
}

let backGuard: ReturnType<typeof createBackGuard> | null = null

export function useLeaveGuard(dirty: boolean, question: () => Promise<boolean>): void {
  const router = useRouter()
  const q = useRef(question)
  q.current = question
  useEffect(() => () => backGuard?.left(), [])
  useEffect(() => {
    if (!dirty) return
    const mine = () => q.current()
    ask = mine
    backGuard ??= createBackGuard(window, () => ask)
    backGuard.arm()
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
