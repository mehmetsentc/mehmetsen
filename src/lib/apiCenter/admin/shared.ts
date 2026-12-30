import 'server-only'
import { z } from 'zod'
import type { CmsAuthContext } from '@/lib/cmsAuthServer'
import { ApiCenterError, ENVIRONMENTS } from '../types'

export type HandlerInput = { params: string[]; query: URLSearchParams; body: unknown; ctx: CmsAuthContext }
export type Handler = {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT'
  /** ':id' parçaları güvenli kimlik desenine uymak zorundadır. */
  path: string
  /** Kritik işlem: son 15 dakika içinde yeniden giriş ister. */
  reauth?: boolean
  run: (i: HandlerInput) => Promise<unknown>
}

/** Serbest metin alanına yanlışlıkla anahtar yapıştırılırsa kaydetmeyiz. */
const SECRET_PREFIX = /(?:^|[\s"'=:])(?:sk[-_]|pk_live|pd_live_|vsk_|xi-|AIza|ya29\.|ghp_|glpat-|xox[abp]-|AKIA|EAA[A-Za-z0-9]|-----BEGIN)/
const OPAQUE = /[A-Za-z0-9_\-+/=]{40,}/
export const looksSecret = (s: string) => SECRET_PREFIX.test(s) || s.split(/\s+/).some((w) => !/^https?:\/\//.test(w) && OPAQUE.test(w))

export const text = (max: number) => z.string().trim().max(max).refine((s) => !looksSecret(s), { message: 'Bu alana anahtar yazılamaz.' })
export const reqText = (max: number) => text(max).refine((s) => s.length > 0, { message: 'Zorunlu alan.' })
export const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
export const modelIdSchema = z.string().min(1).max(160).regex(/^[A-Za-z0-9@._:/-]+$/)
export const httpsUrl = z.string().max(500).refine((s) => { try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password } catch { return false } }, { message: 'https adresi olmalı.' })
export const envSchema = z.enum(ENVIRONMENTS)
export const dateSchema = z.string().refine((s) => !Number.isNaN(Date.parse(s)), { message: 'Geçersiz tarih.' }).transform((s) => new Date(s))
export const configSchema = z.record(
  z.enum(['region', 'projectId', 'accountId', 'workspaceId', 'organizationId', 'deploymentId', 'apiVersion', 'watermark', 'media', 'fallback', 'license', 'paid']),
  z.string().max(80).regex(/^[A-Za-z0-9._-]*$/).refine((s) => !SECRET_PREFIX.test(s), { message: 'Bu alana anahtar yazılamaz.' }),
)

export function parse<T extends z.ZodTypeAny>(schema: T, body: unknown): z.output<T> {
  const r = schema.safeParse(body)
  if (r.success) return r.data
  // Gönderilen değer (anahtar olabilir) hataya konmaz; yalnız alan adı ve kural.
  throw new ApiCenterError('INVALID_REQUEST', 400, 'Alanları kontrol edin.', { fields: r.error.issues.slice(0, 20).map((i) => ({ field: i.path.join('.'), message: i.code === 'custom' ? i.message : 'Geçersiz değer.' })) })
}
export const notFound = (what: string) => new ApiCenterError('NOT_FOUND', 404, `${what} bulunamadı.`)

/** Yalnız verilen alanları karşılaştırır; denetim kaydına tüm satır değil değişen alan gider. */
export function changes(before: Record<string, unknown>, patch: Record<string, unknown>) {
  const b: Record<string, unknown> = {}
  const a: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || JSON.stringify(before[k] ?? null) === JSON.stringify(v ?? null)) continue
    b[k] = before[k] ?? null
    a[k] = v
  }
  return { before: b, after: a, changed: Object.keys(a).length > 0 }
}
