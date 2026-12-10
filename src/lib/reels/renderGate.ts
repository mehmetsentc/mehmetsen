/**
 * ÇİZİM SIRASI (10 Ara 2026): aynı sunucu örneğinde aynı anda yalnız sınırlı sayıda Reels çizimi.
 *
 * Neden: Vercel (Fluid) aynı örneğe birden çok paylaşım isteği gönderebiliyor. Toplu paylaşımda 4 video
 * aynı anda çizilince örnek belleği taştı (15:45, «ran out of available memory"), çizimler yavaşladı;
 * videolu haberde süre sınırı (REELS-14) aşılıp video yerine fotoğraf kullanıldı, iş 800 s'yi geçti.
 * Sırada beklenen süre çizim bütçesine sayılmaz; çok uzun beklenirse açık bir hatayla durulur
 * (video fotoğrafa çevrilmez).
 */
export class RenderBusyError extends Error {
  constructor(message = 'Sunucuda aynı anda çok video hazırlanıyor; birkaç dakika sonra yeniden deneyin.') {
    super(message)
    this.name = 'RenderBusyError'
  }
}

let active = 0
const waiting: Array<() => void> = []

/** Aynı anda en çok kaç çizim (varsayılan 1). */
export function renderLimit(): number {
  const n = Number(process.env.REEL_RENDER_CONCURRENCY)
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : 1
}

/** `fn`'i sıra gelince çalıştırır; `maxWaitMs` içinde sıra gelmezse RenderBusyError. */
export async function withRenderSlot<T>(fn: () => Promise<T>, maxWaitMs: number, onWait?: (ahead: number) => void): Promise<T> {
  if (active >= renderLimit()) {
    onWait?.(active + waiting.length)
    await new Promise<void>((resolve, reject) => {
      const go = () => {
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(() => {
        const i = waiting.indexOf(go)
        if (i >= 0) waiting.splice(i, 1)
        reject(new RenderBusyError())
      }, Math.max(0, maxWaitMs))
      waiting.push(go)
    })
  }
  active++
  try {
    return await fn()
  } finally {
    active--
    const next = waiting.shift()
    if (next) next()
  }
}

/** Testler için. */
export function renderGateState(): { active: number; waiting: number } {
  return { active, waiting: waiting.length }
}
