/**
 * HİKÂYE → KURGU: sahne sahne hazırlanan video, çizelgeli düzenleyicide aynı sıra, metin ve görüntüyle açılır.
 * Anlatım sesi hikâyede ancak üretimde oluşur; burada ses eklenmez, kullanıcı Kurgu'nun «Ses» aracından seslendirir.
 */
import { createHash } from 'node:crypto'
import { revOf } from '@/lib/drafts/editRev'
import { defaultClip, MAX_TOTAL_MS, type AudioItem, type EditAsset, type TextItem, type VideoClip } from '@/lib/edit/editProject'
import { estimateSeconds, type StoryProject } from './storyProject'

const hex = (s: string, n: number) => createHash('sha1').update(s).digest('hex').slice(0, n)
/** Aynı sürüm ikinci kez açılırsa yeni kopya çıkmaz; hikâye değiştiyse yeni proje oluşur. */
export const storyEditId = (p: Pick<StoryProject, 'id' | 'edit' | 'plannedAt'>, uid: string) => `ep${hex(`${p.id}:${revOf(p)}:${p.plannedAt ?? 0}:${uid}`, 16)}`

export type StoryEditDraft = { assets: EditAsset[]; clips: VideoClip[]; texts: TextItem[]; audio: AudioItem[] }

/** `videos`: kütüphane videolarının dosya adresi (sunucu çözer). Görüntüsü olmayan sahne, önceki sahnenin görüntüsünde kalır. */
export function storyToEdit(p: StoryProject, videos: ReadonlyMap<string, string>, now: number): { ok: true; value: StoryEditDraft } | { ok: false; message: string } {
  const assets = new Map<string, EditAsset>()
  const https = (u: string | null | undefined): u is string => !!u && /^https:\/\//.test(u)
  const add = (key: string, a: Omit<EditAsset, 'id' | 'addedAt'>) => {
    if (!assets.has(key)) assets.set(key, { ...a, id: hex(`${p.id}:${key}`, 10), addedAt: now } as EditAsset)
    return assets.get(key)!
  }
  const visual = p.scenes.map((s): { asset: EditAsset; inMs: number } | null => {
    const v = s.visual
    if (v.kind === 'ai') return https(v.imageUrl) ? { asset: add(`ai:${s.id}`, { kind: 'image', source: 'upload', url: v.imageUrl, name: 'AI çizimi', durationMs: null, posterUrl: v.imageUrl }), inMs: 0 } : null
    if (v.kind !== 'asset') return null
    const a = p.assets.find((x) => x.id === v.assetId)
    if (!a) return null
    const url = a.kind === 'video' ? (a.source === 'library' ? videos.get(a.ref) : a.ref) : a.source === 'news' ? a.ref : a.previewUrl
    if (!https(url)) return null
    return { asset: add(a.id, { kind: a.kind, source: a.source, url, name: a.name, durationMs: a.durationMs, posterUrl: a.previewUrl, ...(a.source === 'library' ? { libraryId: a.ref } : {}) }), inMs: a.kind === 'video' ? v.offsetMs : 0 }
  })
  const first = visual.find(Boolean)
  if (!first) return { ok: false, message: 'Önce en az bir sahneye fotoğraf ya da video ekleyin' }
  const clips: VideoClip[] = []
  const texts: TextItem[] = []
  let at = 0
  let last = first
  p.scenes.forEach((s, i) => {
    last = visual[i] ?? last
    const room = last.asset.durationMs ? Math.max(1000, last.asset.durationMs - last.inMs) : Infinity
    const want = Math.round(Math.max(1.6, estimateSeconds([s])) * 1000)
    const len = Math.min(want, room, MAX_TOTAL_MS - at)
    if (len < 500) return
    clips.push({ ...defaultClip(last.asset, hex(`${p.id}:c:${s.id}`, 10)), inMs: last.inMs, outMs: last.inMs + len, volume: 1, mute: !s.keepAudio, fit: 'cover' })
    const put = (key: string, text: string | null | undefined, style: TextItem['style'], y: number, size: number) => {
      if (text?.trim()) texts.push({ id: hex(`${p.id}:${key}:${s.id}`, 10), text: text.trim().slice(0, 300), startMs: at, endMs: at + len, style, x: 0.5, y, size, color: '#FFFFFF' })
    }
    put('h', s.headline, 'baslik', 0.24, 84)
    put('t', s.text, 'altyazi', 0.72, 54)
    at += len
  })
  const audio: AudioItem[] = p.music && p.music !== 'none' && !p.musicTrackId
    ? [{ id: hex(`${p.id}:m`, 10), kind: 'music', assetId: null, music: p.music, text: null, startMs: 0, endMs: null, volume: 0.25, fade: true }]
    : []
  return { ok: true, value: { assets: [...assets.values()], clips, texts, audio } }
}
