/**
 * Geri alma manifesti (Faz 03 §15) — ücretli yedek olmadan hesap → çalışma alanı
 * göçünü geri alınabilir kılan dosya.
 *
 * Ne taşır: yalnız göçün DEĞİŞTİRECEĞİ iki alanın (`workspaceId`,
 * `workspaceMigration`) önceki değerleri, sahiplik parmak izi, belge sürümü
 * (updateTime), koşu kimliği ve sağlama toplamı. Token, izin, ad taşımaz.
 * Ne DEĞİLDİR: veritabanı yedeği. Başka alan ya da koleksiyondaki kaybı geri getirmez.
 *
 * apply    → manifest olmadan yazmaz; her kayıt kendi transaction'ında, önceki
 *            değerler ve sahiplik manifestle aynıysa yazılır. Tekrar çalıştırmak
 *            güvenlidir ve yarım kalan koşuyu tamamlar.
 * rollback → yalnız BU koşunun yazdığı ve sonradan değişmemiş kaydı eski değerine
 *            döndürür. Sonradan yapılmış geçerli değişikliğin üzerine yazmaz.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { Collections } from '@/lib/firebase/collections'
import { planFrom, MIGRATION_FIELDS } from './migration'
import type { Db } from './store'

export const MANIFEST_VERSION = 1
const RUN_ID = /^mig_[a-z0-9_-]{6,40}$/

/** Alanın önceden hiç olmaması ile null olması ayrı tutulur. */
type Prev = { present: false } | { present: true; value: unknown }

export interface ManifestEntry {
  id: string
  /** Belgenin manifest anındaki sürümü (Firestore updateTime). */
  updateTime: string | null
  ownershipHash: string
  prev: { workspaceId: Prev; workspaceMigration: Prev }
  next: string
  evidence: string
}
export interface RollbackManifest {
  version: number
  runId: string
  createdAt: number
  projectId: string
  /** Manifest anındaki toplam hesap sayısı ve hepsinin sahiplik özeti (verify için). */
  inventory: { total: number; ownershipHash: string }
  entries: ManifestEntry[]
  checksum: string
}

/** Anahtar sırası ve Firestore değer türlerinden bağımsız kararlı metin. */
export function canonical(v: unknown): string {
  if (v === undefined) return '"__undefined__"'
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`
}
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const ownershipHash = (d: Record<string, unknown>) => sha(canonical([d.platform, d.externalId, d.ownership]))
const prevOf = (d: Record<string, unknown>, f: string): Prev => (d[f] === undefined ? { present: false } : { present: true, value: d[f] })
const samePrev = (d: Record<string, unknown>, f: string, p: Prev) => canonical(prevOf(d, f)) === canonical(p)
const bodyOf = ({ checksum: _c, ...rest }: RollbackManifest) => rest

type Row = { id: string; data: Record<string, unknown>; updateTime: string | null }
async function load(db: Db): Promise<Row[]> {
  const snap = await db.collection(Collections.SOCIAL_ACCOUNTS).select(...MIGRATION_FIELDS).get()
  return snap.docs.map((d: { id: string; data: () => Record<string, unknown>; updateTime?: { toDate(): Date } }) => ({ id: d.id, data: d.data(), updateTime: d.updateTime?.toDate().toISOString() ?? null }))
}
const inventoryHash = (rows: Row[]) => sha(rows.map((r) => `${r.id}:${ownershipHash(r.data)}`).sort().join('\n'))

export async function buildManifest(db: Db, input: { runId: string; projectId: string; ownerConfirmedIds?: string[] }, now = Date.now()): Promise<RollbackManifest> {
  if (!RUN_ID.test(input.runId)) throw new Error('run_id_invalid')
  const rows = await load(db)
  const byId = new Map(rows.map((r) => [r.id, r]))
  const confirmed = new Set(input.ownerConfirmedIds ?? [])
  const entries: ManifestEntry[] = []
  for (const p of planFrom(rows).rows) {
    if (p.state === 'quarantine' || !p.update || (p.needsOwnerConfirmation && !confirmed.has(p.accountId))) continue
    const r = byId.get(p.accountId)!
    entries.push({
      id: r.id,
      updateTime: r.updateTime,
      ownershipHash: ownershipHash(r.data),
      prev: { workspaceId: prevOf(r.data, 'workspaceId'), workspaceMigration: prevOf(r.data, 'workspaceMigration') },
      next: p.update.workspaceId,
      evidence: p.evidence.join(', '),
    })
  }
  const body = { version: MANIFEST_VERSION, runId: input.runId, createdAt: now, projectId: input.projectId, inventory: { total: rows.length, ownershipHash: inventoryHash(rows) }, entries }
  return { ...body, checksum: sha(canonical(body)) }
}

export function assertManifest(m: RollbackManifest, expect: { runId: string; projectId: string }): void {
  if (m.version !== MANIFEST_VERSION) throw new Error('manifest_version')
  if (sha(canonical(bodyOf(m))) !== m.checksum) throw new Error('manifest_checksum')
  if (m.runId !== expect.runId) throw new Error('manifest_run_mismatch')
  // Emülatör manifesti production'da (ya da tersi) kullanılamaz.
  if (m.projectId !== expect.projectId) throw new Error('manifest_project_mismatch')
}

// ── Şifreli dosya (AES-256-GCM). Anahtar site anahtarından ayrıdır: 64 hex. ──

function keyOf(hex: string | undefined): Buffer {
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) throw new Error('manifest_key_missing')
  return Buffer.from(hex, 'hex')
}
export function sealManifest(m: RollbackManifest, keyHex: string | undefined): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', keyOf(keyHex), iv)
  const aad = Buffer.from(`nahaber-migration-manifest:v${MANIFEST_VERSION}:${m.runId}`)
  c.setAAD(aad)
  const data = Buffer.concat([c.update(JSON.stringify(m), 'utf8'), c.final()])
  return JSON.stringify({ format: 'nahaber-migration-manifest', v: MANIFEST_VERSION, runId: m.runId, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64'), sha256: createHash('sha256').update(data).digest('hex') }) + '\n'
}
export function openManifest(text: string, keyHex: string | undefined): RollbackManifest {
  const f = JSON.parse(text) as { format: string; v: number; runId: string; iv: string; tag: string; data: string; sha256: string }
  if (f.format !== 'nahaber-migration-manifest' || f.v !== MANIFEST_VERSION) throw new Error('manifest_format')
  const data = Buffer.from(f.data, 'base64')
  if (!timingSafeEqual(createHash('sha256').update(data).digest(), Buffer.from(f.sha256, 'hex'))) throw new Error('manifest_file_damaged')
  const d = createDecipheriv('aes-256-gcm', keyOf(keyHex), Buffer.from(f.iv, 'base64'))
  d.setAAD(Buffer.from(`nahaber-migration-manifest:v${f.v}:${f.runId}`))
  d.setAuthTag(Buffer.from(f.tag, 'base64'))
  return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString('utf8')) as RollbackManifest
}

// ── apply / verify / rollback ───────────────────────────────────────────────

export interface RunInput {
  runId: string
  confirmRunId: string
  projectId: string
}
function guard(m: RollbackManifest, i: RunInput) {
  if (i.confirmRunId !== i.runId) throw new Error('confirm_mismatch')
  assertManifest(m, i)
}
const runOf = (d: Record<string, unknown>) => (d.workspaceMigration as { runId?: unknown } | null | undefined)?.runId ?? null

export interface ManifestApplyResult {
  written: number
  already: number
  conflicts: Array<{ id: string; reason: 'missing' | 'ownership_changed' | 'fields_changed' }>
  remaining: number
}

export async function applyManifest(db: Db, m: RollbackManifest, input: RunInput & { actor: string; maxWrites?: number }, now = Date.now()): Promise<ManifestApplyResult> {
  guard(m, input)
  const out: ManifestApplyResult = { written: 0, already: 0, conflicts: [], remaining: 0 }
  for (const [i, e] of m.entries.entries()) {
    if (input.maxWrites !== undefined && out.written >= input.maxWrites) {
      out.remaining = m.entries.length - i
      break
    }
    const ref = db.collection(Collections.SOCIAL_ACCOUNTS).doc(e.id)
    const r = await db.runTransaction(async (tx: Db) => {
      const s = await tx.get(ref)
      if (!s.exists) return 'missing' as const
      const d = s.data() as Record<string, unknown>
      if (runOf(d) === m.runId && d.workspaceId === e.next) return 'already' as const
      if (ownershipHash(d) !== e.ownershipHash) return 'ownership_changed' as const
      if (!samePrev(d, 'workspaceId', e.prev.workspaceId) || !samePrev(d, 'workspaceMigration', e.prev.workspaceMigration)) return 'fields_changed' as const
      tx.update(ref, { workspaceId: e.next, workspaceMigration: { runId: m.runId, at: now, by: input.actor, evidence: e.evidence, manifest: m.checksum } })
      return 'written' as const
    })
    if (r === 'written') out.written++
    else if (r === 'already') out.already++
    else out.conflicts.push({ id: e.id, reason: r })
  }
  return out
}

export interface ManifestVerifyResult {
  ok: boolean
  applied: number
  pending: string[]
  mismatched: string[]
  /** Hesap sayısı ve sahiplik alanları manifest anındakiyle aynı mı (göç sahipliğe dokunmaz). */
  ownershipUnchanged: boolean
  total: number
}
export async function verifyManifest(db: Db, m: RollbackManifest, expect: { runId: string; projectId: string }): Promise<ManifestVerifyResult> {
  assertManifest(m, expect)
  const rows = await load(db)
  const byId = new Map(rows.map((r) => [r.id, r.data]))
  const pending: string[] = []
  const mismatched: string[] = []
  let applied = 0
  for (const e of m.entries) {
    const d = byId.get(e.id)
    if (d && runOf(d) === m.runId && d.workspaceId === e.next) applied++
    else if (d && samePrev(d, 'workspaceId', e.prev.workspaceId) && samePrev(d, 'workspaceMigration', e.prev.workspaceMigration)) pending.push(e.id)
    else mismatched.push(e.id)
  }
  const ownershipUnchanged = rows.length === m.inventory.total && inventoryHash(rows) === m.inventory.ownershipHash
  return { ok: pending.length === 0 && mismatched.length === 0 && ownershipUnchanged, applied, pending, mismatched, ownershipUnchanged, total: rows.length }
}

export interface ManifestRollbackResult {
  reverted: number
  notApplied: number
  conflicts: Array<{ id: string; reason: 'missing' | 'changed_after_migration' }>
}
export async function rollbackManifest(db: Db, m: RollbackManifest, input: RunInput & { deleteField: () => unknown }): Promise<ManifestRollbackResult> {
  guard(m, input)
  const out: ManifestRollbackResult = { reverted: 0, notApplied: 0, conflicts: [] }
  for (const e of m.entries) {
    const ref = db.collection(Collections.SOCIAL_ACCOUNTS).doc(e.id)
    const r = await db.runTransaction(async (tx: Db) => {
      const s = await tx.get(ref)
      if (!s.exists) return 'missing' as const
      const d = s.data() as Record<string, unknown>
      if (samePrev(d, 'workspaceId', e.prev.workspaceId) && samePrev(d, 'workspaceMigration', e.prev.workspaceMigration)) return 'not_applied' as const
      // Göçten sonra başka biri alanı değiştirdiyse ya da sahiplik değiştiyse dokunma.
      if (runOf(d) !== m.runId || d.workspaceId !== e.next || ownershipHash(d) !== e.ownershipHash) return 'changed_after_migration' as const
      const restore = (p: Prev) => (p.present ? p.value : input.deleteField())
      tx.update(ref, { workspaceId: restore(e.prev.workspaceId), workspaceMigration: restore(e.prev.workspaceMigration) })
      return 'reverted' as const
    })
    if (r === 'reverted') out.reverted++
    else if (r === 'not_applied') out.notApplied++
    else out.conflicts.push({ id: e.id, reason: r })
  }
  return out
}
