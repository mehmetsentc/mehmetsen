# API Merkezi — testler

Gerçek sağlayıcı, gerçek anahtar veya üretim verisi kullanılmaz.

## Birim ve entegrasyon

`tests/api-center/pg.sh` geçici bir yerel Postgres açar; port `API_CENTER_TEST_PG` ile verilir. Port verilmezse entegrasyon testleri atlanır.

```bash
API_CENTER_TEST_PG=54329 npx vitest run src/lib/apiCenter
```

## Tarayıcı (production derlemesi + Chrome)

1. `npm ci --prefix tests/social-studio-e2e`
2. `firebase emulators:start --config firebase.emulator.json --project demo-nahaber --only auth,firestore,storage`
3. `source tests/social-studio-e2e/env.sh` ardından `NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED=true NEXT_PUBLIC_MEDIA_STUDIO_V2_SHELL_ENABLED=true npx next build`
4. Test:

```bash
API_CENTER_TEST_PG=54329 node --test tests/api-center/apiMerkezi.e2e.mjs
API_CENTER_TEST_PG=54329 node --test --test-force-exit tests/api-center/kategoriSesleri.e2e.mjs
API_CENTER_TEST_PG=54329 node --test --test-force-exit tests/api-center/gorselVideo.e2e.mjs
API_CENTER_TEST_PG=54329 node --test --test-force-exit tests/api-center/aiServisleri.e2e.mjs
```

Sağlayıcı yanıtları `tests/api-center/preload.mjs` içinde taklittir; uygulama kodunda taklit yolu yoktur. Ekran görüntüsü klasörü: `E2E_SHOTS`.
