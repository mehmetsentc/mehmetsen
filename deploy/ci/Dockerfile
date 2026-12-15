# syntax=docker/dockerfile:1.7
# NaHaber — harici derleme imajı (Faz 03 §16). HAZIRLIK: Coolify bu dosyayı KULLANMAZ;
# bilinçli olarak kök dizinde değildir (Coolify yapı türü değişmesin).
#   docker build -f deploy/ci/Dockerfile --build-arg NEXT_PUBLIC_...=... .
# Derlemeye gizli değer verilmez. Yalnız NEXT_PUBLIC_* (tarayıcıya zaten giden) değerler
# build-arg olur; sırlar çalışma anında Coolify ortamından gelir.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
ARG GIT_SHA=unknown
# CI, NEXT_PUBLIC_* değişkenlerini bu dosyaya yazar (gizli değer içermez).
RUN test ! -e .env.local || (echo ".env.local imaja giremez" && exit 1)
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
RUN npm run build && rm -rf .next/cache

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /app/package.json /app/next.config.ts /app/tsconfig.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
# Çalışma anında diskten okunan dosyalar (yazı tipleri, müzik, işçi kodu, il verisi).
COPY --from=build --chown=node:node /app/src ./src
COPY --from=build --chown=node:node /app/ai-server ./ai-server
COPY --from=build --chown=node:node /app/data ./data
ARG GIT_SHA=unknown
ENV GIT_SHA=$GIT_SHA
LABEL org.opencontainers.image.revision=$GIT_SHA
USER node
EXPOSE 3000
# Yalnız sürecin yanıt verdiğini ölçer; Firestore ya da ücretli bir servise dokunmaz.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0"]
