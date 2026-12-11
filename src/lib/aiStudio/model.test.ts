import { describe, expect, it } from 'vitest'
import { EMPTY_GPU, GPU_TIMING, MODEL_LOADING_RE, isAllowedImagePath, parseJobRequest, shouldShutdown, type GpuState } from './model'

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
    expect(parseJobRequest({ type: 'muzik', text: 'x' }).ok).toBe(false)
  })
  it('isAllowedImagePath', () => {
    expect(isAllowedImagePath('characters/ch1/x.jpg')).toBe(true)
    expect(isAllowedImagePath('social-images/x.jpg')).toBe(false)
  })
})

describe('aiStudio yeni işler: video, film, çeviri', () => {
  it('video: tarif zorunlu, oran ve kalite', () => {
    expect(parseJobRequest({ type: 'video', text: 'x' }).ok).toBe(false)
    expect(parseJobRequest({ type: 'video', text: 'sisli bir liman, gün doğumu', videoSize: 'yatay', videoQuality: 'iyi' })).toMatchObject({ ok: true, input: { videoSize: 'yatay', videoQuality: 'iyi', imagePath: null } })
    expect(parseJobRequest({ type: 'video', text: 'sisli liman', imagePath: 'https://x.com/a.png' }).ok).toBe(false)
  })
  it('film: hikâye zorunlu, sahneler doğrulanır ve sınırlanır', () => {
    expect(parseJobRequest({ type: 'film', text: 'kısa' }).ok).toBe(false)
    const scenes = Array.from({ length: 60 }, (_, i) => ({ prompt: `scene ${i}`, narration: `sahne ${i}` }))
    const r = parseJobRequest({ type: 'film', text: 'Bir köy öğretmeninin bir günü', scenes: [...scenes, { prompt: '' }, 'bozuk'] })
    expect(r.ok && r.input.scenes?.length).toBe(40)
    const r2 = parseJobRequest({ type: 'film', text: 'Bir köy öğretmeninin bir günü' })
    expect(r2.ok && r2.input.scenes).toBeUndefined()
  })
  it('çeviri: video ve dil zorunlu; konuşmacının sesi izin beyanı ister', () => {
    expect(parseJobRequest({ type: 'ceviri', lang: 'en' }).ok).toBe(false)
    expect(parseJobRequest({ type: 'ceviri', videoItemId: 'vid_123', lang: 'xx' }).ok).toBe(false)
    expect(parseJobRequest({ type: 'ceviri', videoItemId: 'vid_123', lang: 'en', ownVoice: true }).ok).toBe(false)
    expect(parseJobRequest({ type: 'ceviri', videoItemId: 'vid_123', lang: 'en', ownVoice: true, consent: true })).toMatchObject({ ok: true, input: { lang: 'en', ownVoice: true, voiceId: null } })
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
    // ilk avatar/video işinde model yüklenirken sinyal yok: 35 dk'ya kadar beklenir, sonra kapanır
    expect(shouldShutdown(pod({}), T + GPU_TIMING.heartbeatTimeoutMs + 1, true, T)).toBeNull()
    expect(shouldShutdown(pod({}), T + GPU_TIMING.modelLoadTimeoutMs + 1, true, T)).toBe('Sunucudan sinyal gelmiyor')
    expect(MODEL_LOADING_RE.test('Avatar modeli yükleniyor (ilk işte birkaç dakika)')).toBe(true)
    expect(MODEL_LOADING_RE.test('Video modeli hazırlanıyor')).toBe(true)
    expect(MODEL_LOADING_RE.test('Video üretiliyor')).toBe(false)
  })
  it('azami ömür iş olsa da kapatır', () => {
    expect(shouldShutdown(pod({ lastSeenAt: T + GPU_TIMING.maxLifetimeMs }), T + GPU_TIMING.maxLifetimeMs + 1, false)).toBe('Azami açık kalma süresi doldu')
    // uzun film sürerken 4 saatte kapanmaz; 10 saatte kapanır
    expect(shouldShutdown(pod({ lastSeenAt: T + GPU_TIMING.maxLifetimeMs + 1 }), T + GPU_TIMING.maxLifetimeMs + 1, true)).toBeNull()
    expect(shouldShutdown(pod({ lastSeenAt: T + GPU_TIMING.maxBusyLifetimeMs }), T + GPU_TIMING.maxBusyLifetimeMs + 1, true)).toBe('Azami açık kalma süresi doldu')
  })
})

describe('AVATAR GALERİSİ', () => {
  it('hazır avatar seçilir; portre yüklenmişse portre öncelikli; uydurma avatar reddedilir', async () => {
    const { parseJobRequest, AVATAR_PRESETS, AVATAR_SCENE_PROMPT } = await import('./model')
    const ok = parseJobRequest({ type: 'avatar', text: 'Merhaba', presetId: 'zeynep' })
    expect(ok.ok && ok.input.presetId).toBe('zeynep')
    expect(ok.ok && ok.input.prompt).toBe(AVATAR_SCENE_PROMPT.street)
    const withImg = parseJobRequest({ type: 'avatar', text: 'Merhaba', presetId: 'zeynep', imagePath: 'characters/abc/x.png' })
    expect(withImg.ok && withImg.input.presetId).toBeNull()
    expect(parseJobRequest({ type: 'avatar', text: 'Merhaba', presetId: 'yok' }).ok).toBe(false)
    expect(new Set(AVATAR_PRESETS.map((p) => p.id)).size).toBe(AVATAR_PRESETS.length)
  })
})

describe('HABERE AI GÖRÜNTÜ', () => {
  it('klip listesi en yeni başta, tekrar yok, en çok 3', async () => {
    const { addBroll } = await import('./model')
    const c = (n: number) => ({ path: `ai-studio/out/j${n}/video.mp4`, prompt: 'p', jobId: `j${n}`, at: n })
    let l = addBroll(undefined, c(1))
    l = addBroll(l, c(2))
    l = addBroll(l, c(2))
    l = addBroll(l, c(3))
    l = addBroll(l, c(4))
    expect(l.map((x) => x.jobId)).toEqual(['j4', 'j3', 'j2'])
  })
  it('video işi haber kimliği taşır; geçersiz kimlik yok sayılır', () => {
    const ok = parseJobRequest({ type: 'video', text: 'Rainy street at night', newsId: 'abc123XYZ' })
    expect(ok.ok && ok.input.newsId).toBe('abc123XYZ')
    const bad = parseJobRequest({ type: 'video', text: 'Rainy street at night', newsId: '../x' })
    expect(bad.ok && bad.input.newsId).toBeUndefined()
  })
})
