/**
 * HAREKET DİLİ — sahnelerin kamera hareketi ve geçişi habere göre (pure, browser-safe).
 *
 * Fotoğraf / çizim sahneleri artık yalnız yavaş kaymaz: haber türüne göre yakınlaşır, uzaklaşır,
 * hızla «vurur» (punch zoom), yana kayar; geçişler de türe göre değişir (kayarak, beyaz flaş,
 * karararak). Geçiş süresi her pakette aynıdır (XF), zaman çizelgesi değişmez.
 */
import type { StoryStyle } from './storyProject'

export const MOTION_PACKS = ['otomatik', 'sakin', 'canli', 'sert', 'dosya', 'agir', 'spor'] as const
export type MotionPack = (typeof MOTION_PACKS)[number]
export type ResolvedPack = Exclude<MotionPack, 'otomatik'>
export const isMotionPack = (v: unknown): v is MotionPack => typeof v === 'string' && (MOTION_PACKS as readonly string[]).includes(v)

export const MOTION_INFO: Record<MotionPack, { label: string; hint: string }> = {
  otomatik: { label: 'Otomatik (türe göre)', hint: 'Video türüne ve haberin hassasiyetine göre aşağıdakilerden biri seçilir' },
  sakin: { label: 'Sakin', hint: 'Yavaş kayma, yumuşak geçiş — belgesel, tarih, gezi' },
  canli: { label: 'Canlı', hint: 'Yakınlaş / uzaklaş, yana itme geçişleri — günlük haber, bilgi, magazin' },
  sert: { label: 'Son dakika (sert)', hint: 'Hızlı vuruş yakınlaşması, beyaz flaş, sert kayma — son dakika' },
  dosya: { label: 'Dosya / soruşturma', hint: 'Vuruş yakınlaşması, kayarak ve karararak geçiş — iddia, yolsuzluk, araştırma' },
  agir: { label: 'Ağır haber', hint: 'Çok yavaş yakınlaşma, karararak geçiş — vefat, afet, ağır kaza' },
  spor: { label: 'Spor', hint: 'Hızlı yana kaydırma, vuruş, enerjik geçiş — maç, transfer' },
}

/** Kamera hareketi (fotoğraf / çizim sahnesi). */
export const STILL_MOVES = ['drift', 'zoomIn', 'zoomOut', 'punch', 'panL', 'panR', 'slowZoom'] as const
export type StillMove = (typeof STILL_MOVES)[number]
export const isStillMove = (v: unknown): v is StillMove => typeof v === 'string' && (STILL_MOVES as readonly string[]).includes(v)
export const MOVE_LABEL: Record<StillMove, string> = {
  drift: 'Yavaş kayma',
  zoomIn: 'Yakınlaş',
  zoomOut: 'Uzaklaş',
  punch: 'Vuruş (hızlı yakınlaşma)',
  panL: 'Sola kaydır',
  panR: 'Sağa kaydır',
  slowZoom: 'Çok yavaş yakınlaşma',
}

/** ffmpeg xfade geçişleri (yalnız bu liste kullanılır). */
export const TRANSITIONS = ['fade', 'slideleft', 'slideup', 'smoothleft', 'smoothup', 'wipeleft', 'fadeblack', 'fadewhite', 'zoomin'] as const
export type Transition = (typeof TRANSITIONS)[number]
export const isTransition = (v: unknown): v is Transition => typeof v === 'string' && (TRANSITIONS as readonly string[]).includes(v)

const PACK: Record<ResolvedPack, { moves: StillMove[]; trans: Transition[] }> = {
  sakin: { moves: ['drift'], trans: ['fade'] },
  canli: { moves: ['zoomIn', 'drift', 'zoomOut', 'panL'], trans: ['smoothleft', 'fade', 'slideup', 'fade'] },
  sert: { moves: ['punch', 'zoomIn', 'punch', 'panL'], trans: ['fadewhite', 'slideleft', 'wipeleft', 'fadewhite'] },
  dosya: { moves: ['punch', 'zoomIn', 'panL', 'zoomOut'], trans: ['slideleft', 'fadeblack', 'smoothleft', 'slideleft'] },
  agir: { moves: ['slowZoom'], trans: ['fadeblack'] },
  spor: { moves: ['panL', 'punch', 'panR', 'zoomIn'], trans: ['slideleft', 'zoomin', 'smoothup', 'slideleft'] },
}

const CALM: StoryStyle[] = ['belgesel', 'tarih', 'gezi', 'saglik', 'paper', 'doodle', 'dark', 'photo']

/** «Otomatik»: ağır haber › tür. */
export function resolvePack(p: { motion?: MotionPack | null; style: StoryStyle; gravity?: 'agir' | null }): ResolvedPack {
  if (p.gravity === 'agir') return 'agir'
  if (p.motion && p.motion !== 'otomatik') return p.motion
  if (p.style === 'spor') return 'spor'
  if (p.style === 'dosya') return 'dosya'
  if (CALM.includes(p.style)) return 'sakin'
  return 'canli'
}

export function stillMoveFor(pack: ResolvedPack, index: number, override?: StillMove | null): StillMove {
  if (override && pack !== 'agir') return override
  const m = PACK[pack].moves
  return m[index % m.length]!
}

/** Sahne i'ye gelirken kullanılan geçiş (i ≥ 1). */
export function transitionFor(pack: ResolvedPack, index: number): Transition {
  const t = PACK[pack].trans
  return t[(index - 1 + t.length) % t.length]!
}
