/**
 * Genel Bakış sayıları ile Sağlayıcılar süzgecinin ORTAK tanımı.
 * Kaynak: src/lib/apiCenter/admin/reports.ts (`broken`, `notConfigured`). Sayıya tıklanınca aynı kayıtlar listelenmelidir.
 */
type AccountLike = { lastHealthStatus?: string | null; circuitOpenUntil?: string | null; credentials: ReadonlyArray<{ status: string }> }
export type ProviderLike = { accounts: ReadonlyArray<AccountLike> }

/** Etkin anahtarı olmayan sağlayıcı (geçersiz anahtar da buna girer). */
export const isKeyless = (p: ProviderLike): boolean => !p.accounts.some((a) => a.credentials.some((c) => c.status === 'ACTIVE'))

/** Son sağlık denetimi başarısız ya da devresi şu an açık olan sağlayıcı. */
export const isBroken = (p: ProviderLike, now: number): boolean =>
  p.accounts.some((a) => (!!a.lastHealthStatus && a.lastHealthStatus !== 'OK') || (!!a.circuitOpenUntil && new Date(a.circuitOpenUntil).getTime() > now))
