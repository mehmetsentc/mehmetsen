/** Senaryo sahneleri ve çekim listesi (saf): hangi görüntü, ne zaman, nereden; kurgu önerisi. */
import { MUSIC_LABEL, MUSIC_PRESETS, SFX, SFX_LABEL, TRANSITION_LABEL, TRANSITIONS } from '@/lib/edit/editProject'
import { VIDEO_EFFECTS } from '@/lib/edit/videoEffects'

export const SHOT_KINDS = ['PHOTO', 'VIDEO', 'DOCUMENT', 'SCREENSHOT', 'MAP', 'CHART', 'TIMELINE', 'REPRESENTATIVE'] as const
export type ShotKind = (typeof SHOT_KINDS)[number]
export const SHOT_LABEL: Record<ShotKind, string> = { PHOTO: 'Fotoğraf', VIDEO: 'Video', DOCUMENT: 'Belge', SCREENSHOT: 'Ekran görüntüsü', MAP: 'Harita', CHART: 'Grafik', TIMELINE: 'Zaman çizgisi', REPRESENTATIVE: 'Temsilî görüntü' }
/** Gerçeği varsa o konmalı; yoksa yer yazı kartı ya da temsilî sahneyle dolar, taklidi yapılmaz. */
export const REAL_ONLY: Record<string, string> = { DOCUMENT: 'Elinizde belgenin gerçeği varsa dosyanızdan ekleyin; yoksa yazı kartı ya da temsilî görsel konur.', SCREENSHOT: 'Elinizde gerçek ekran görüntüsü varsa dosyanızdan ekleyin; yoksa yazı kartı ya da temsilî görsel konur.' }
/** Tek Claude çağrısında planlanan görüntü sayısı: yanıt, ağ süresi dolmadan gelsin. */
export const PLAN_BATCH = 20

/** Kurgu motorunda gerçekten bulunan, haber diline uyan efektler. */
export const SCENE_EFFECTS = ['none', 'yavas-zoom', 'zoom-vurus', 'flas-giris', 'kamera-flasi', 'film-greni', 'eski-film', 'siyah-beyaz-dram', 'sinema-bandi', 'bulanik-sansur', 'gece-mavisi', 'glitch', 'deprem', 'polis-isigi', 'yagmur'] as const
export const SCENE_SOUNDS = ['none', ...SFX] as const
export { MUSIC_PRESETS, TRANSITIONS }

/** Editörün bu içerik için yüklediği dosya. İçerikte ortak havuzda durur; görüntü satırı yalnız kimliğini tutar. */
export type Media = { id: string; kind: 'image' | 'video'; url: string; name: string; durationMs: number | null }
/** Uzun senaryonun çekim listesi sığmalı (10 dk ≈ 98 görüntü); Kurgu projesi 200 medya alır, kapak ve kartlara pay kalır. */
export const MEDIA_MAX = 180
export const MEDIA_ACCEPT = { 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'video/mp4': 'video', 'video/quicktime': 'video', 'video/webm': 'video' } as const
export type Shot = { kind: string; add: string; find: string; source: string | null; at: string; media?: string; /** Claude'un listesinde yoktu, editör ekledi */ own?: boolean }
export type Scene = { part: string; text: string; title?: string; /** ekranda yazacak kısa metin; okunmaz */ screen?: string; /** editörün bölüm notu; okunmaz, ekrana yazılmaz */ note?: string; shots?: Shot[]; transition?: string; effect?: string; sound?: string; music?: string; /** eski senaryolar */ visual?: string; visualKind?: string }

const OLD_KIND: Record<string, ShotKind> = { SOURCE_IMAGE: 'PHOTO', DOCUMENT: 'DOCUMENT', CHART: 'CHART', TIMELINE: 'TIMELINE' }
export const shotsOf = (s: Scene): Shot[] => s.shots ?? (s.visual ? [{ kind: OLD_KIND[s.visualKind ?? ''] ?? 'REPRESENTATIVE', add: s.visual, find: '', source: null, at: '' }] : [])

const label = (m: Record<string, string>, k?: string | null) => (k && k !== 'none' ? m[k] ?? null : null)
export const EFFECT_LABEL: Record<string, string> = Object.fromEntries(VIDEO_EFFECTS.map((e) => [e.id, e.label]))
/** Ekranda okunacak kurgu: yalnız seçilmiş olanlar. */
export function editNotes(s: { transition?: string; effect?: string | null; sound?: string | null; music?: string | null }): Array<[string, string]> {
  const all: Array<[string, string | null]> = [['Geçiş', label(TRANSITION_LABEL, s.transition)], ['Görüntü efekti', label(EFFECT_LABEL, s.effect)], ['Ses efekti', label(SFX_LABEL, s.sound)], ['Müzik', label(MUSIC_LABEL, s.music)]]
  return all.filter((x): x is [string, string] => !!x[1])
}

export type TimedShot = Shot & { startMs: number; endMs: number }
export type TimedScene = { scene: Scene; startMs: number; endMs: number; shots: TimedShot[] }
/** Süre, metnin uzunluğuna göre dağıtılır; her görüntü, "at" sözcükleri söylenirken girer. Sözcük metinde yoksa kalan süre eşit bölünür. `marks`: bölümlerin seste ölçülen başlangıçları. */
export function timeScenes(scenes: Scene[], totalMs: number, marks?: number[] | null): TimedScene[] {
  const at0 = marks?.length === scenes.length ? marks : null
  const chars = scenes.reduce((n, s) => n + s.text.length, 0) || 1
  let from = 0
  return scenes.map((scene, n) => {
    const startMs = at0 ? at0[n]! : Math.round((from / chars) * totalMs)
    from += scene.text.length
    const endMs = at0 ? (at0[n + 1] ?? totalMs) : Math.round((from / chars) * totalMs)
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
/** Bölümdeki her görüntünün süresi. Sözcükler birbirine çok yakınsa süre eşit bölünür ki hiçbir görüntü göz kırpması kadar kalmasın. */
export function slotTimes(t: TimedScene): number[] {
  const total = Math.max(MIN_SHOW_MS, t.endMs - t.startMs)
  const ms = t.shots.map((s) => s.endMs - s.startMs)
  return ms.some((x) => x < MIN_SHOW_MS) ? ms.map(() => total / ms.length) : ms
}
/** Bölümde gerçekten gösterilecek dosyalar ve süreleri. Eksik görüntünün süresi bir önceki dosyaya geçer; bölüm boş kalmaz. */
export function placements(t: TimedScene, media: Map<string, Media>): Array<{ shot: number; media: Media; ms: number }> {
  const has = t.shots.flatMap((s, shot) => { const m = s.media ? media.get(s.media) : undefined; return m ? [{ shot, media: m, at: s.startMs }] : [] })
  const total = Math.max(MIN_SHOW_MS, t.endMs - t.startMs)
  const at = has.map((x, i) => (i ? x.at : t.startMs))
  const ms = has.map((_, i) => (i + 1 < at.length ? at[i + 1]! : t.startMs + total) - at[i]!)
  const even = ms.some((x) => x < MIN_SHOW_MS)
  return has.map((x, i) => ({ shot: x.shot, media: x.media, ms: even ? total / has.length : ms[i]! }))
}
const MIN_SHOW_MS = 600
/** Kaynak, gösterileceği süreden kısaysa parçalara bölünür (video başa sarar). Son parça göz kırpması kadar kalmaz. */
export function pieces(ms: number, max: number): number[] {
  const out: number[] = []
  for (let left = ms; left > 0.5;) {
    let take = Math.min(left, max)
    const rest = left - take
    if (rest > 0 && rest < MIN_SHOW_MS) take = left >= 2 * MIN_SHOW_MS ? left - MIN_SHOW_MS : left / 2
    out.push(take)
    left -= take
  }
  return out
}
/** Çekim listesinin durumu: kaç görüntü istendi, kaçı eklendi. */
export function shotProgress(scenes: Scene[], media: Media[]): { total: number; ready: number } {
  const ids = new Set(media.map((m) => m.id))
  const all = scenes.flatMap(shotsOf)
  return { total: all.length, ready: all.filter((s) => s.media && ids.has(s.media)).length }
}
export const clock = (ms: number) => `${Math.floor(Math.round(ms / 1000) / 60)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}`

export type SectionEdit = { title: string; screen: string; note?: string; /** önceki sürümdeki sırası; yeni bölümde null */ from: number | null }
/** Bölüm editöründen gelen kayıt: her bölüm hangi eski bölümden geldiğini söyler; çekim listesi ve kurgu seçimi onunla taşınır. */
export function applySections(old: Scene[], parts: string[], sections: SectionEdit[]): Scene[] {
  const taken = new Set<number>()
  return parts.map((text, i) => {
    const e = sections[i]!
    const s = e.from !== null && !taken.has(e.from) ? old[e.from] : undefined
    if (s) taken.add(e.from!)
    const { title: _t, screen: _s, note: _n, ...rest } = s ?? { part: i === 0 ? 'HOOK' : i === parts.length - 1 ? 'CLOSING' : 'EXPLAIN', shots: [] }
    return { ...rest, text, ...(e.title.trim() ? { title: e.title.trim() } : {}), ...(e.screen.trim() ? { screen: e.screen.trim() } : {}), ...(e.note?.trim() ? { note: e.note.trim() } : {}) }
  })
}
/** AI yeni sürüm yazınca editörün ekran metni ve notu kaybolmaz: metni aynı kalan bölüme, sayı aynıysa sıradaki bölüme geçer. */
export function keepEditorFields(old: Scene[], next: Scene[]): Scene[] {
  return next.map((s, i) => {
    const o = old.find((x) => x.text === s.text) ?? (old.length === next.length ? old[i] : undefined)
    return { ...s, ...(o?.screen && !s.screen ? { screen: o.screen } : {}), ...(o?.note && !s.note ? { note: o.note } : {}) }
  })
}
/** Metin elle düzenlenince: değişmeyen paragraf kendi planını korur; değişen, sayı aynıysa sıradaki planı alır; yenisi plansız başlar. */
export function mergeScenes(old: Scene[], parts: string[]): Scene[] {
  const free = [...old]
  const same = parts.map((t) => { const i = free.findIndex((s) => s.text === t); return i < 0 ? null : free.splice(i, 1)[0]! })
  return parts.map((text, i) => {
    const s = same[i] ?? (old.length === parts.length && free.includes(old[i]!) ? old[i]! : null)
    return s ? { ...s, text } : { part: i === 0 ? 'HOOK' : i === parts.length - 1 ? 'CLOSING' : 'EXPLAIN', text, shots: [] }
  })
}

export function shotListText(title: string, scenes: TimedScene[], partName: (p: string) => string, sourceName: (id: string) => string | null, notes: (s: Scene) => Array<[string, string]> = editNotes): string {
  return [title, ...scenes.map((x, i) => [
    `\n${i + 1}. ${x.scene.title || partName(x.scene.part)} (${clock(x.startMs)}–${clock(x.endMs)})`,
    x.scene.text,
    ...x.shots.map((s) => { const src = s.source ? sourceName(s.source) : null; return `[ ] ${clock(s.startMs)} ${SHOT_LABEL[s.kind as ShotKind] ?? s.kind}: ${s.add}${s.find ? ` Nereden: ${s.find}` : ''}${src ? ` Kaynak: ${src}` : ''}` }),
    ...notes(x.scene).map(([k, v]) => `${k}: ${v}`),
  ].join('\n'))].join('\n')
}
