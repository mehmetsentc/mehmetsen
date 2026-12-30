/**
 * Çok adımlı ücretsiz işler: gerçek ffmpeg ve gerçek yazı katmanlarıyla uçtan uca. Servisler, ses, depo ve Firestore taklittir.
 * ffmpeg ya da @napi-rs/canvas yoksa atlanır. PARTS_OUT verilirse çıktılar o klasöre yazılır (gözle bakmak için).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { SKEC_CAST_PRESETS } from './presentation'
import type { AiJobInput, AiJobType } from './model'

type Doc = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const FF = process.env.FFMPEG_PATH ?? ''
const canvas = await import('@napi-rs/canvas').then(() => true, () => false)
const docs = new Map<string, Doc>()
const files = new Map<string, Buffer>()
const calls: Doc[] = []
let answer: (r: Doc) => Doc
let say: (text: string, voice: string | null) => Doc

vi.mock('@/lib/firebase/admin', () => {
  const update = (k: string, p: Doc) => { const d = docs.get(k); if (!d) throw new Error('yok'); for (const [f, v] of Object.entries(p)) { const [a, b] = f.split('.'); if (b) d[a!] = { ...d[a!], [b]: v }; else d[a!] = v } }
  const ref = (k: string) => ({ path: k, get: async () => ({ exists: docs.has(k), data: () => structuredClone(docs.get(k)) }), set: async (v: Doc) => void docs.set(k, structuredClone(v)), update: async (v: Doc) => update(k, structuredClone(v)), delete: async () => void docs.delete(k) })
  const db = { collection: (n: string) => ({ doc: (id: string) => ref(`${n}/${id}`), where: () => ({ get: async () => ({ docs: [] }) }) }), doc: ref, runTransaction: async (fn: (tx: unknown) => unknown) => fn({ get: (r: { get: () => unknown }) => r.get(), update: (r: { path: string }, v: Doc) => update(r.path, v) }) }
  const file = (p: string) => ({ save: async (b: Buffer) => void files.set(p, Buffer.from(b)), download: async () => { const b = files.get(p); if (!b) throw new Error(`dosya yok ${p}`); return [b] }, getSignedUrl: async () => [`https://files.test/${p}`], delete: async () => void files.delete(p) })
  return { getAdminFirestore: () => db, getAdminStorage: () => ({ bucket: () => ({ name: 'b', file, deleteFiles: async ({ prefix }: { prefix: string }) => { for (const k of [...files.keys()]) if (k.startsWith(prefix)) files.delete(k) } }) }) }
})
vi.mock('@/lib/social/audit', () => ({ writeSocialAudit: async () => undefined }))
vi.mock('@/lib/media/projectFolderStore', () => ({ applyFolderChange: async () => undefined }))
vi.mock('@/lib/draw/freeDraw', () => ({ toEnglish: async (t: string) => t }))
vi.mock('@/lib/apiCenter/media', () => ({
  mediaEngineOn: () => true,
  startMedia: async (r: Doc) => { calls.push(r); return answer(r) },
  pollMedia: async (t: Doc) => ({ state: 'done', provider: 'Taklit', bytes: Buffer.from(t.bytes) }),
}))
vi.mock('@/lib/reels/voiceSettings', () => ({
  getReelVoiceSettings: async () => ({ defaultVoice: 'tr-TR-Wavenet-A', rate: 1, categoryVoices: {} }),
  listTurkishVoices: async () => ({ voices: [{ name: 'tr-TR-Wavenet-A', gender: 'FEMALE', tier: 'wavenet' }, { name: 'tr-TR-Wavenet-B', gender: 'MALE', tier: 'wavenet' }] }),
}))
vi.mock('@/lib/reels/voice', () => ({ reelVoiceConfig: () => ({ ready: true }), synthesizeLongReelVoice: async (t: string, _ms: number, v: Doc) => say(t, v.voice) }))
vi.mock('./filmPlan', () => ({ translateLines: async (l: string[]) => l.map((x) => `EN ${x}`) }))

let dir = ''
let photo: Buffer
let mp4: Buffer
let talk: Buffer
const ff = (...a: string[]) => { const r = spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)) }
const tone = (seconds: number) => { const f = path.join(dir, 't.wav'); ff('-f', 'lavfi', '-i', `sine=330:r=24000:d=${seconds}`, '-c:a', 'pcm_s16le', f); return readFileSync(f) }
const log = (b: Buffer, name: string) => { const f = path.join(dir, name); writeFileSync(f, b); return String(spawnSync(FF, ['-hide_banner', '-i', f, '-f', 'null', '-']).stderr) }
const seconds = (l: string) => { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(l)!; return +m[1]! * 3600 + +m[2]! * 60 + +m[3]! }
const out = (id: string, name: string) => files.get(`ai-studio/out/${id}/${name}`)!
const byKind = (r: Doc): Doc => {
  if (r.kind === 'image') return { kind: 'file', bytes: photo, provider: 'Taklit', model: 'm' }
  if (r.kind === 'stt') return { kind: 'segments', provider: 'Taklit', segments: [{ start: 0.5, end: 2, text: 'Merhaba herkese.' }, { start: 3, end: 4.5, text: 'Bugün hava güzel.' }] }
  return { kind: 'task', task: { providerName: 'Taklit', startedAt: Date.now(), kind: r.kind, bytes: r.kind === 'upscaleImage' ? photo : r.kind === 'music' ? tone(12) : mp4 } }
}
async function make(type: AiJobType, input: Partial<AiJobInput>, max = 60): Promise<Doc> {
  const { createApiJob, advanceApiJob } = await import('./apiEngine')
  const j = await createApiJob('u', type, { text: 'Konu', ...input })
  return drive(j.id, advanceApiJob, max)
}
async function drive(id: string, advance: (id: string) => Promise<void>, max = 60): Promise<Doc> {
  const d = () => docs.get(`aiStudioJobs/${id}`)!
  for (let i = 0; i < max && ['bekliyor', 'uretiliyor'].includes(d().status); i++) { d().api.nextAt = 0; await advance(id) }
  return d()
}
/** Çıktı gerçekten oynatılabilir mi, süresi ses ve görüntüde aynı mı, ara dosya kaldı mı? */
function good(j: Doc, w: number, h: number, name: string): number {
  expect(j.error).toBeNull()
  expect(j.status).toBe('hazir')
  const b = out(j.id, 'video.mp4')
  const l = log(b, `${name}.mp4`)
  if (process.env.PARTS_OUT) { mkdirSync(process.env.PARTS_OUT, { recursive: true }); writeFileSync(path.join(process.env.PARTS_OUT, `${name}.mp4`), b) }
  expect(l).toMatch(new RegExp(`Video: h264.*${w}x${h}`))
  expect(l).toContain('Audio: aac')
  expect([...files.keys()].filter((k) => k.startsWith('ai-studio/work/'))).toEqual([])
  return seconds(l)
}

describe.skipIf(!FF || !existsSync(FF) || !canvas)('ücretsiz motor: çok adımlı işler', () => {
  beforeAll(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'parca-test-'))
    photo = await sharp({ create: { width: 640, height: 640, channels: 3, background: '#335577' } }).composite([{ input: Buffer.from('<svg width="640" height="640"><circle cx="320" cy="280" r="170" fill="#e8b070"/><rect x="180" y="460" width="280" height="180" fill="#222"/></svg>') }]).jpeg().toBuffer()
    ff('-f', 'lavfi', '-i', 'testsrc2=s=576x1024:r=24:d=5', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', path.join(dir, 'klip.mp4'))
    ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=6', '-f', 'lavfi', '-i', 'sine=220:d=6', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-c:a', 'aac', path.join(dir, 'konusma.mp4'))
    mp4 = readFileSync(path.join(dir, 'klip.mp4'))
    talk = readFileSync(path.join(dir, 'konusma.mp4'))
  })
  beforeEach(() => { docs.clear(); files.clear(); calls.length = 0; answer = byKind; say = (t) => ({ wav: tone(Math.max(1, t.length / 14)), engine: 'google' }) })

  it('film: uzun sahnede ikinci klip, öncekinin son karesinden başlar', async () => {
    const j = await make('film', { videoSize: 'yatay', scenes: [{ prompt: 'a harbour', narration: 'x'.repeat(98) }, { prompt: 'a street', narration: '' }] })
    expect(good(j, 1280, 720, 'film')).toBeCloseTo(7.4 + 5, 0)
    expect(calls.map((c) => !!c.image)).toEqual([false, true, false])
    expect(calls[1]!.image.url).toContain('/f-0-1.jpg')
    expect(out(j.id, 'altyazi.srt').toString()).toContain('00:00:07')
  }, 60_000)

  it('avatar: uzun ses 10 saniyeyi aşmayan parçalara bölünür; ses avatarın cinsiyetinden seçilir', async () => {
    files.set('ai-studio/out/ajaba62727bd6df7b4/gorsel-2.jpg', photo)
    let used: string | null = null
    say = (t, v) => { used = v; return { wav: tone(13), engine: 'google' } }
    const j = await make('avatar', { text: 'Merhaba', presetId: 'kerem' })
    expect(good(j, 720, 1280, 'avatar')).toBeCloseTo(13.2, 0)
    expect(used).toBe('tr-TR-Wavenet-B')
    expect(calls).toHaveLength(2)
    expect(calls.every((c) => c.kind === 'avatar' && c.seconds <= 9.8 && c.upload.type === 'audio/wav')).toBe(true)
    expect(out(j.id, 'ses.mp3').length).toBeGreaterThan(1000)
  }, 60_000)

  it('spikerli haber: üç düzen, yazılar ve kapanış kartı', async () => {
    const j = await make('sunum', {
      presetId: 'selin',
      sunumPlan: { headline: 'Şehir merkezinde yeni park açıldı', name: 'Selin', role: 'NaHaber', tag: 'Gündem', accent: '#e31b23', beats: [
        { text: 'Şehir merkezindeki yeni park bugün açıldı.', layout: 'spiker', image: null, prompt: '' },
        { text: 'Parkta yürüyüş yolu ve oyun alanı bulunuyor.', layout: 'gorsel', image: null, prompt: 'a park' },
        { text: 'Açılışa yüzlerce kişi katıldı.', layout: 'bolunmus', image: null, prompt: 'crowd' },
      ] },
    })
    const t = good(j, 1080, 1920, 'sunum')
    expect(t).toBeGreaterThan(8 + 2.6)
    expect(calls.map((c) => c.kind)).toEqual(['avatar', 'image', 'image', 'avatar'])
  }, 90_000)

  it('skeç ve uzun video: görseller paylaşılır, kapak ve açıklama yazılır', async () => {
    const skec = await make('skec', { showTitle: true, cast: SKEC_CAST_PRESETS.slice(0, 2), skecPlan: { title: 'Ofiste pazartesi', scene: 'office', lines: [{ speaker: 0, text: 'Bugün günlerden ne?', expression: 'normal' }, { speaker: 1, text: 'Maalesef pazartesi.', expression: 'uzgun' }, { speaker: 0, text: 'Yine mi?', expression: 'saskin' }] } as never })
    good(skec, 1080, 1920, 'skec')
    expect(calls).toHaveLength(2)
    calls.length = 0
    const uzun = await make('uzun', { longPlan: { title: 'Boğaz', description: 'Kısa tarih', thumbnail: 'bosphorus', chapters: [{ title: 'Giriş', segments: [{ narration: 'Boğaz iki kıtayı ayırır.', prompt: 'sea' }] }, { title: 'Son', segments: [{ narration: 'Bugün de önemini korur.', prompt: 'bridge' }] }] } })
    good(uzun, 1280, 720, 'uzun')
    expect(calls).toHaveLength(3)
    expect(out(uzun.id, 'kapak.jpg').length).toBeGreaterThan(1000)
    expect(out(uzun.id, 'aciklama.txt').toString()).toContain('0:00 Giriş')
  }, 90_000)

  it('çeviri: konuşma yazıya dökülür, okunur ve videoya yerleşir', async () => {
    files.set('ai-studio/uploads/u/k.mp4', talk)
    const j = await make('ceviri', { lang: 'en', sourcePath: 'ai-studio/uploads/u/k.mp4' })
    expect(good(j, 640, 360, 'ceviri')).toBeCloseTo(6, 0)
    expect(calls).toMatchObject([{ kind: 'stt', upload: { type: 'audio/mpeg' } }])
    expect(out(j.id, 'altyazi.srt').toString()).toContain('00:00:00,500 --> ')
    expect(out(j.id, 'altyazi.srt').toString()).toContain('EN Bugün hava güzel.')
  }, 60_000)

  it('müzik, seslendirme, görsel ve video büyütme', async () => {
    const m = await make('muzik', { text: 'calm piano', duration: 12 })
    expect(seconds(log(out(m.id, 'sarki.mp3'), 's.mp3'))).toBeCloseTo(12, 0)
    const t = await make('tts', { text: 'Merhaba dünya' })
    expect(out(t.id, 'ses.mp3').length).toBeGreaterThan(1000)
    files.set('ai-studio/uploads/u/g.jpg', await sharp(photo).resize(200, 200).toBuffer())
    const g = await make('kalite', { scale: 2, sourcePath: 'ai-studio/uploads/u/g.jpg' })
    expect(await sharp(out(g.id, 'gorsel.jpg')).metadata()).toMatchObject({ width: 400, height: 400 })
    files.set('ai-studio/uploads/u/k.mp4', talk)
    const v = await make('kalite', { sourcePath: 'ai-studio/uploads/u/k.mp4' })
    good(v, 576, 1024, 'kalite')
  }, 60_000)

  it('hak bitince bekler, hatadan sonra yeniden denenen iş hazır parçaları kullanır', async () => {
    const input = { longPlan: { title: 'B', description: '', thumbnail: 'x', chapters: [{ title: 'G', segments: [{ narration: 'Birinci cümle.', prompt: 'a' }, { narration: 'İkinci cümle.', prompt: 'b' }] }] } }
    let spoken = 0
    say = (t) => { spoken++; return { wav: tone(t.length / 14), engine: 'google' } }
    answer = (r) => (calls.length === 2 ? { kind: 'wait', reason: 'QUOTA_EXHAUSTED', until: Date.now() + 1000 } : calls.length === 3 ? { kind: 'failed', provider: 'Taklit', code: 'INVALID_REQUEST' } : byKind(r))
    const { createApiJob, advanceApiJob } = await import('./apiEngine')
    const { retryJob, deleteJobs } = await import('./store')
    const j = await createApiJob('u', 'uzun', { text: 'Konu', ...input })
    await advanceApiJob(j.id)
    expect(docs.get(`aiStudioJobs/${j.id}`)).toMatchObject({ status: 'bekliyor', api: { images: ['u0'], parts: [{ k: true }, { k: false }] } })
    expect(await drive(j.id, advanceApiJob)).toMatchObject({ status: 'hata' })
    const again = (await retryJob('u', j.id, createApiJob)) as { id: string }
    await deleteJobs('u', [j.id])
    const done = await drive(again.id, advanceApiJob)
    good(done, 1280, 720, 'yeniden')
    expect(spoken).toBe(2)
    expect(calls).toHaveLength(5)
  }, 60_000)

  it('yedek sese geçilirse bütün parçalar o sesle okunur; ses hakkı biterse iş nedenini söyler', async () => {
    const voices: Array<string | null> = []
    say = (_t, v) => { voices.push(v); return voices.length === 2 ? { wav: tone(1), engine: 'google', voice: 'tr-TR-Standard-A' } : { wav: tone(1), engine: 'google' } }
    const plan = { title: 'B', description: '', thumbnail: 'x', chapters: [{ title: 'G', segments: [{ narration: 'Bir.', prompt: 'a' }, { narration: 'İki.', prompt: 'b' }] }] }
    good(await make('uzun', { longPlan: plan }), 1280, 720, 'yedek')
    expect(voices).toEqual(['tr-TR-Wavenet-A', 'tr-TR-Wavenet-A', 'tr-TR-Standard-A', 'tr-TR-Standard-A'])
    say = () => { throw Object.assign(new Error('kota'), { name: 'TtsQuotaError' }) }
    expect((await make('tts', {})).error).toContain('Seslendirme hakkı doldu')
  }, 60_000)
})
