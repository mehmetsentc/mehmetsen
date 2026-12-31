import 'server-only'

/**
 * STORY-1 — background work of «Konu → Video» (runs inside reel jobs, maxDuration 800):
 *   describeAsset   — what an upload shows (vision), stored on the asset
 *   generateImages  — missing AI illustrations, one by one, budget-capped
 *   renderStory     — narration (Google TTS, existing quota guard) + composition
 *                     → story/{id}/{renderKey}.mp4 (+ .jpg); an unchanged project is
 *                     never rendered twice
 */
import type { VideoCharacter } from '@/lib/characters/characterModel'
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { getAdminStorage } from '@/lib/firebase/admin'
import { libraryVideoForReel } from '@/lib/reels/libraryVideo'
import { libraryMusicFor } from '@/lib/reels/musicLibrary'
import { MAX_SOURCE_BYTES } from '@/lib/reels/sourceVideo'
import { resolveFfmpegPath } from '@/lib/reels/reelTheme'
import { synthesizeReelVoiceEx } from '@/lib/reels/voice'
import { getReelVoiceSettings } from '@/lib/reels/voiceSettings'
import { wavSeconds } from '@/lib/reels/audio'
import { describeImage, describeVideo, generateIllustration, StoryBudgetError } from './storyAi'
import { composeStory, runFfmpeg, type ComposeScene } from './storyCompose'
import { joinPartsArgs } from './storyFfmpeg'
import { applyBlurBoxes, composeCardStill, composeOutroStill, composeStill } from './storyOverlay'
import { resolvePack } from './storyMotion'
import { silentWav } from './storyAudio'
import { cardWord, chunkRanges, frameOf, LEAD, validAnim, imageKeyFor, sceneImageKey, missingImages, OUTRO_S, renderKeyFor, renderProblem, scenesToReread, type StoryAsset, type StoryMusic, type StoryProject, type StoryScene } from './storyProject'
import { getStory, setAssetDescription, setRender, setSceneImage, storyBucket, uploadBucket } from './storyStore'
import { accountMarkMeta } from '@/lib/social/accountMarkRules'

const publicUrl = (name: string) => `https://storage.googleapis.com/${storyBucket()}/${name}`

async function downloadUrl(url: string, out: string): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) })
  if (!res.ok || !res.body) throw new Error(`Video indirilemedi (HTTP ${res.status})`)
  const len = Number(res.headers.get('content-length') ?? 0)
  if (len > MAX_SOURCE_BYTES) throw new Error('Video 200 MB sınırını aşıyor')
  const buf = Buffer.from(await res.arrayBuffer())
  if (!buf.byteLength || buf.byteLength > MAX_SOURCE_BYTES) throw new Error('Video boş veya 200 MB sınırını aşıyor')
  await fs.writeFile(out, buf)
}

async function uploadBytes(p: string): Promise<Buffer> {
  const [buf] = await getAdminStorage().bucket(uploadBucket()).file(p).download()
  return buf
}

/** HABERDEN-VIDEO: the news item's own photo (https), size-capped. */
async function newsImageBytes(url: string): Promise<Buffer> {
  if (!/^https:\/\//i.test(url)) throw new Error('Haber görseli adresi geçersiz')
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`Haber görseli indirilemedi (HTTP ${res.status})`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (!buf.byteLength || buf.byteLength > 50 * 1024 * 1024) throw new Error('Haber görseli okunamadı')
  return buf
}

export const assetImageBytes = (a: StoryAsset) => (a.source === 'news' ? newsImageBytes(a.ref) : uploadBytes(a.ref))

/** HABERDEN-VIDEO: the news item's own video file → local MP4 (HLS converted; YouTube never). */
async function newsVideoFile(asset: StoryAsset): Promise<string> {
  const { prepareSourceVideo } = await import('@/lib/reels/sourceVideo')
  const url = asset.ref
  const r = await prepareSourceVideo({
    url,
    origin: /firebasestorage|storage\.googleapis\.com|nahaber\.com|r2\.dev/i.test(url) ? 'nahaber' : 'external',
    hls: /\.m3u8(\?|$)/i.test(url),
    tag: `story_${asset.id}`,
    storeKey: `story_${asset.id}`,
  })
  if (!r.ok) throw new Error('Haberin videosu indirilemedi')
  return r.path
}

function frameAt(ffmpeg: string, input: string, sec: number): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-ss', sec.toFixed(2), '-i', input, '-frames:v', '1', '-vf', 'scale=640:-2', '-f', 'image2', '-c:v', 'mjpeg', 'pipe:1'], { shell: false, stdio: ['ignore', 'pipe', 'ignore'] })
    const chunks: Buffer[] = []
    const timer = setTimeout(() => child.kill('SIGKILL'), 45_000)
    child.stdout.on('data', (d: Buffer) => chunks.push(d))
    child.on('close', () => {
      clearTimeout(timer)
      const b = Buffer.concat(chunks)
      resolve(b.byteLength ? b : null)
    })
    child.on('error', () => resolve(null))
  })
}

export async function describeAsset(projectId: string, asset: StoryAsset): Promise<string> {
  try {
    let text: string
    if (asset.kind === 'image') {
      text = await describeImage(await assetImageBytes(asset))
    } else {
      const src = asset.source === 'news' ? { url: await newsVideoFile(asset) } : await libraryVideoForReel(asset.ref)
      if ('error' in src) throw new Error(src.error)
      const ffmpeg = await resolveFfmpegPath()
      const d = asset.durationMs ? asset.durationMs / 1000 : 8
      const frames = (await Promise.all([0.1, 0.35, 0.6, 0.85].map((f) => frameAt(ffmpeg, src.url, Math.max(0, d * f))))).filter((b): b is Buffer => !!b)
      if (!frames.length) throw new Error('Videodan kare alınamadı')
      text = await describeVideo(frames)
    }
    await setAssetDescription(projectId, asset.id, { description: text })
    return text
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Görüntü okunamadı'
    await setAssetDescription(projectId, asset.id, { error: message }).catch(() => undefined)
    throw err
  }
}

/** KARAKTER STÜDYOSU: konuşan karakterin kendi sesi (yoksa anlatıcı sesi). */
async function speakerVoices(p: StoryProject): Promise<Map<string, { voice: string | null; rate: number | null }>> {
  const m = new Map<string, { voice: string | null; rate: number | null }>()
  if (!p.characterIds?.length) return m
  const { getCharacters } = await import('@/lib/characters/characterStore')
  const vs = await getReelVoiceSettings().catch(() => null)
  for (const c of await getCharacters(p.characterIds)) {
    if (c.voice.name) m.set(c.id, { voice: c.voice.name, rate: c.voice.rate ?? vs?.rate ?? null })
  }
  return m
}

/** Arka plan (ücretsiz çizim) + sahnedeki karakterlerin onaylı görselleri → tek kare. */
async function characterSceneImage(p: StoryProject, s: StoryScene, chars: VideoCharacter[]): Promise<{ bytes: Buffer; mime: string; model: string }> {
  if (s.visual.kind !== 'ai') throw new Error('Sahne çizim değil')
  const [{ charactersInScene }, { composeCharacterScene }, { loadRef }] = await Promise.all([
    import('@/lib/characters/characterModel'),
    import('@/lib/characters/characterCompose'),
    import('@/lib/characters/characterStore'),
  ])
  const inScene = charactersInScene(chars, s.visual.prompt, s.speaker)
  // Arka plan: karakter adları ve «Characters: …» eki tariften çıkarılır (FLUX adı yazıya döküyor,
  // kişiyi de çiziyordu); «insansız» talimatı başa alınır. Karakterler üstüne ayrıca yerleştirilir.
  const env = (await import('@/lib/characters/characterModel')).backgroundPrompt(s.visual.prompt, chars.map((c) => c.name))
  const bg = await generateIllustration(`Empty background scenery only, absolutely no people, no humans, no faces, no animals, no characters, no text, no letters. Setting: ${env}`, p.style, p.format)
  const actors = []
  for (const c of inScene) {
    const r = c.cutout ? await loadRef(c.cutout.path).catch(() => null) : null
    if (r) actors.push({ id: c.id, cutout: r.bytes, role: c.role })
  }
  const bytes = await composeCharacterScene(bg.bytes, actors, s.speaker ?? null, { w: frameOf(p).stillW, h: frameOf(p).stillH })
  return { bytes, mime: 'image/jpeg', model: `${bg.model}+karakter` }
}

/**
 * KARAKTERLİ ÇİZİM (ücretli, isteğe bağlı): karakterler sahnenin İÇİNDE çizilir — onaylı karakter
 * görselleri referans verilir (Gemini). Sahnede karakter yoksa normal (ücretsiz) çizim.
 */
async function characterInSceneImage(p: StoryProject, s: StoryScene, chars: VideoCharacter[]): Promise<{ bytes: Buffer; mime: string; model: string }> {
  if (s.visual.kind !== 'ai') throw new Error('Sahne çizim değil')
  const [{ charactersInScene, backgroundPrompt }, { refsForCharacters }] = await Promise.all([import('@/lib/characters/characterModel'), import('@/lib/characters/characterStore')])
  const inScene = charactersInScene(chars, s.visual.prompt, s.speaker)
  if (!inScene.length) return generateIllustration(s.visual.prompt, p.style, p.format)
  const refs = await refsForCharacters(inScene.slice(0, 3))
  const env = backgroundPrompt(s.visual.prompt, chars.map((c) => c.name))
  const cast = inScene.slice(0, 3).map((c) => c.description).join(' | ')
  const speaker = inScene.find((c) => c.id === s.speaker)
  const text = `${env}. Inside this scene, naturally placed and interacting, draw exactly these ${inScene.length > 1 ? `${Math.min(3, inScene.length)} characters` : 'character'} (one each, no duplicates): ${cast}.${speaker ? ` The character described as «${speaker.description.slice(0, 80)}» is talking, mouth slightly open, facing the viewer.` : ''} No text, no name tags.`
  return generateIllustration(text, p.style, p.format, refs, { provider: 'gemini' })
}

export async function generateImages(projectId: string, onlySceneId?: string): Promise<{ made: number; failed: number; budgetStop: boolean; errors: string[] }> {
  const p = await getStory(projectId)
  if (!p) throw new Error('Proje bulunamadı')
  const todo = missingImages(p).filter((s) => !onlySceneId || s.id === onlySceneId)
  const out = { made: 0, failed: 0, budgetStop: false, errors: [] as string[] }
  const bucket = getAdminStorage().bucket(storyBucket())
  // KARAKTER STÜDYOSU: oynayan onaylı karakterler (arka plan çizilir, karakterler üstüne yerleştirilir)
  const karakterli = p.imageMode === 'karakterli'
  const chars = p.characterIds?.length ? (await import('@/lib/characters/characterStore').then((m) => m.getCharacters(p.characterIds!))).filter((c) => c.status === 'onayli' && (karakterli ? c.image : c.cutout)) : []
  // GÖREV 45: scenes of one section share a prompt → one image (also reuses a finished one in the project)
  const made = new Map<string, { imagePath: string; imageUrl: string }>()
  for (const sc of p.scenes) {
    if (sc.visual.kind === 'ai' && sc.visual.imagePath && sc.visual.imageUrl && sc.visual.imageKey === sceneImageKey(p, sc)) {
      made.set(sc.visual.imageKey, { imagePath: sc.visual.imagePath, imageUrl: sc.visual.imageUrl })
    }
  }
  for (const s of todo) {
    if (s.visual.kind !== 'ai') continue
    const key = sceneImageKey(p, s)
    const again = made.get(key)
    if (again) {
      await setSceneImage(projectId, s.id, key, again)
      continue
    }
    try {
      const img = chars.length ? await (karakterli ? characterInSceneImage(p, s, chars) : characterSceneImage(p, s, chars)) : await generateIllustration(s.visual.prompt, p.style, p.format)
      const ext = img.mime.includes('jpeg') || img.mime.includes('jpg') ? 'jpg' : img.mime.includes('webp') ? 'webp' : 'png'
      const name = `story/${projectId}/ai/${s.id}-${key}.${ext}`
      await bucket.file(name).save(img.bytes, { resumable: false, metadata: { contentType: img.mime, cacheControl: 'public, max-age=31536000' } })
      await bucket.file(name).makePublic()
      await setSceneImage(projectId, s.id, key, { imagePath: name, imageUrl: publicUrl(name) })
      made.set(key, { imagePath: name, imageUrl: publicUrl(name) })
      out.made++
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Çizim üretilemedi'
      out.failed++
      out.errors.push(message)
      await setSceneImage(projectId, s.id, key, { error: message }).catch(() => undefined)
      if (err instanceof StoryBudgetError) {
        out.budgetStop = true
        break
      }
    }
  }
  return out
}

export type StoryRenderOutput = { outputUrl: string; coverUrl: string | null; seconds: number; reused: boolean; voiceEngine: string }

/** Long videos (and anything over ~100 s) are rendered in parallel parts. */
export const usesParts = (p: Pick<StoryProject, 'targetMin'>) => (p.targetMin ?? 1) > 1

async function voiceChoice(p: Pick<StoryProject, 'voice'>) {
  // GÖREV 45: the project's own narrator first, else the studio default (Reels → Sesler)
  const vs = await getReelVoiceSettings().catch(() => null)
  return { voice: p.voice?.name ?? vs?.defaultVoice ?? null, rate: p.voice?.rate ?? vs?.rate ?? null, fallbackVoice: NARRATOR_FALLBACK }
}
/** Genel ses API Merkezi sesiyse ve okuyamazsa videoyu okuyan Google sesi. */
const NARRATOR_FALLBACK = 'tr-TR-Wavenet-D'

/** GÖREV 46: every video ends with the «nahaber.com» closing card (silent; the outro sting plays over it). */
/**
 * MÜZİK DEPOSU: projede depo parçası seçiliyse bir kez indirilir (önbellekli) ve stok yatağın yerine çalar.
 * Parça silinmiş ya da indirilememişse sessizce stok yatağa dönülür; üretim durmaz.
 */
async function storyAudioOf(p: StoryProject): Promise<{ sfx: boolean; music: StoryMusic; musicFile?: string | null; musicGain?: number }> {
  const music = p.music ?? 'none'
  const base = { sfx: p.sfx === true, music }
  if (music === 'none' || !p.musicTrackId) return base
  const lib = await libraryMusicFor('gundem', p.id, p.musicTrackId).catch(() => null)
  if (!lib) {
    console.warn('[story] depo müziği alınamadı, stok yatak çalıyor:', p.musicTrackId)
    return base
  }
  // libraryMusicFor 0,9×volume döndürür (reels ölçeği); burada parçanın kendi çarpanı kullanılır
  return { ...base, musicFile: lib.file, musicGain: lib.track.volume }
}

async function outroScene(p: StoryProject, dir: string): Promise<ComposeScene> {
  const still = path.join(dir, 'outro.jpg')
  await composeOutroStill({ style: p.style, outFile: still, frame: frameOf(p) })
  const wav = path.join(dir, 'outro.wav')
  await fs.writeFile(wav, silentWav(OUTRO_S))
  return { text: '', highlights: [], meta: { label: null, aiNote: false, source: null, outro: true }, voiceWav: wav, voiceSec: OUTRO_S, visual: { kind: 'still', file: still } }
}

// Grafik sahnesinde hareketli başlık / etiket yok: grafiğin kendi başlığıyla üst üste biniyordu.
const sceneMeta = (s: StoryScene, v: { aiNote: boolean; source: string | null } | null) => ({
  label: s.graphic ? null : s.label,
  aiNote: v?.aiNote ?? false,
  source: v?.source ?? null,
  headline: s.graphic ? null : (s.headline ?? null),
  sub: s.graphic ? null : (s.sub ?? null),
})

/** One scene's picture as a local still / video file (downloads cached per job in `videos`). */
async function sceneVisual(p: StoryProject, s: StoryScene, i: number, dir: string, videos: Map<string, string>, onStep?: (s: string) => void): Promise<{ visual: NonNullable<ComposeScene['visual']>; aiNote: boolean; source: string | null }> {
  const frame = frameOf(p)
  const bucket = getAdminStorage().bucket(storyBucket())
  // BİLGİ GRAFİĞİ: görüntü yerine hareketli grafik
  if (s.graphic) {
    const { renderGraphicFrames } = await import('./storyGraphicRender')
    const pattern = await renderGraphicFrames({ graphic: s.graphic, style: p.style, frame, seed: i + 1, dir, index: i })
    return { visual: { kind: 'graphic', pattern }, aiNote: false, source: null }
  }
  // HAREKETLENDİR: dudak senkronlu klip (sesle aynı anda başlar)
  const anim = validAnim(p, s)
  if (anim?.path) {
    const f = path.join(dir, `anim${i}.mp4`)
    const ok = await bucket.file(anim.path).download({ destination: f }).then(() => true, (e: unknown) => {
      console.warn('[story] hareketli klip indirilemedi; görsel kullanılacak', e instanceof Error ? e.message.slice(0, 120) : '')
      return false
    })
    if (ok) return { visual: { kind: 'video', file: f, offsetSec: 0, keepAudio: false, startPad: LEAD }, aiNote: s.visual.kind === 'ai', source: null }
  }
  const blur = (buf: Buffer) => (s.blur?.length ? applyBlurBoxes(buf, s.blur, s.blurMode ?? 'piksel') : Promise.resolve(buf))
  if (s.visual.kind === 'asset') {
    const assetId = s.visual.assetId
    const asset = p.assets.find((a) => a.id === assetId)!
    const source = p.rights.kind !== 'owned' ? p.rights.sourceName : null
    if (asset.kind === 'image') {
      const f = path.join(dir, `still${i}.jpg`)
      await composeStill(await blur(await assetImageBytes(asset)), f, frame)
      return { visual: { kind: 'still', file: f }, aiNote: false, source }
    }
    let f = videos.get(asset.ref)
    if (!f && asset.source === 'news') {
      onStep?.('haberin videosu indiriliyor')
      f = await newsVideoFile(asset)
      videos.set(asset.ref, f)
    }
    if (!f) {
      const src = await libraryVideoForReel(asset.ref)
      if ('error' in src) throw new Error(src.error)
      f = path.join(dir, `video_${asset.id}`)
      onStep?.(`video indiriliyor (${asset.name.slice(0, 30)})`)
      await downloadUrl(src.url, f)
      videos.set(asset.ref, f)
    }
    return { visual: { kind: 'video', file: f, offsetSec: s.visual.offsetMs / 1000, keepAudio: s.keepAudio }, aiNote: false, source }
  }
  const f = path.join(dir, `still${i}.jpg`)
  // GÖREV 45: an AI section whose illustration is missing (budget / error) becomes a text card
  const aiMissing = s.visual.kind === 'ai' && (!s.visual.imagePath || s.visual.imageKey !== sceneImageKey(p, s))
  if (s.visual.kind === 'card' || aiMissing) {
    const word = cardWord(s)
    await composeCardStill({ word, title: p.title, style: p.style, index: i, outFile: f, frame, question: /\?\s*$/.test(s.text) })
    return { visual: { kind: 'still', file: f }, aiNote: false, source: null }
  }
  const [buf] = await bucket.file((s.visual as { imagePath: string }).imagePath).download()
  await composeStill(await blur(buf), f, frame)
  return { visual: { kind: 'still', file: f }, aiNote: true, source: null }
}

async function uploadPublic(local: string, name: string, contentType: string, metadata: Record<string, string> = {}): Promise<string> {
  const bucket = getAdminStorage().bucket(storyBucket())
  await bucket.upload(local, { destination: name, resumable: (await fs.stat(local)).size > 8 * 1024 * 1024, metadata: { contentType, cacheControl: 'public, max-age=86400', metadata } })
  await bucket.file(name).makePublic()
  return publicUrl(name)
}

export async function renderStory(projectId: string, onStep?: (s: string) => void): Promise<StoryRenderOutput & { key: string }> {
  const p = await getStory(projectId)
  if (!p) throw new Error('Proje bulunamadı')
  const problem = renderProblem(p)
  if (problem) throw new Error(problem)
  const key = renderKeyFor(p)
  const bucket = getAdminStorage().bucket(storyBucket())
  const mp4 = `story/${p.id}/${key}.mp4`
  const jpg = `story/${p.id}/${key}.jpg`
  const [exists] = await bucket.file(mp4).exists().catch(() => [false] as [boolean])
  if (exists && p.render.key === key && p.render.seconds) {
    return { key, outputUrl: publicUrl(mp4), coverUrl: p.render.coverUrl, seconds: p.render.seconds, reused: true, voiceEngine: 'önceki' }
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'story-'))
  try {
    const ffmpeg = await resolveFfmpegPath()
    const scenes: ComposeScene[] = []
    const videoFiles = new Map<string, string>()
    const engines: string[] = []
    const narrator: Array<string | null> = []
    const vc = await voiceChoice(p)
    const speakers = await speakerVoices(p)
    for (let i = 0; i < p.scenes.length; i++) {
      const s = p.scenes[i]
      onStep?.(`ses ${i + 1}/${p.scenes.length}`)
      const own = s.speaker ? speakers.get(s.speaker) : undefined
      const voice = await synthesizeReelVoiceEx(s.text, AbortSignal.timeout(60_000), own || vc)
      engines[i] = voice.engine
      narrator[i] = own ? null : voice.voice ?? ''
      const wav = path.join(dir, `voice${i}.wav`)
      await fs.writeFile(wav, voice.wav)
      const v = await sceneVisual(p, s, i, dir, videoFiles, onStep)
      scenes.push({ text: s.text, highlights: s.highlights, meta: sceneMeta(s, v), voiceWav: wav, voiceSec: wavSeconds(voice.wav), visual: v.visual, move: s.move ?? null })
    }
    const reread = scenesToReread(narrator)
    for (const i of reread?.scenes ?? []) {
      const voice = await synthesizeReelVoiceEx(p.scenes[i].text, AbortSignal.timeout(60_000), { ...vc, voice: reread!.voice })
      engines[i] = voice.engine
      await fs.writeFile(path.join(dir, `voice${i}.wav`), voice.wav)
      scenes[i].voiceSec = wavSeconds(voice.wav)
    }
    scenes.push(await outroScene(p, dir))
    const r = await composeStory({ ffmpeg, dir, scenes, style: p.style, seriesLabel: p.seriesLabel, frame: frameOf(p), budgetMs: 600_000, onStep, pack: resolvePack(p), audio: await storyAudioOf(p) })
    onStep?.('yükleniyor')
    const outputUrl = await uploadPublic(r.file, mp4, 'video/mp4', accountMarkMeta('dikey', r.seconds))
    const coverUrl = r.cover ? await uploadPublic(r.cover, jpg, 'image/jpeg').catch(() => null) : null
    return { key, outputUrl, coverUrl, seconds: Math.round(r.seconds * 10) / 10, reused: false, voiceEngine: [...new Set(engines)].join('+') }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

// ── long videos: prepare → parts (parallel jobs) → finish ─────────────────────

type WorkPlan = { key: string; voiceSec: number[]; ranges: Array<[number, number]>; engines: string }
const workDir = (id: string, key: string) => `story/${id}/work/${key}`
const partName = (id: string, key: string, k: number) => `${workDir(id, key)}/part${k}.mp4`

async function readPlan(id: string, key: string): Promise<WorkPlan | null> {
  const f = getAdminStorage().bucket(storyBucket()).file(`${workDir(id, key)}/plan.json`)
  const [ok] = await f.exists().catch(() => [false] as [boolean])
  if (!ok) return null
  const [buf] = await f.download()
  const plan = JSON.parse(buf.toString('utf8')) as WorkPlan
  return plan.key === key ? plan : null
}

export type LongRenderState =
  | { phase: 'ready' }
  | { phase: 'prepare' }
  | { phase: 'parts'; missing: number[]; total: number }
  | { phase: 'finish'; total: number }

/** Where a long render stands (Storage is the truth: plan.json and the part files). */
export async function longRenderState(p: StoryProject): Promise<LongRenderState> {
  const key = renderKeyFor(p)
  if (p.render.status === 'ready' && p.render.key === key && p.render.outputUrl) return { phase: 'ready' }
  const plan = await readPlan(p.id, key)
  if (!plan) return { phase: 'prepare' }
  const bucket = getAdminStorage().bucket(storyBucket())
  const [files] = await bucket.getFiles({ prefix: `${workDir(p.id, key)}/part` })
  const have = new Set(files.map((f) => f.name))
  const missing = plan.ranges.map((_, k) => k).filter((k) => !have.has(partName(p.id, key, k)))
  return missing.length ? { phase: 'parts', missing, total: plan.ranges.length } : { phase: 'finish', total: plan.ranges.length }
}

/** Narration for every scene (cached in Storage) and the part plan. */
export async function prepareLongRender(projectId: string): Promise<WorkPlan> {
  const p = await getStory(projectId)
  if (!p) throw new Error('Proje bulunamadı')
  const problem = renderProblem(p)
  if (problem) throw new Error(problem)
  const key = renderKeyFor(p)
  const existing = await readPlan(p.id, key)
  if (existing) return existing
  const bucket = getAdminStorage().bucket(storyBucket())
  const vc = await voiceChoice(p)
  const speakers = await speakerVoices(p)
  const voiceSec: number[] = new Array(p.scenes.length).fill(0)
  const engines: string[] = []
  const narrator: Array<string | null> = []
  const used: string[] = []
  const read = async (i: number, choice: Parameters<typeof synthesizeReelVoiceEx>[2]) => {
    const voice = await synthesizeReelVoiceEx(p.scenes[i].text, AbortSignal.timeout(60_000), choice)
    engines[i] = voice.engine
    used[i] = voice.voice ?? ''
    voiceSec[i] = wavSeconds(voice.wav)
    await bucket.file(`${workDir(p.id, key)}/voice${i}.wav`).save(voice.wav, { resumable: false, metadata: { contentType: 'audio/wav' } })
  }
  let next = 0
  const worker = async () => {
    while (next < p.scenes.length) {
      const i = next++
      const sp = p.scenes[i].speaker
      const own = sp ? speakers.get(sp) : undefined
      await read(i, own || vc)
      narrator[i] = own ? null : used[i]
    }
  }
  // a few at a time: fast, but well inside the TTS quota guard
  await Promise.all([worker(), worker(), worker()])
  const reread = scenesToReread(narrator)
  for (const i of reread?.scenes ?? []) await read(i, { ...vc, voice: reread!.voice })
  const plan: WorkPlan = { key, voiceSec, ranges: chunkRanges(p.scenes, 45), engines: [...new Set(engines)].join('+') }
  await bucket.file(`${workDir(p.id, key)}/plan.json`).save(JSON.stringify(plan), { resumable: false, metadata: { contentType: 'application/json' } })
  console.info(`[story] plan ${p.id} ${p.scenes.length} sahne → ${plan.ranges.length} parça`)
  return plan
}

/** One part (whole scenes, ≈ 45 s) of a long video. */
export async function renderLongPart(projectId: string, k: number, onStep?: (s: string) => void): Promise<{ part: number; seconds: number }> {
  const p = await getStory(projectId)
  if (!p) throw new Error('Proje bulunamadı')
  const key = renderKeyFor(p)
  const plan = await readPlan(p.id, key)
  if (!plan) throw new Error('Önce hazırlık adımı çalışmalı')
  const range = plan.ranges[k]
  if (!range) throw new Error('Parça bulunamadı')
  const [from, to0] = range
  // the closing card belongs to the last part
  const last = k === plan.ranges.length - 1
  const to = last ? to0 + 1 : to0
  const bucket = getAdminStorage().bucket(storyBucket())
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `story-part${k}-`))
  try {
    const ffmpeg = await resolveFfmpegPath()
    const videos = new Map<string, string>()
    const scenes: ComposeScene[] = []
    for (let i = 0; i < p.scenes.length; i++) {
      const s = p.scenes[i]
      const inPart = i >= from && i < to
      const needed = inPart || i === from - 1
      let voiceWav: string | null = null
      if (inPart) {
        voiceWav = path.join(dir, `voice${i}.wav`)
        await bucket.file(`${workDir(p.id, key)}/voice${i}.wav`).download({ destination: voiceWav })
      }
      const v = needed ? await sceneVisual(p, s, i, dir, videos, onStep) : null
      scenes.push({ text: s.text, highlights: s.highlights, meta: sceneMeta(s, v), voiceWav, voiceSec: plan.voiceSec[i], visual: v?.visual ?? null, move: s.move ?? null })
    }
    if (last) scenes.push(await outroScene(p, dir))
    else scenes.push({ text: '', highlights: [], meta: { label: null, aiNote: false, source: null, outro: true }, voiceWav: null, voiceSec: OUTRO_S, visual: null })
    const r = await composeStory({ ffmpeg, dir, scenes, style: p.style, seriesLabel: p.seriesLabel, frame: frameOf(p), range: { from, to }, budgetMs: 700_000, onStep, pack: resolvePack(p), audio: await storyAudioOf(p) })
    for (const f of videos.values()) await fs.rm(f, { force: true }).catch(() => undefined)
    if (r.cover) await uploadPublic(r.cover, `${workDir(p.id, key)}/cover.jpg`, 'image/jpeg').catch(() => undefined)
    // the part goes up last: its presence marks it done
    await uploadPublic(r.file, partName(p.id, key, k), 'video/mp4')
    return { part: k, seconds: r.seconds }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** Joins the parts (picture copied, sound encoded once) → the final MP4; removes the work files. */
export async function finishLongRender(projectId: string, onStep?: (s: string) => void): Promise<StoryRenderOutput & { key: string; stored: boolean }> {
  const p = await getStory(projectId)
  if (!p) throw new Error('Proje bulunamadı')
  const key = renderKeyFor(p)
  const plan = await readPlan(p.id, key)
  if (!plan) throw new Error('Önce hazırlık adımı çalışmalı')
  const bucket = getAdminStorage().bucket(storyBucket())
  const mp4 = `story/${p.id}/${key}.mp4`
  const jpg = `story/${p.id}/${key}.jpg`
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'story-join-'))
  try {
    const ffmpeg = await resolveFfmpegPath()
    const urls = plan.ranges.map((_, k) => publicUrl(partName(p.id, key, k)))
    const list = path.join(dir, 'parts.ffconcat')
    const out = path.join(dir, 'story.mp4')
    await fs.writeFile(list, ['ffconcat version 1.0', ...urls.map((u) => `file '${u}'`)].join('\n') + '\n')
    onStep?.('parçalar birleştiriliyor')
    try {
      await runFfmpeg(ffmpeg, joinPartsArgs({ list, output: out }), 600_000)
    } catch (err) {
      // no https in this ffmpeg build: join local copies instead
      console.warn('[story] https birleştirme olmadı, yerel kopyalarla deneniyor', err instanceof Error ? err.message : err)
      const local = await Promise.all(plan.ranges.map(async (_, k) => {
        const f = path.join(dir, `part${k}.mp4`)
        await bucket.file(partName(p.id, key, k)).download({ destination: f })
        return f
      }))
      await fs.writeFile(list, ['ffconcat version 1.0', ...local.map((f) => `file '${f}'`)].join('\n') + '\n')
      await runFfmpeg(ffmpeg, joinPartsArgs({ list, output: out }), 600_000)
      for (const f of local) await fs.rm(f, { force: true }).catch(() => undefined)
    }
    onStep?.('yükleniyor')
    const outputUrl = await uploadPublic(out, mp4, 'video/mp4')
    let coverUrl: string | null = null
    const coverFile = bucket.file(`${workDir(p.id, key)}/cover.jpg`)
    if ((await coverFile.exists().catch(() => [false] as [boolean]))[0]) {
      await coverFile.copy(bucket.file(jpg)).catch(() => undefined)
      await bucket.file(jpg).makePublic().then(() => (coverUrl = publicUrl(jpg)), () => undefined)
    }
    const total = await probeSeconds(ffmpeg, out).catch(() => 0)
    const stored = await setRender(p.id, key, { status: 'ready', outputUrl, coverUrl, seconds: Math.round(total * 10) / 10, error: null, renderedAt: Date.now() })
    await bucket.deleteFiles({ prefix: `${workDir(p.id, key)}/` }).catch(() => undefined)
    return { key, outputUrl, coverUrl, seconds: Math.round(total * 10) / 10, reused: false, voiceEngine: plan.engines, stored }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** Duration from ffmpeg's «Duration: hh:mm:ss.xx» line. */
function probeSeconds(ffmpeg: string, file: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-i', file], { shell: false, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    child.stderr.on('data', (d: Buffer) => {
      if (err.length < 20000) err += d.toString()
    })
    child.on('close', () => {
      const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err)
      if (m) resolve(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]))
      else reject(new Error('süre okunamadı'))
    })
    child.on('error', reject)
  })
}

export async function failRender(projectId: string, err: unknown): Promise<void> {
  const p = await getStory(projectId).catch(() => null)
  if (p) await setRender(projectId, renderKeyFor(p), { status: 'failed', outputUrl: null, coverUrl: null, seconds: null, error: (err instanceof Error ? err.message : 'Video üretilemedi').slice(0, 300), renderedAt: Date.now() }).catch(() => undefined)
}

export async function renderAndStore(projectId: string, onStep?: (s: string) => void): Promise<StoryRenderOutput & { stored: boolean }> {
  try {
    const r = await renderStory(projectId, onStep)
    const stored = await setRender(projectId, r.key, { status: 'ready', outputUrl: r.outputUrl, coverUrl: r.coverUrl, seconds: r.seconds, error: null, renderedAt: Date.now() })
    return { ...r, stored }
  } catch (err) {
    await failRender(projectId, err)
    throw err
  }
}

export type { StoryProject }

/** HAREKETLENDİR: sahnenin seslendirmesi (konuşan karakterin sesiyle) — render ile aynı ses seçimi. */
export async function sceneVoiceWav(p: StoryProject, s: StoryScene): Promise<Buffer> {
  const vc = await voiceChoice(p)
  const speakers = s.speaker ? await speakerVoices(p) : new Map<string, { voice: string | null; rate: number | null }>()
  const v = await synthesizeReelVoiceEx(s.text, AbortSignal.timeout(60_000), (s.speaker && speakers.get(s.speaker)) || vc)
  return v.wav
}
