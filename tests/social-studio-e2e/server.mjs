/** Production derlemesini izole ortam değişkenleriyle açar. Anahtarlar her koşuda üretilir, diske yazılmaz. */
import { spawn } from 'node:child_process'
import { generateKeyPairSync, randomBytes } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_PORT } from './gateway.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
export async function startApp({ onLog = () => {}, env: extra = {} } = {}) {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
  const env = {
    PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1',
    NODE_OPTIONS: `--import ${path.join(here, 'provider-preload.mjs')}`,
    GCLOUD_PROJECT: 'demo-nahaber', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8385', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9399', FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1:9398',
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ type: 'service_account', project_id: 'demo-nahaber', client_email: 'e2e@demo-nahaber.iam.gserviceaccount.com', private_key: privateKey }),
    FIREBASE_STORAGE_BUCKET: 'demo-nahaber.appspot.com', NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'demo-nahaber.appspot.com', NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-nahaber',
    NEXT_PUBLIC_APP_URL: 'https://studio.nahaber.test', SOCIAL_OAUTH_BASE_URL: 'https://studio.nahaber.test',
    SOCIAL_WORKSPACES_ENABLED: 'true', SOCIAL_REVIEWER_ACCESS: 'true', SECRET_ENCRYPTION_KEY: randomBytes(32).toString('hex'), CMS_SESSION_SECRET: randomBytes(32).toString('hex'),
    SOCIAL_FB_APP_ID: '1111111', SOCIAL_FB_APP_SECRET: randomBytes(16).toString('hex'), SOCIAL_THREADS_APP_ID: '3333333', SOCIAL_THREADS_APP_SECRET: randomBytes(16).toString('hex'),
    ...extra,
  }
  const child = spawn(path.join(here, '../../node_modules/.bin/next'), ['start', '-H', '127.0.0.1', '-p', String(APP_PORT)], { cwd: path.join(here, '../..'), env, stdio: ['ignore', 'pipe', 'pipe'] })
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => onLog(String(d)))
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error('next start kapandı')
    if (await fetch(`http://127.0.0.1:${APP_PORT}/robots.txt`).then((r) => r.ok, () => false)) return { child, close: () => child.kill() }
    await new Promise((r) => setTimeout(r, 500))
  }
  child.kill()
  throw new Error('next start açılmadı')
}
