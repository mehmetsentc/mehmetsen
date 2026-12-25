/** Çekim listesine eklenen dosyalar. Metin değişmediği için sürüm artmaz ve onay düşmez; görüntüler Kurgu'da ayrıca görülür. */
import 'server-only'
import { getAdminStorage } from '@/lib/firebase/admin'
import { probeRemoteMedia } from '@/lib/media/localMedia'
import type { Meta } from './checks'
import { contentType } from './config'
import { getContent, type ContentRow } from './contents'
import { sniff } from './documents'
import { MIN_VIDEO_MS } from './media'
import { MEDIA_MAX, shotsOf, type Media, type Scene, type Shot } from './shots'
import { audit, fail, j, newId, rows, sql } from './store'

const BUCKETS = [process.env.FIREBASE_STORAGE_BUCKET, process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`]
export type Slot = { revision: number; scene: number; shot: number | null }

/** Yalnız bu kullanıcının bu içerik için kendi depomuza yüklediği dosya kabul edilir; başka adres hiç açılmaz. */
function ownFile(url: string, uid: string, cid: string): { bucket: string; path: string; kind: Media['kind'] } {
  const bad = () => fail('INVALID_URL', 400, 'Yüklenen dosyanın yeri geçersiz.')
  let m: RegExpExecArray | null
  let path: string
  try {
    const u = new URL(url)
    m = u.protocol === 'https:' && u.host === 'firebasestorage.googleapis.com' && !u.username ? /^\/v0\/b\/([^/]+)\/o\/([^/]+)$/.exec(u.pathname) : null
    path = m ? decodeURIComponent(m[2]!) : ''
  } catch { throw bad() }
  const kind = path.startsWith(`news-images/${uid}/mercek/${cid}/`) ? 'image' as const : path.startsWith(`news-videos/${uid}/mercek/${cid}/`) ? 'video' as const : null
  if (!m || !kind || path.includes('..') || !BUCKETS.includes(m[1])) throw bad()
  return { bucket: m[1]!, path, kind }
}

/** Aynı anda biten yüklemeler birbirini ezmez: kayıt, okunan hâl değişmediyse yazılır; değiştiyse yeniden denenir. */
async function change(cid: string, edit: (c: ContentRow) => Meta): Promise<ContentRow> {
  for (let i = 0; i < 8; i++) {
    const c = await getContent(cid)
    if (contentType(c.type)?.group !== 'VIDEO') throw fail('NOT_VIDEO', 409, 'Görüntü yalnız video senaryosuna eklenir.')
    if (c.state === 'ARCHIVED') throw fail('NOT_EDITABLE', 409, 'Arşivlenmiş içerik düzenlenemez.')
    const meta = edit(c)
    // Sürüm kaydı da güncellenir ki eski sürüme dönüldüğünde görüntüler yerinde olsun.
    const r = await rows(sql`WITH c AS (UPDATE mercek_contents SET meta = ${j(meta)}, updated_at = now() WHERE id = ${cid} AND revision = ${c.revision} AND meta = ${j(c.meta)} RETURNING id, revision, meta),
      v AS (UPDATE mercek_content_revisions r SET meta = c.meta FROM c WHERE r.content_id = c.id AND r.revision = c.revision)
      SELECT id FROM c`)
    if (r.length) return { ...c, meta }
  }
  throw fail('CONFLICT', 409, 'İçerik bu sırada değişti; yeniden deneyin.')
}
const withShots = (m: Meta, scene: number, edit: (s: Shot[]) => Shot[]): Meta => ({ ...m, scenes: m.scenes!.map((s, i): Scene => (i === scene ? { ...s, shots: edit(shotsOf(s)) } : s)) })
/** Yer hâlâ duruyorsa dosyayı koyar; satır verilmediyse bölüme yeni görüntü ekler. Yer yoksa null. */
function put(c: ContentRow, at: Slot, m: Media): Meta | null {
  const s = c.meta.scenes?.[at.scene]
  if (!s || c.revision !== at.revision || (at.shot !== null && !shotsOf(s)[at.shot])) return null
  return withShots(c.meta, at.scene, (l) => (at.shot === null ? [...l, { kind: m.kind === 'video' ? 'VIDEO' : 'PHOTO', add: m.name, find: '', source: null, at: '', media: m.id, own: true }] : l.map((x, i) => (i === at.shot ? { ...x, media: m.id, ...(x.own ? { add: m.name } : {}) } : x))))
}

export async function addMedia(cid: string, p: Slot & { url: string; name: string }, uid: string): Promise<{ placed: boolean }> {
  const f = ownFile(p.url, uid, cid)
  let durationMs: number | null = null
  if (f.kind === 'video') {
    const info = await probeRemoteMedia(p.url)
    if (!info || !info.width) throw fail('UNREADABLE', 422, 'Video okunamadı (bozuk ya da desteklenmeyen biçim).')
    if (info.durationMs < MIN_VIDEO_MS) throw fail('TOO_SHORT', 422, 'Video en az 1 saniye olmalı.')
    durationMs = info.durationMs
  } else {
    const [head] = await getAdminStorage().bucket(f.bucket).file(f.path).download({ start: 0, end: 63 })
    if (!sniff(head)?.startsWith('image/')) throw fail('UNREADABLE', 422, 'Görsel okunamadı. JPG, PNG ya da WEBP yükleyin.')
  }
  const m: Media = { id: newId('med'), kind: f.kind, url: p.url, name: p.name.slice(0, 80) || (f.kind === 'video' ? 'Video' : 'Fotoğraf'), durationMs }
  let placed = false
  const c = await change(cid, (x) => {
    if ((x.meta.media?.length ?? 0) >= MEDIA_MAX) throw fail('TOO_MANY', 409, `Bir içeriğe en çok ${MEDIA_MAX} dosya eklenir.`)
    const base = { ...x, meta: { ...x.meta, media: [...(x.meta.media ?? []), m] } }
    // Yükleme sürerken metin değiştiyse dosya kaybolmaz, havuzda bekler.
    const next = put(base, p, m)
    placed = !!next
    return next ?? base.meta
  })
  await audit({ actor: uid, action: 'content.media_add', type: 'content', id: cid, researchId: c.research_id, detail: { kind: m.kind, placed } })
  return { placed }
}

/** Havuzdaki dosyayı satıra koyar; `media` boşsa satırı boşaltır (editörün kendi eklediği satır tümüyle kalkar). */
export async function placeMedia(cid: string, p: Slot & { media: string | null }): Promise<void> {
  await change(cid, (c) => {
    const gone = () => fail('CONFLICT', 409, 'Senaryo bu sırada değişti; sayfayı yenileyin.')
    if (p.media) {
      const m = c.meta.media?.find((x) => x.id === p.media)
      const next = m ? put(c, p, m) : null
      if (!next) throw gone()
      return next
    }
    if (c.revision !== p.revision || p.shot === null || !shotsOf(c.meta.scenes?.[p.scene] ?? { part: '', text: '' })[p.shot]) throw gone()
    return withShots(c.meta, p.scene, (l) => l.flatMap((x, i) => { if (i !== p.shot) return [x]; if (x.own) return []; const { media: _, ...rest } = x; return [rest] }))
  })
}
/** Kurgu seçimleri: `auto` tüm videoyu, `scene` tek bölümü değiştirir. Metne dokunmadığı için onay düşmez. */
export async function setEditPlan(cid: string, p: { revision: number; auto?: boolean; scene?: number; look?: Required<Pick<Scene, 'transition' | 'effect' | 'sound' | 'music'>> }): Promise<void> {
  await change(cid, (c) => {
    if (c.revision !== p.revision || (p.scene !== undefined && !c.meta.scenes?.[p.scene])) throw fail('CONFLICT', 409, 'Senaryo bu sırada değişti; sayfayı yenileyin.')
    const { autoEdit, ...meta } = c.meta
    const off = p.auto === undefined ? autoEdit === false : !p.auto
    return { ...meta, ...(off ? { autoEdit: false as const } : {}), scenes: meta.scenes?.map((s, i) => (i === p.scene && p.look ? { ...s, ...p.look } : s)) }
  })
}
/** Listeden çıkarır. Dosya depodan silinmez: daha önce kurulan bir Kurgu projesi onu kullanıyor olabilir. */
export async function removeMedia(cid: string, mid: string, uid: string): Promise<void> {
  const c = await change(cid, (x) => ({ ...x.meta, media: (x.meta.media ?? []).filter((m) => m.id !== mid), scenes: x.meta.scenes?.map((s) => (s.shots ? { ...s, shots: s.shots.flatMap((k) => { if (k.media !== mid) return [k]; if (k.own) return []; const { media: _, ...rest } = k; return [rest] }) } : s)) }))
  await audit({ actor: uid, action: 'content.media_remove', type: 'content', id: cid, researchId: c.research_id, detail: {} })
}
