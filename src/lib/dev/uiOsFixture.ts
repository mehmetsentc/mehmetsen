/**
 * UI-OS-1 görsel test fikstürü — YALNIZ `next dev` + NEXT_PUBLIC_UI_OS_FIXTURE=1.
 *
 * Amaç: yönetim panelini üretim Firebase'ine, gerçek hesaba ya da veriye bağlanmadan tarayıcıda
 * açıp kabuk/menü/düzen/boş-hata durumlarını görsel olarak denetlemek.
 *
 * Güvenlik sınırları:
 * - `process.env.NODE_ENV` derlemede gömülür; `next build` çıktısında koşul her zaman false'tur,
 *   fikstür dalı ölü koddur. Ayrıca proje kimliği `demo-` ile başlamıyorsa açılmaz.
 * - Fikstür kullanıcısı yalnız istemci bağlamıdır; Firebase oturumu ve ID token'ı yoktur. Sunucu
 *   API'leri token doğrulamasını aynen yapar, yani hiçbir sunucu yetkisi atlanmaz.
 * - Auth ve Firestore istemcisi yerel, dinlenmeyen bir porta (127.0.0.1:9) yönlendirilir;
 *   googleapis'e ya da üretim projesine istek gitmez.
 */
import type { User } from '@/types/user'

export function isUiOsFixtureEnabled(env: {
  NODE_ENV?: string
  NEXT_PUBLIC_UI_OS_FIXTURE?: string
  NEXT_PUBLIC_FIREBASE_PROJECT_ID?: string
}): boolean {
  return (
    env.NODE_ENV === 'development' &&
    env.NEXT_PUBLIC_UI_OS_FIXTURE === '1' &&
    typeof env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === 'string' &&
    env.NEXT_PUBLIC_FIREBASE_PROJECT_ID.startsWith('demo-')
  )
}

/**
 * Derleme zamanında gömülür. Doğrudan `process.env.X` ifadeleri kullanılır ki Next.js/webpack bunları
 * sabitlere çevirsin ve production çıktısında koşul `false` olarak katlanıp fikstür dalları atılsın.
 */
export const UI_OS_FIXTURE: boolean =
  process.env.NODE_ENV === 'development' &&
  process.env.NEXT_PUBLIC_UI_OS_FIXTURE === '1' &&
  (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '').startsWith('demo-')

/** Dinlenmeyen yerel uç: emülatör bağlantıları buraya gider ve hemen başarısız olur. */
export const UI_OS_FIXTURE_DEAD_HOST = '127.0.0.1'
export const UI_OS_FIXTURE_DEAD_PORT = 9

/** Fonksiyon: yalnız fikstür dalında çağrılır; production'da referans kalmaz ve atılır. */
export function uiOsFixtureUser(): User {
  return {
  uid: 'ui-os-fixture-uid',
  username: 'uios_fikstur',
  displayName: 'Fikstür Yönetici',
  email: 'fixture@example.invalid',
  photoURL: null,
  bio: null,
  website: null,
  location: null,
  role: 'super_admin' as User['role'],
  isVerified: true,
  isBlocked: false,
  followersCount: 0,
  followingCount: 0,
  postsCount: 0,
  onboardingCompleted: true,
  termsAcceptedAt: '2026-12-21T00:00:00.000Z',
  createdAt: '2026-12-21T00:00:00.000Z',
  updatedAt: '2026-12-21T00:00:00.000Z',
  }
}

/** Fikstürde izin verilen yerel adresler (Next dev sunucusu, yerel Firestore emülatörü). */
export function isLocalFixtureHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1'
}

type FixtureApiHit = { status: number; json: unknown } | null
export type FixtureApiResolver = (method: string, pathname: string, search: URLSearchParams, body: unknown) => FixtureApiHit | Promise<FixtureApiHit>

/**
 * Fikstür modunda tarayıcıdan:
 * - same-origin `/api/*` isteği sunucuya HİÇ gitmez; fikstür tablosundan yanıtlanır, yoksa 503.
 *   Böylece yerel sunucu da dış servis (sosyal API, AI, hava durumu, döviz…) çağırmaz.
 * - yerel olmayan her adrese `fetch` engellenir (analitik, sosyal SDK, CDN API'leri).
 */
export function installUiOsFixtureFetchGuard(
  target: { fetch: typeof fetch; location?: { origin: string } },
  resolve: FixtureApiResolver = () => null,
): void {
  const w = target as typeof target & { __uiOsFetchGuard?: boolean; __uiOsBlocked?: string[]; __uiOsApiLog?: string[] }
  if (w.__uiOsFetchGuard) return
  w.__uiOsFetchGuard = true
  w.__uiOsBlocked = []
  // Görsel test ölçümü: yanıtlanan /api çağrıları (tekrarlayan istek sayımı için)
  w.__uiOsApiLog = []
  const original = target.fetch.bind(target)
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  target.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const origin = target.location?.origin ?? 'http://localhost'
    let u: URL
    try {
      u = new URL(raw, origin)
    } catch {
      return json(400, { ok: false, error: 'UI-OS fikstür: geçersiz adres' })
    }
    if (u.origin !== origin) {
      if (isLocalFixtureHost(u.hostname)) return original(input, init)
      w.__uiOsBlocked!.push(u.hostname)
      return json(503, { ok: false, error: 'UI-OS fikstür: dış istek kapalı' })
    }
    if (u.pathname.startsWith('/api/')) {
      const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET')).toUpperCase()
      let body: unknown = null
      if (typeof init?.body === 'string') {
        try {
          body = JSON.parse(init.body)
        } catch {
          body = init.body
        }
      }
      const hit = await resolve(method, u.pathname, u.searchParams, body)
      w.__uiOsApiLog!.push(`${method} ${u.pathname}${u.search} ${hit ? hit.status : 503}`)
      if (hit) return json(hit.status, hit.json)
      return json(503, { ok: false, error: 'UI-OS fikstür: API kapalı (görsel test)' })
    }
    return original(input, init)
  }) as typeof fetch
}

/**
 * Fikstür: Firebase Auth nesnesine yalnız istemci tarafında sahte bir oturum verir. Ekranların
 * `auth.currentUser` / `onAuthStateChanged` beklemesi çözülür. Token sabit bir metindir; fikstürde
 * `/api/*` istekleri sunucuya gitmediği için hiçbir yerde doğrulanmaz ve geçerli değildir.
 */
export function installUiOsFixtureAuthUser(auth: object): void {
  const fake = {
    uid: 'ui-os-fixture-uid',
    email: 'fixture@example.invalid',
    displayName: 'Fikstür Yönetici',
    emailVerified: true,
    isAnonymous: false,
    providerData: [],
    getIdToken: async () => 'ui-os-fixture-token',
    getIdTokenResult: async () => ({ token: 'ui-os-fixture-token', claims: { role: 'super_admin' } }),
    reload: async () => undefined,
    // SDK'nın iç token dinleyicisi (Firestore kimlik sağlayıcısı) `user.stsTokenManager.accessToken` okur;
    // alan yoksa geliştirme panelinde «1 Issue» TypeError'ı çıkar. Sabit, geçersiz fikstür metni.
    stsTokenManager: { accessToken: 'ui-os-fixture-token', refreshToken: null, expirationTime: 0 },
  }
  // SDK iç çağrıları (`_stopProactiveRefresh` vb.) sahte kullanıcıda boş işlev olarak karşılanır
  const user = new Proxy(fake as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : typeof k === 'string' && k.startsWith('_') ? () => undefined : undefined),
  })
  const a = auth as Record<string, unknown>
  // Yalnız uygulama kodunun okuduğu genel alan; SDK'nın iç `_currentUser` alanına dokunulmaz
  Object.defineProperty(a, 'currentUser', { configurable: true, get: () => user, set: () => {} })
  a.onAuthStateChanged = (next: unknown) => {
    const cb = typeof next === 'function' ? next : (next as { next?: (u: unknown) => void })?.next
    queueMicrotask(() => cb?.(user))
    return () => {}
  }
  a.onIdTokenChanged = a.onAuthStateChanged
  a.authStateReady = async () => undefined
}
