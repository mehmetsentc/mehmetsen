/** Senaryo sahneleri ve çekim listesi (saf): hangi görüntü, ne zaman, nereden; kurgu önerisi. */
import { MUSIC_LABEL, MUSIC_PRESETS, TRANSITION_LABEL, TRANSITIONS } from '@/lib/edit/editProject'
import { VIDEO_EFFECTS } from '@/lib/edit/videoEffects'

export const SHOT_KINDS = ['PHOTO', 'VIDEO', 'DOCUMENT', 'SCREENSHOT', 'MAP', 'CHART', 'TIMELINE', 'REPRESENTATIVE'] as const
export type ShotKind = (typeof SHOT_KINDS)[number]
export const SHOT_LABEL: Record<ShotKind, string> = { PHOTO: 'Fotoğraf', VIDEO: 'Video', DOCUMENT: 'Belge', SCREENSHOT: 'Ekran görüntüsü', MAP: 'Harita', CHART: 'Grafik', TIMELINE: 'Zaman çizgisi', REPRESENTATIVE: 'Temsilî görüntü' }
/** Kurgu motorunda gerçekten bulunan, haber diline uyan efektler. */
export const SCENE_EFFECTS = ['none', 'yavas-zoom', 'zoom-vurus', 'flas-giris', 'kamera-flasi', 'film-greni', 'eski-film', 'siyah-beyaz-dram', 'sinema-bandi', 'bulanik-sansur', 'gece-mavisi', 'glitch', 'deprem', 'polis-isigi', 'yagmur'] as const
/** Depodaki ses dosyaları: assets/audio/broadcast. */
export const SCENE_SOUNDS = ['none', 'whoosh-up', 'whoosh-down', 'click'] as const
export const SOUND_LABEL: Record<(typeof SCENE_SOUNDS)[number], string> = { none: 'Yok', 'whoosh-up': 'Yükselen geçiş sesi', 'whoosh-down': 'Alçalan geçiş sesi', click: 'Tık sesi' }
export { MUSIC_PRESETS, TRANSITIONS }

export type Shot = { kind: string; add: string; find: string; source: string | null; at: string }
export type Scene = { part: string; text: string; title?: string; shots?: Shot[]; transition?: string; effect?: string; sound?: string; music?: string; /** eski senaryolar */ visual?: string; visualKind?: string }

const OLD_KIND: Record<string, ShotKind> = { SOURCE_IMAGE: 'PHOTO', DOCUMENT: 'DOCUMENT', CHART: 'CHART', TIMELINE: 'TIMELINE' }
export const shotsOf = (s: Scene): Shot[] => s.shots ?? (s.visual ? [{ kind: OLD_KIND[s.visualKind ?? ''] ?? 'REPRESENTATIVE', add: s.visual, find: '', source: null, at: '' }] : [])

const label = (m: Record<string, string>, k?: string) => (k && k !== 'none' ? m[k] ?? null : null)
const EFFECT_LABEL = Object.fromEntries(VIDEO_EFFECTS.map((e) => [e.id, e.label]))
/** Ekranda okunacak kurgu önerisi: yalnız seçilmiş olanlar. */
export function editNotes(s: Scene): Array<[string, string]> {
  const all: Array<[string, string | null]> = [['Geçiş', label(TRANSITION_LABEL, s.transition)], ['Görüntü efekti', label(EFFECT_LABEL, s.effect)], ['Ses efekti', label(SOUND_LABEL, s.sound)], ['Müzik', label(MUSIC_LABEL, s.music)]]
  return all.filter((x): x is [string, string] => !!x[1])
}

export type TimedShot = Shot & { startMs: number; endMs: number }
export type TimedScene = { scene: Scene; startMs: number; endMs: number; shots: TimedShot[] }
/** Süre, metnin uzunluğuna göre dağıtılır; her görüntü, "at" sözcükleri söylenirken girer. Sözcük metinde yoksa kalan süre eşit bölünür. */
export function timeScenes(scenes: Scene[], totalMs: number): TimedScene[] {
  const chars = scenes.reduce((n, s) => n + s.text.length, 0) || 1
  let from = 0
  return scenes.map((scene) => {
    const startMs = Math.round((from / chars) * totalMs)
    from += scene.text.length
    const endMs = Math.round((from / chars) * totalMs)
    const list = shotsOf(scene)
    const low = scene.text.toLocaleLowerCase('tr')
    let cursor = 0
    const at = list.map((s, i) => {
      if (!i) return 0
      const k = s.at ? low.indexOf(s.at.toLocaleLowerCase('tr'), cursor) : -1
      if (k > cursor) cursor = k
      return k > 0 && k === cursor ? k / (low.length || 1) : null
    })
    // Konumu bilinmeyen görüntüler, bilinen iki komşusunun arasına eşit yerleşir.
    for (let i = 1; i < at.length; i++) {
      if (at[i] !== null) continue
      const next = at.findIndex((x, n) => n > i && x !== null)
      const end = next < 0 ? 1 : at[next]!
      at[i] = at[i - 1]! + (end - at[i - 1]!) / ((next < 0 ? at.length : next) - i + 1)
    }
    const ms = (r: number) => Math.round(startMs + r * (endMs - startMs))
    return { scene, startMs, endMs, shots: list.map((s, i) => ({ ...s, startMs: ms(at[i]!), endMs: i + 1 < at.length ? ms(at[i + 1]!) : endMs })) }
  })
}
export const clock = (ms: number) => `${Math.floor(Math.round(ms / 1000) / 60)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}`

/** Metin elle düzenlenince: değişmeyen paragraf kendi planını korur; değişen, sayı aynıysa sıradaki planı alır; yenisi plansız başlar. */
export function mergeScenes(old: Scene[], parts: string[]): Scene[] {
  const free = [...old]
  const same = parts.map((t) => { const i = free.findIndex((s) => s.text === t); return i < 0 ? null : free.splice(i, 1)[0]! })
  return parts.map((text, i) => {
    const s = same[i] ?? (old.length === parts.length && free.includes(old[i]!) ? old[i]! : null)
    return s ? { ...s, text } : { part: i === 0 ? 'HOOK' : i === parts.length - 1 ? 'CLOSING' : 'EXPLAIN', text, shots: [] }
  })
}

export function shotListText(title: string, scenes: TimedScene[], partName: (p: string) => string, sourceName: (id: string) => string | null): string {
  return [title, ...scenes.map((x, i) => [
    `\n${i + 1}. ${x.scene.title || partName(x.scene.part)} (${clock(x.startMs)}–${clock(x.endMs)})`,
    x.scene.text,
    ...x.shots.map((s) => { const src = s.source ? sourceName(s.source) : null; return `[ ] ${clock(s.startMs)} ${SHOT_LABEL[s.kind as ShotKind] ?? s.kind}: ${s.add}${s.find ? ` Nereden: ${s.find}` : ''}${src ? ` Kaynak: ${src}` : ''}` }),
    ...editNotes(x.scene).map(([k, v]) => `${k}: ${v}`),
  ].join('\n'))].join('\n')
}
