/**
 * Ücretsiz motorun çok adımlı işleri. Her adımın çıktısı depodaki ara klasöre yazılır; hak bitince, süre dolunca ya da
 * sunucu güncellenince iş kaldığı adımdan sürer. Sıra: sesler → görüntüler → parça videoları → birleştirme.
 */
import 'server-only'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { downloadPublic } from '@/lib/apiCenter/upstream'
import { startMedia, type MediaRequest } from '@/lib/apiCenter/media'
import { isDraining } from '@/lib/jobs/drain'
import { readWav, wavSeconds, writeWav } from '@/lib/reels/audio'
import { parseSourceInfo, type SourceInfo } from '@/lib/reels/originalOverlay'
import { resolveFfmpegPath } from '@/lib/reels/reelTheme'
import { runFfmpeg } from '@/lib/story/storyCompose'
import { LOCK, StudioError, checkedImage, englishPrompt, failOrRetry, finish, isPlayableMp4, notDone, patch, pickedProvider, produce, produceImage, release, saveOutput, startFrame } from './apiEngine'
import { AI_LIMITS, MUSIC_SPAN, AVATAR_SCENE_PROMPT, DEFAULT_AVATAR_PROMPT, avatarPreset, type AiJob, type TranslateLang } from './model'
import {
  CLIP_SECONDS, OUTRO_SECONDS, PART_FPS, PART_RATE, canvasOf, captionCues, cardArgs, clipsFor, concatList, fitTempo, freshPart, joinPartsArgs, jobCues, lastFrameArgs, longDescription,
  mergeSpeech, padVoiceArgs, partFrames, planParts, quietCuts, segmentArgs, srt, type Layer, type Line, type Part, type PartState,
} from './parts'
import { bucket, outputPlan, presetImageUrl, readUrl, workDir } from './store'

const MINUTE = 60_000
const TURN = 4 * MINUTE
const CTA = 'Daha fazlası için bizi takip etmeyi unutmayın'

/** İşin geçici klasörü ve depodaki ara klasörü */
type Desk = { j: AiJob; dir: string; until: number; ff: (args: string[], ms?: number) => Promise<string>; has: Set<string> }
const at = (d: Desk, name: string) => path.join(d.dir, name)
const store = (d: Desk, name: string) => bucket().file(`${workDir(d.j)}/${name}`)
async function put(d: Desk, name: string, contentType: string): Promise<void> {
  await store(d, name).save(await readFile(at(d, name)), { resumable: false, metadata: { contentType } })
  d.has.add(name)
}
async function putBytes(d: Desk, name: string, bytes: Buffer, contentType: string): Promise<void> {
  await writeFile(at(d, name), bytes)
  await put(d, name, contentType)
}
async function need(d: Desk, name: string): Promise<string> {
  if (!d.has.has(name)) {
    const [b] = await store(d, name).download()
    await writeFile(at(d, name), b)
    d.has.add(name)
  }
  return at(d, name)
}
async function withDesk<T>(j: AiJob, run: (d: Desk) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ai-parca-'))
  const bin = await resolveFfmpegPath()
  try {
    return await run({ j, dir, until: Date.now() + TURN, has: new Set(), ff: (args, ms = 5 * MINUTE) => runFfmpeg(bin, args, ms) })
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}
/** Süre doldu ya da sunucu kapanıyor: iş bırakılır, sıradaki turda sürer. */
async function pause(d: Desk): Promise<boolean> {
  if (Date.now() < d.until && !isDraining()) return false
  await patch(d.j, { api: { ...release, nextAt: Date.now() } })
  return true
}
const keep = () => ({ lockUntil: Date.now() + LOCK })

async function probeLog(file: string): Promise<string> {
  const bin = await resolveFfmpegPath()
  return new Promise<string>((resolve) => {
    const p = spawn(bin, ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] })
    let out = ''
    p.stderr.on('data', (x: Buffer) => { if (out.length < 20_000) out += x.toString() })
    p.on('close', () => resolve(out))
    p.on('error', () => resolve(''))
  })
}
async function probe(file: string): Promise<SourceInfo> {
  const info = parseSourceInfo(await probeLog(file))
  if (!info) throw new StudioError('Kaynak dosya okunamadı; başka bir video seçin.')
  return info
}

// ── Ses ───────────────────────────────────────────────────────────────────
type Voice = { voice: string | null; rate?: number; fallbackVoice?: string | null }
/** Genel ses. Avatarın cinsiyeti farklıysa aynı cinsiyetten ücretsiz bir ses. */
async function voiceFor(j: AiJob): Promise<Voice> {
  const { getReelVoiceSettings, listTurkishVoices } = await import('@/lib/reels/voiceSettings')
  const s = await getReelVoiceSettings()
  const base = { voice: s.defaultVoice ?? null, rate: s.rate ?? undefined }
  if (j.api!.voice) return { ...base, voice: j.api!.voice }
  if (j.input.speechVoice) return { ...base, voice: j.input.speechVoice }
  const p = (j.type === 'avatar' || j.type === 'sunum') && !j.input.imagePath ? avatarPreset(j.input.presetId ?? 'selin') : null
  if (!p) return base
  const want = p.gender === 'erkek' ? 'MALE' : 'FEMALE'
  const { voices } = await listTurkishVoices()
  if (voices.some((v) => v.name === base.voice && v.gender === want)) return base
  return { ...base, voice: voices.find((v) => v.gender === want && v.tier === 'wavenet')?.name ?? base.voice }
}
const LANG_CODE: Record<Exclude<TranslateLang, 'tr'>, string> = { en: 'en-US', de: 'de-DE', ar: 'ar-XA', ru: 'ru-RU', fr: 'fr-FR', es: 'es-ES' }
async function foreignVoice(lang: Exclude<TranslateLang, 'tr'>): Promise<string> {
  const { LANG_VOICE, isReelLang } = await import('@/lib/reels/reelTranslate')
  if (isReelLang(lang)) return LANG_VOICE[lang].lively
  const key = process.env.GOOGLE_TTS_API_KEY?.trim() ?? ''
  const res = await fetch(`https://texttospeech.googleapis.com/v1/voices?languageCode=${LANG_CODE[lang]}&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(8000) })
  const list = res.ok ? ((await res.json()) as { voices?: Array<{ name?: string }> }).voices ?? [] : []
  const name = list.map((v) => v.name ?? '').filter((n) => n.startsWith(LANG_CODE[lang]) && n.includes('Wavenet')).sort()[0]
  if (!name) throw new Error('Bu dilin sesi okunamadı')
  return name
}
async function speak(text: string, v: Voice): Promise<{ wav: Buffer; voice?: string }> {
  const { synthesizeLongReelVoice } = await import('@/lib/reels/voice')
  try {
    return await synthesizeLongReelVoice(text, 45_000, v)
  } catch (e) {
    if (e instanceof Error && (e.name === 'TtsQuotaError' || /429/.test(e.message))) throw new StudioError('Seslendirme hakkı doldu. Başka bir ses seçin ya da hak yenilenince yeniden deneyin; hazır parçalar saklanır.')
    throw e
  }
}

// ── Parçalı işler ─────────────────────────────────────────────────────────
export async function runSteps(j: AiJob): Promise<void> {
  return withDesk(j, (d) => (j.type === 'tts' ? runTts(d) : j.type === 'ceviri' ? runTranslate(d) : j.type === 'yazi' ? runTranscribe(d) : runParts(d)))
}

async function runTts(d: Desk): Promise<void> {
  const { j } = d
  await writeFile(at(d, 'ses.wav'), (await speak(j.input.text, await voiceFor(j))).wav)
  await d.ff(['-y', '-loglevel', 'error', '-i', at(d, 'ses.wav'), '-c:a', 'libmp3lame', '-b:a', '160k', at(d, 'ses.mp3')])
  await saveOutput(j, outputPlan(j)[0]!, await readFile(at(d, 'ses.mp3')))
  return finish(j)
}

const wav = (i: number) => `a-${i}.wav`
const clip = (i: number, n: number) => `v-${i}-${n}.mp4`
const picture = (key: string) => `g-${key}.jpg`
const seg = (i: number) => `s-${i}.mp4`

async function runParts(d: Desk): Promise<void> {
  const { j } = d
  const parts = planParts(j.type, j.input)
  if (!parts.length) throw new StudioError('Plan boş; metni kontrol edip yeniden deneyin.')
  if (j.api!.parts?.length !== parts.length) await patch(j, { api: { parts: parts.map(freshPart), images: [] } })
  const state = () => j.api!.parts!
  const set = (i: number, p: Partial<PartState>) => state().map((x, k) => (k === i ? { ...x, ...p } : x))
  const unit = j.type === 'film' ? 'sahne' : j.type === 'skec' ? 'replik' : 'bölüm'
  const share = () => {
    const s = state()
    return Math.min(0.95, (s.filter((x) => x.s !== null).length * 0.15 + s.filter((x) => x.k).length * 0.8) / s.length)
  }

  // 1) Sesler. Yedek sese geçilirse öncekiler de o sesle okunur; ses videonun ortasında değişmez.
  const voice = await voiceFor(j)
  for (let i = 0; i < parts.length; i++) {
    if (state()[i]!.s !== null) continue
    if (await pause(d)) return
    const p = parts[i]!
    let speech = 0
    if (p.text) {
      const r = await speak(p.text, voice)
      if (r.voice && r.voice !== voice.voice && (j.api!.voiceTurns ?? 0) < 6) {
        voice.voice = r.voice
        await patch(j, { api: { ...keep(), voice: r.voice, voiceTurns: (j.api!.voiceTurns ?? 0) + 1, parts: parts.map(freshPart) } })
        d.has.clear()
        i = -1
        continue
      }
      await writeFile(at(d, 'okuma.wav'), r.wav)
      speech = wavSeconds(r.wav)
    }
    const f = partFrames(speech, p.gap)
    await d.ff(padVoiceArgs(p.text ? at(d, 'okuma.wav') : null, f, at(d, wav(i)), p.tone))
    await put(d, wav(i), 'audio/wav')
    await patch(j, { progress: share(), message: `Seslendiriliyor: ${i + 1} / ${parts.length}`, api: { ...keep(), parts: set(i, { s: speech, f }) } })
  }

  // 2) Görüntüler ve parça videoları, sırayla
  const firstPresenter = parts.findIndex((p) => p.layout === 'spiker')
  for (let i = 0; i < parts.length; i++) {
    if (state()[i]!.k) continue
    if (await pause(d)) return
    const p = parts[i]!
    const making = `${i + 1}. ${unit} / ${parts.length}`
    if (p.image && !(await ensurePicture(d, p.image, making))) return
    let cuts: Array<[number, number]> = []
    if (p.avatar) cuts = quietCuts(readWav(await readFile(await need(d, wav(i)))).data, PART_RATE)
    const want = p.avatar ? cuts.length : p.clip ? clipsFor(state()[i]!.f) : 0
    while (state()[i]!.c < want) {
      if (await pause(d)) return
      const n = state()[i]!.c
      const r = await produce(j, () => (p.avatar ? avatarRequest(d, i, cuts[n]!) : sceneRequest(d, i, n, p)), making)
      if (!r) return
      if (!isPlayableMp4(r.bytes)) return failOrRetry(j, r.provider, 'PROVIDER_ERROR')
      await putBytes(d, clip(i, n), r.bytes, 'video/mp4')
      await patch(j, { api: { ...keep(), fails: 0, parts: set(i, { c: n + 1 }) } })
    }
    const clips = []
    for (let n = 0; n < want; n++) clips.push({ file: await need(d, clip(i, n)), ...(p.avatar ? { seconds: (cuts[n]![1] - cuts[n]![0]) / PART_RATE } : {}) })
    await d.ff(segmentArgs({
      canvas: canvasOf(j.type, j.input), frames: state()[i]!.f, output: at(d, seg(i)), layout: p.layout ?? (p.image ? 'gorsel' : 'spiker'),
      clips, image: p.image ? await need(d, picture(p.image.key)) : undefined, zoomIn: i % 2 === 0, layers: await layersOf(d, p, state()[i]!, i === firstPresenter),
    }))
    await put(d, seg(i), 'video/mp4')
    await patch(j, { message: `${i + 1} / ${parts.length} ${unit} hazır`, api: { ...keep(), parts: set(i, { k: true }) } })
    await patch(j, { progress: share() })
  }

  // 3) Birleştirme
  if (j.type === 'uzun' && !(await ensurePicture(d, { prompt: `${j.input.longPlan!.thumbnail || j.input.longPlan!.title}, no text, no logos`, photo: null, key: 'kapak', size: [1280, 720] }, 'kapak'))) return
  await patch(j, { message: 'Video birleştiriliyor', api: keep() })
  const videos: string[] = []
  const sounds: string[] = []
  for (let i = 0; i < parts.length; i++) {
    videos.push(await need(d, seg(i)))
    sounds.push(await need(d, wav(i)))
  }
  if (j.type === 'sunum') {
    const { outroCard } = await import('./overlays')
    const frames = OUTRO_SECONDS * PART_FPS
    await writeFile(at(d, 'kapanis.png'), await outroCard(CTA, j.input.sunumPlan!.accent))
    await d.ff(cardArgs(at(d, 'kapanis.png'), frames, at(d, 'kapanis.mp4')))
    await d.ff(padVoiceArgs(null, frames, at(d, 'kapanis.wav')))
    videos.push(at(d, 'kapanis.mp4'))
    sounds.push(at(d, 'kapanis.wav'))
  }
  await writeFile(at(d, 'video.txt'), concatList(videos))
  await writeFile(at(d, 'ses.txt'), concatList(sounds))
  await d.ff(joinPartsArgs(at(d, 'video.txt'), at(d, 'ses.txt'), at(d, 'video.mp4')))
  if (j.type === 'avatar') await d.ff(['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', at(d, 'ses.txt'), '-c:a', 'libmp3lame', '-b:a', '160k', at(d, 'ses.mp3')])
  j.outputs = []
  for (const o of outputPlan(j)) {
    const name = path.basename(o.path)
    const bytes = name === 'altyazi.srt' ? Buffer.from(srt(jobCues(j.type, parts, state()))) : name === 'aciklama.txt' ? Buffer.from(longDescription(j.input, state(), j.api!.credits)) : await readFile(name === 'kapak.jpg' ? await need(d, picture('kapak')) : at(d, name))
    await saveOutput(j, o, bytes)
  }
  return finish(j)
}

async function ensurePicture(d: Desk, p: NonNullable<Part['image']>, making: string): Promise<boolean> {
  const { j } = d
  if (j.api!.images?.includes(p.key)) return true
  let bytes: Buffer | null = null
  if (p.photo !== null && j.input.newsId && !j.api!.task) {
    const { newsMediaForSunum } = await import('./store')
    const url = (await newsMediaForSunum(j.input.newsId)).urls[p.photo]
    const { fetchImageAsJpegBuffer } = await import('@/lib/social/ogImageEmbed')
    bytes = url ? await fetchImageAsJpegBuffer(url, { maxWidth: 2000, maxHeight: 2000, quality: 92 }) : null
  }
  if (!bytes && p.search && !j.api!.task) {
    // Arşivde uygun fotoğraf yoksa ya da arşiv yanıt vermezse görsel üretilir.
    const { downloadStock, searchStock } = await import('@/lib/apiCenter/media')
    const used = j.api!.credits ?? []
    const hit = (await searchStock({ q: p.search, kind: 'image', orientation: 'horizontal' }).catch(() => [])).find((x) => !used.some((u) => u.includes(x.pageUrl)))
    const file = hit ? await downloadStock('image', hit.id).catch(() => null) : null
    bytes = file ? await checkedImage(file.bytes) : null
    if (bytes) await patch(j, { api: { credits: [...used, `${hit!.attribution} — ${hit!.pageUrl}`] } })
  }
  if (!bytes) {
    const r = await produceImage(j, j.api!.task ? '' : await englishPrompt(p.prompt), p.size, making)
    if (!r) return false
    bytes = r.bytes
  }
  await putBytes(d, picture(p.key), bytes, 'image/jpeg')
  await patch(j, { api: { ...keep(), fails: 0, images: [...(j.api!.images ?? []), p.key] } })
  return true
}

type Ask = Omit<MediaRequest, 'requestId' | 'attempt' | 'taskId'>
/** Sahnenin ilk klibi karakter görselinden, sonrakiler öncekinin son karesinden başlar. */
async function sceneRequest(d: Desk, i: number, n: number, p: Part): Promise<Ask> {
  const { w, h } = canvasOf(d.j.type, d.j.input)
  let from = d.j.input.imagePath ?? null
  if (n > 0) {
    const name = `f-${i}-${n}.jpg`
    await d.ff(lastFrameArgs(await need(d, clip(i, n - 1)), at(d, name)))
    await put(d, name, 'image/jpeg')
    from = `${workDir(d.j)}/${name}`
  }
  return { kind: 'video', prompt: await englishPrompt(p.clip!.prompt), width: w, height: h, seconds: CLIP_SECONDS, image: from ? await startFrame(from, [w, h]) : null }
}
async function avatarRequest(d: Desk, i: number, [from, to]: [number, number]): Promise<Ask> {
  const { j } = d
  const { data } = readWav(await readFile(await need(d, wav(i))))
  const preset = j.input.imagePath ? null : avatarPreset(j.input.presetId ?? 'selin')
  const portrait = j.input.imagePath ?? preset?.path ?? (await ownPortrait(d, j.input.presetId ?? null))
  const prompt = j.input.prompt?.trim() ? await englishPrompt(j.input.prompt.trim()) : preset ? AVATAR_SCENE_PROMPT[preset.scene] : DEFAULT_AVATAR_PROMPT
  return {
    kind: 'avatar', prompt, width: 720, height: 1280, seconds: (to - from) / PART_RATE, image: await startFrame(portrait, [720, 1280]),
    upload: { bytes: writeWav({ sampleRate: PART_RATE, data: data.slice(from, to) }), name: 'ses.wav', type: 'audio/wav' },
  }
}
/** Sitedeki hazır portre depoya bir kez kopyalanır: servis dosyayı süreli adresle okuyabilsin. */
async function ownPortrait(d: Desk, presetId: string | null): Promise<string> {
  await putBytes(d, 'portre.jpg', await readFile(path.join(process.cwd(), 'public', await presetImageUrl(presetId, 60))), 'image/jpeg')
  return `${workDir(d.j)}/portre.jpg`
}

async function layersOf(d: Desk, p: Part, s: PartState, named: boolean): Promise<Layer[]> {
  const { j } = d
  if (j.type !== 'sunum' && j.type !== 'skec') return []
  const o = await import('./overlays')
  const out: Layer[] = []
  const add = async (png: Buffer, from?: number, to?: number) => {
    const file = at(d, `k-${out.length}.png`)
    await writeFile(file, png)
    out.push({ png: file, from, to })
  }
  if (j.type === 'sunum') {
    const plan = j.input.sunumPlan!
    await add(await o.chromeLayer(plan.tag || null, 'Sunucu ve görseller yapay zekâ ile üretilmiştir', plan.accent, true))
    if (p.layout === 'bolunmus') await add(await o.bandLayer(plan.headline, plan.accent))
    if (named) await add(await o.nameLayer(plan.name, plan.role || 'NaHaber', plan.accent))
  } else {
    await add(await o.chromeLayer(null, 'Yapay zekâ ile üretilmiştir', '#0b1a33', true))
    if (j.input.showTitle !== false && j.input.skecPlan!.title) await add(await o.titleLayer(j.input.skecPlan!.title))
  }
  const y = p.layout === 'spiker' ? 1190 : p.layout === 'bolunmus' ? 1330 : p.layout === 'gorsel' ? 1060 : 1480
  for (const c of captionCues(p.text, s.s ?? 0)) await add(await o.captionLayer(c.text, y), c.from, c.to)
  return out
}

// ── Çeviri ────────────────────────────────────────────────────────────────
const MAX_SOURCE_SECONDS = 15 * 60
const DUB_RATE = 24_000
async function sourceFile(d: Desk): Promise<string> {
  const { j } = d
  const file = at(d, 'kaynak')
  if (j.input.sourcePath) {
    const [b] = await bucket().file(j.input.sourcePath).download()
    await writeFile(file, b)
  } else {
    const { libraryVideoForReel } = await import('@/lib/reels/libraryVideo')
    const lv = await libraryVideoForReel(j.input.videoItemId ?? '')
    if ('error' in lv) throw new StudioError(lv.error)
    const r = await downloadPublic(lv.url, { timeoutMs: 2 * MINUTE, maxBytes: 300 * 1024 * 1024 })
    if (r.status !== 200) throw new Error('kaynak video indirilemedi')
    await writeFile(file, r.body)
  }
  return file
}
/** Kaydı yazıya döker. `null`: iş bekletildi ya da bitirildi, kayıt yazıldı; çağıran döner. */
async function listen(d: Desk, source: string, seconds: number): Promise<Line[] | null> {
  const { j } = d
  await patch(j, { progress: 0.05, message: 'Konuşma yazıya dökülüyor', api: { ...keep(), tries: j.api!.tries + 1 } })
  await d.ff(['-y', '-loglevel', 'error', '-i', source, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '48k', at(d, 'konusma.mp3')])
  const r = await startMedia({
    kind: 'stt', requestId: j.id, attempt: j.api!.tries, taskId: j.id, prompt: '', width: 0, height: 0, seconds, image: null,
    upload: { bytes: await readFile(at(d, 'konusma.mp3')), name: 'konusma.mp3', type: 'audio/mpeg' }, ...pickedProvider(j, 'stt'),
  })
  if (r.kind === 'file' || r.kind === 'task') { await failOrRetry(j, r.kind === 'file' ? r.provider : r.task.providerName, 'PROVIDER_ERROR'); return null }
  if (r.kind !== 'segments') { await notDone(j, r); return null }
  const lines = mergeSpeech(r.segments.filter((s) => s.text.trim()))
  if (!lines.length) throw new StudioError('Kayıtta anlaşılır konuşma bulunamadı.')
  return lines
}

async function runTranscribe(d: Desk): Promise<void> {
  const { j } = d
  const source = await sourceFile(d)
  // Yalnız ses içeren kayıt da olabilir; görüntü akışı aranmaz.
  const log = await probeLog(source)
  const t = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(log)
  if (!/Stream #\d+:\d+.*Audio:/.test(log)) throw new StudioError('Kayıtta ses yok; yazıya dökülecek konuşma bulunamadı.')
  if (!t) throw new StudioError('Kaydın süresi okunamadı; MP3, M4A, WAV ya da MP4 olarak yükleyin.')
  const seconds = Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3])
  if (seconds > MAX_SOURCE_SECONDS) throw new StudioError('Yazıya dökme en çok 15 dakikalık kayıtlarda çalışır.')
  const lines = await listen(d, source, seconds)
  if (!lines) return
  const plan = outputPlan(j)
  j.outputs = []
  await saveOutput(j, plan[0]!, Buffer.from(lines.map((l) => l.text.trim()).join('\n')))
  await saveOutput(j, plan[1]!, Buffer.from(srt(lines.map((l) => ({ from: l.start, to: l.end, text: l.text })))))
  return finish(j)
}

async function runTranslate(d: Desk): Promise<void> {
  const { j } = d
  const lang = j.input.lang ?? 'en'
  const source = await sourceFile(d)
  const info = await probe(source)
  if (!info.hasAudio) throw new StudioError('Videoda ses yok; çevrilecek konuşma bulunamadı.')
  if (info.duration > MAX_SOURCE_SECONDS) throw new StudioError('Video çevirisi en çok 15 dakikalık videolarda çalışır.')

  if (j.api!.lines === undefined) {
    const lines = await listen(d, source, info.duration)
    if (!lines) return
    const { translateLines } = await import('./filmPlan')
    const texts = await translateLines(lines.map((l) => l.text), lang)
    if (texts.length !== lines.length) throw new Error('çeviri cümle sayısı tutmadı')
    await putBytes(d, 'cumleler.json', Buffer.from(JSON.stringify(lines.map((l, i) => ({ ...l, text: texts[i] })))), 'application/json')
    await patch(j, { api: { ...keep(), lines: 0 } })
  }
  const lines = JSON.parse(await readFile(await need(d, 'cumleler.json'), 'utf8')) as Line[]
  const voice: Voice = lang === 'tr' ? await voiceFor(j) : { voice: j.api!.voice ?? (await foreignVoice(lang)), rate: 1 }
  while (j.api!.lines! < lines.length) {
    if (await pause(d)) return
    const i = j.api!.lines!
    const l = lines[i]!
    const r = await speak(l.text, voice)
    if (r.voice && r.voice !== voice.voice && (j.api!.voiceTurns ?? 0) < 6) {
      voice.voice = r.voice
      await patch(j, { api: { ...keep(), voice: r.voice, voiceTurns: (j.api!.voiceTurns ?? 0) + 1, lines: 0 } })
      d.has.clear()
      continue
    }
    await writeFile(at(d, 'okuma.wav'), r.wav)
    const slot = (lines[i + 1]?.start ?? info.duration) - l.start
    await d.ff(['-y', '-loglevel', 'error', '-i', at(d, 'okuma.wav'), '-af', `atempo=${fitTempo(wavSeconds(r.wav), slot).toFixed(3)}`, '-ac', '1', '-ar', String(DUB_RATE), '-c:a', 'pcm_s16le', at(d, `t-${i}.wav`)])
    await put(d, `t-${i}.wav`, 'audio/wav')
    await patch(j, { progress: 0.1 + (0.75 * (i + 1)) / lines.length, message: `Seslendiriliyor: ${i + 1} / ${lines.length}`, api: { ...keep(), lines: i + 1 } })
  }

  await patch(j, { progress: 0.9, message: 'Ses videoya yerleştiriliyor', api: keep() })
  const total = Math.ceil(info.duration * DUB_RATE)
  const dub = new Float32Array(total)
  let free = 0
  for (let i = 0; i < lines.length; i++) {
    const { data } = readWav(await readFile(await need(d, `t-${i}.wav`)))
    // Uzun okuma sonrakinin üstüne binmez; sonraki cümle biraz gecikir.
    const start = Math.max(free, Math.round(lines[i]!.start * DUB_RATE))
    dub.set(data.subarray(0, Math.max(0, total - start)), Math.min(start, total))
    free = start + data.length
    lines[i] = { ...lines[i]!, start: start / DUB_RATE, end: Math.min(info.duration, free / DUB_RATE) }
  }
  await writeFile(at(d, 'dublaj.wav'), writeWav({ sampleRate: DUB_RATE, data: dub }))
  const mix = (video: string[]) => d.ff([
    '-y', '-loglevel', 'error', '-i', source, '-i', at(d, 'dublaj.wav'), '-filter_complex', '[0:a:0]volume=0.15,aresample=44100[o];[1:a]aresample=44100[n];[o][n]amix=inputs=2:duration=longest:normalize=0[a]',
    '-map', '0:v:0', '-map', '[a]', ...video, '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', at(d, 'video.mp4'),
  ], 10 * MINUTE)
  // Kopyalanamayan görüntü biçimi yeniden kodlanır.
  await mix(['-c:v', 'copy']).catch(() => mix(['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p']))
  const plan = outputPlan(j)
  j.outputs = []
  await saveOutput(j, plan[0]!, await readFile(at(d, 'video.mp4')))
  await saveOutput(j, plan[1]!, Buffer.from(srt(lines.map((l) => ({ from: l.start, to: l.end, text: l.text })))))
  return finish(j)
}

// ── Müzik ve kalite ───────────────────────────────────────────────────────
export async function runMusic(j: AiJob, prompt: string): Promise<void> {
  const kind = j.input.musicKind ?? 'muzik'
  const seconds = j.input.duration ?? MUSIC_SPAN[kind][2]
  const r = await produce(j, kind === 'efekt'
    ? { kind: 'sfx', prompt, width: 0, height: 0, seconds, image: null }
    : { kind: 'music', prompt: kind === 'jingle' ? `${prompt}. Short broadcast jingle, instrumental, strong opening, clean ending.` : prompt, width: 0, height: 0, seconds, image: null, lyrics: j.input.lyrics?.trim() || undefined, language: j.input.musicLang })
  if (!r) return
  return withDesk(j, async (d) => {
    await writeFile(at(d, 'ham'), r.bytes)
    // Servis başka biçim döndürse de çıktı mp3 olur; bozuk dosya burada ayıklanır.
    const ok = await d.ff(['-y', '-loglevel', 'error', '-i', at(d, 'ham'), '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', at(d, 'sarki.mp3')]).then(() => true, () => false)
    if (!ok) return failOrRetry(j, r.provider, 'PROVIDER_ERROR')
    await saveOutput(j, outputPlan(j)[0]!, await readFile(at(d, 'sarki.mp3')))
    return finish(j)
  })
}

const VIDEO_UPLOAD = 9.5 * 1024 * 1024
export async function runUpscale(j: AiJob): Promise<void> {
  const plan = outputPlan(j)[0]!
  const src = j.input.sourcePath
  if (!src) throw new StudioError('Kaynak dosya bulunamadı.')
  // Süren iş yoklanırken kaynak yeniden indirilmez.
  const download = async () => (await bucket().file(src).download())[0]
  if (plan.kind === 'image') {
    const sharp = (await import('sharp')).default
    const sizeOf = async (raw: Buffer) => {
      const m = await sharp(raw).rotate().toBuffer({ resolveWithObject: true }).then((x) => x.info).catch(() => null)
      if (!m) throw new StudioError('Görsel okunamadı; başka bir dosya seçin.')
      return m
    }
    const r = await produce(j, async () => {
      const raw = await download()
      const m = await sizeOf(raw)
      if (Math.min(m.width, m.height) < 128) throw new StudioError('Görselin kısa kenarı en az 128 piksel olmalı.')
      const jpeg = await sharp(raw).rotate().resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 95 }).toBuffer({ resolveWithObject: true })
      return { kind: 'upscaleImage', prompt: '', width: jpeg.info.width, height: jpeg.info.height, seconds: 0, image: null, upload: { bytes: jpeg.data, name: 'gorsel.jpg', type: 'image/jpeg' } }
    })
    if (!r) return
    const checked = await checkedImage(r.bytes)
    if (!checked) return failOrRetry(j, r.provider, 'PROVIDER_ERROR')
    // Servis hep 4 kat büyütür; istenen kata indirilir.
    const m = await sizeOf(await download())
    const k = j.input.scale ?? 2
    await saveOutput(j, plan, await sharp(checked).resize(m.width * k, m.height * k, { fit: 'fill', withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer())
    return finish(j)
  }
  return withDesk(j, async (d) => {
    const r = await produce(j, async () => {
      const raw = await download()
      await writeFile(at(d, 'kaynak'), raw)
      const info = await probe(at(d, 'kaynak'))
      if (info.duration > AI_LIMITS.upscaleMaxSec) throw new StudioError(`Video en çok ${AI_LIMITS.upscaleMaxSec} saniye olabilir.`)
      let bytes = raw
      if (raw.length > VIDEO_UPLOAD || !isPlayableMp4(raw)) {
        if (info.duration > 60) throw new StudioError('Ücretsiz servis 10 MB’a kadar video kabul ediyor; videoyu 60 saniyenin altına kısaltın.')
        const rate = Math.min(8000, Math.floor((VIDEO_UPLOAD * 8 * 0.92) / info.duration / 1000))
        await d.ff(['-y', '-loglevel', 'error', '-i', at(d, 'kaynak'), '-an', '-c:v', 'libx264', '-preset', 'medium', '-b:v', `${rate}k`, '-maxrate', `${rate}k`, '-bufsize', `${rate}k`, '-pix_fmt', 'yuv420p', at(d, 'kucuk.mp4')])
        bytes = await readFile(at(d, 'kucuk.mp4'))
        if (bytes.length > 10 * 1024 * 1024) throw new StudioError('Video ücretsiz servisin 10 MB sınırına sığmadı; daha kısa bir video seçin.')
      }
      return { kind: 'upscaleVideo', prompt: '', width: info.width, height: info.height, seconds: info.duration, image: null, upload: { bytes, name: 'video.mp4', type: 'video/mp4' } }
    })
    if (!r) return
    if (!isPlayableMp4(r.bytes)) return failOrRetry(j, r.provider, 'PROVIDER_ERROR')
    await Promise.all([writeFile(at(d, 'buyuk.mp4'), r.bytes), download().then((raw) => writeFile(at(d, 'kaynak'), raw))])
    // Ses özgün dosyadan alınır.
    await d.ff(['-y', '-loglevel', 'error', '-i', at(d, 'buyuk.mp4'), '-i', at(d, 'kaynak'), '-map', '0:v:0', '-map', '1:a:0?', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', at(d, 'video.mp4')])
    await saveOutput(j, plan, await readFile(at(d, 'video.mp4')))
    return finish(j)
  })
}
