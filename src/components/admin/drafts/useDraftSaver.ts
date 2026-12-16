'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { auth } from '@/lib/firebase/auth'
import { DraftSaver, type Fields, type SaveResult, type SaverOptions, type SaverState } from '@/lib/drafts/draftSaver'

/** Sayfa kapanırken jeton beklenemez: son kullanılan saklanır. */
let lastToken = ''

/** Proje kaydı / açılışı. `pick` cevaptaki projeyi verir; sürüm projenin `edit` alanından okunur. */
export async function draftCall<T extends { edit?: { rev: number } }>(method: 'POST' | 'PATCH', path: string, body: Fields, pick: (json: Record<string, unknown>) => T | undefined): Promise<SaveResult<T>> {
  try {
    lastToken = (await auth.currentUser?.getIdToken()) ?? ''
    const res = await fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lastToken}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) })
    const json = (await res.json().catch(() => null)) as (Record<string, unknown> & { error?: string; code?: string; rev?: number }) | null
    const data = json ? pick(json) : undefined
    if (!res.ok || !data) return { ok: false, status: res.ok ? 502 : res.status, code: json?.code, error: json?.error ?? `Sunucu cevap vermedi (HTTP ${res.status})`, rev: json?.rev }
    return { ok: true, data, rev: data.edit?.rev ?? 0 }
  } catch {
    return { ok: false, status: 0, error: 'Ağ hatası — istek sunucuya ulaşmadı' }
  }
}

/**
 * Düzenleyicinin otomatik kaydı + çıkış koruması:
 * sekme gizlenince hemen kaydeder; kapanışta bekleyen varsa tarayıcı uyarır ve son gövde ayrıca yollanır.
 */
export function useDraftSaver<T>(path: string, options: SaverOptions<T>): { saver: DraftSaver<T>; state: SaverState } {
  const ref = useRef(options)
  ref.current = options
  const [saver] = useState(
    () =>
      new DraftSaver<T>({
        peek: () => ref.current.peek(),
        saved: (b, d) => ref.current.saved(b, d),
        send: (b) => ref.current.send(b),
        ...(options.create ? { create: () => ref.current.create!() } : {}),
        delayMs: options.delayMs,
      }),
  )
  const state = useSyncExternalStore(saver.subscribe, saver.snapshot, saver.snapshot)

  useEffect(() => {
    saver.open()
    void auth.currentUser?.getIdToken().then((t) => (lastToken = t)).catch(() => undefined)
    const hidden = () => {
      if (document.visibilityState === 'hidden') void saver.flush()
    }
    const online = () => void saver.flush()
    const before = (e: BeforeUnloadEvent) => {
      if (!saver.hasUnsaved()) return
      void saver.flush()
      e.preventDefault()
      e.returnValue = ''
    }
    const gone = () => {
      const body = saver.closingBody()
      // keepalive gövdesi 64 KB ile sınırlıdır; büyük projede yukarıdaki uyarı korur
      if (body) void fetch(path, { method: 'PATCH', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lastToken}` }, body: JSON.stringify(body) }).catch(() => undefined)
    }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('online', online)
    window.addEventListener('beforeunload', before)
    window.addEventListener('pagehide', gone)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('online', online)
      window.removeEventListener('beforeunload', before)
      window.removeEventListener('pagehide', gone)
      saver.close()
    }
  }, [saver, path])

  return { saver, state }
}
