import { describe, expect, it, vi } from 'vitest'

const start = vi.hoisted(() => vi.fn())
vi.mock('@/lib/cmsAuthServer', () => ({ verifyCmsToken: async () => ({ uid: 'u1', role: 'super_admin' }) }))
vi.mock('@/lib/social/accounts/connect/actorRoute', async (orig) => ({ ...(await orig<object>()), requireActor: async () => ({ actor: { uid: 'u1', role: 'super_admin' } }) }))
vi.mock('@/lib/reels/reelJobs', async (orig) => ({ ...(await orig<object>()), startReelJob: start }))
import { POST } from './route'

const send = (body: unknown) => POST(new Request('http://localhost/api', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost', Host: 'localhost' }, body: JSON.stringify(body) }))

describe('video biçimi ve şablonu sunucuda denetlenir (M20, M42, T11)', () => {
  it.each([
    [{ format: 'feed_post' }, 'format_mismatch'],
    [{ format: 'story' }, 'format_mismatch'],
    [{ format: 'video_story', style: 'sablon-degil' }, 'template_mismatch'],
    [{ format: 'reel', style: 'minimal' }, 'template_mismatch'],
  ])('%o reddedilir, üretim başlamaz', async (extra, code) => {
    const res = await send({ newsId: 'haber12345', ...extra })
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe(code)
    expect(start).not.toHaveBeenCalled()
  })
})
