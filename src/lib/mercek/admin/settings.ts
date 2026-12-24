/** Ayarlar, anahtarlar, bütçe ve kullanım uçları. Anahtar uçları ve bütçe değişikliği yeniden giriş ister. */
import 'server-only'
import { z } from 'zod'
import { parse } from '@/lib/apiCenter/admin/shared'
import { vaultStatus } from '@/lib/apiCenter/vault'
import { isCategoryVoice } from '@/lib/reels/voiceRules'
import { hasPermission } from '@/types/cms'
import { abortCalls, BLOCK_TEXT, testKey } from '../claude'
import { DEPTH_CEILING, DEPTHS, MODEL_IDS, PROFILE_IDS, ROLES, VOICE_PROFILE_IDS, type MercekSettings } from '../config'
import { isMercekAiEnabled, mercekFlags } from '../flags'
import { activateKey, addKey, listKeys, replaceKey, revokeKey, updateKey } from '../keys'
import { audit, fail, getSettings, iso, one, rows, saveSettings, sql } from '../store'
import { voiceViews } from '../voice'
import { need, usd, type Handler } from './types'

const secret = z.string().trim().regex(/^sk-ant-[A-Za-z0-9_-]{20,300}$/, 'Claude anahtarı sk-ant- ile başlar.')
const keyMeta = { label: need(80), allowanceUsd: usd(100_000), resetDay: z.number().int().min(1).max(28) }
const partial = <T extends z.ZodTypeAny>(ids: readonly string[], v: T) => z.record(z.string().refine((k) => ids.includes(k)), v)
const settingsBody = z.object({
  dailyLimitUsd: usd(1_000), monthlyLimitUsd: usd(10_000), perResearchLimitUsd: usd(500), timeoutSec: z.number().int().min(60).max(600), maxRetries: z.number().int().min(0).max(4),
  models: z.object(Object.fromEntries(ROLES.map((r) => [r, z.enum(MODEL_IDS as [string, ...string[]])]))),
  depths: partial(DEPTHS, z.object({
    maxSources: z.number().int().min(1).max(DEPTH_CEILING.maxSources), searchRounds: z.number().int().min(0).max(DEPTH_CEILING.searchRounds), maxSearches: z.number().int().min(1).max(DEPTH_CEILING.maxSearches), maxMinutes: z.number().int().min(2).max(DEPTH_CEILING.maxMinutes),
    maxOutputTokens: z.number().int().min(4_000).max(DEPTH_CEILING.maxOutputTokens), maxCostUsd: usd(DEPTH_CEILING.maxCostUsd), verifyPass: z.boolean(),
  }).strict()),
  profiles: partial(PROFILE_IDS, z.object({ name: need(80), focus: need(600), tone: need(400) }).strict()),
  voices: partial(VOICE_PROFILE_IDS, z.object({ name: need(80), voice: z.string().max(200).refine(isCategoryVoice, { message: 'Ses tanınmadı.' }), rate: z.number().min(0.75).max(1.5) }).strict()),
  blockedDomains: z.array(z.string().trim().toLowerCase().regex(/^([a-z0-9-]+\.)+[a-z]{2,}$/)).max(60),
}).partial().strict()

const DAY = sql`date_trunc('day', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul'`
const MONTH = sql`date_trunc('month', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul'`

/** Ekranın üst şeridi: neden çalışıyor ya da çalışmıyor, ne kadar kaldı. */
export async function status() {
  const s = await getSettings()
  const keys = await listKeys()
  const active = keys.find((k) => k.state === 'ACTIVE') ?? null
  const spent = await one<{ day: string; month: string }>(sql`SELECT COALESCE(sum(mercek_spent(u)) FILTER (WHERE created_at >= ${DAY}), 0) AS day, COALESCE(sum(mercek_spent(u)) FILTER (WHERE created_at >= ${MONTH}), 0) AS month FROM mercek_usage u WHERE created_at >= ${MONTH}`)
  const block = !isMercekAiEnabled() ? 'AI_DISABLED' : s.emergencyStop ? 'EMERGENCY_STOP' : !active ? 'KEY_NOT_ACTIVE' : !(s.dailyLimitUsd && s.monthlyLimitUsd && s.perResearchLimitUsd) ? 'BUDGET_NOT_SET' : !s.activated ? 'NOT_ACTIVATED' : null
  return {
    flags: mercekFlags(), ready: !block, block, blockText: block ? BLOCK_TEXT[block] : null, activated: s.activated, emergencyStop: s.emergencyStop,
    names: { profiles: Object.fromEntries(PROFILE_IDS.map((p) => [p, s.profiles[p].name])), voices: Object.fromEntries(VOICE_PROFILE_IDS.map((v) => [v, s.voices[v].name])) },
    limits: { dailyUsd: s.dailyLimitUsd, monthlyUsd: s.monthlyLimitUsd, perResearchUsd: s.perResearchLimitUsd }, spent: { dayUsd: Number(spent?.day ?? 0), monthUsd: Number(spent?.month ?? 0) },
    key: active && { label: active.label, hint: active.hint, allowanceUsd: active.allowanceUsd, spentUsd: active.spentUsd, remainingUsd: active.remainingUsd, periodStart: active.periodStart, resetDay: active.resetDay, syncedAt: active.syncedAt },
  }
}

export const settingsHandlers: Handler[] = [
  { method: 'GET', path: 'status', need: 'mercek:read', run: async ({ ctx }) => ({ ...(await status()), can: { research: hasPermission(ctx.role, 'mercek:research'), approve: hasPermission(ctx.role, 'mercek:approve'), configure: hasPermission(ctx.role, 'mercek:configure') } }) },
  { method: 'GET', path: 'settings', need: 'mercek:read', run: async () => ({ settings: await getSettings(), voices: await voiceViews() }) },
  {
    method: 'PATCH', path: 'settings', need: 'mercek:configure', reauth: true,
    run: async ({ body, ctx }) => {
      const p = parse(settingsBody, body) as Partial<MercekSettings>
      if (!Object.keys(p).length) throw fail('INVALID_REQUEST', 400, 'Değişiklik yok.')
      const cur = await getSettings()
      const day = p.dailyLimitUsd ?? cur.dailyLimitUsd
      const month = p.monthlyLimitUsd ?? cur.monthlyLimitUsd
      if (day > month) throw fail('INVALID_REQUEST', 400, 'Günlük sınır aylık sınırdan büyük olamaz.')
      await saveSettings({ ...p, ...(p.depths ? { depths: { ...cur.depths, ...p.depths } } : {}), ...(p.profiles ? { profiles: { ...cur.profiles, ...p.profiles } } : {}), ...(p.voices ? { voices: { ...cur.voices, ...p.voices } } : {}) }, ctx.uid)
      await audit({ actor: ctx.uid, action: 'settings.update', type: 'settings', id: 'general', detail: p.profiles || p.voices ? { fields: Object.keys(p) } : (p as Record<string, unknown>) })
      return { ok: true }
    },
  },
  {
    method: 'POST', path: 'activate', need: 'mercek:configure', reauth: true,
    run: async ({ body, ctx }) => {
      const { on } = parse(z.object({ on: z.boolean() }).strict(), body)
      if (on) {
        const s = await status()
        if (s.block && s.block !== 'NOT_ACTIVATED') throw fail(s.block, 409, s.blockText!)
      }
      await saveSettings({ activated: on }, ctx.uid)
      if (!on) abortCalls()
      await audit({ actor: ctx.uid, action: on ? 'ai.activate' : 'ai.deactivate', type: 'settings', id: 'general' })
      return { ok: true }
    },
  },
  {
    // Durdurmak kolay, yeniden açmak yetkili işidir.
    method: 'POST', path: 'emergency-stop', need: 'mercek:research',
    run: async ({ body, ctx }) => {
      const { on } = parse(z.object({ on: z.boolean() }).strict(), body)
      if (!on && !hasPermission(ctx.role, 'mercek:configure')) throw fail('FORBIDDEN', 403, 'Acil durdurmayı yalnız süper yönetici kaldırabilir.')
      await saveSettings({ emergencyStop: on }, ctx.uid)
      const aborted = on ? abortCalls() : 0
      if (on) await rows(sql`UPDATE mercek_research SET state = 'PAUSED', state_reason = 'Acil durdurma.', updated_at = now() WHERE state = 'RESEARCHING'`)
      await audit({ actor: ctx.uid, action: on ? 'ai.emergency_stop' : 'ai.emergency_release', type: 'settings', id: 'general', detail: { aborted } })
      return { ok: true, aborted }
    },
  },
  { method: 'GET', path: 'keys', need: 'mercek:configure', run: async () => ({ keys: await listKeys(), vault: vaultStatus().state }) },
  { method: 'POST', path: 'keys', need: 'mercek:configure', reauth: true, run: async ({ body, ctx }) => ({ id: await addKey(parse(z.object({ ...keyMeta, key: secret }).strict(), body), ctx.uid) }) },
  { method: 'PATCH', path: 'keys/:id', need: 'mercek:configure', reauth: true, run: async ({ params, body, ctx }) => { await updateKey(params[0], parse(z.object({ ...keyMeta, spentUsd: usd(100_000) }).partial().strict(), body), ctx.uid); return { ok: true } } },
  { method: 'POST', path: 'keys/:id/replace', need: 'mercek:configure', reauth: true, run: async ({ params, body, ctx }) => { await replaceKey(params[0], parse(z.object({ key: secret }).strict(), body).key, ctx.uid); return { ok: true } } },
  { method: 'POST', path: 'keys/:id/activate', need: 'mercek:configure', reauth: true, run: async ({ params, ctx }) => { await activateKey(params[0], ctx.uid); return { ok: true } } },
  { method: 'POST', path: 'keys/:id/revoke', need: 'mercek:configure', reauth: true, run: async ({ params, ctx }) => { await revokeKey(params[0], ctx.uid); return { ok: true } } },
  { method: 'POST', path: 'keys/:id/test', need: 'mercek:configure', run: async ({ params, ctx }) => { const r = await testKey(params[0]); await audit({ actor: ctx.uid, action: 'key.test', type: 'key', id: params[0], detail: { result: r.result } }); return r } },
  {
    method: 'GET', path: 'usage', need: 'mercek:read',
    run: async () => {
      const group = (c: ReturnType<typeof sql>) => rows<{ k: string; usd: string; calls: number; tokens: string }>(sql`SELECT ${c} AS k, sum(mercek_spent(u)) AS usd, count(*)::int AS calls, sum(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens) AS tokens FROM mercek_usage u WHERE created_at >= ${MONTH} GROUP BY 1 ORDER BY 2 DESC LIMIT 20`)
      const [byUser, byOperation, byModel, byResearch, days, recent] = await Promise.all([
        group(sql`uid`), group(sql`operation`), group(sql`model`),
        rows<{ id: string; title: string; usd: string; calls: number }>(sql`SELECT r.id, r.title, sum(mercek_spent(u)) AS usd, count(*)::int AS calls FROM mercek_usage u JOIN mercek_research r ON r.id = u.research_id WHERE u.created_at >= ${MONTH} GROUP BY r.id, r.title ORDER BY 3 DESC LIMIT 20`),
        rows<{ d: string; usd: string }>(sql`SELECT to_char(created_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS d, sum(mercek_spent(u)) AS usd FROM mercek_usage u WHERE created_at >= now() - interval '30 days' GROUP BY 1 ORDER BY 1`),
        rows<Record<string, unknown>>(sql`SELECT u.id, u.operation, u.model, u.status, u.reserved_usd, u.cost_usd, u.input_tokens, u.output_tokens, u.web_searches, u.error_code, u.duration_ms, u.created_at, r.title, r.id AS research_id FROM mercek_usage u LEFT JOIN mercek_research r ON r.id = u.research_id ORDER BY u.created_at DESC LIMIT 60`),
      ])
      const n = <T extends { usd: string }>(l: T[]) => l.map((x) => ({ ...x, usd: Number(x.usd) }))
      return {
        byUser: await Promise.all(n(byUser).map(async (u) => ({ ...u, name: await userName(u.k) }))), byOperation: n(byOperation), byModel: n(byModel), byResearch: n(byResearch), days: n(days),
        recent: recent.map((x) => ({ id: x.id, operation: x.operation, model: x.model, status: x.status, usd: ['RESERVED', 'UNCERTAIN'].includes(x.status as string) ? Number(x.reserved_usd) : Number(x.cost_usd), input: x.input_tokens, output: x.output_tokens, searches: x.web_searches, error: x.error_code, ms: x.duration_ms, at: iso(x.created_at), research: x.title, researchId: x.research_id })),
      }
    },
  },
]

export async function userName(uid: string): Promise<string> {
  try {
    const { getAdminFirestore } = await import('@/lib/firebase/admin')
    const d = (await getAdminFirestore().collection('users').doc(uid).get()).data()
    return (d?.displayName as string) || (d?.username as string) || uid.slice(0, 8)
  } catch { return uid.slice(0, 8) }
}
