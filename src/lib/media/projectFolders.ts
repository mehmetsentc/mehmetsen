/**
 * MEDYA MERKEZİ · PROJE KLASÖRLERİ — saf mantık (istemci + sunucu).
 * Tek paylaşılan kayıt: klasör listesi + «proje anahtarı → klasör» eşlemesi.
 * Proje anahtarı `edit:<id>` (Kurgu) ya da `story:<id>` (AI video).
 * Değişiklikler işlem (op) olarak gönderilir; sunucu bunları işlem (transaction) içinde uygular.
 */

export const FOLDER_COLORS = [
  { id: 'slate', label: 'Gri', dot: 'bg-slate-400', text: 'text-slate-400', soft: 'bg-slate-400/15 text-slate-600 dark:text-slate-300' },
  { id: 'red', label: 'Kırmızı', dot: 'bg-red-500', text: 'text-red-500', soft: 'bg-red-500/15 text-red-700 dark:text-red-300' },
  { id: 'orange', label: 'Turuncu', dot: 'bg-orange-500', text: 'text-orange-500', soft: 'bg-orange-500/15 text-orange-700 dark:text-orange-300' },
  { id: 'amber', label: 'Sarı', dot: 'bg-amber-400', text: 'text-amber-400', soft: 'bg-amber-400/15 text-amber-700 dark:text-amber-300' },
  { id: 'emerald', label: 'Yeşil', dot: 'bg-emerald-500', text: 'text-emerald-500', soft: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  { id: 'sky', label: 'Mavi', dot: 'bg-sky-500', text: 'text-sky-500', soft: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  { id: 'violet', label: 'Mor', dot: 'bg-violet-500', text: 'text-violet-500', soft: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
  { id: 'pink', label: 'Pembe', dot: 'bg-pink-500', text: 'text-pink-500', soft: 'bg-pink-500/15 text-pink-700 dark:text-pink-300' },
] as const

export type FolderColor = (typeof FOLDER_COLORS)[number]['id']
export type ProjectFolder = { id: string; name: string; color: FolderColor; createdAt: number }
export type FolderState = { folders: ProjectFolder[]; assign: Record<string, string> }
export type FolderOp =
  | { op: 'create'; id: string; name: string; color: FolderColor }
  | { op: 'update'; id: string; name?: string; color?: FolderColor }
  | { op: 'delete'; id: string }
  | { op: 'move'; keys: string[]; folderId: string | null }

export const MAX_FOLDERS = 60
export const FOLDER_NAME_MAX = 40
export const MAX_MOVE_KEYS = 200
const MAX_ASSIGN = 3000
const FOLDER_ID_RE = /^f[a-z0-9]{6,24}$/
/** edit:<Kurgu projesi> · story:<AI video projesi> · ai:<AI Stüdyo işi> — klasörler bütün Medya Merkezi'nde ortak */
const PROJECT_KEY_RE = /^(edit|story|ai):[A-Za-z0-9_-]{1,80}$/

export const EMPTY_FOLDERS: FolderState = { folders: [], assign: {} }
export const isFolderColor = (v: unknown): v is FolderColor => typeof v === 'string' && FOLDER_COLORS.some((c) => c.id === v)
export const colorOf = (id: FolderColor | string) => FOLDER_COLORS.find((c) => c.id === id) ?? FOLDER_COLORS[0]
export const projectKey = (kind: 'edit' | 'story' | 'ai', id: string) => `${kind}:${id}`
export const newFolderId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

const cleanName = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, FOLDER_NAME_MAX) : '')

/** Kayıttaki (ya da eski/bozuk) veriyi güvenli biçime getirir. */
export function normalizeFolderState(raw: unknown): FolderState {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const folders: ProjectFolder[] = []
  for (const f of Array.isArray(r.folders) ? r.folders : []) {
    const o = f && typeof f === 'object' ? (f as Record<string, unknown>) : {}
    const id = typeof o.id === 'string' && FOLDER_ID_RE.test(o.id) ? o.id : null
    const name = cleanName(o.name)
    if (!id || !name || folders.some((x) => x.id === id) || folders.length >= MAX_FOLDERS) continue
    folders.push({ id, name, color: isFolderColor(o.color) ? o.color : 'slate', createdAt: typeof o.createdAt === 'number' ? o.createdAt : 0 })
  }
  const ids = new Set(folders.map((f) => f.id))
  const assign: Record<string, string> = {}
  const a = r.assign && typeof r.assign === 'object' ? (r.assign as Record<string, unknown>) : {}
  for (const [k, v] of Object.entries(a)) {
    if (Object.keys(assign).length >= MAX_ASSIGN) break
    if (PROJECT_KEY_RE.test(k) && typeof v === 'string' && ids.has(v)) assign[k] = v
  }
  return { folders, assign }
}

/** İstemciden gelen işlemi doğrular. */
export function parseFolderOp(raw: unknown): { ok: true; value: FolderOp } | { ok: false; message: string } {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const bad = (message: string) => ({ ok: false as const, message })
  const id = typeof r.id === 'string' && FOLDER_ID_RE.test(r.id) ? r.id : null
  switch (r.op) {
    case 'create': {
      const name = cleanName(r.name)
      if (!id) return bad('Klasör kimliği geçersiz')
      if (!name) return bad('Klasör adı yazılmalı')
      return { ok: true, value: { op: 'create', id, name, color: isFolderColor(r.color) ? r.color : 'slate' } }
    }
    case 'update': {
      if (!id) return bad('Klasör kimliği geçersiz')
      const out: FolderOp = { op: 'update', id }
      if (r.name !== undefined) {
        const name = cleanName(r.name)
        if (!name) return bad('Klasör adı boş olamaz')
        out.name = name
      }
      if (r.color !== undefined) {
        if (!isFolderColor(r.color)) return bad('Renk geçersiz')
        out.color = r.color
      }
      return { ok: true, value: out }
    }
    case 'delete':
      return id ? { ok: true, value: { op: 'delete', id } } : bad('Klasör kimliği geçersiz')
    case 'move': {
      if (!Array.isArray(r.keys) || !r.keys.length || r.keys.length > MAX_MOVE_KEYS) return bad(`1–${MAX_MOVE_KEYS} proje seçilmeli`)
      if (!r.keys.every((k) => typeof k === 'string' && PROJECT_KEY_RE.test(k))) return bad('Proje anahtarı geçersiz')
      const folderId = r.folderId === null ? null : typeof r.folderId === 'string' && FOLDER_ID_RE.test(r.folderId) ? r.folderId : undefined
      if (folderId === undefined) return bad('Hedef klasör geçersiz')
      return { ok: true, value: { op: 'move', keys: [...new Set(r.keys as string[])], folderId } }
    }
    default:
      return bad('Bilinmeyen işlem')
  }
}

/** İşlemi uygular (saf). İstemci iyimser güncelleme için, sunucu kalıcı kayıt için aynı fonksiyonu kullanır. */
export function applyFolderOp(state: FolderState, op: FolderOp, now: number): { ok: true; value: FolderState } | { ok: false; message: string } {
  const folders = state.folders
  const has = (id: string) => folders.some((f) => f.id === id)
  const sameName = (name: string, except?: string) => folders.some((f) => f.id !== except && f.name.toLocaleLowerCase('tr-TR') === name.toLocaleLowerCase('tr-TR'))
  switch (op.op) {
    case 'create':
      if (folders.length >= MAX_FOLDERS) return { ok: false, message: `En fazla ${MAX_FOLDERS} klasör` }
      if (has(op.id)) return { ok: true, value: state }
      if (sameName(op.name)) return { ok: false, message: 'Bu adda bir klasör zaten var' }
      return { ok: true, value: { ...state, folders: [...folders, { id: op.id, name: op.name, color: op.color, createdAt: now }] } }
    case 'update':
      if (!has(op.id)) return { ok: false, message: 'Klasör bulunamadı' }
      if (op.name && sameName(op.name, op.id)) return { ok: false, message: 'Bu adda bir klasör zaten var' }
      return { ok: true, value: { ...state, folders: folders.map((f) => (f.id === op.id ? { ...f, ...(op.name ? { name: op.name } : {}), ...(op.color ? { color: op.color } : {}) } : f)) } }
    case 'delete': {
      // Klasör silinir, içindeki projeler silinmez: «Klasörsüz»e düşer.
      const assign = Object.fromEntries(Object.entries(state.assign).filter(([, v]) => v !== op.id))
      return { ok: true, value: { folders: folders.filter((f) => f.id !== op.id), assign } }
    }
    case 'move': {
      if (op.folderId && !has(op.folderId)) return { ok: false, message: 'Klasör bulunamadı' }
      const assign = { ...state.assign }
      for (const k of op.keys) {
        if (op.folderId) assign[k] = op.folderId
        else delete assign[k]
      }
      if (Object.keys(assign).length > MAX_ASSIGN) return { ok: false, message: 'Çok fazla proje klasörde' }
      return { ok: true, value: { ...state, assign } }
    }
  }
}
