# Mevcut entegrasyonları API Merkezi'ne geçirme planı

Hiçbir entegrasyon bugün taşınmadı, hiçbir ortam değişkeni silinmedi. Sıra her entegrasyon için ayrı ve onaylı yürür.

1. Envanter: **Güvenlik ve Yetkiler → Eski ortam değişkenleri** (yalnız ad ve tanımlı/tanımsız).
2. Sağlayıcıyı katalogdan ekle, hesap ve kotaları doğrula.
3. Sağlayıcıda **yeni** bir anahtar oluştur; mevcut anahtar yerinde kalsın.
4. Yeni anahtarı kasaya ekle, test et, etkinleştir.
5. Kullanan servis için dar yetkili servis kimliği oluştur.
6. Servise, varsayılanı kapalı bir seçenekle gateway istemcisini ekle.
7. Deneme ortamında aynı metinlerle eski ve yeni yolu karşılaştır (ses, süre, kota sayacı).
8. Üretimde tek bir düşük riskli işte aç, en az 7 gün sayaçları izle.
9. Tam geçiş. Gateway kapalıyken eski yol **yalnız ücretsiz sınır sayacı sağlamsa** çalışsın; sessizce ücretli çağrıya dönmesin.
10. Eski anahtarı sağlayıcıda iptal et, ardından ortam değişkenini kaldır (ayrı onay).

## Önerilen sıra

| Sıra | Entegrasyon | Not |
|---|---|---|
| 1 | Reels / haber seslendirme (Google Cloud TTS) | Adaptör mevcut aylık sayaçtan da düşer. Mevcut kod anahtarı URL sorgusunda gönderiyor; geçişle başlığa taşınır. |
| 2 | Gemini TTS | Ücretsiz sınır AI Studio'dan okunup elle girilmeli |
| 3 | Metin AI (Gemini, DeepSeek vb.) | Önce metin işlemi ve adaptörü yazılmalı; bugün gateway yalnız `tts.synthesize` bilir |
| — | Ödeme, Firebase, veritabanı, Meta/sosyal OAuth, R2, cron sırları | **Taşınmaz** |
