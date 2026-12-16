/**
 * K80: sürüm geçişinde eski sunucu kapatma sinyali alır ve kısa bir süre sonra durdurulur.
 * Video paylaşımı dakikalar sürdüğü için yayın çağrısı bu sürenin sonuna denk gelebilir:
 * platform gönderiyi alır, NaHaber yanıtı yazamaz. Sinyal geldikten sonra yeni yayın
 * çağrısı başlatılmaz; iş «gönderilmedi» diye kesin biçimde kapanır.
 *
 * Süreci kapatmak bu modülün işi değildir (Next.js ve reel-worker kendi kapanışını yapar).
 */
const KEY = Symbol.for('nahaber.publishDrain')
type State = { draining: boolean; watching: boolean }
const state = ((globalThis as Record<symbol, unknown>)[KEY] ??= { draining: false, watching: false }) as State

/** Paylaşım işinin başında çağrılır; dinleyici süreç başına bir kez kurulur. */
export function watchShutdown(): void {
  if (state.watching) return
  state.watching = true
  const mark = () => {
    state.draining = true
  }
  process.on('SIGTERM', mark)
  process.on('SIGINT', mark)
}

export const isDraining = (): boolean => state.draining

// NETWORK_RE'ye uyan sözcük içermez: bu sonuç «belirsiz» değil, kesin «gönderilmedi»dir.
export const DRAINING_TEXT = 'Sistem güncelleniyor; gönderi yayınlanmadı. Birkaç dakika sonra yeniden paylaşın'
