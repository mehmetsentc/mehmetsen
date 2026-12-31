/**
 * HESAP FİLİGRANI (31 Ara 2026) — saf kurallar.
 *
 * Video ve kartlar markasız çizilir; paylaşan hesabın adı paylaşım anında, NaHaber filigranının eski yerine
 * basılır (accountWatermark.ts). Böylece video bir kez üretilir, her hesap kendi adıyla paylaşır.
 *
 * Dosyanın hesap adı beklediği depodaki `accountmark` bilgisinden anlaşılır. Bu bilgi yoksa dosyaya
 * dokunulmaz: eski NaHaber filigranlı videolar, özel imzalı / imzasız videolar ve müşteri (SaaS) dosyaları.
 */
import { isPublicSiteClosed } from '@/lib/siteMode'

export const ACCOUNT_MARK_KEY = 'accountmark'

/** dikey: sağ üstte (dikey videoda yukarıdan aşağı) · gonderi / hikaye: kartın sol üst logo yeri · kart: sağ alt imza yeri */
export const MARK_SPOTS = ['dikey', 'gonderi', 'hikaye', 'kart'] as const
export type MarkSpot = (typeof MARK_SPOTS)[number]

export const isMarkSpot = (v: unknown): v is MarkSpot => MARK_SPOTS.includes(v as MarkSpot)

/** Bu süreden uzun videoya ad basılmaz (yeniden sıkıştırma paylaşım süresine sığmaz). */
export const MARK_VIDEO_MAX_S = 300

/** Markasız çizilen dosyanın depo bilgisi; site açıkken (NaHaber markalı dönem) boş. */
export function accountMarkMeta(spot: MarkSpot, seconds?: number | null): Record<string, string> {
  if (!isPublicSiteClosed() || (seconds ?? 0) > MARK_VIDEO_MAX_S) return {}
  return { [ACCOUNT_MARK_KEY]: spot }
}

/** Filigranda görünecek ad: hesabın adı, yoksa @kullanıcı adı. */
export function accountMarkLabel(a: { displayName?: string | null; username?: string | null } | null | undefined): string | null {
  const name = (a?.displayName ?? '').replace(/\s+/g, ' ').trim()
  // adı okunamamış hesapta displayName platform kimliğidir (yalnız rakam); filigrana yazılmaz
  if (name && !/^\d+$/.test(name)) return name.length > 40 ? `${name.slice(0, 39).trim()}…` : name
  const user = (a?.username ?? '').trim().replace(/^@/, '')
  return user ? `@${user.slice(0, 39)}` : null
}

/** Depo adresi → kova + dosya yolu (iki Google adres biçimi). */
export function parseStorageUrl(url: string): { bucket: string; path: string } | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:') return null
    if (u.hostname === 'storage.googleapis.com') {
      const [, bucket, ...rest] = u.pathname.split('/')
      return bucket && rest.length ? { bucket, path: decodeURIComponent(rest.join('/')) } : null
    }
    if (u.hostname === 'firebasestorage.googleapis.com') {
      const m = u.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/)
      return m ? { bucket: m[1]!, path: decodeURIComponent(m[2]!) } : null
    }
  } catch {
    // adres değil
  }
  return null
}

/** ffmpeg: yalnız adı bindirir; ses kopyalanır, süre ve kare hızı aynı kalır. */
export function markVideoArgs(a: { input: string; png: string; out: string; x: number; y: number }): string[] {
  return [
    '-hide_banner', '-nostats', '-loglevel', 'error', '-y', '-i', a.input, '-i', a.png,
    '-filter_complex', `[0:v:0][1:v]overlay=${a.x}:${a.y}:eof_action=repeat,format=yuv420p[v]`,
    '-map', '[v]', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', '8000k', '-bufsize', '16000k',
    '-c:a', 'copy', '-sn', '-dn', '-movflags', '+faststart', a.out,
  ]
}
