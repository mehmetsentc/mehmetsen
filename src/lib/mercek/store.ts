/** MERCEK veritabanı erişimi: kimlik, sorgu, ayarlar, denetim kaydı. */
import 'server-only'
import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { newId, rows } from '@/lib/apiCenter/store'
import { ApiCenterError } from '@/lib/apiCenter/types'
import { redactSecrets } from '@/lib/social/redact'
import { DEFAULT_SETTINGS, type DepthLimits, type MercekSettings, type ResearchState } from './config'

export { newId, rows, sql }
export class MercekError extends ApiCenterError {}
export const fail = (code: string, status: number, message: string, details?: Record<string, unknown>) => new MercekError(code, status, message, details)
export const one = async <T = Record<string, unknown>>(q: ReturnType<typeof sql>): Promise<T | null> => (await rows<T>(q))[0] ?? null
export const j = (v: unknown) => sql`${JSON.stringify(v)}::jsonb`
export const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')
/** neon-http zaman damgalarını metin döndürür; istemciye tek biçim gider. */
export const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null)

export type ResearchRow = {
  id: string; title: string; question: string; purpose: string; start_kind: string; input: Record<string, unknown>; depth: string; profile: string; web_search: boolean; limits: DepthLimits
  state: ResearchState; state_reason: string | null; plan: Record<string, unknown> | null; plan_approved_by: string | null; plan_approved_at: string | null; summary: string; run: RunState
  lease_token: string | null; lease_until: string | null; created_by: string; created_at: string; updated_at: string
}
export type RunState = { job?: { kind: string; at: number; error: string | null; done?: boolean }; step?: string; round?: number; docs?: string[]; startedAt?: number; activeMs?: number; log?: Array<{ at: number; step: string; note: string }> }

export async function getSettings(): Promise<MercekSettings> {
  const r = await one<{ value: Partial<MercekSettings> }>(sql`SELECT value FROM mercek_settings WHERE key = 'general'`)
  const v = r?.value ?? {}
  const D = DEFAULT_SETTINGS
  return { ...D, ...v, models: { ...D.models, ...v.models }, depths: { ...D.depths, ...v.depths }, profiles: { ...D.profiles, ...v.profiles }, voices: { ...D.voices, ...v.voices } }
}
export async function saveSettings(patch: Partial<MercekSettings>, uid: string): Promise<void> {
  // Tek ifade: aynı anda kaydedilen iki farklı alan birbirini ezmez.
  await rows(sql`INSERT INTO mercek_settings (key, value, updated_by) VALUES ('general', ${j(patch)}, ${uid})
    ON CONFLICT (key) DO UPDATE SET value = mercek_settings.value || EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`)
}

export async function audit(a: { actor: string; action: string; type: string; id: string; researchId?: string | null; detail?: Record<string, unknown> }): Promise<void> {
  const detail = redactSecrets(a.detail ?? {})
  await rows(sql`INSERT INTO mercek_audit (id, actor, action, resource_type, resource_id, research_id, detail) VALUES (${newId('mau')}, ${a.actor}, ${a.action}, ${a.type}, ${a.id}, ${a.researchId ?? null}, ${j(detail)})`)
}

export async function getResearch(id: string): Promise<ResearchRow> {
  const r = await one<ResearchRow>(sql`SELECT * FROM mercek_research WHERE id = ${id}`)
  if (!r) throw fail('NOT_FOUND', 404, 'Araştırma bulunamadı.')
  return r
}
export async function setResearchState(id: string, state: ResearchState, reason: string | null = null): Promise<void> {
  await rows(sql`UPDATE mercek_research SET state = ${state}, state_reason = ${reason}, updated_at = now() WHERE id = ${id}`)
}
