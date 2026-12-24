import 'server-only'
import { z } from 'zod'
import type { CmsAuthContext } from '@/lib/cmsAuthServer'
import type { CmsPermission } from '@/types/cms'

export type Input = { params: string[]; query: URLSearchParams; body: unknown; ctx: CmsAuthContext; request: Request }
export type Handler = {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT'
  path: string
  need: CmsPermission
  /** Kritik işlem: son 15 dakikada giriş ister. */
  reauth?: boolean
  /** Gövde JSON değil dosyadır; en çok bu kadar bayt okunur. */
  raw?: number
  run: (i: Input) => Promise<unknown>
}
/** Serbest metin. Yanlışlıkla yapıştırılan Claude anahtarı hiçbir kayda giremez. */
export const prose = (max: number) => z.string().trim().max(max).refine((s) => !/sk-ant-|AIza[\w-]{20}|-----BEGIN/.test(s), { message: 'Bu alana anahtar yazılamaz.' }).transform((s) => s.replaceAll('\u0000', ''))
export const need = (max: number) => prose(max).refine((s) => s.length > 0, { message: 'Zorunlu alan.' })
export const webUrl = z.string().trim().max(1500).refine((s) => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) && !u.username && !u.password } catch { return false } }, { message: 'Geçerli bir adres girin.' })
export const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
export const usd = (max: number) => z.number().finite().min(0).max(max)
