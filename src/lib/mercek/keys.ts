/**
 * MERCEK'in kendi Claude anahtarları. API Merkezi'nin kasası (şifreleme) kullanılır ama kayıt ayrı tablodadır:
 * gateway, crawler ve haber editörleri bu tabloyu okumaz. Ortamdaki ANTHROPIC_API_KEY'e hiçbir durumda düşülmez.
 */
import 'server-only'
import { fingerprint, maskedHint, openSecret, sealSecret } from '@/lib/apiCenter/vault'
import { audit, fail, iso, newId, one, rows, sql } from './store'

const environment = () => (process.env.API_CENTER_ENVIRONMENT === 'production' ? 'production' : 'development')
type KeyRow = { id: string; label: string; state: string; version: number; environment: string; sealed: string | null; hint: string; allowance_usd: string; reset_day: number; synced_spent_usd: string | null; synced_at: string | null; last_test_at: string | null; last_test: string | null; created_at: string }

/** Dışarı giden görünüm: şifreli metin ve parmak izi hiçbir uçtan dönmez. */
export async function listKeys() {
  const list = await rows<KeyRow & { spent: string; period: string }>(sql`SELECT k.id, k.label, k.state, k.hint, k.allowance_usd, k.reset_day, k.synced_spent_usd, k.synced_at, k.last_test_at, k.last_test, k.created_at,
    mercek_key_spent(k.id) AS spent, mercek_key_period(k.reset_day) AS period FROM mercek_keys k ORDER BY (k.state = 'ACTIVE') DESC, k.created_at DESC`)
  return list.map((k) => ({
    id: k.id, label: k.label, state: k.state, hint: k.hint, resetDay: k.reset_day, allowanceUsd: Number(k.allowance_usd), spentUsd: Number(k.spent), remainingUsd: Math.max(0, Number(k.allowance_usd) - Number(k.spent)),
    periodStart: iso(k.period), syncedAt: iso(k.synced_at), syncedSpentUsd: k.synced_spent_usd === null ? null : Number(k.synced_spent_usd), lastTestAt: iso(k.last_test_at), lastTest: k.last_test, createdAt: iso(k.created_at),
  }))
}

const unique = (e: unknown) => /unique|duplicate/i.test(`${(e as Error)?.message} ${String((e as { cause?: Error })?.cause?.message ?? '')}`)

export async function addKey(i: { label: string; key: string; allowanceUsd: number; resetDay: number }, uid: string): Promise<string> {
  const id = newId('mkey')
  const env = environment()
  const { sealed, kekId } = sealSecret(i.key, { kind: 'mercek', id, version: 1, environment: env })
  try {
    await rows(sql`INSERT INTO mercek_keys (id, label, environment, sealed, kek_id, hint, fingerprint, allowance_usd, reset_day, created_by)
      VALUES (${id}, ${i.label}, ${env}, ${sealed}, ${kekId}, ${maskedHint(i.key)}, ${fingerprint(i.key)}, ${i.allowanceUsd}, ${i.resetDay}, ${uid})`)
  } catch (e) {
    if (unique(e)) throw fail('KEY_EXISTS', 409, 'Bu anahtar zaten kayıtlı.')
    throw e
  }
  await audit({ actor: uid, action: 'key.add', type: 'key', id, detail: { label: i.label, allowanceUsd: i.allowanceUsd } })
  return id
}

export async function replaceKey(id: string, key: string, uid: string): Promise<void> {
  const k = await one<KeyRow>(sql`SELECT * FROM mercek_keys WHERE id = ${id} AND state <> 'REVOKED'`)
  if (!k) throw fail('NOT_FOUND', 404, 'Anahtar bulunamadı.')
  const version = k.version + 1
  const { sealed, kekId } = sealSecret(key, { kind: 'mercek', id, version, environment: k.environment })
  try {
    const done = await rows(sql`UPDATE mercek_keys SET sealed = ${sealed}, kek_id = ${kekId}, hint = ${maskedHint(key)}, fingerprint = ${fingerprint(key)}, version = ${version}, last_test = NULL, last_test_at = NULL,
      state = CASE WHEN state IN ('INVALID','EXHAUSTED') THEN 'STANDBY' ELSE state END, updated_at = now() WHERE id = ${id} AND version = ${k.version} AND state <> 'REVOKED' RETURNING id`)
    if (!done.length) throw fail('CONFLICT', 409, 'Anahtar bu sırada değişti; sayfayı yenileyin.')
  } catch (e) {
    if (unique(e)) throw fail('KEY_EXISTS', 409, 'Bu anahtar zaten kayıtlı.')
    throw e
  }
  await audit({ actor: uid, action: 'key.replace', type: 'key', id, detail: { version } })
}

export async function activateKey(id: string, uid: string): Promise<void> {
  // Tek ifadede el değiştirir; benzersizlik kısıtı aynı anda iki etkin anahtarı ayrıca engeller.
  const target = await one(sql`SELECT id FROM mercek_keys WHERE id = ${id} AND state IN ('STANDBY','ACTIVE','EXHAUSTED')`)
  if (!target) throw fail('KEY_NOT_USABLE', 409, 'Bu anahtar etkinleştirilemez. Geçersizse önce yenileyin.')
  await rows(sql`UPDATE mercek_keys SET state = 'STANDBY', updated_at = now() WHERE state = 'ACTIVE' AND id <> ${id}`)
  await rows(sql`UPDATE mercek_keys SET state = 'ACTIVE', updated_at = now() WHERE id = ${id}`)
  await audit({ actor: uid, action: 'key.activate', type: 'key', id })
}
export async function revokeKey(id: string, uid: string): Promise<void> {
  const r = await rows(sql`UPDATE mercek_keys SET state = 'REVOKED', sealed = NULL, updated_at = now() WHERE id = ${id} AND state <> 'REVOKED' RETURNING id`)
  if (!r.length) throw fail('NOT_FOUND', 404, 'Anahtar bulunamadı.')
  await audit({ actor: uid, action: 'key.revoke', type: 'key', id })
}
export async function updateKey(id: string, p: { label?: string; allowanceUsd?: number; resetDay?: number; spentUsd?: number }, uid: string): Promise<void> {
  const r = await rows(sql`UPDATE mercek_keys SET label = COALESCE(${p.label ?? null}, label), allowance_usd = COALESCE(${p.allowanceUsd ?? null}::numeric, allowance_usd), reset_day = COALESCE(${p.resetDay ?? null}::int, reset_day),
    synced_spent_usd = COALESCE(${p.spentUsd ?? null}::numeric, synced_spent_usd), synced_at = CASE WHEN ${p.spentUsd ?? null}::numeric IS NULL THEN synced_at ELSE now() END, updated_at = now()
    WHERE id = ${id} AND state <> 'REVOKED' RETURNING id`)
  if (!r.length) throw fail('NOT_FOUND', 404, 'Anahtar bulunamadı.')
  await audit({ actor: uid, action: 'key.update', type: 'key', id, detail: p })
}

export async function openKey(id: string): Promise<string> {
  const k = await one<KeyRow>(sql`SELECT id, version, environment, sealed FROM mercek_keys WHERE id = ${id}`)
  if (!k?.sealed) throw fail('KEY_NOT_ACTIVE', 409, 'Anahtar kullanılamıyor.')
  return openSecret(k.sealed, { kind: 'mercek', id, version: k.version, environment: k.environment })
}
export async function activeKeyId(): Promise<string | null> {
  return (await one<{ id: string }>(sql`SELECT id FROM mercek_keys WHERE state = 'ACTIVE'`))?.id ?? null
}
export async function markKey(id: string, state: 'INVALID' | 'EXHAUSTED'): Promise<void> {
  await rows(sql`UPDATE mercek_keys SET state = ${state}, updated_at = now() WHERE id = ${id} AND state <> 'REVOKED'`)
  await audit({ actor: 'system', action: `key.${state.toLowerCase()}`, type: 'key', id })
}
export async function noteTest(id: string, result: string): Promise<void> {
  await rows(sql`UPDATE mercek_keys SET last_test = ${result}, last_test_at = now() WHERE id = ${id}`)
}
