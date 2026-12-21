/**
 * UI-OS-1 fikstür API sözleşmesi — YALNIZ `next dev` + fikstür bayrağı.
 * Tarayıcıdaki same-origin `/api/*` isteği sunucuya gitmeden bu tablolardan yanıtlanır.
 * Eşleşme yoksa 503 döner (gerçek hata durumu görülür). Hiçbir yanıt gerçek kişi/kurum verisi içermez.
 */
export type FixtureMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export interface FixtureRoute {
  method: FixtureMethod
  /** Tam yol ya da RegExp (pathname üzerinde) */
  path: string | RegExp
  /** JSON gövde üretir; `status` verilmezse 200 */
  respond: (ctx: { pathname: string; search: URLSearchParams; body: unknown }) => { status?: number; json: unknown }
  /** Kısa açıklama (rapor için) */
  note?: string
}

export function matchFixtureRoute(routes: FixtureRoute[], method: string, pathname: string): FixtureRoute | undefined {
  const m = method.toUpperCase()
  return routes.find((r) => r.method === m && (typeof r.path === 'string' ? r.path === pathname : r.path.test(pathname)))
}
