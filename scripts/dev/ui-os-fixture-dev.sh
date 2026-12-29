#!/usr/bin/env bash
# UI-OS-1 görsel test ortamı: yönetim panelini üretim Firebase'i olmadan, fikstür kullanıcıyla açar.
# Yalnız `next dev`. Hiçbir .env dosyası okunmaz/yazılmaz; değerler sahte ve demo- projesidir.
# Kullanım: bash scripts/dev/ui-os-fixture-dev.sh [port]
set -euo pipefail
cd "$(dirname "$0")/../.."
if ls .env.local .env.development.local .env.development .env >/dev/null 2>&1; then
  echo "Bu klasörde .env dosyası var; fikstür ortamı üretim bilgisiyle karışmasın diye başlatılmadı." >&2
  exit 1
fi
PORT="${1:-3456}"
NEXT_BIN="$(node -p "require.resolve('next/dist/bin/next')")"
exec env -i PATH="$PATH" HOME="$HOME" \
  NODE_ENV=development \
  NEXT_TELEMETRY_DISABLED=1 \
  NEXT_PUBLIC_UI_OS_FIXTURE=1 \
  NEXT_PUBLIC_FIREBASE_API_KEY=fixture-not-a-key \
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=localhost \
  NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-uios \
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=demo-uios.invalid \
  NEXT_PUBLIC_FIREBASE_APP_ID=1:0:web:fixture \
  NEXT_PUBLIC_SOCIAL_STUDIO_V3="${UIOS_SOCIAL_V3:-1}" \
  NEXT_PUBLIC_MEDIA_STUDIO_V2_SHELL_ENABLED="${UIOS_MS_V2:-1}" \
  NEXT_PUBLIC_MEDIA_STUDIO_ENABLED="${UIOS_MS:-1}" \
  API_CENTER_ADMIN_ENABLED="${UIOS_API_CENTER:-true}" \
  NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED="${UIOS_API_CENTER:-true}" \
  VIDEO_LIBRARY_ENABLED="${UIOS_LIBRARY:-true}" \
  MERCEK_ENABLED="${UIOS_MERCEK:-true}" \
  NEXT_PUBLIC_MERCEK_ENABLED="${UIOS_MERCEK:-true}" \
  node "$NEXT_BIN" dev -p "$PORT"
