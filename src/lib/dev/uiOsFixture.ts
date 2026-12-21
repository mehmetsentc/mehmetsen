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

/** Derleme zamanında gömülür (Next.js NEXT_PUBLIC_* ve NODE_ENV satır içi değiştirme). */
export const UI_OS_FIXTURE: boolean = isUiOsFixtureEnabled({
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_UI_OS_FIXTURE: process.env.NEXT_PUBLIC_UI_OS_FIXTURE,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
})

/** Dinlenmeyen yerel uç: emülatör bağlantıları buraya gider ve hemen başarısız olur. */
export const UI_OS_FIXTURE_DEAD_HOST = '127.0.0.1'
export const UI_OS_FIXTURE_DEAD_PORT = 9

export const UI_OS_FIXTURE_USER: User = {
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

/**
 * Fikstür modunda tarayıcıdan `/api/*` isteği sunucuya hiç gitmez: yerel sunucu da dış servis
 * (hava durumu, döviz, sosyal API…) çağırmaz. Sayfalar gerçek hata/boş durumlarını gösterir.
 */
export function installUiOsFixtureFetchGuard(target: { fetch: typeof fetch; location?: { origin: string } }): void {
  const w = target as typeof target & { __uiOsFetchGuard?: boolean }
  if (w.__uiOsFetchGuard) return
  w.__uiOsFetchGuard = true
  const original = target.fetch.bind(target)
  target.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    let path = raw
    try {
      const u = new URL(raw, target.location?.origin ?? 'http://localhost')
      if (target.location && u.origin !== target.location.origin) return original(input, init)
      path = u.pathname
    } catch {
      /* göreli yol */
    }
    if (path.startsWith('/api/')) {
      return new Response(JSON.stringify({ ok: false, error: 'UI-OS fikstür: API kapalı (görsel test)' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return original(input, init)
  }) as typeof fetch
}
