/**
 * Çok adımlı işlerin (film, uzun video, konuşan avatar, spikerli haber, skeç) ücretsiz motordaki planı.
 * İş girdisi parçalara bölünür: her parçanın bir metni ve görüntüsü vardır. Plan girdiden her seferinde aynı çıkar;
 * iş kaydında yalnız ilerleme (`PartState`) tutulur. Saf modül: dosya, ağ ve veritabanı yok.
 */
import type { AiJobInput, AiJobType } from './model'
import type { SkecTone, SunumLayout } from './presentation'

export const PART_FPS = 30
export const PART_RATE = 44_100
/** Sahne videoları tek boy üretilir: her servis 5 saniyeyi kabul ediyor. */
export const CLIP_SECONDS = 5
/** Konuşan avatar servisinin bir klipte kabul ettiği en uzun ses */
export const AVATAR_MAX_SECONDS = 9.8
export const OUTRO_SECONDS = 2.6
const SILENT_SCENE = 5

export type Part = {
  text: string
  tone?: SkecTone
  /** Konuşmadan sonraki sessizlik (sn) */
  gap: number
  avatar?: boolean
  clip?: { prompt: string }
  /** `photo`: haberin fotoğrafı; yoksa görsel üretilir. `key`: aynı anahtarlı parçalar tek görseli paylaşır. */
  image?: { prompt: string; photo: number | null; /** önce stok arşivinde aranacak sözcükler */ search?: string; key: string; size: [number, number] }
  layout?: SunumLayout
}
export type PartState = {
  /** Konuşma süresi (sn); ses hazır değilse null */
  s: number | null
  /** Parçanın kare sayısı */
  f: number
  /** Hazır klip sayısı */
  c: number
  /** Parça videosu hazır */
  k: boolean
}
export const freshPart = (): PartState => ({ s: null, f: 0, c: 0, k: false })
export const partFrames = (speech: number, gap: number) => Math.max(PART_FPS, Math.ceil((speech > 0 ? speech + gap : SILENT_SCENE) * PART_FPS))

export type Canvas = { w: number; h: number }
export function canvasOf(type: AiJobType, input: AiJobInput): Canvas {
  if (type === 'uzun') return { w: 1280, h: 720 }
  if (type === 'film') return input.videoSize === 'yatay' ? { w: 1280, h: 720 } : { w: 720, h: 1280 }
  return type === 'avatar' ? { w: 720, h: 1280 } : { w: 1080, h: 1920 }
}

const LOOK = {
  gercekci: 'photorealistic documentary photograph, natural light, no text, no logos',
  illustrasyon: 'modern flat editorial illustration, clean shapes, soft colors, no text, no logos',
} as const

export function planParts(type: AiJobType, input: AiJobInput): Part[] {
  if (type === 'avatar') return [{ text: input.text, gap: 0.2, avatar: true }]
  if (type === 'film') {
    const who = input.character?.trim()
    return (input.scenes ?? []).map((s) => ({ text: s.narration.trim(), gap: 0.4, clip: { prompt: who ? `${who}. ${s.prompt}` : s.prompt } }))
  }
  if (type === 'uzun') {
    const look = LOOK[input.look ?? 'gercekci']
    return (input.longPlan?.chapters ?? []).flatMap((c) => c.segments).map((g, i) => ({ text: g.narration.trim(), gap: 0.45, image: { prompt: `${g.prompt}, ${look}`, photo: null, ...(input.archive && g.search ? { search: g.search } : {}), key: `u${i}`, size: [1280, 720] } }))
  }
  if (type === 'sunum') {
    return (input.sunumPlan?.beats ?? []).map((b, i) => ({
      text: b.text, gap: 0.3, layout: b.layout, ...(b.layout === 'gorsel' ? {} : { avatar: true }),
      ...(b.layout === 'spiker' ? {} : { image: { prompt: `${b.prompt || input.sunumPlan!.headline}, ${LOOK.gercekci}`, photo: b.image, key: `s${i}`, size: b.layout === 'gorsel' ? [720, 1280] : [1024, 1024] } }),
    }))
  }
  if (type === 'skec') {
    const cast = input.cast ?? []
    return (input.skecPlan?.lines ?? []).flatMap((l): Part[] => {
      const at = cast[l.speaker] ? l.speaker : 0
      const c = cast[at]
      if (!c) return []
      // Karakter bütün skeçte aynı görünsün diye konuşan başına tek çizim yapılır.
      const prompt = `${c.look}, talking to the viewer, simple black ink line-art cartoon character, thick clean outlines, flat light colors, waist up, centered, ${input.skecPlan!.scene || 'plain light room'} in the background, no text, no speech bubble`
      return [{ text: l.text, tone: c.tone, gap: 0.15, image: { prompt, photo: null, key: `k${at}`, size: [720, 1280] } }]
    })
  }
  return []
}

/** Bir sahnenin süresini dolduran 5 saniyelik klip sayısı; en çok 0,6 saniye son kare bekletilir. */
export const clipsFor = (frames: number) => Math.max(1, Math.ceil((frames / PART_FPS - 0.6) / CLIP_SECONDS))

/** Sesi en çok `max` saniyelik dilimlere böler; kesimi son 3 saniyenin en sessiz yerine koyar (sözcük bölünmesin). Örnek sırası döner. */
export function quietCuts(data: Float32Array, rate: number, max = AVATAR_MAX_SECONDS): Array<[number, number]> {
  const out: Array<[number, number]> = []
  const step = Math.round(rate / 50)
  let at = 0
  while (data.length - at > max * rate) {
    const hi = at + Math.floor(max * rate)
    let best = hi
    let low = Infinity
    // Kalan parça bir saniyeden kısa kalmasın.
    for (let i = hi - Math.round(3 * rate); i + step <= Math.min(hi, data.length - rate); i += step) {
      let e = 0
      for (let k = i; k < i + step; k++) e += data[k]! * data[k]!
      if (e <= low) { low = e; best = i + (step >> 1) }
    }
    out.push([at, best])
    at = best
  }
  out.push([at, data.length])
  return out
}

// ── Altyazı ───────────────────────────────────────────────────────────────
export type Cue = { from: number; to: number; text: string }

const spread = (list: string[], seconds: number): Cue[] => {
  const total = list.reduce((n, x) => n + x.length, 0) || 1
  let at = 0
  return list.map((text) => {
    const from = at
    at += (seconds * text.length) / total
    return { from, to: at, text }
  })
}
/** Ekrana yazılan kısa öbekler */
export function captionCues(text: string, seconds: number, maxChars = 34, maxWords = 7): Cue[] {
  const out: string[] = []
  let cur: string[] = []
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (cur.length && ([...cur, w].join(' ').length > maxChars || cur.length >= maxWords)) { out.push(cur.join(' ')); cur = [] }
    cur.push(w)
    if (/[.!?…;:]$/.test(w) && cur.join(' ').length >= maxChars * 0.45) { out.push(cur.join(' ')); cur = [] }
  }
  if (cur.length) out.push(cur.join(' '))
  return spread(out, seconds)
}
export const sentenceCues = (text: string, seconds: number): Cue[] => spread(text.split(/(?<=[.!?…])\s+/).map((x) => x.trim()).filter(Boolean), seconds)

const stamp = (t: number) => {
  const ms = Math.max(0, Math.round(t * 1000))
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`
}
export const srt = (cues: Cue[]) => cues.map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`).join('\n')

/** Bütün parçaların altyazısı, videodaki yerleriyle */
export function jobCues(type: AiJobType, parts: Part[], states: PartState[]): Cue[] {
  const cues = type === 'sunum' || type === 'skec' ? captionCues : sentenceCues
  let at = 0
  return parts.flatMap((p, i) => {
    const start = at
    at += states[i]!.f / PART_FPS
    return p.text ? cues(p.text, states[i]!.s ?? 0).map((c) => ({ ...c, from: c.from + start, to: c.to + start })) : []
  })
}
/** Uzun videonun YouTube açıklaması: başlık, açıklama, bölüm saatleri */
export function longDescription(input: AiJobInput, states: PartState[], credits: string[] = []): string {
  const plan = input.longPlan
  if (!plan) return ''
  let at = 0
  let k = 0
  const marks = plan.chapters.map((c, i) => {
    const s = Math.floor(at)
    for (const _ of c.segments) at += (states[k++]?.f ?? 0) / PART_FPS
    const time = s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : String(Math.floor(s / 60))
    return `${time}:${String(s % 60).padStart(2, '0')} ${c.title || `Bölüm ${i + 1}`}`
  })
  return `${plan.title.trim()}\n\n${plan.description.trim()}\n\nBölümler:\n${marks.join('\n')}${credits.length ? `\n\nStok fotoğraflar (temsilî):\n${[...new Set(credits)].join('\n')}` : ''}\n\n${credits.length ? 'Bu videonun öbür görselleri' : 'Bu videonun görselleri'} ve seslendirmesi yapay zekâ ile üretilmiştir.\n`
}

// ── ffmpeg ────────────────────────────────────────────────────────────────
const QUIET = ['-hide_banner', '-loglevel', 'error', '-y']
const sec = (frames: number) => (frames / PART_FPS).toFixed(4)
export type Layer = { png: string; from?: number; to?: number }
export type SegmentSpec = {
  canvas: Canvas
  frames: number
  output: string
  layout: SunumLayout
  /** Klipler sırayla; `seconds` verilirse klip o kadar kullanılır. */
  clips: Array<{ file: string; seconds?: number }>
  image?: string
  zoomIn: boolean
  layers: Layer[]
}
/** Tek parça, sessiz. Bütün parçalar aynı ayarla kodlanır; sonunda yeniden kodlamadan birleşir. */
export function segmentArgs(a: SegmentSpec): string[] {
  const { w, h } = a.canvas
  const half = a.layout === 'bolunmus'
  const inputs: string[] = []
  const chain: string[] = []
  let n = 0
  const clipH = half ? h / 2 : h
  if (a.clips.length) {
    a.clips.forEach((c, i) => {
      inputs.push('-i', c.file)
      // Aynı portreden başlayan klipler arasında kadraj değişir; geçiş sıçrama gibi görünmez.
      const z = c.seconds !== undefined && i % 2 === 1 ? 1.1 : 1
      const W = Math.round((w * z) / 2) * 2
      const H = Math.round((clipH * z) / 2) * 2
      chain.push(`[${n++}:v]fps=${PART_FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${w}:${clipH}:(iw-${w})/2:(ih-${clipH})*${half ? 0.22 : 0.4},setsar=1${c.seconds !== undefined ? `,tpad=stop_mode=clone:stop_duration=2,trim=duration=${c.seconds.toFixed(4)}` : ''},setpts=PTS-STARTPTS,format=yuv420p[c${i}]`)
    })
    chain.push(`${a.clips.map((_, i) => `[c${i}]`).join('')}concat=n=${a.clips.length}:v=1:a=0,tpad=stop_mode=clone:stop_duration=${sec(a.frames)},trim=duration=${sec(a.frames)},setpts=PTS-STARTPTS[clip]`)
  }
  if (a.image) {
    inputs.push('-i', a.image)
    const iH = half ? h / 2 : h
    const zoom = a.zoomIn ? `1+0.08*on/${a.frames}` : `1.08-0.08*on/${a.frames}`
    chain.push(`[${n++}:v]scale=${w * 1.5}:${iH * 1.5}:force_original_aspect_ratio=increase,crop=${w * 1.5}:${iH * 1.5},setsar=1,zoompan=z='${zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${a.frames}:s=${w}x${iH}:fps=${PART_FPS},setsar=1,format=yuv420p[pic]`)
  }
  chain.push(a.clips.length && a.image ? '[clip][pic]vstack=inputs=2:shortest=1[v0]' : `[${a.clips.length ? 'clip' : 'pic'}]null[v0]`)
  a.layers.forEach((l, i) => {
    inputs.push('-i', l.png)
    chain.push(`[v${i}][${n++}:v]overlay=0:0:eof_action=repeat${l.from !== undefined ? `:enable='between(t,${l.from.toFixed(3)},${(l.to ?? 9999).toFixed(3)})'` : ''}[v${i + 1}]`)
  })
  return [...QUIET, ...inputs, '-filter_complex', chain.join(';'), '-map', `[v${a.layers.length}]`, '-frames:v', String(a.frames), ...ENCODE, a.output]
}
const ENCODE = ['-r', String(PART_FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-threads', '2', '-an']

/** Durağan kart (kapanış) */
export const cardArgs = (png: string, frames: number, output: string): string[] => [...QUIET, '-loop', '1', '-framerate', String(PART_FPS), '-i', png, '-frames:v', String(frames), ...ENCODE, output]

/** Sesi parçanın tam kare süresine tamamlar; `tone` karakter sesini inceltir ya da kalınlaştırır. */
export function padVoiceArgs(input: string | null, frames: number, output: string, tone?: SkecTone): string[] {
  const samples = (frames * PART_RATE) / PART_FPS
  const k = tone === 'ince' ? 1.13 : tone === 'kalin' ? 0.88 : 1
  const shift = k === 1 ? '' : `asetrate=${Math.round(PART_RATE * k)},aresample=${PART_RATE},atempo=${(1 / k).toFixed(4)},`
  const src = input ? ['-i', input] : ['-f', 'lavfi', '-i', `anullsrc=r=${PART_RATE}:cl=mono`]
  return [...QUIET, ...src, '-af', `aresample=${PART_RATE},${shift}apad,atrim=end_sample=${samples}`, '-ac', '1', '-ar', String(PART_RATE), '-c:a', 'pcm_s16le', output]
}
export const concatList = (files: string[]) => files.map((f) => `file '${f}'\n`).join('')
export const joinPartsArgs = (videoList: string, audioList: string, output: string): string[] => [
  ...QUIET, '-f', 'concat', '-safe', '0', '-i', videoList, '-f', 'concat', '-safe', '0', '-i', audioList,
  '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', output,
]
export const lastFrameArgs = (video: string, output: string): string[] => [...QUIET, '-sseof', '-0.2', '-i', video, '-update', '1', '-q:v', '2', output]

// ── Çeviri ────────────────────────────────────────────────────────────────
export type Line = { start: number; end: number; text: string }
/** Yazıya dökülen kısa parçaları cümlelere toplar: çeviri ve okuma cümle bütünlüğüyle yapılır. */
export function mergeSpeech(list: Line[], maxSeconds = 14): Line[] {
  const out: Line[] = []
  for (const s of list) {
    const last = out.at(-1)
    if (last && !/[.!?…]["»”']?$/.test(last.text) && s.start - last.end < 0.7 && s.end - last.start <= maxSeconds) {
      last.end = s.end
      last.text = `${last.text} ${s.text}`
    } else out.push({ ...s })
  }
  return out
}
/** Okuma bir sonraki cümleye taşmasın: en çok %60 hızlanır. */
export const fitTempo = (speech: number, slot: number) => Math.min(1.6, Math.max(1, speech / Math.max(0.6, slot)))
