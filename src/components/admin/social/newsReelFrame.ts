import { reelsCall } from './reelsApi'

/** Aynı anda en çok iki çizim istenir; sonuç haber + şablon için saklanır */
const drawn = new Map<string, Promise<string | null>>()
let busy = 0
const waiting: Array<() => void> = []
export function newsFrame(newsId: string, id: string): Promise<string | null> {
  const key = `${newsId}|${id}`
  const ready = drawn.get(key)
  if (ready) return ready
  const next = (async () => {
    if (busy >= 2) await new Promise<void>((go) => waiting.push(go))
    busy++
    try {
      const r = await reelsCall<{ image: string | null }>('POST', `/api/admin/news/${encodeURIComponent(newsId)}/reel-preview`, { template: id })
      if (!r.ok) drawn.delete(key)
      return r.ok ? r.data.image : null
    } finally {
      busy--
      waiting.shift()?.()
    }
  })()
  drawn.set(key, next)
  return next
}
