import type * as T from '@/db/schema/apiCenter'
import type { QuotaView } from './ui'

/** Veritabanı satırının JSON hâli (tarihler metin). */
export type Json<R> = { [K in keyof R]: R[K] extends Date ? string : R[K] extends Date | null ? string | null : R[K] }
export type Provider = Json<typeof T.apiProviders.$inferSelect> & { adapterState: string }
export type Account = Json<typeof T.apiProviderAccounts.$inferSelect>
export type Version = Omit<Json<typeof T.apiCredentialVersions.$inferSelect>, 'secretSealed'>
export type Credential = Json<typeof T.apiCredentials.$inferSelect>
export type Model = Json<typeof T.apiModels.$inferSelect>
export type Voice = Json<typeof T.apiVoices.$inferSelect>
export type Price = Json<typeof T.apiPricingVersions.$inferSelect>
export type Balance = Json<typeof T.apiCreditBalances.$inferSelect>
export type Quota = Json<typeof T.apiQuotaPolicies.$inferSelect> & QuotaView
export type Service = Omit<Json<typeof T.apiConnectedServices.$inferSelect>, 'secretSealed' | 'previousSecretSealed'> & { totalRequests: number; quotas: Quota[] }
export type UsageEvent = Json<typeof T.apiUsageEvents.$inferSelect>
export type AuditEvent = Json<typeof T.apiAuditEvents.$inferSelect>
export type Alert = Json<typeof T.apiAlerts.$inferSelect>
export type Health = Json<typeof T.apiHealthChecks.$inferSelect>
export type ProviderListItem = Provider & { modelCount: number; voiceCount: number; freeStatuses: string[]; accounts: Array<Account & { credentials: Credential[]; balance: Balance | null }>; quotas: Quota[] }
export type ProviderDetail = { provider: Provider; accounts: Account[]; credentials: Array<Credential & { versions: Version[] }>; models: Model[]; voices: Voice[]; quotas: Quota[]; prices: Price[]; balances: Balance[]; health: Health[]; configFields: Array<{ key: string; label: string; required: boolean; placeholder?: string }>; tests: Record<'connection' | 'voices' | 'models' | 'balance' | 'synthesize', boolean> }
export type NameRef = { id: string; name: string }
