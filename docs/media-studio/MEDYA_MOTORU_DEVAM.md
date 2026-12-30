# Ücretsiz medya motoru: durum (30 Ara 2026)

Commit yok, yayın yok. Bayrak `API_GATEWAY_MEDIA_ENABLED` varsayılan kapalı. Hiçbir servis gerçek anahtarla denenmedi; kayıt ve anahtarlar kullanıcıda ([rehber](UCRETSIZ_API_REHBERI.md)).

## Parçalar
- `src/lib/apiCenter/`: `mediaCatalog.ts` (servisler, rehber metni, Radar sayfaları), `adapters/media.ts`, `media.ts` (yönlendirme, üretim, stok), `radar.ts`, `admin/media.ts`
- `src/lib/aiStudio/apiEngine.ts`: kuyruk; durumlar `bekliyor` ve `uretiliyor`. `after()` ve `reel-jobs-sweep` ilerletir.
- `parts.ts` (saf plan, altyazı, ffmpeg komutları), `partEngine.ts` (çok adımlı işler), `overlays.ts` (yazı katmanları), `freeCapacity.ts` (hangi araç hangi servisi ister; ekran ve sunucu ortak)
- Ekranlar: API Merkezi `GorselVideo.tsx`; AI Stüdyo `AiStudioV2.tsx`, `StockDrawer.tsx`

## Bilinmesi gerekenler
- Hesabın görsel/video anahtarı `config.media = 'acik'`; sesin «otomatik kullanım» ayarından ayrıdır.
- Aynı servisin modelleri bağdaştırıcı listesindeki sırayla denenir (kaliteli önce).
- Radar sonucu yeni tablo açmaz: `api_audit_events` içinde `radar.check`.

- Çok adımlı işlerin ilerlemesi `api.parts` içinde, ara dosyaları `ai-studio/work/<iş>/` klasöründedir; iş bitince ya da silinince temizlenir. Yeniden denenen iş hazır parçaları devralır.
- Motor açıkken hiçbir iş GPU sunucusuna gitmez; `v2v` açık hata döner.
- deAPI'de avatar ve video aynı modeldir; tabloda tekil kalsın diye avatar satırı `@ses` ekiyle yazılır.

## Sınama
`parts.test.ts`, `parts.ffmpeg.test.ts`, `media.integration.test.ts` (yerel Postgres) ve `tests/api-center/gorselVideo.e2e.mjs` (Chrome). Sağlayıcı yanıtları taklittir.

## Anahtarlar gelince
Her servisle bir gerçek deneme (görsel, video, stok); biçim farkı çıkarsa yalnız `adapters/media.ts` değişir.
