/**
 * YUMUŞAK KAPANIŞ — yeni sürüm yayına girerken açık işler yarıda kesilmez.
 *
 * Yayında yeni sunucu hazır olunca eskisine SIGTERM gelir. Next'in kendi kapanışı kapıyı hemen
 * kapatır; oysa yönlendirici, kapsayıcı ölene kadar ona istek göndermeyi sürdürür (502). Bu
 * yüzden kapanışı burada yürütürüz (NEXT_MANUAL_SIG_HANDLE, package.json "start"):
 *   1. açık iş yoksa hemen çıkılır
 *   2. açık iş varsa sayfa sunumu sürer, sağlık yoklaması 503 döner (yönlendirici sunucuyu
 *      listeden çıkarır) ve işler bitince çıkılır
 * Üst sınırı asıl Coolify'daki "Stop grace period" koyar. Sınıra takılan iş canlılık sinyali
 * kesildiği için 3 dakika içinde "yarıda kaldı" görünür; hiçbir paylaşım kendiliğinden yinelenmez.
 *
 * Kayıt globalThis'tedir: instrumentation ve rota paketleri bu dosyanın ayrı kopyalarını yükler.
 */
export const DRAIN_MAX_MS = 14 * 60 * 1000
const POLL_MS = 500
/** Son işin yanıtı ve günlük yazımları için. */
const SETTLE_MS = 1500

type State = { draining: boolean; installed: boolean; active: Map<symbol, { label: string; until: number }> }
const KEY = Symbol.for('nahaber.drain')
function state(): State {
  const g = globalThis as unknown as Record<symbol, State | undefined>
  return (g[KEY] ??= { draining: false, installed: false, active: new Map() })
}

/** Açık işi kaydeder; dönen fonksiyon kaydı kapatır. `maxMs` sonrası iş artık beklenmez. */
export function beginWork(label: string, maxMs = DRAIN_MAX_MS): () => void {
  const id = Symbol(label)
  state().active.set(id, { label, until: Date.now() + maxMs })
  return () => void state().active.delete(id)
}

export function activeWork(now = Date.now()): string[] {
  return [...state().active.values()].filter((w) => w.until > now).map((w) => w.label)
}

export const isDraining = (): boolean => state().draining

export async function drain(opts: { exit: () => void; maxMs?: number; pollMs?: number; settleMs?: number; log?: (m: string) => void }): Promise<void> {
  const s = state()
  if (s.draining) return
  s.draining = true
  const log = opts.log ?? ((m: string) => console.log(m))
  const t0 = Date.now()
  const waited = activeWork().length > 0
  if (waited) log(`[drain] kapanış: ${activeWork().length} açık iş bekleniyor`)
  while (activeWork().length && Date.now() - t0 < (opts.maxMs ?? DRAIN_MAX_MS)) await new Promise((r) => setTimeout(r, opts.pollMs ?? POLL_MS))
  if (waited) {
    const left = activeWork().length
    log(`[drain] ${Math.round((Date.now() - t0) / 1000)} sn beklendi, ${left ? `${left} iş bitmedi` : 'bütün işler bitti'}`)
    await new Promise((r) => setTimeout(r, opts.settleMs ?? SETTLE_MS))
  }
  opts.exit()
}

/** Yalnız `npm start` ile açılan sunucuda kurulur; başka her yerde Next'in kendi kapanışı geçerlidir. */
export function installDrain(): void {
  const s = state()
  if (s.installed || !process.env.NEXT_MANUAL_SIG_HANDLE || process.env.NEXT_PHASE === 'phase-production-build') return
  s.installed = true
  const onSignal = () => void drain({ exit: () => process.exit(0) })
  process.on('SIGTERM', onSignal)
  process.on('SIGINT', onSignal)
}
