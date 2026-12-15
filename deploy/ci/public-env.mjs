/**
 * Yalnız NEXT_PUBLIC_* değerlerini yazar (tarayıcı paketine zaten giren, gizli olmayan değerler).
 * GitHub «Variables» içinde yoksa açıkça sahte yer tutucu kullanır.
 */
const vars = JSON.parse(process.env.VARS || '{}')
const FALLBACK = { NEXT_PUBLIC_FIREBASE_API_KEY: 'ci-placeholder', NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'demo-nahaber.firebaseapp.com', NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-nahaber', NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'demo-nahaber.appspot.com', NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '0', NEXT_PUBLIC_FIREBASE_APP_ID: '1:0:web:0' }
const out = { ...FALLBACK }
for (const [k, v] of Object.entries(vars)) if (/^NEXT_PUBLIC_[A-Z0-9_]+$/.test(k)) out[k] = String(v)
// STRICT: kayıt deposuna gidecek imajda yer tutucu kalamaz.
const missing = Object.keys(FALLBACK).filter((k) => !(k in vars))
if (process.env.STRICT && missing.length) {
  console.error(`GitHub Variables eksik: ${missing.join(', ')}`)
  process.exit(1)
}
for (const [k, v] of Object.entries(out)) console.log(`${k}=${JSON.stringify(v)}`)
