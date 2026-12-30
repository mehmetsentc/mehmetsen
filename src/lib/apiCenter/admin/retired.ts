import 'server-only'
import { and, eq, inArray, ne } from 'drizzle-orm'
import { getDb } from '@/db'
import { apiCredentials, apiProviderAccounts } from '@/db/schema/apiCenter'
import { RETIRED_PROVIDERS } from '../providerCatalog'

/** Gizlenecek servisler: listeden kaldırılmış ve iptal edilmemiş anahtarı kalmamış olanlar. */
export async function hiddenProviders(): Promise<Set<string>> {
  const live = await getDb().selectDistinct({ id: apiProviderAccounts.providerId }).from(apiCredentials).innerJoin(apiProviderAccounts, eq(apiProviderAccounts.id, apiCredentials.accountId))
    .where(and(inArray(apiProviderAccounts.providerId, [...RETIRED_PROVIDERS]), ne(apiCredentials.status, 'REVOKED')))
  return new Set([...RETIRED_PROVIDERS].filter((id) => !live.some((x) => x.id === id)))
}

type Row = { id?: string; providerId?: string | null; provider?: unknown; accountId?: string }
/** Kullanım, uyarı ve işlem geçmişi bu listede yok: geçmiş kayıt gizlenmez. */
const LISTS = ['templates', 'providers', 'accounts', 'credentials', 'models', 'voices', 'quotas', 'prices', 'balances', 'services', 'matrix']
export function withoutHidden<T>(result: T, hidden: ReadonlySet<string>): T {
  if (!result || typeof result !== 'object') return result
  const r = result as Record<string, unknown>
  const accounts = new Set((Array.isArray(r.accounts) ? (r.accounts as Row[]) : []).filter((a) => a.providerId && hidden.has(a.providerId)).map((a) => a.id))
  const gone = (x: Row) => hidden.has(x.providerId ?? (typeof x.provider === 'string' ? x.provider : x.id) ?? '') || (x.accountId !== undefined && accounts.has(x.accountId))
  return { ...r, ...Object.fromEntries(LISTS.filter((k) => Array.isArray(r[k])).map((k) => [k, (r[k] as Row[]).filter((x) => !gone(x))])) } as T
}
