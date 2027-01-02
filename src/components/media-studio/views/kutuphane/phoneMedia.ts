/** Telefondaki kütüphane: video deposu, haber görselleri ve müzik deposu aynı satır biçimine çevrilir. Yalnız okur. */
import type { LibraryRow } from '@/app/admin/videos/VideoLibraryAdminClient'
import type { LibraryTrack } from '@/lib/reels/musicModel'

export type MediaKind = 'image' | 'video' | 'audio'
export type RightState = 'ok' | 'unknown'
export interface PhoneMedia {
  key: string
  kind: MediaKind
  title: string
  source: string
  thumb: string | null
  url: string | null
  durationMs: number | null
  bytes: number | null
  format: string | null
  right: RightState
  rightLabel: string
  /** Projeye eklenemiyorsa nedeni; sunucu da aynı denetimi yapar */
  blocked: string | null
  add: Record<string, unknown>
}
export interface NewsImage { newsId: string; title: string; imageUrl: string | null; category?: string | null; rightsOk?: boolean }

const RIGHTS: Record<string, string> = { OWNED: 'Bize ait', LICENSED: 'Lisanslı', PARTNER: 'İş ortağı', PERMISSION_GRANTED: 'İzin alındı', EMBED_ONLY: 'Yalnız gömme', RESTRICTED: 'Kısıtlı' }
const USABLE = new Set(['OWNED', 'LICENSED', 'PARTNER', 'PERMISSION_GRANTED'])
const READY = new Set(['READY', 'PROCESSING', 'PLAYBACK_READY'])
const extOf = (...v: Array<string | null | undefined>) => {
  for (const x of v) {
    const m = /\.([a-z0-9]{2,4})(?:[?#]|$)/i.exec(x ?? '')
    if (m) return m[1]!.toUpperCase()
  }
  return null
}

export function videoItem(r: LibraryRow): PhoneMedia {
  const ok = USABLE.has(r.rightsStatus)
  const url = r.playbackPublicUrl || r.originalPublicUrl || null
  return {
    key: `video:${r.id}`, kind: 'video', title: r.title || r.normalizedUrl || 'Adsız video', source: r.sourceName || r.sourceUsername || 'Video deposu',
    thumb: r.posterPublicUrl || r.thumbnailUrl || null, url, durationMs: r.durationMs ?? null, bytes: r.fileSizeBytes ?? null, format: extOf(url, r.originalStorageKey),
    right: ok ? 'ok' : 'unknown', rightLabel: RIGHTS[r.rightsStatus] ?? 'Hak belirsiz',
    blocked: !ok ? 'Yayın hakkı onaylı değil. Hak kaydı düzeltilmeden projeye eklenemez.' : !READY.has(r.status) ? 'Dosya henüz hazır değil.' : null,
    add: { kind: 'library', videoItemId: r.id },
  }
}
export function imageItem(n: NewsImage): PhoneMedia | null {
  if (!n.imageUrl) return null
  const ok = n.rightsOk === true
  return {
    key: `image:${n.newsId}`, kind: 'image', title: n.title, source: n.category ? `Haber · ${n.category}` : 'Haber', thumb: n.imageUrl, url: n.imageUrl, durationMs: null, bytes: null, format: extOf(n.imageUrl),
    right: ok ? 'ok' : 'unknown', rightLabel: ok ? 'Haberde izinli' : 'Hak belirsiz',
    blocked: ok ? null : 'Haberin kaynağı görsel kullanımına izin vermiyor ya da hakkı belirsiz.',
    add: { kind: 'news', newsId: n.newsId },
  }
}
export function audioItem(t: LibraryTrack): PhoneMedia {
  return {
    key: `audio:${t.id}`, kind: 'audio', title: t.name, source: t.origin ? 'Müzik deposu · yapay zekâ' : 'Müzik deposu', thumb: null, url: t.url, durationMs: t.durationMs || null, bytes: null, format: extOf(t.url, t.storagePath),
    right: 'ok', rightLabel: 'Depoda onaylı', blocked: t.active ? null : 'Parça müzik deposunda kapalı.', add: { kind: 'track', trackId: t.id },
  }
}

const fold = (s: string) => s.toLocaleLowerCase('tr-TR')
/** «Kullanılabilir»: hakkı kayıtlı ve dosyası hazır. «Belirsiz»: hakkı onaysız. */
const inRight = (m: PhoneMedia, r: RightState | 'all') => r === 'all' || (r === 'ok' ? !m.blocked : m.right === 'unknown')
/** Türler sırayla karışır: çok video varken görsel ve sesler aşağıda kaybolmaz. */
export function mixKinds(...groups: PhoneMedia[][]): PhoneMedia[] {
  const out: PhoneMedia[] = []
  for (let i = 0; groups.some((g) => i < g.length); i++) for (const g of groups) if (g[i]) out.push(g[i]!)
  return out
}
export function filterMedia(all: PhoneMedia[], f: { kind: MediaKind | 'all'; right: RightState | 'all'; q: string }): PhoneMedia[] {
  const words = fold(f.q).split(/\s+/).filter(Boolean)
  return all.filter((m) => (f.kind === 'all' || m.kind === f.kind) && inRight(m, f.right) && words.every((w) => fold(`${m.title} ${m.source}`).includes(w)))
}
