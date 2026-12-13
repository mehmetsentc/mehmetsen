import { initializeApp, getApps, cert, applicationDefault, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { getAuth, type Auth } from 'firebase-admin/auth'
import { getStorage, type Storage } from 'firebase-admin/storage'
import { Collections } from '@/lib/firebase/collections'
import { firebaseTargetProblem, SmmTestFirebaseGuardError } from '@/lib/social/testEnvironment'

let adminApp: App | undefined
let adminDb: Firestore | undefined
let adminAuth: Auth | undefined
let adminStorage: Storage | undefined

/**
 * FinOps 13 Dec (Hetzner/Coolify): the key may arrive wrapped in quotes and with
 * escaped newlines (copied from a dotenv file), or with real newlines (Vercel).
 */
export function normalizePrivateKey(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  let key = raw.trim()
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1)
  }
  return key.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n').trim() || undefined
}

function readServiceAccountFromEnv():
  | { projectId: string; clientEmail: string; privateKey: string }
  | null {
  const jsonRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as {
        project_id?: string
        client_email?: string
        private_key?: string
      }
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key,
        }
      }
    } catch {
      // fall through to discrete env vars
    }
  }

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID?.trim()
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim()
  const privateKey = normalizePrivateKey(process.env.FIREBASE_ADMIN_PRIVATE_KEY)

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey }
  }

  return null
}

function getAdminApp(): App {
  if (adminApp) return adminApp
  if (getApps().length > 0) {
    const existing = getApps()[0]!
    // Başka bir modülün başlattığı uygulama da aynı kurala tabi.
    const smmExisting = firebaseTargetProblem({
      projectId: existing.options.projectId ?? null,
      bucket: existing.options.storageBucket ?? null,
      credential: 'cert',
    })
    if (smmExisting) throw new SmmTestFirebaseGuardError(smmExisting)
    adminApp = existing
    return adminApp
  }

  const storageBucket =
    process.env.FIREBASE_STORAGE_BUCKET?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ||
    undefined

  const serviceAccount = readServiceAccountFromEnv()
  // SMM test önizlemesi: gerçekte bağlanılacak proje/kova test projesi değilse
  // initializeApp'TEN ÖNCE durulur (production'a hiçbir istek gitmez).
  const smmProblem = firebaseTargetProblem({
    projectId: serviceAccount ? serviceAccount.projectId : process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() || process.env.GCLOUD_PROJECT,
    bucket: storageBucket,
    credential: serviceAccount ? 'cert' : 'adc',
  })
  if (smmProblem) throw new SmmTestFirebaseGuardError(smmProblem)
  if (serviceAccount) {
    adminApp = initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId,
      ...(storageBucket ? { storageBucket } : {}),
    })
    return adminApp
  }

  // GOOGLE_APPLICATION_CREDENTIALS or GCP default credentials (Cloud Functions, etc.)
  adminApp = initializeApp({
    credential: applicationDefault(),
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() || process.env.GCLOUD_PROJECT,
    ...(storageBucket ? { storageBucket } : {}),
  })
  return adminApp
}

/** Server-only Firestore client (bypasses security rules). */
export function getAdminFirestore(): Firestore {
  if (!adminDb) {
    adminDb = getFirestore(getAdminApp())
    try {
      adminDb.settings({ ignoreUndefinedProperties: true })
    } catch {
      // settings() throws if already initialized elsewhere — safe to ignore
    }
  }
  return adminDb
}

/** Server-only Auth client for verifying admin ID tokens. */
export function getAdminAuth(): Auth {
  if (!adminAuth) adminAuth = getAuth(getAdminApp())
  return adminAuth
}

/** Server-only Storage client (bypasses security rules). */
export function getAdminStorage(): Storage {
  if (!adminStorage) adminStorage = getStorage(getAdminApp())
  return adminStorage
}

/**
 * Sunucu hizmet hesabının Google Cloud erişim anahtarı (cloud-platform kapsamı).
 * Yalnız sunucu içi API çağrıları için; tarayıcıya ya da loglara yazılmaz.
 */
export async function getAdminAccessToken(): Promise<string | null> {
  try {
    const t = await getAdminApp().options.credential?.getAccessToken()
    return t?.access_token ?? null
  } catch {
    return null
  }
}

export { Collections }
