/**
 * HABER VİDEOSU KIRPMA (10 Ara 2026): «Haberi Düzenle» penceresinde editör haberin videosu için
 * başlangıç / bitiş seçer; haber belgesinde `videoTrim` olarak saklanır. Video üretimi (Reels)
 * kaynağı indirdikten sonra yalnız bu aralığı kullanır. Haber sayfasındaki asıl video değişmez.
 */
export interface VideoTrim {
  startMs: number
  /** null = videonun sonuna kadar */
  endMs: number | null
}

/** En kısa parça (ms) */
export const TRIM_MIN_MS = 2000
/** Saklanabilecek en büyük zaman (3 saat) — saçma değerlere karşı */
const TRIM_CAP_MS = 3 * 60 * 60 * 1000

const ms = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) && n >= 0 && n <= TRIM_CAP_MS ? Math.round(n) : null
}

/** Geçerli kırpma ya da null (kırpma yok). Başlangıç 0 ve bitiş yoksa kırpma yoktur. */
export function sanitizeVideoTrim(raw: unknown): VideoTrim | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as { startMs?: unknown; endMs?: unknown }
  const startMs = ms(r.startMs) ?? 0
  const endMs = r.endMs == null || r.endMs === '' ? null : ms(r.endMs)
  if (r.endMs != null && r.endMs !== '' && endMs == null) return null
  if (endMs != null && endMs - startMs < TRIM_MIN_MS) return null
  if (startMs === 0 && endMs == null) return null
  return { startMs, endMs }
}

/** «1:05.5» / «65» / «65,5» → ms (geçersizse null). */
export function parseClock(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (!t) return null
  const m = t.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/)
  if (!m) return null
  const v = (Number(m[1] ?? 0) * 60 + Number(m[2])) * 1000
  return Number.isFinite(v) ? Math.round(v) : null
}

/** ms → «1:05.5» */
export function formatClock(v: number): string {
  const s = Math.max(0, v) / 1000
  const min = Math.floor(s / 60)
  const sec = s - min * 60
  return `${min}:${sec.toFixed(1).padStart(4, '0')}`
}

/** Kırpma imzası (yeniden üretim kararı için): «» = kırpma yok */
export function trimKey(t: VideoTrim | null | undefined): string {
  return t ? `${t.startMs}-${t.endMs ?? ''}` : ''
}

/** ffmpeg argv: aralığı yeniden kodlayarak keser (kare doğruluğu; kaynak süresi aşılırsa sonuna kadar). */
export function videoTrimArgs(input: string, output: string, t: VideoTrim): string[] {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-ss', (t.startMs / 1000).toFixed(3), '-i', input]
  if (t.endMs != null) args.push('-t', ((t.endMs - t.startMs) / 1000).toFixed(3))
  args.push('-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output)
  return args
}
