/**
 * Çalışma ortamı denetimi. Yalnız değişken ADLARINI yazar; değerleri asla yazmaz.
 * İmajın içinde dosya olarak durmaz; standart girdiden çalışır:
 *   docker exec -i <kapsayıcı> node --input-type=module - < deploy/ci/check-runtime-env.mjs
 */
const has = (k) => !!process.env[k]?.trim()
const anyOf = (...groups) => groups.some((g) => g.every(has))
const errors = []
const warnings = []
if (!anyOf(['FIREBASE_SERVICE_ACCOUNT_JSON'], ['FIREBASE_ADMIN_PROJECT_ID', 'FIREBASE_ADMIN_CLIENT_EMAIL', 'FIREBASE_ADMIN_PRIVATE_KEY'])) errors.push('Firebase yönetici kimliği (FIREBASE_SERVICE_ACCOUNT_JSON ya da FIREBASE_ADMIN_*)')
for (const k of ['SECRET_ENCRYPTION_KEY', 'CMS_SESSION_SECRET', 'CRON_SECRET']) if (!has(k)) errors.push(k)
for (const k of ['SOCIAL_FB', 'SOCIAL_IG', 'SOCIAL_THREADS']) if (has(`${k}_APP_ID`) !== has(`${k}_APP_SECRET`)) errors.push(`${k}_APP_ID ve ${k}_APP_SECRET birlikte tanımlanmalı`)
// Sır, tarayıcıya giden bir ada yazılmış olmamalı.
for (const k of Object.keys(process.env)) if (/^NEXT_PUBLIC_.*(SECRET|PRIVATE|TOKEN|PASSWORD|SERVICE_ACCOUNT)/.test(k)) errors.push(`${k}: gizli değer NEXT_PUBLIC_ ile tanımlanamaz`)
const on = (k) => process.env[k]?.trim() === 'true'
if (on('SOCIAL_WORKSPACE_PUBLISHING') && !on('SOCIAL_WORKSPACES_ENABLED')) errors.push('SOCIAL_WORKSPACE_PUBLISHING açık ama SOCIAL_WORKSPACES_ENABLED kapalı')
for (const k of ['SOCIAL_WORKSPACES_ENABLED', 'SOCIAL_WORKSPACE_ONBOARDING', 'SOCIAL_WORKSPACE_PUBLISHING']) if (on(k)) warnings.push(`${k} AÇIK`)
for (const w of warnings) console.log(`uyarı: ${w}`)
for (const e of errors) console.error(`eksik/hatalı: ${e}`)
console.log(errors.length ? `ortam: ${errors.length} sorun` : 'ortam: uygun')
process.exit(errors.length ? 1 : 0)
