import { describe, expect, it } from 'vitest'
import { EMPTY_GPU, GPU_TIMING, isAllowedImagePath, parseJobRequest, shouldShutdown, type GpuState } from './model'

const T = 1_800_000_000_000
const pod = (p: Partial<GpuState>): GpuState => ({ ...EMPTY_GPU, podId: 'abc', status: 'hazir', startedAt: T, lastSeenAt: T, lastActivityAt: T, ...p })

describe('aiStudio parseJobRequest', () => {
  it('avatar: metin zorunlu, portre yolu yalnız izinli klasörlerden', () => {
    expect(parseJobRequest({ type: 'avatar', text: '' }).ok).toBe(false)
    expect(parseJobRequest({ type: 'avatar', text: 'Merhaba', imagePath: 'https://evil.com/x.png' }).ok).toBe(false)
    expect(parseJobRequest({ type: 'avatar', text: 'Merhaba', imagePath: 'ai-studio/../secret.png' }).ok).toBe(false)
    const ok = parseJobRequest({ type: 'avatar', text: '  Merhaba   dünya ', imagePath: 'ai-studio/uploads/1-ab.png' })
    expect(ok).toMatchObject({ ok: true, type: 'avatar', input: { text: 'Merhaba dünya', imagePath: 'ai-studio/uploads/1-ab.png' } })
  })
  it('image: adet 1–4 arası, boyut varsayılanı dikey', () => {
    expect(parseJobRequest({ type: 'image', text: 'deniz feneri', count: 9 })).toMatchObject({ ok: true, input: { count: 4, size: 'dikey' } })
    expect(parseJobRequest({ type: 'image', text: 'deniz feneri', count: 0, size: 'kare' })).toMatchObject({ ok: true, input: { count: 1, size: 'kare' } })
  })
  it('bilinmeyen tür reddedilir', () => {
    expect(parseJobRequest({ type: 'video', text: 'x' }).ok).toBe(false)
  })
  it('isAllowedImagePath', () => {
    expect(isAllowedImagePath('characters/ch1/x.jpg')).toBe(true)
    expect(isAllowedImagePath('social-images/x.jpg')).toBe(false)
  })
})

describe('aiStudio shouldShutdown', () => {
  it('pod yoksa karar yok', () => {
    expect(shouldShutdown(EMPTY_GPU, T, false)).toBeNull()
  })
  it('iş varken boşta sayılmaz, iş yokken 10 dk sonra kapanır', () => {
    const later = T + GPU_TIMING.idleMs + 1000
    const alive = pod({ lastSeenAt: later })
    expect(shouldShutdown(alive, later, true)).toBeNull()
    expect(shouldShutdown(alive, later, false)).toBe('Boşta kaldı')
    expect(shouldShutdown(alive, T + 60_000, false)).toBeNull()
  })
  it('sıcak tut süresince kapanmaz', () => {
    const later = T + GPU_TIMING.idleMs + 1000
    expect(shouldShutdown(pod({ lastSeenAt: later, keepWarmUntil: later + 1 }), later, false)).toBeNull()
  })
  it('açılış zaman aşımı ve sinyal kesilmesi', () => {
    expect(shouldShutdown(pod({ status: 'aciliyor', lastSeenAt: null }), T + GPU_TIMING.bootTimeoutMs + 1, true)).toBe('Sunucu zamanında açılmadı')
    expect(shouldShutdown(pod({ status: 'aciliyor', lastSeenAt: null }), T + 60_000, false)).toBeNull()
    expect(shouldShutdown(pod({}), T + GPU_TIMING.heartbeatTimeoutMs + 1, true)).toBe('Sunucudan sinyal gelmiyor')
  })
  it('azami ömür iş olsa da kapatır', () => {
    expect(shouldShutdown(pod({ lastSeenAt: T + GPU_TIMING.maxLifetimeMs }), T + GPU_TIMING.maxLifetimeMs + 1, true)).toBe('Azami açık kalma süresi doldu')
  })
})
