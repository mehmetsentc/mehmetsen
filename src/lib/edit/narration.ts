/**
 * ANLATIMA UYGUN GEÇİŞLER (saf, ücretsiz): karar altyazıdan ve senaryonun bölümlerinden okunur.
 * Cümle sürerken düz kesme; cümle bitince yumuşak geçiş; bölüm ya da konu dönünce güçlü geçiş ve ses.
 * Ağır konuda yalnız sakin geçişler ve yumuşak sesler kullanılır. Klipler yerinden oynamaz, sözle görüntü eşleşmesi korunur.
 */
import { MAX_AUDIO, newItemId, overlapMs, SFX_PEAK_MS, SFX_VOLUME, timeline, type AudioItem, type EditAsset, type Sfx, type TextItem, type Transition } from './editProject'
import { holdTiming } from './slots'
import type { Timed } from './audioEdit'

const NEAR_MS = 450
/** Sesler bundan sık gelmez; anlatımın önüne geçmesin. */
const SOUND_GAP_MS = 6_000
const TURN = /^(ancak|fakat|ama|oysa|ne var ki|buna karşın|buna rağmen|üstelik|öte yandan)(?=[\s,])/
const PAPER = ['DOCUMENT', 'SCREENSHOT']
const DRAWN = ['MAP', 'CHART', 'TIMELINE']
/** Anlatımda geçen söze uygun ses; söylendiği anda duyulur. Ağır konuda yalnız kâğıt sesi kalır. */
const SAID: ReadonlyArray<[RegExp, Sfx]> = [
  [/(?<!\p{L})(iddianame|dosya|belge|gerekçeli karar|tutanak|dilekçe|rapor|sözleşme|mektup)/u, 'page'],
  [/(?<!\p{L})(fotoğraf|objektif|kare(?=ye|si|ler)|kameralar)/u, 'shutter'],
  [/(?<!\p{L})(paylaşım|gönderi|mesaj|sosyal medya|telefon|tıkla)/u, 'click'],
  [/(?<!\p{L})(ödül|alkış|birinci oldu|rekor|zafer)/u, 'chime'],
]
/** Elle eklenecek sesler için çizelgede bırakılan yer. */
const HAND_ROOM = 12
const spread = <T,>(list: T[], n: number): T[] => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]!))
const CALM_SOUND: Partial<Record<Sfx, Sfx>> = { page: 'page' }

/** i. klibe geçişin ortası. */
const cutMs = (d: Timed, i: number): number => timeline(d.clips).starts[i]! + overlapMs(d.clips[i - 1]!, d.clips[i]!) / 2
const soundAt = (sfx: Sfx, cut: number, volume: number, auto: boolean): AudioItem => ({ id: newItemId(), kind: 'sfx', assetId: null, music: null, sfx, text: null, startMs: Math.max(0, Math.round(cut - SFX_PEAK_MS[sfx])), endMs: null, volume, fade: false, ...(auto ? { auto: true as const } : {}) })
const hits = (a: AudioItem, cut: number, near: number) => a.kind === 'sfx' && !!a.sfx && Math.abs(a.startMs + SFX_PEAK_MS[a.sfx] - cut) < near

/** Bu geçişte duyulan ses efekti. */
export const cutSound = (d: Timed, i: number): AudioItem | null => (i > 0 && d.clips[i] ? d.audio.find((a) => hits(a, cutMs(d, i), 600)) ?? null : null)
export function setCutSound(d: Timed, i: number, sfx: Sfx | null): Timed {
  if (i < 1 || !d.clips[i]) return d
  const old = cutSound(d, i)
  const audio = d.audio.filter((a) => a !== old)
  return { ...d, audio: sfx && audio.length < MAX_AUDIO ? [...audio, soundAt(sfx, cutMs(d, i), old?.volume ?? SFX_VOLUME, false)] : audio }
}

const lower = (s: string) => s.toLocaleLowerCase('tr').replace(/^[«“"'\s]+/, '')
const isLine = (x: TextItem) => x.style === 'altyazi' && !x.sticker && !x.preset

export function planNarration(d: Timed, assets: EditAsset[], o: { grave: boolean; sound: boolean }): { d: Timed; transitions: number; sounds: number } {
  const lines = d.texts.filter(isLine).sort((a, b) => a.startMs - b.startMs)
  const tl = timeline(d.clips)
  let turn = 0
  const picks = d.clips.map((c, i): { transition: Transition; sfx: Sfx | null } => {
    const prev = d.clips[i - 1]
    const cut = { transition: 'none' as Transition, sfx: null }
    // aynı görüntünün parçaları arasında geçiş olmaz
    if (!prev || prev.assetId === c.assetId || (c.slot && prev.slot?.key === c.slot.key)) return cut
    const at = tl.starts[i]!
    const said = lines.filter((x) => Math.abs(x.endMs - at) < NEAR_MS).at(-1)
    const next = lines.find((x) => x.startMs >= at - NEAR_MS)
    const ended = !!said && /[.!?…][»”"')]*$/.test(said.text.trim())
    if (c.slot && prev.slot && c.slot.part !== prev.slot.part) return { transition: 'fadeblack', sfx: 'impact' }
    if (ended && next && TURN.test(lower(next.text))) return { transition: o.grave ? 'fade' : 'hblur', sfx: 'impact' }
    if (ended && said.text.includes('?')) return { transition: 'fade', sfx: 'riser' }
    const kind = c.slot?.kind ?? ''
    if (PAPER.includes(kind)) return { transition: 'fade', sfx: 'page' }
    if (DRAWN.includes(kind)) return { transition: o.grave ? 'fade' : 'smoothleft', sfx: 'soft-air' }
    if (lines.length) return ended ? { transition: 'fade', sfx: 'soft-air' } : cut
    // altyazı yok: görüntüler dönüşümlü
    turn++
    return o.grave ? { transition: 'fade', sfx: null } : { transition: (['fade', 'smoothleft', 'zoomin', 'fade'] as const)[turn % 4]!, sfx: (['soft-air', 'whoosh-down', 'whoosh-up', null] as const)[turn % 4]! }
  })
  const clips = holdTiming(d.clips, d.clips.map((c, i) => ({ ...c, transition: picks[i]!.transition })), assets)
  const kept = d.audio.filter((a) => !a.auto)
  const out: Timed = { ...d, clips, audio: kept }
  const added: AudioItem[] = []
  if (o.sound) {
    const cuts = picks.flatMap((x, i) => (x.sfx ? [{ sfx: o.grave ? (CALM_SOUND[x.sfx] ?? 'soft-air') : x.sfx, cut: cutMs(out, i), strong: x.sfx === 'impact' }] : []))
    const words = lines.flatMap((l) => {
      const text = lower(l.text)
      const found = SAID.flatMap(([re, sfx]) => { const at = text.search(re); return at < 0 || (o.grave && !CALM_SOUND[sfx]) ? [] : [{ sfx, at }] }).sort((a, b) => a.at - b.at)[0]
      return found ? [{ sfx: found.sfx, cut: l.startMs + ((l.endMs - l.startMs) * found.at) / Math.max(1, text.length), strong: false }] : []
    })
    // güçlü anlar önce yerini alır, sonra anlatımdaki sözler, kalanlar aralara; yer yetmezse videonun tamamına eşit dağılır
    for (const list of [cuts.filter((c) => c.strong), words, cuts.filter((c) => !c.strong)]) {
      const fit: AudioItem[] = []
      for (const x of list) {
        if ([...kept, ...added, ...fit].some((a) => hits(a, x.cut, SOUND_GAP_MS))) continue
        fit.push(soundAt(x.sfx, x.cut, o.grave ? 0.2 : x.strong ? 0.4 : 0.28, true))
      }
      added.push(...spread(fit, Math.max(0, MAX_AUDIO - HAND_ROOM - kept.length - added.length)))
    }
  }
  return { d: { ...out, audio: [...kept, ...added.sort((a, b) => a.startMs - b.startMs)] }, transitions: picks.filter((x) => x.transition !== 'none').length, sounds: added.length }
}
