/**
 * GÖRÜNTÜ YERLERİ — senaryonun istediği her görüntü çizelgede baştan yerini alır (saf, tarayıcıda da çalışır).
 * Boş yer, `source: 'slot'` medyasını taşıyan gerçek bir kliptir. Dolunca süresi değişmez; ses ve altyazı kaymaz.
 * Aynı `slot.key` ile yan yana duran klipler tek yerdir (kısa video yinelenir, uzun yer parçalanır).
 */
import { clipMs, CUT_MS, MIN_CLIP_MS, newItemId, overlapMs, timeline, type EditAsset, type VideoClip } from './editProject'

export interface ClipSlot {
  key: string
  /** çekim türü (mercek/shots.ts › SHOT_KINDS) */
  kind: string
  /** ne gösterilecek */
  add: string
  /** nereden bulunur */
  find: string
  /** malzemedeki kaynağın adı */
  source: string | null
  /** senaryo bölümü */
  part: string
}
export interface SlotGroup { slot: ClipSlot; from: number; /** son klip (dahil) */ to: number }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
export function parseSlot(raw: unknown): ClipSlot | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (typeof o.key !== 'string' || !/^[a-z0-9]{4,16}$/.test(o.key) || typeof o.add !== 'string') return null
  return { key: o.key, kind: str(o.kind, 20), add: str(o.add, 300), find: str(o.find, 400), source: str(o.source, 160) || null, part: str(o.part, 160) }
}

/** Kurgu bir görseli en çok 60 sn gösterir. */
const IMAGE_MAX_MS = 59_000
/** Bundan kısa parça göz kırpması gibi kalır. */
const MIN_PIECE_MS = 600

export function slotGroups(clips: VideoClip[]): SlotGroup[] {
  const out: SlotGroup[] = []
  clips.forEach((c, i) => {
    if (!c.slot) return
    const last = out.at(-1)
    if (last && last.to === i - 1 && last.slot.key === c.slot.key) last.to = i
    else out.push({ slot: c.slot, from: i, to: i })
  })
  return out
}
const emptyIds = (assets: EditAsset[]) => new Set(assets.filter((a) => a.source === 'slot').map((a) => a.id))
export function emptySlots(clips: VideoClip[], assets: EditAsset[]): SlotGroup[] {
  const ids = emptyIds(assets)
  return slotGroups(clips).filter((g) => ids.has(clips[g.from]!.assetId))
}
/** Verilen yerden sonraki boş yer; sonda kalmadıysa baştan. */
export function nextEmpty(clips: VideoClip[], assets: EditAsset[], after: string | null): SlotGroup | null {
  const empty = emptySlots(clips, assets)
  const at = after ? (slotGroups(clips).find((g) => g.slot.key === after)?.from ?? -1) : -1
  return empty.find((g) => g.from > at) ?? empty[0] ?? null
}
export const findSlot = (clips: VideoClip[], key: string): SlotGroup | null => slotGroups(clips).find((g) => g.slot.key === key) ?? null
/** Yerin çizelgede kapladığı süre. */
export function slotMs(clips: VideoClip[], g: SlotGroup): number {
  let ms = 0
  for (let i = g.from; i <= g.to; i++) ms += clipMs(clips[i]!) - (i > g.from ? overlapMs(clips[i - 1]!, clips[i]!) : 0)
  return ms
}

/** Görüntüyü yerine koyar: yer kadar kesilir, kısaysa yinelenir. `fromMs`, videonun başlayacağı andır. */
export function fillSlot(clips: VideoClip[], key: string, asset: EditAsset, fromMs = 0): VideoClip[] {
  const g = findSlot(clips, key)
  if (!g || asset.kind === 'audio') return clips
  const total = slotMs(clips, g)
  const video = asset.kind === 'video'
  const length = video ? Math.max(MIN_PIECE_MS, asset.durationMs ?? total) : IMAGE_MAX_MS
  const start = video && fromMs + total <= length ? fromMs : 0
  const { effect, ...first } = clips[g.from]!
  const base: VideoClip = { ...first, assetId: asset.id, speed: 1, mute: video, volume: 1, crop: null, rotate: 0, flipH: false, scale: 1, posX: 0, posY: 0, ...(effect && !(video && effect === 'yavas-zoom') ? { effect } : {}) }
  const out: VideoClip[] = []
  for (let left = total; left > 0; ) {
    // Düz kesme de CUT_MS örtüşür; örtüşen pay parçaya eklenir ki toplam değişmesin.
    const lap = out.length ? CUT_MS : 0
    let take = Math.min(left, length - lap)
    const rest = left - take
    if (rest > 0 && rest < MIN_PIECE_MS) take = Math.max(MIN_PIECE_MS / 2, take - (MIN_PIECE_MS - rest))
    out.push({ ...base, id: out.length ? newItemId() : first.id, inMs: start, outMs: start + take + lap, ...(out.length ? { transition: 'none' as const } : {}) })
    left -= take
  }
  // Geçiş, kısa parçanın en çok yarısını örtebilir; doğan fark sondan başlayarak parçalara dağıtılır ki sonraki görüntüler kaymasın.
  const around = (mid: VideoClip[]) => timeline([...clips.slice(Math.max(0, g.from - 1), g.from), ...mid, ...clips.slice(g.to + 1, g.to + 2)]).total
  const wanted = around(clips.slice(g.from, g.to + 1))
  for (const piece of [...out].reverse()) {
    for (let k = 0; k < 14; k++) {
      const off = around(out) - wanted
      const to = Math.min(piece.inMs + length, Math.max(piece.inMs + MIN_CLIP_MS, piece.outMs - off))
      if (to === piece.outMs) break
      piece.outMs = to
    }
  }
  return [...clips.slice(0, g.from), ...out, ...clips.slice(g.to + 1)]
}
export function clearSlot(clips: VideoClip[], key: string, assets: EditAsset[]): VideoClip[] {
  const empty = assets.find((a) => a.source === 'slot')
  return empty ? fillSlot(clips, key, empty) : clips
}
/** Atla: önceki görüntü bu yerde de sürer (video kaldığı yerden). Önce hiç görüntü yoksa sonraki, o da yoksa projedeki ilk görsel. */
export function skipSlot(clips: VideoClip[], key: string, assets: EditAsset[]): VideoClip[] {
  const g = findSlot(clips, key)
  if (!g) return clips
  const ids = emptyIds(assets)
  const full = (c: VideoClip) => !ids.has(c.assetId)
  const before = clips.slice(0, g.from).reverse().find(full)
  const from = before ?? clips.slice(g.to + 1).find(full)
  const asset = from ? assets.find((a) => a.id === from.assetId) : assets.find((a) => a.kind === 'image' && a.source !== 'slot')
  if (!asset) return clips
  const next = fillSlot(clips, key, asset, before ? before.outMs : 0)
  return before && before === clips[g.from - 1] ? next.map((c, i) => (i === g.from ? { ...c, transition: 'none' as const } : c)) : next
}
export const fillEmpty = (clips: VideoClip[], assets: EditAsset[]): VideoClip[] => emptySlots(clips, assets).reduce((c, g) => skipSlot(c, g.slot.key, assets), clips)

/** Sese oturmuş projede klip kenarı: komşu klip aynı süreyi verir ya da alır, sonrakiler yerinde kalır. */
export function rollEdge(clips: VideoClip[], i: number, side: 'l' | 'r', dMs: number, assets: EditAsset[]): VideoClip[] {
  const a = side === 'l' ? i - 1 : i
  const left = clips[a]
  const right = clips[a + 1]
  if (!left || !right) return clips
  const kind = (c: VideoClip) => assets.find((x) => x.id === c.assetId)
  const lv = kind(left)
  const rv = kind(right)
  const grow = (lv?.kind === 'video' ? (lv.durationMs ?? left.outMs) : 60_000) - left.outMs
  const back = rv?.kind === 'video' ? right.inMs : 60_000 - right.outMs
  const min = Math.max(-(left.outMs - left.inMs - MIN_CLIP_MS) / left.speed, -back / right.speed)
  const max = Math.min(grow / left.speed, (right.outMs - right.inMs - MIN_CLIP_MS) / right.speed)
  const d = Math.min(Math.max(dMs, min), max)
  const l = { ...left, outMs: Math.round(left.outMs + d * left.speed) }
  const r = rv?.kind === 'video' ? { ...right, inMs: Math.round(right.inMs + d * right.speed) } : { ...right, outMs: Math.round(right.outMs - d * right.speed) }
  return clips.map((c, k) => (k === a ? l : k === a + 1 ? r : c))
}

/** İki yerin görüntüsünü değiştirir; süreler ve sıra aynı kalır. */
export function swapSlots(clips: VideoClip[], a: string, b: string, assets: EditAsset[]): VideoClip[] {
  const of = (key: string) => { const g = findSlot(clips, key); return g ? { clip: clips[g.from]!, asset: assets.find((x) => x.id === clips[g.from]!.assetId) } : null }
  const x = of(a)
  const y = of(b)
  if (a === b || !x?.asset || !y?.asset) return clips
  return fillSlot(fillSlot(clips, a, y.asset, y.asset.kind === 'video' ? y.clip.inMs : 0), b, x.asset, x.asset.kind === 'video' ? x.clip.inMs : 0)
}

/** Hız ya da geçiş değişince klibin çizelgedeki yeri korunur: gereken fark kaynaktan alınır, ses ve altyazı kaymaz. */
export function holdTiming(prev: VideoClip[], next: VideoClip[], assets: EditAsset[]): VideoClip[] {
  if (prev === next || prev.length !== next.length || prev.some((c, i) => c.id !== next[i]!.id)) return next
  if (prev.every((c, i) => c.speed === next[i]!.speed && c.transition === next[i]!.transition && c.transitionMs === next[i]!.transitionMs)) return next
  const tl = timeline(prev)
  return fitClips(next, [...tl.starts, tl.total], assets)
}
/** Klipleri verilen başlangıçlara oturtur (`marks`: her klibin başı ve en sonda bitiş). Fark kaynaktan alınır, yetmezse video yavaşlar. */
export function fitClips(clips: VideoClip[], marks: number[], assets: EditAsset[]): VideoClip[] {
  const out = [...clips]
  // sondan başa: örtüşme sonraki klibin son süresine bağlıdır
  for (let i = out.length - 1; i >= 0; i--) {
    const c = out[i]!
    const after = out[i + 1]
    const gap = marks[i + 1]! - marks[i]!
    let want = gap
    for (let k = 0; after && k < 3; k++) want = gap + overlapMs({ inMs: 0, outMs: want, speed: 1 }, after)
    if (want === clipMs(c)) continue
    const a = assets.find((x) => x.id === c.assetId)
    const max = a?.kind === 'video' ? (a.durationMs ?? c.outMs) : 60_000
    const src = Math.round(want * c.speed)
    out[i] = src > max ? { ...c, inMs: 0, outMs: max, speed: Math.max(0.25, max / want) } : { ...c, inMs: Math.min(c.inMs, max - src), outMs: Math.min(c.inMs, max - src) + src }
  }
  return out
}

/** Klip ikiye bölünür; ikinci yarı kendi görüntüsünü alabilen ayrı bir yerdir. `cut` kaynak zamanıdır. */
export function splitSlot(c: VideoClip, cut: number): [VideoClip, VideoClip] {
  const b: VideoClip = { ...c, id: newItemId(), inMs: cut, transition: 'none', animIn: 'none', ...(c.slot ? { slot: { ...c.slot, key: newItemId().toLowerCase().replace(/[^a-z0-9]/g, '').padEnd(8, '0').slice(0, 16) } } : {}) }
  return [{ ...c, outMs: cut, animOut: 'none' }, b]
}

/** 16 bit PCM WAV'ın dalga biçimi: `n` eşit parçanın en yüksek değeri, 0–z. */
export function wavPeaks(wav: Uint8Array, n = 1200): string {
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
  const count = Math.floor((wav.byteLength - 44) / 2)
  if (count < n) return ''
  const step = count / n
  const max = Array.from({ length: n }, (_, i) => {
    let m = 0
    for (let k = Math.floor(i * step); k < Math.floor((i + 1) * step); k += 8) m = Math.max(m, Math.abs(v.getInt16(44 + k * 2, true)))
    return m
  })
  const top = Math.max(...max)
  return top ? max.map((x) => Math.round((x / top) * 35).toString(36)).join('') : ''
}
