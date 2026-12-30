/**
 * KURGU — ffmpeg argv for a whole edit project (pure; the renderer spawns it without a shell).
 *
 * Each clip: crop → flip → speed → filter / adjust → rotate → placed on the canvas
 * (cover / contain / over its blurred copy, scale + position) → in / out animation.
 * Clips are joined with xfade (a 40 ms fade stands in for a plain cut) and acrossfade,
 * text overlays (PNG, full canvas) are shown in their time window, music and voice-over
 * are mixed in, and the nahaber.com closing card is appended unless switched off.
 * Output: H.264 High yuv420p 30 fps, AAC 128 k 48 kHz stereo, moov first.
 */
import { effectFilter } from './videoEffects'
import { CLOSING_MS, clipMs, timeline, type AudioItem, type TextItem, type VideoClip, fadesOf } from './editProject'

export interface BuildClip {
  clip: VideoClip
  kind: 'video' | 'image'
  path: string
  hasAudio: boolean
  /** HDR kaynak (iPhone HLG / PQ): SDR'ye çevrilmezse renkler soluk, gri görünür */
  hdr?: HdrKind
}

export type HdrKind = 'hlg' | 'pq' | null

/** ffmpeg -i çıktısından HDR aktarım eğrisi (iPhone: HLG = arib-std-b67; PQ = smpte2084). */
export function hdrKindOf(ffmpegInfo: string): HdrKind {
  const v = ffmpegInfo.match(/Stream #\d+:\d+[^\n]*Video:[^\n]*/)?.[0] ?? ''
  if (/arib-std-b67/.test(v)) return 'hlg'
  if (/smpte2084/.test(v)) return 'pq'
  return null
}

/**
 * HDR → SDR (BT.709). HLG SDR ile geriye uyumlu: eğri SDR sayılır (tin=bt709), yalnız renk uzayı çevrilir.
 * tin=arib-std-b67 parlaklığı 1000 nit'e açar, açık alanlar bembeyaz kesilir.
 * PQ için ton eşleme gerekir (hable).
 */
export function hdrToSdrFilters(hdr: HdrKind): string[] {
  if (hdr === 'hlg') return ['zscale=tin=bt709:pin=bt2020:min=bt2020nc:t=bt709:p=bt709:m=bt709:r=tv', 'format=yuv420p']
  if (hdr === 'pq')
    return [
      'zscale=tin=smpte2084:pin=bt2020:min=bt2020nc:t=linear:npl=100',
      'format=gbrpf32le',
      'zscale=p=bt709',
      'tonemap=tonemap=hable:desat=0',
      'zscale=t=bt709:m=bt709:r=tv',
      'format=yuv420p',
    ]
  return []
}
export interface BuildInput {
  W: number
  H: number
  clips: BuildClip[]
  /** x / y: kırpılmış bindirmenin sol üst köşesi (yoksa tam kare, 0:0) */
  texts: Array<{ item: TextItem; png: string; x?: number; y?: number }>
  audio: Array<{ item: AudioItem; path: string; loop: boolean }>
  outro: { image: string; sting: string | null } | null
  output: string
  /** klibin kendi sesi seslendirme konuşurken kısılır (sidechain) */
  duckUnderVoice?: boolean
  /** H.264 CRF (düşük = daha kaliteli, daha büyük dosya). Varsayılan 21. */
  crf?: number
  /** x264 hızı; uzun tek parça videolarda «superfast» (süre sınırına yetişir). Varsayılan veryfast. */
  preset?: EditPreset
  /** seslendirme kliplerden uzunsa son kare bu kadar (ms) tutulur — bkz. voiceHoldMs */
  holdMs?: number
  /** UZUN VİDEO: yalnız bu parça yazılır (baştan `skipMs` atılır, tam `frames` kare); sesler sonra karışır */
  segment?: { skipMs: number; frames: number }
}

const sec = (ms: number) => (ms / 1000).toFixed(3)

export type EditPreset = 'veryfast' | 'superfast' | 'ultrafast'
/**
 * KURGU SÜRE SINIRI (Aralık 2026): ağır projede x264 hızı otomatik seçilir. Uzun çıktı, 1080p üstü
 * kaynak, HDR dönüşümü ve yakınlaşma animasyonu (zoompan) kodlama süresini katlar; Vercel'de iş
 * ~13 dk içinde bitmezse durdurulur. Puan ≈ «1080p eşdeğeri saniye».
 */
export function autoEditPreset(s: { seconds: number; srcPixels: number; hdrClips: number; zoomClips: number }): EditPreset {
  const res = Math.max(1, s.srcPixels / (1920 * 1080))
  const score = s.seconds * res * (s.hdrClips > 0 ? 1.6 : 1) + s.zoomClips * 10
  if (score > 300) return 'ultrafast'
  if (score > 75) return 'superfast'
  return 'veryfast'
}
const FMT_A = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo'

function atempo(speed: number): string[] {
  const out: string[] = []
  let s = speed
  while (s > 2) {
    out.push('atempo=2')
    s /= 2
  }
  while (s < 0.5) {
    out.push('atempo=0.5')
    s /= 0.5
  }
  if (Math.abs(s - 1) > 0.001) out.push(`atempo=${s.toFixed(4)}`)
  return out
}

/** Colour of a filter preset combined with the clip's own adjustments. */
export function colourFilters(c: Pick<VideoClip, 'brightness' | 'contrast' | 'saturation' | 'filter'>): string[] {
  let b = c.brightness
  let k = c.contrast
  let s = c.saturation
  const extra: string[] = []
  switch (c.filter) {
    case 'canli':
      s *= 1.35
      k *= 1.08
      break
    case 'sicak':
      extra.push('colorbalance=rs=0.08:gs=0.02:bs=-0.08')
      break
    case 'soguk':
      extra.push('colorbalance=rs=-0.08:bs=0.1')
      break
    case 'siyahbeyaz':
      s = 0
      break
    case 'sinema':
      k *= 1.15
      s *= 0.85
      extra.push('colorbalance=rs=0.05:bs=-0.03')
      break
    case 'solgun':
      k *= 0.85
      s *= 0.7
      b += 0.04
      break
  }
  const out: string[] = []
  if (Math.abs(b) > 0.001 || Math.abs(k - 1) > 0.001 || Math.abs(s - 1) > 0.001) out.push(`eq=brightness=${b.toFixed(3)}:contrast=${k.toFixed(3)}:saturation=${s.toFixed(3)}`)
  return [...out, ...extra]
}

/** Müzik, seslendirme ve efektler temel sesin üstüne karışır → [mix]. `total`: seslerin bittiği an, `outMs`: çıkan sesin uzunluğu. */
function mixFilters(m: { audio: BuildInput['audio']; index: number[]; base: string; total: number; outMs: number; duckUnderVoice?: boolean }): string[] {
  const f: string[] = []
  const mixIn = [`[${m.base}]`]
  const duckK = m.duckUnderVoice ? m.audio.findIndex((x) => x.item.kind === 'voice') : -1
  // Kısılacak müzik varsa bütün seslendirmeler ayrıca tek denetim sesine toplanır
  const ducked = m.audio.flatMap((x, k) => (x.item.kind === 'music' && x.item.duck ? [k] : []))
  const voices = ducked.length ? m.audio.flatMap((x, k) => (x.item.kind === 'voice' ? [k] : [])) : []
  m.audio.forEach((x, k) => {
    const it = x.item
    const key = voices.includes(k) ? `[sv${k}]` : ''
    const end = Math.min(m.total, it.endMs ?? m.total)
    const len = Math.max(0.3, (end - it.startMs) / 1000)
    const fx = [FMT_A, ...(it.inMs ? [`atrim=start=${sec(it.inMs)}`, 'asetpts=N/SR/TB'] : []), ...atempo(it.speed ?? 1), `atrim=0:${len.toFixed(3)}`, 'asetpts=N/SR/TB', `volume=${it.volume}`]
    const [fi, fo] = fadesOf(it, len * 1000).map((x) => x / 1000) as [number, number]
    if (fi > 0) fx.push(`afade=t=in:st=0:d=${fi.toFixed(2)}`)
    if (fo > 0) fx.push(`afade=t=out:st=${Math.max(0, len - fo).toFixed(3)}:d=${fo.toFixed(2)}`)
    if (it.startMs > 0) fx.push(`adelay=${it.startMs}|${it.startMs}`)
    if (k === duckK) {
      // seslendirme hem karışıma hem «kısma» denetimine gider: konuşurken videonun sesi ~ −12 dB
      // apad: seslendirme bitince denetim sessiz kalır (yoksa çıktı seslendirmeyle birlikte kesilir)
      f.push(`[${m.index[k]}:a]${fx.join(',')},asplit=${key ? 3 : 2}[m${k}][scr${k}]${key}`)
      f.push(`[scr${k}]apad[sc${k}]`)
      f.push(`[${m.base}][sc${k}]sidechaincompress=threshold=0.025:ratio=8:attack=60:release=800:makeup=1[duck]`)
      mixIn[0] = '[duck]'
    } else if (key) f.push(`[${m.index[k]}:a]${fx.join(',')},asplit=2[m${k}]${key}`)
    else f.push(`[${m.index[k]}:a]${fx.join(',')}[${voices.length && ducked.includes(k) ? 'mu' : 'm'}${k}]`)
    mixIn.push(`[m${k}]`)
  })
  if (voices.length) {
    // normalize=0: tek seslendirme de çok parçalı seslendirme de aynı eşikte kısar
    f.push(`${voices.map((k) => `[sv${k}]`).join('')}${voices.length > 1 ? `amix=inputs=${voices.length}:duration=longest:normalize=0,` : ''}apad${ducked.length > 1 ? `,asplit=${ducked.length}` : ''}${ducked.map((k) => `[key${k}]`).join('')}`)
    ducked.forEach((k) => f.push(`[mu${k}][key${k}]sidechaincompress=threshold=0.025:ratio=8:attack=60:release=800:makeup=1[m${k}]`))
  }
  if (m.audio.length) f.push(`${mixIn.join('')}amix=inputs=${mixIn.length}:duration=first:normalize=0,atrim=0:${(m.outMs / 1000).toFixed(3)}[mix]`)
  else f.push(`[${m.base}]anull[mix]`)
  return f
}
const audioInput = (x: BuildInput['audio'][number], total: number) => [...(x.loop ? ['-stream_loop', '-1'] : []), '-t', sec((total + 1000) * (x.item.speed ?? 1) + (x.item.inMs ?? 0)), '-i', x.path]
/** UZUN VİDEO: sabit görsel tuvale bir kez yerleştirilir (kırpma, renk, bulanık zemin); her karede yeniden hesaplanmaz. */
export function stillArgs(clip: BuildClip, W: number, H: number, output: string): string[] {
  const plain: VideoClip = { ...clip.clip, effect: undefined, animIn: 'none', animOut: 'none', transition: 'none', inMs: 0, outMs: 1000, speed: 1 }
  const a = editFfmpegArgs({ W, H, clips: [{ ...clip, clip: plain }], texts: [], audio: [], outro: null, output })
  const g = a.indexOf('-filter_complex')
  return [...a.slice(0, g), '-filter_complex', a[g + 1]!.replace(/\[main\]null\[v\];\[mix\]anull\[a\]$/, '[main]null[v];[mix]anullsink'), '-map', '[v]', '-threads', '1', '-frames:v', '1', '-update', '1', output]
}
/** Yerleştirilmiş görselin klibi: yalnız efekt, animasyon ve geçiş kalır. */
export const flatClip = (c: VideoClip): VideoClip => ({ ...c, crop: null, rotate: 0, flipH: false, scale: 1, posX: 0, posY: 0, fit: 'cover', brightness: 0, contrast: 1, saturation: 1, filter: 'none' })

/**
 * ffmpeg iş parçacığı sayısını makinenin çekirdeğinden alır ve HER scale süzgeci kendi havuzunu açar: çok çekirdekli
 * sunucuda tek bölüm ~1800 iş parçacığına çıkıp «Resource temporarily unavailable» (245) ile düşüyordu. Sınır sabittir.
 */
const HEAD = ['-hide_banner', '-loglevel', 'error', '-y', '-filter_complex_threads', '4']
const SECTION_THREADS = 4
const SINGLE_THREADS = 8

/** Bölümler kopyalanarak birleştirildiği için hepsi aynı ayarla kodlanır. */
const videoCodec = (preset: EditPreset | undefined, crf: number | undefined, threads: number) => ['-c:v', 'libx264', '-threads', String(threads), '-preset', preset ?? 'veryfast', '-crf', String(crf ?? 21), '-profile:v', 'high', '-g', '60', '-keyint_min', '60', '-sc_threshold', '0', '-r', '30']
const AAC = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart']
/** Ara dosya: ses sıkıştırılmaz ki birleşme yerinde boşluk oluşmasın. */
/** 1080p için YouTube'un önerdiği hız tavanı: 20 dakikalık dosya en çok ~1,2 GB olur. */
const segmentOut = (frames: number, output: string) => ['-maxrate', '8M', '-bufsize', '16M', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', '-frames:v', String(frames), '-f', 'mov', output]

function closingFilters(o: { image: number; sting: number }, W: number, H: number): string[] {
  const S = sec(CLOSING_MS)
  return [
    // scale2ref KULLANILMAZ: ffmpeg 7.0.2'de concat ile kilitleniyor (üretim hiç bitmiyor). Tuval boyutu zaten belli.
    `[${o.image}:v]fps=30,scale=${W}:${H},format=yuv420p,setsar=1,fade=t=in:st=0:d=0.35[ov]`,
    o.sting >= 0
      ? `[${o.sting}:a]${FMT_A},apad,atrim=0:${S},afade=t=out:st=${((CLOSING_MS - 400) / 1000).toFixed(2)}:d=0.4,asetpts=N/SR/TB[oa]`
      : `anullsrc=r=48000:cl=stereo,atrim=0:${S}[oa]`,
  ]
}
const closingInput = (o: NonNullable<BuildInput['outro']>) => ['-loop', '1', '-framerate', '30', '-t', sec(CLOSING_MS), '-i', o.image, ...(o.sting ? ['-i', o.sting] : [])]

/** UZUN VİDEO: kapanış kartı ayrı bir bölümdür. */
export function closingSegmentArgs(a: Pick<BuildInput, 'W' | 'H' | 'output' | 'preset' | 'crf'> & { outro: NonNullable<BuildInput['outro']> }): string[] {
  return [...HEAD, ...closingInput(a.outro), '-filter_complex', closingFilters({ image: 0, sting: a.outro.sting ? 1 : -1 }, a.W, a.H).join(';'), '-map', '[ov]', '-map', '[oa]', ...videoCodec(a.preset, a.crf, SECTION_THREADS), ...segmentOut(Math.round((CLOSING_MS * 30) / 1000), a.output)]
}
/** UZUN VİDEO: bölümler yeniden kodlanmadan birleşir; müzik, seslendirme ve efektler bütün videoya bir kez karışır. */
export function joinSegmentsArgs(a: Pick<BuildInput, 'audio' | 'duckUnderVoice' | 'output'> & { list: string; totalMs: number; closing: boolean }): string[] {
  const f = mixFilters({ audio: a.audio, index: a.audio.map((_, k) => k + 1), base: '0:a', total: a.totalMs, outMs: a.totalMs + (a.closing ? CLOSING_MS : 0), duckUnderVoice: a.duckUnderVoice })
  return [...HEAD, '-f', 'concat', '-safe', '0', '-i', a.list, ...a.audio.flatMap((x) => audioInput(x, a.totalMs)), '-filter_complex', f.join(';'), '-map', '0:v', '-map', '[mix]', '-c:v', 'copy', ...AAC, a.output]
}

export function editFfmpegArgs(a: BuildInput): string[] {
  const { W, H } = a
  const tl = timeline(a.clips.map((c) => c.clip))
  const hold = Math.max(0, Math.round(a.holdMs ?? 0))
  const total = tl.total + hold
  const args = [...HEAD]
  // inputs: clips, texts, audio, outro
  for (const c of a.clips) {
    const d = clipMs(c.clip)
    // bölümde hazır görsel bir kez okunur, süzgeçte tekrarlanır (her karede yeniden açmak yavaş ve bellek yer)
    if (c.kind === 'image' && a.segment) args.push('-threads', '1', '-i', c.path)
    else if (c.kind === 'image') args.push('-loop', '1', '-framerate', '30', '-t', sec(d), '-i', c.path)
    else args.push('-threads', '2', '-ss', sec(c.clip.inMs), '-t', sec(c.clip.outMs - c.clip.inMs), '-i', c.path)
  }
  let n = a.clips.length
  const textIdx = a.texts.map(() => n++)
  // each text PNG is read only for its own window (was: the whole video per text → slow with many texts)
  const win = (t: { item: TextItem }) => {
    const from = Math.max(0, Math.min(t.item.startMs, total))
    // klibin sonuna kadar süren yazı, son kare tutulurken de ekranda kalır
    const end = hold && t.item.endMs >= tl.total - 50 ? total : t.item.endMs
    const to = Math.max(from + 40, Math.min(end, total))
    return { from, to }
  }
  for (const t of a.texts) args.push(...(a.segment ? ['-threads', '1'] : []), '-loop', '1', '-framerate', '30', '-t', sec(win(t).to - win(t).from), '-i', t.png)
  const audioIdx = a.audio.map(() => n++)
  for (const x of a.audio) args.push(...audioInput(x, total))
  const outroIdx = a.outro ? n++ : -1
  const stingIdx = a.outro?.sting ? n++ : -1
  if (a.outro) args.push(...closingInput(a.outro))

  const f: string[] = []
  // 1. every clip on its own canvas
  a.clips.forEach((bc, i) => {
    const c = bc.clip
    const D = clipMs(c) / 1000
    const pre: string[] = bc.kind === 'video' ? hdrToSdrFilters(bc.hdr ?? null) : a.segment ? ['format=yuv420p', 'loop=loop=-1:size=1:start=0', 'settb=1/30', 'setpts=N', `trim=duration=${D.toFixed(3)}`] : []
    if (c.crop) pre.push(`crop=iw*${c.crop.w}:ih*${c.crop.h}:iw*${c.crop.x}:ih*${c.crop.y}`)
    if (c.flipH) pre.push('hflip')
    pre.push(bc.kind === 'video' && Math.abs(c.speed - 1) > 0.001 ? `setpts=(PTS-STARTPTS)/${c.speed}` : 'setpts=PTS-STARTPTS')
    pre.push('fps=30')
    pre.push(...colourFilters(c))
    if (c.rotate) {
      const r = ((c.rotate * Math.PI) / 180).toFixed(5)
      pre.push(`format=rgba,rotate=${r}:ow=rotw(${r}):oh=roth(${r}):c=none`)
    }
    const s = c.scale
    const mode = c.fit === 'cover' ? 'increase' : 'decrease'
    const fg = `scale=w=${Math.round(W * s)}:h=${Math.round(H * s)}:force_original_aspect_ratio=${mode}:force_divisible_by=2:flags=${a.preset && a.preset !== 'veryfast' ? 'bicubic' : 'lanczos'}`
    if (c.fit === 'blur') {
      f.push(`[${i}:v]${pre.join(',')},split=2[cf${i}][cb${i}]`)
      f.push(`[cb${i}]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=24:2,eq=brightness=-0.08,format=yuv420p[bg${i}]`)
      f.push(`[cf${i}]${fg}[fg${i}]`)
    } else {
      f.push(`[${i}:v]${pre.join(',')},${fg}[fg${i}]`)
      f.push(`color=c=black:s=${W}x${H}:r=30:d=${D.toFixed(3)}[bg${i}]`)
    }
    const post: string[] = [`trim=duration=${D.toFixed(3)}`, 'setpts=PTS-STARTPTS']
    // zoom animation: zoompan per output frame (on = frame number at 30 fps)
    const zIn = c.animIn === 'zoom' ? `0.12*max(0,1-on/18)` : '0'
    const zOut = c.animOut === 'zoom' ? `0.12*max(0,(on/30-${(D - 0.6).toFixed(3)})/0.6)` : '0'
    if (c.animIn === 'zoom' || c.animOut === 'zoom') post.push(`zoompan=z='1+${zIn}+${zOut}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=30`)
    if (c.animIn === 'fade') post.push('fade=t=in:st=0:d=0.4')
    if (c.animOut === 'fade') post.push(`fade=t=out:st=${Math.max(0, D - 0.4).toFixed(3)}:d=0.4`)
    // Klip kare sayısı kesindir: bir kare eksik kalırsa düz kesmenin 40 ms'lik xfade'i ilk girişte kare
    // bulamaz, sonraki klibin bütün karelerini aynı ana yığar (görüntü donar, video kısalır).
    post.push('format=yuv420p', 'setsar=1', 'fps=30', 'tpad=stop=3:stop_mode=clone', `trim=end_frame=${Math.ceil(D * 30 - 1e-6)}`)
    // VİDEO EFEKTİ: klip tuvale yerleştikten sonra (t = klibin başı)
    const fx = effectFilter(c.effect, `o${i}`, `e${i}`, W, H, `fx${i}`)
    if (fx) {
      f.push(`[bg${i}][fg${i}]overlay=x='(W-w)/2+${c.posX}*W/2':y='(H-h)/2+${c.posY}*H/2':eval=init,${post.slice(0, 2).join(',')}[o${i}]`)
      f.push(fx)
      f.push(`[e${i}]${post.slice(2).join(',')}[v${i}]`)
    } else f.push(`[bg${i}][fg${i}]overlay=x='(W-w)/2+${c.posX}*W/2':y='(H-h)/2+${c.posY}*H/2':eval=init,${post.join(',')}[v${i}]`)
    // audio of the clip
    const ad = D.toFixed(3)
    if (bc.kind === 'video' && bc.hasAudio && !c.mute && c.volume > 0) {
      const fx = [FMT_A, ...atempo(c.speed), `volume=${c.volume}`]
      if (c.animIn === 'fade') fx.push('afade=t=in:st=0:d=0.4')
      if (c.animOut === 'fade') fx.push(`afade=t=out:st=${Math.max(0, D - 0.4).toFixed(3)}:d=0.4`)
      f.push(`[${i}:a]${fx.join(',')},apad,atrim=0:${ad},asetpts=N/SR/TB[a${i}]`)
    } else {
      f.push(`anullsrc=r=48000:cl=stereo,atrim=0:${ad}[a${i}]`)
    }
  })

  // 2. join: xfade / acrossfade (a 40 ms fade for a plain cut keeps one code path)
  let pv = 'v0'
  let pa = 'a0'
  for (let i = 1; i < a.clips.length; i++) {
    const ov = tl.overlaps[i]! / 1000
    const off = tl.starts[i]! / 1000
    const tr = a.clips[i]!.clip.transition === 'none' ? 'fade' : a.clips[i]!.clip.transition
    f.push(`[${pv}][v${i}]xfade=transition=${tr}:duration=${ov.toFixed(3)}:offset=${off.toFixed(3)}[jv${i}]`)
    f.push(`[${pa}][a${i}]acrossfade=d=${ov.toFixed(3)}:c1=tri:c2=tri[ja${i}]`)
    pv = `jv${i}`
    pa = `ja${i}`
  }

  // 3. texts in their time window
  a.texts.forEach((t, k) => {
    const w = win(t)
    const from = (w.from / 1000).toFixed(3)
    const to = (w.to / 1000).toFixed(3)
    f.push(`[${textIdx[k]}:v]setpts=PTS-STARTPTS+${from}/TB[tx${k}]`)
    f.push(`[${pv}][tx${k}]overlay=${t.x ?? 0}:${t.y ?? 0}:eof_action=pass:enable='between(t,${from},${to})'[tv${k}]`)
    pv = `tv${k}`
  })
  // son kare seslendirme bitene kadar tutulur; klip sesi sessizlikle uzar
  f.push(`[${pv}]${hold ? `tpad=stop_mode=clone:stop_duration=${sec(hold)},` : ''}format=yuv420p,setsar=1[main]`)
  if (hold) {
    f.push(`[${pa}]apad,atrim=0:${sec(total)},asetpts=N/SR/TB[pz]`)
    pa = 'pz'
  }

  // 4. music + voice-over over the clips' own sound
  f.push(...mixFilters({ audio: a.audio, index: audioIdx, base: pa, total, outMs: total, duckUnderVoice: a.duckUnderVoice }))

  // 5. closing card
  if (a.outro) {
    f.push(...closingFilters({ image: outroIdx, sting: stingIdx }, W, H))
    f.push('[main][mix][ov][oa]concat=n=2:v=1:a=1[v][a]')
  } else if (a.segment) {
    const at = (a.segment.skipMs / 1000).toFixed(4)
    // kareler sırayla numaralanır: damga yuvarlaması bölüm başına bir kare düşürebiliyordu
    f.push(`[main]trim=start=${at},settb=1/30,setpts=N,tpad=stop_mode=clone:stop_duration=1[v]`, `[mix]atrim=start=${at},asetpts=N/SR/TB,apad,atrim=end_sample=${a.segment.frames * 1600}[a]`)
  } else {
    f.push('[main]null[v];[mix]anull[a]')
  }

  args.push('-filter_complex', f.join(';'), '-map', '[v]', '-map', '[a]')
  args.push(...videoCodec(a.preset, a.crf, a.segment ? SECTION_THREADS : SINGLE_THREADS), ...(a.segment ? segmentOut(a.segment.frames, a.output) : [...AAC, a.output]))
  return args
}
