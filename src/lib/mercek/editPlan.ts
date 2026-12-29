/** Otomatik kurgu (saf): sahne önerilerini Kurgu motorunun klip, müzik ve ses efekti kayıtlarına çevirir. Ekran ve aktarım aynı kararı buradan okur. */
import { CUT_MS, MAX_AUDIO, MUSIC_PRESETS, newItemId, SFX, SFX_VOLUME, TRANSITION_MS, TRANSITIONS, type AudioItem, type MusicPreset, type Sfx, type Transition } from '@/lib/edit/editProject'
import { videoEffect } from '@/lib/edit/videoEffects'
import { SCENE_EFFECTS, type Scene } from './shots'

/** Kurallar değişince artırılır; önceki kuralla kurulmuş proje "güncel" sayılmaz. */
export const EDIT_VERSION = 2
export type EditMode = { /** kapalıysa düz kesme: geçiş, efekt, müzik ve ses efekti yok */ auto: boolean; /** ölüm, ağır şiddet, çocuk ya da istismar */ grave: boolean }
export type Look = { transition: Transition; effect: string | null; sound: Sfx | null; music: MusicPreset | null }

const CALM_TRANSITIONS: readonly string[] = ['fade', 'dissolve', 'fadeblack']
const CALM_EFFECTS: readonly string[] = ['yavas-zoom', 'film-greni', 'siyah-beyaz-dram', 'sinema-bandi', 'bulanik-sansur', 'gece-mavisi']
const known = <T extends string>(v: string | undefined, list: readonly T[]): T | null => (v && v !== 'none' && (list as readonly string[]).includes(v) ? (v as T) : null)

/** Ağır haberde seçilebilenler. Ses efekti ve müzik hiç kullanılmaz (sosyal videolardaki kuralın aynısı). */
export const LOOK_OPTIONS = (grave: boolean) => ({
  transition: TRANSITIONS.filter((x) => !grave || x === 'none' || CALM_TRANSITIONS.includes(x)),
  effect: SCENE_EFFECTS.filter((x) => !grave || x === 'none' || CALM_EFFECTS.includes(x)),
  sound: ['none', ...(grave ? [] : SFX)],
  music: ['none', ...(grave ? [] : MUSIC_PRESETS)],
})
/** Sahnede gerçekten uygulanacak görünüm. */
export function lookOf(s: Scene, m: EditMode): Look {
  if (!m.auto) return { transition: 'none', effect: null, sound: null, music: null }
  const o = LOOK_OPTIONS(m.grave)
  return { transition: known(s.transition, o.transition) ?? 'none', effect: known(s.effect, o.effect), sound: known(s.sound, o.sound) as Sfx | null, music: known(s.music, o.music) as MusicPreset | null }
}

const PAPER: readonly string[] = ['DOCUMENT', 'SCREENSHOT', 'MAP', 'CHART', 'TIMELINE']
/** Belge ve kart okunur kalır; vuruşlu efekt yalnız bölümün ilk görüntüsünde çalışır; efektsiz fotoğraf hafifçe yakınlaşır. */
export function clipEffect(look: Look, m: EditMode, c: { kind: string; still: boolean; first: boolean }): string | null {
  if (!m.auto) return null
  if (PAPER.includes(c.kind)) return look.effect === 'bulanik-sansur' ? look.effect : null
  const e = look.effect && (c.first || videoEffect(look.effect)?.kind === 'surekli') ? look.effect : null
  return e ?? (c.still ? 'yavas-zoom' : null)
}

export type Cut = { assetId: string; ms: number; transition: Transition; effect: string | null; mute?: boolean }
export const overlapOf = (t: Transition) => (t === 'none' ? CUT_MS : TRANSITION_MS)
/** Geçiş önceki kliple örtüşür; örtüşen süre klibe eklenir ki görüntü seste kalmasın. Kurgu örtüşmeyi iki klibin yarısıyla sınırlar, hesap da öyle. */
export function joinCuts(cuts: Cut[]) {
  let prev = 0
  return cuts.map(({ ms, effect, ...c }, i) => {
    const own = Math.round(ms)
    const outMs = own + (i ? Math.min(overlapOf(c.transition), Math.floor(prev / 2), own) : 0)
    prev = outMs
    return { ...c, id: newItemId(), inMs: 0, outMs, fit: 'blur', animIn: 'none', animOut: 'none', ...(effect ? { effect } : {}) }
  })
}

/** Müzik bundan sık değişmez. */
const MUSIC_MIN_MS = 15_000
const MUSIC_BLEND_MS = 750
/** Konuşmanın altında kalan düzey (Kurgu'nun elle eklemedeki varsayılanı 0,25). */
export const MUSIC_VOLUME = 0.15
const SFX_GAP_MS = 4_000
const SFX_LEAD_MS = 200
export type Mark = { startMs: number; endMs: number; look: Look }
/** Müzik ve ses efektleri. Seslendirmeye bir yer ayrılır. */
export function soundtrack(marks: Mark[]): AudioItem[] {
  const blocks: Array<{ music: MusicPreset; startMs: number; endMs: number }> = []
  for (const { startMs, endMs, look } of marks) {
    const last = blocks.at(-1)
    if (last && (!look.music || look.music === last.music || startMs - last.startMs < MUSIC_MIN_MS)) last.endMs = endMs
    else if (look.music) blocks.push({ music: look.music, startMs, endMs })
  }
  const tail = blocks.at(-1)
  if (blocks.length > 1 && tail!.endMs - tail!.startMs < MUSIC_MIN_MS) { blocks.pop(); blocks.at(-1)!.endMs = tail!.endMs }
  const music = blocks.map((b, i): AudioItem => ({ id: newItemId(), kind: 'music', assetId: null, music: b.music, text: null, startMs: i ? b.startMs - MUSIC_BLEND_MS : b.startMs, endMs: i === blocks.length - 1 ? null : b.endMs + MUSIC_BLEND_MS, volume: MUSIC_VOLUME, fade: true }))
  const sfx: AudioItem[] = []
  for (const { startMs, look } of marks) {
    const at = Math.max(0, startMs - (look.sound === 'click' ? 0 : SFX_LEAD_MS))
    if (!look.sound || (sfx.length && at - sfx.at(-1)!.startMs < SFX_GAP_MS)) continue
    sfx.push({ id: newItemId(), kind: 'sfx', assetId: null, music: null, sfx: look.sound, text: null, startMs: at, endMs: null, volume: SFX_VOLUME, fade: false })
  }
  return [...music, ...sfx.slice(0, MAX_AUDIO - 1 - music.length)]
}
