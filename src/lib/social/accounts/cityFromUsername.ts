/**
 * Kullanıcı adının ilk parçasından il slug'ı çıkarır: `hatay.nahaber` → `hatay`.
 * Yalnızca tam il slug'ı (ya da bilinen takma ad) eşleşirse döner; belirsizse null.
 */
const ALIASES: Record<string, string> = {
  afyon: 'afyonkarahisar',
}

export function cityFromUsername(username: string | null | undefined, citySlugs: ReadonlySet<string>): string | null {
  if (!username) return null
  const first = username.toLowerCase().split(/[._-]/)[0] ?? ''
  const slug = ALIASES[first] ?? first
  return citySlugs.has(slug) ? slug : null
}
