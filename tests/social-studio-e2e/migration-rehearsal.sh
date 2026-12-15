#!/bin/bash
# Emülatörde göç provası: 65 sentetik hesap → manifest → kısmi apply → devam → verify → çakışma → rollback.
# Production bilgisi kullanmaz; FIRESTORE_EMULATOR_HOST yalnız 127.0.0.1.
set -euo pipefail
cd "$(dirname "$0")/../.."
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8385 GCLOUD_PROJECT=demo-nahaber
unset FIREBASE_SERVICE_ACCOUNT_JSON FIREBASE_ADMIN_PROJECT_ID FIREBASE_ADMIN_CLIENT_EMAIL FIREBASE_ADMIN_PRIVATE_KEY GOOGLE_APPLICATION_CREDENTIALS || true
export SOCIAL_MIGRATION_MANIFEST_KEY="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')"
RUN=mig_rehearsal_$(date +%s); OUT=$(mktemp -d); F="$OUT/manifest.sealed.json"
CLI="npx tsx --conditions=react-server scripts/social-workspace-migration.mts"
SEED="node tests/social-studio-e2e/migration-seed.mjs"
$SEED reset
$SEED digest > "$OUT/before"
echo "== dry-run";  $CLI dry-run --target=emulator
IDS=$($SEED ids)
echo "== manifest"; $CLI manifest --target=emulator --run=$RUN --manifest="$F" --owner-confirmed="$IDS"
echo "== manifestte token/ad var mı"; grep -c -E 'SENTETIK_TOKEN|Sentetik' "$F" || true
echo "== manifestsiz apply reddi"; $CLI apply --target=emulator --run=$RUN --confirm=$RUN && exit 1 || true
echo "== apply (20 kayıtta kesilir)"; $CLI apply --target=emulator --run=$RUN --confirm=$RUN --manifest="$F" --max=20
echo "== verify (eksik bekleniyor)"; $CLI verify --target=emulator --run=$RUN --manifest="$F" | grep -E '"ok"|"applied"' || true
echo "== apply (devam)"; $CLI apply --target=emulator --run=$RUN --confirm=$RUN --manifest="$F"
echo "== verify"; $CLI verify --target=emulator --run=$RUN --manifest="$F"
echo "== apply (tekrar)"; $CLI apply --target=emulator --run=$RUN --confirm=$RUN --manifest="$F"
$SEED later-change
echo "== rollback (1 çakışma bekleniyor)"; $CLI rollback --target=emulator --run=$RUN --confirm=$RUN --manifest="$F"
$SEED digest > "$OUT/after"
echo "== fark (yalnız sonradan değişen kayıt bekleniyor)"; diff "$OUT/before" "$OUT/after" || true
echo "== production kapısı"; SOCIAL_WORKSPACE_MIGRATION_APPLY= $CLI apply --target=production --run=$RUN --confirm=$RUN --manifest="$F" && exit 1 || true
rm -rf "$OUT"
