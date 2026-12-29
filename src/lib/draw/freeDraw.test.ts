import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64')
type Worker = { fetch: (r: Request, env: { AI: { run: (m: string, x: unknown) => Promise<unknown> } }) => Promise<Response> }

/** Site ile servisin gerçek kodu birbirine bağlanır; yalnız ağ ve model sahtedir. */
async function setup(run: (m: string, x: unknown) => Promise<unknown>) {
  vi.resetModules()
  const draw = await import('./freeDraw')
  const { publicKey } = await import('./sign')
  const worker = (await import('../../../workers/cizim/worker.js')).default as unknown as Worker
  const seen: Request[] = []
  let tamper = (r: Request) => r
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    if (u.endsWith('/api/cizim/anahtar')) return Response.json({ key: publicKey() })
    const r = tamper(new Request(u, init))
    seen.push(r)
    return worker.fetch(r, { AI: { run } })
  })
  return { ...draw, seen, tamper: (f: typeof tamper) => { tamper = f } }
}

describe('ücretsiz çizim', () => {
  beforeEach(() => { vi.stubEnv('SECRET_ENCRYPTION_KEY', 'a1'.repeat(32)); vi.stubEnv('DRAW_WORKER_URL', '') })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers() })

  it('imzalı istek çizilir, ölçü video oranına uyar', async () => {
    const run = vi.fn(async (_m: string, x: unknown) => {
      const { multipart: m } = x as { multipart: { body: ReadableStream; contentType: string } }
      const f = await new Response(m.body, { headers: { 'content-type': m.contentType } }).formData()
      expect([f.get('width'), f.get('height'), f.get('prompt')]).toEqual(['720', '1280', 'an empty pier'])
      return { image: JPEG }
    })
    const d = await setup(run)
    await expect(d.freeDraw('an empty pier', '9:16')).resolves.toMatchObject({ mime: 'image/jpeg' })
    expect(run).toHaveBeenCalledOnce()
  })
  it('değiştirilmiş ya da eski istek modele ulaşmaz', async () => {
    const run = vi.fn(async () => ({ image: JPEG }))
    const d = await setup(run)
    d.tamper((r) => new Request(r.url, { method: 'POST', headers: r.headers, body: JSON.stringify({ prompt: 'başkası', at: Date.now() }) }))
    await expect(d.freeDraw('x', '1:1')).rejects.toMatchObject({ code: 'FAILED' })
    d.tamper((r) => { vi.useFakeTimers({ now: Date.now() + 200_000 }); return r })
    await expect(d.freeDraw('x', '1:1')).rejects.toMatchObject({ code: 'FAILED' })
    expect(run).not.toHaveBeenCalled()
  })
  it('günlük hak dolunca açıkça söyler', async () => {
    const d = await setup(async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons') })
    await expect(d.freeDraw('x', '16:9')).rejects.toMatchObject({ code: 'QUOTA' })
  })
  it('sunucu anahtarı yoksa kapalıdır', async () => {
    vi.stubEnv('SECRET_ENCRYPTION_KEY', '')
    vi.stubEnv('GMAIL_TOKEN_ENCRYPTION_KEY', '')
    const d = await setup(async () => ({ image: JPEG }))
    expect(d.drawReady()).toBe(false)
    await expect(d.freeDraw('x', '1:1')).rejects.toMatchObject({ code: 'OFF' })
  })
})
