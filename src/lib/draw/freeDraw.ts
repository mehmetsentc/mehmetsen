/**
 * ÜCRETSİZ ÇİZİM: NaHaber'in Cloudflare hesabındaki küçük servis (workers/cizim). Hesap ücretsiz plandadır:
 * günlük hak dolunca istek reddedilir, ücret çıkmaz. Ücretli bir modele hiçbir koşulda geçilmez.
 */
import 'server-only'
import { canSign, signBody } from './sign'

const DEFAULT_URL = 'https://nahaber-cizim.mehmetsentc.workers.dev'
const url = () => process.env.DRAW_WORKER_URL?.trim() || DEFAULT_URL
export const DRAW_SIZE: Record<string, [number, number]> = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [1024, 1024], '4:5': [896, 1120], '4:3': [1152, 864] }

export class DrawError extends Error {
  constructor(readonly code: 'OFF' | 'QUOTA' | 'FAILED', message: string) {
    super(message)
  }
}
export const drawReady = () => url() !== 'off' && canSign()

async function call(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!drawReady()) throw new DrawError('OFF', 'Ücretsiz çizim bu sunucuda açık değil.')
  const body = JSON.stringify({ ...payload, at: Date.now() })
  const res = await fetch(url(), { method: 'POST', headers: { 'content-type': 'application/json', 'x-imza': signBody(body) }, body, signal: AbortSignal.timeout(60_000) }).catch(() => null)
  const j = (await res?.json().catch(() => null)) as Record<string, unknown> | null
  if (res?.status === 429) throw new DrawError('QUOTA', 'Bugünkü ücretsiz çizim hakkı doldu; gece 03.00’te yenilenir.')
  if (!res?.ok || !j) throw new DrawError('FAILED', 'Görsel çizilemedi; yeniden deneyin.')
  return j
}

export async function freeDraw(prompt: string, aspect: string): Promise<{ bytes: Buffer; mime: string }> {
  const [width, height] = DRAW_SIZE[aspect] ?? DRAW_SIZE['16:9']!
  const j = await call({ prompt: prompt.slice(0, 2000), width, height })
  const bytes = typeof j.image === 'string' ? Buffer.from(j.image, 'base64') : Buffer.alloc(0)
  const mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : bytes.subarray(1, 4).toString('latin1') === 'PNG' ? 'image/png' : null
  if (!mime) throw new DrawError('FAILED', 'Görsel çizilemedi; yeniden deneyin.')
  return { bytes, mime }
}
/** Türkçe tarifi çizim modelinin anladığı İngilizceye çevirir; olmazsa metin aynen kullanılır. */
export async function toEnglish(text: string): Promise<string> {
  try {
    const j = await call({ translate: text.slice(0, 800) })
    return (typeof j.text === 'string' && j.text.trim()) || text
  } catch (e) {
    if (e instanceof DrawError && e.code !== 'FAILED') throw e
    return text
  }
}
