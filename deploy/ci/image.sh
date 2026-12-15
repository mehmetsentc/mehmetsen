#!/usr/bin/env bash
# İmajı derler ve yalıtılmış olarak dener. Dağıtım yapmaz, kayıt deposuna göndermez.
#   deploy/ci/image.sh build <etiket> | check <etiket>
set -euo pipefail
cmd=$1 img=$2
work=$(mktemp -d)
names=(nh-off nh-on)
cleanup() { docker rm -f "${names[@]}" nh-fs >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

if [ "$cmd" = build ]; then
  docker buildx build -f deploy/ci/Dockerfile --build-arg GIT_SHA="${GITHUB_SHA:?}" --load -t "$img" .
  exit
fi

echo "== boyut ve kimlik"
docker image inspect "$img" --format 'boyut={{.Size}} kimlik={{.Id}} kullanici={{.Config.User}}'
test "$(docker image inspect "$img" --format '{{.Config.User}}')" = node

echo "== imajda sır yok (dosya adı, içerik, derleme geçmişi, ortam)"
docker create --name nh-fs "$img" >/dev/null
mkdir "$work/fs"
docker export nh-fs | tar -x -C "$work/fs" app
if find "$work/fs/app" -path '*/node_modules' -prune -o -type f \( -name '.env*' -o -name '*.key' -o -name '*.pem' -o -name '*.p12' -o -name '*.p8' -o -name '*.jks' -o -name '*.keystore' -o -name 'keystore.properties' -o -name 'google-services.json' -o -name '*service*account*.json' \) -print | grep .; then
  echo 'imajda anahtar dosyası var'; exit 1
fi
mkdir "$work/scan"
mv "$work/fs/app/.next" "$work/scan/next-build"
for d in src public data ai-server; do mv "$work/fs/app/$d" "$work/scan/$d"; done
node scripts/secret-scan.mjs dir "$work/scan"
if docker history --no-trunc --format '{{.CreatedBy}}' "$img" | grep -Ei '(SECRET|PRIVATE_KEY|PASSWORD|_TOKEN)[A-Z_]*=[^ ]'; then echo 'derleme geçmişinde sır adı'; exit 1; fi

wait_up() { for _ in $(seq 1 45); do curl -fsS -o /dev/null "http://127.0.0.1:$1/api/health" && return; sleep 2; done; docker logs "$2" | tail -40; exit 1; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
expect() { [ "$2" = "$3" ] && echo "ok   $1 ($2)" || { echo "HATA $1: $2, beklenen $3"; exit 1; }; }

echo "== açılış: bayraklar kapalı (canlıdaki durum), sır verilmeden, 2 GB bellek sınırı"
docker run -d --name nh-off --memory 2g -p 3101:3000 "$img" >/dev/null
wait_up 3101 nh-off
base=http://127.0.0.1:3101
expect 'sürüm = commit' "$(curl -fsS $base/api/health | node -p 'JSON.parse(require("fs").readFileSync(0)).version')" "${GITHUB_SHA:0:7}"
expect 'robots.txt' "$(code $base/robots.txt)" 200
asset=$(curl -s $base/social-studio | grep -o '/_next/static/[^"]*\.js' | head -1)
expect 'durağan dosya' "$(code "$base$asset")" 200
expect 'panel kapalı' "$(code $base/social-studio)" 404
expect 'API girişsiz (önce oturum, sonra bayrak)' "$(code $base/api/social-studio/workspaces)" 401
expect 'cron yetkisiz' "$(code $base/api/cron/social-automation)" "${CRON_DENIED:-401}"
docker exec nh-off sh -c 'grep -rlq "NEXT_PUBLIC_FIREBASE_PROJECT_ID\|demo-nahaber" .next/static' && echo 'ok   Firebase açık yapılandırması pakette'
docker exec nh-off node -e '
  const { createCanvas } = require("@napi-rs/canvas"); const c = createCanvas(64, 64); c.getContext("2d").fillText("ğ", 5, 20)
  if (c.toBuffer("image/png").length < 50) process.exit(1); console.log("ok   Canvas")
  const v = require("child_process").execFileSync(require("ffmpeg-static"), ["-version"]).toString().split("\n")[0]; console.log("ok   FFmpeg:", v.slice(0, 40))'
if docker exec -i nh-off node --input-type=module - < deploy/ci/check-runtime-env.mjs; then echo 'HATA: eksik ortam yakalanmadı'; exit 1; else echo 'ok   eksik ortam yakalandı'; fi

echo "== açılış: bayraklar açık, uydurma çalışma değerleri"
r() { openssl rand -hex 32; }
docker run -d --name nh-on --memory 2g -p 3102:3000 -e SOCIAL_WORKSPACES_ENABLED=true -e SECRET_ENCRYPTION_KEY="$(r)" -e CMS_SESSION_SECRET="$(r)" -e CRON_SECRET="$(r)" -e FIREBASE_ADMIN_PROJECT_ID=demo-nahaber -e FIREBASE_ADMIN_CLIENT_EMAIL=ci@demo-nahaber.iam.gserviceaccount.com -e FIREBASE_ADMIN_PRIVATE_KEY="$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null)" "$img" >/dev/null
wait_up 3102 nh-on
expect 'panel açık' "$(code http://127.0.0.1:3102/social-studio)" 200
expect 'API girişsiz' "$(code http://127.0.0.1:3102/api/social-studio/workspaces)" 401
expect 'API sahte anahtar' "$(code -H 'authorization: Bearer sahte' http://127.0.0.1:3102/api/social-studio/workspaces)" 401
docker exec -i nh-on node --input-type=module - < deploy/ci/check-runtime-env.mjs

echo "== sağlık denetimi ve bellek"
for _ in $(seq 1 40); do h=$(docker inspect nh-on --format '{{.State.Health.Status}}'); [ "$h" = healthy ] && break; sleep 2; done
expect 'docker healthcheck' "$h" healthy
docker stats --no-stream --format '{{.Name}} bellek={{.MemUsage}}' nh-off nh-on
