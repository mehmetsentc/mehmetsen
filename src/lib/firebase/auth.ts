import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { firebaseApp } from './config'
import { UI_OS_FIXTURE, UI_OS_FIXTURE_DEAD_HOST, UI_OS_FIXTURE_DEAD_PORT, installUiOsFixtureAuthUser } from '@/lib/dev/uiOsFixture'

// getAuth includes popupRedirectResolver + persistence — required for Google popup/redirect.
export const auth = getAuth(firebaseApp)
// UI-OS-1 görsel test fikstürü (yalnız next dev + demo projesi): Auth isteği hiçbir dış sunucuya gitmez.
if ((process.env.NODE_ENV === 'development' && UI_OS_FIXTURE) && typeof window !== 'undefined') {
  connectAuthEmulator(auth, `http://${UI_OS_FIXTURE_DEAD_HOST}:${UI_OS_FIXTURE_DEAD_PORT}`, { disableWarnings: true })
  // Yalnız istemci: currentUser/onAuthStateChanged sahte kullanıcı döner; token sunucuya gitmez
  // (fikstürde /api istekleri tarayıcıda yanıtlanır), hiçbir sunucu doğrulaması atlanmaz.
  installUiOsFixtureAuthUser(auth)
}

let authReadyPromise: Promise<void> | null = null

/** Waits until Firebase restores any persisted session. */
export function ensureAuthReady(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()

  if (!authReadyPromise) {
    if (typeof auth.authStateReady === 'function') {
      authReadyPromise = auth.authStateReady().then(() => undefined).catch(() => undefined)
    } else {
      authReadyPromise = new Promise<void>((resolve) => {
        const unsub = auth.onAuthStateChanged(() => {
          unsub()
          resolve()
        }, () => resolve())
      })
    }
  }

  return authReadyPromise
}

/** Returns the current Firebase ID token after session is ready, or null if unauthenticated. */
export async function getClientAuthToken(forceRefresh = false): Promise<string | null> {
  await ensureAuthReady()
  const user = auth.currentUser
  if (!user) return null
  try {
    return await user.getIdToken(forceRefresh)
  } catch {
    return null
  }
}
