/** Yeni araştırma taslağı: yazılanlar ve seçilen ekler yalnız bu tarayıcıda durur; dosya açılınca silinir. */
const KEY = 'nh_mercek_yeni_dosya'
const DB = 'nh-mercek-taslak'
const STORE = 'ekler'

export type NewFileDraft = { own: boolean; title: string; notes: string; q: string; urls: string; from: string; to: string; output: string; web: boolean; depth: string; kind: string; region: string; citySlug: string; transcript: string; profile: string }
export const EMPTY_DRAFT: NewFileDraft = { own: true, title: '', notes: '', q: '', urls: '', from: '', to: '', output: 'UZUN_VIDEO_YAZI', web: true, depth: 'DERIN', kind: 'TOPIC', region: '', citySlug: '', transcript: '', profile: 'arastirmaci' }

export function parseNewFileDraft(raw: string | null): NewFileDraft | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Record<string, unknown> | null
    if (!v || typeof v !== 'object') return null
    return Object.fromEntries(Object.entries(EMPTY_DRAFT).map(([k, d]) => [k, typeof v[k] === typeof d ? v[k] : d])) as NewFileDraft
  } catch { return null }
}
export const readNewFileDraft = () => { try { return parseNewFileDraft(localStorage.getItem(KEY)) } catch { return null } }
export function writeNewFileDraft(d: NewFileDraft | null) {
  try { if (d) localStorage.setItem(KEY, JSON.stringify(d)); else localStorage.removeItem(KEY); return true } catch { return false }
}

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE) }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}
/** Depo kapalıysa (gizli pencere) boş döner; ekler o sayfada yine çalışır. */
export async function readDraftFiles(): Promise<File[]> {
  try {
    const db = await open()
    const list = await new Promise<unknown>((ok, no) => { const r = db.transaction(STORE).objectStore(STORE).get('list'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
    db.close()
    return Array.isArray(list) ? list.filter((f): f is File => f instanceof File) : []
  } catch { return [] }
}
export async function writeDraftFiles(files: File[]): Promise<boolean> {
  try {
    const db = await open()
    await new Promise<void>((ok, no) => { const t = db.transaction(STORE, 'readwrite'); if (files.length) t.objectStore(STORE).put(files, 'list'); else t.objectStore(STORE).delete('list'); t.oncomplete = () => ok(); t.onerror = () => no(t.error) })
    db.close()
    return true
  } catch { return false }
}
