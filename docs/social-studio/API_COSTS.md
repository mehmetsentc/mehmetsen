# API Maliyetleri

> 14 Ara 2026 durumu. Hiçbir ücretli servis satın alınmadı veya etkinleştirilmedi.

| Servis | Model | Mevcut durum | Not |
|---|---|---|---|
| Meta Graph / Instagram / Threads | Ücretsiz, hız sınırlı | Uygulama hız sınırı kullanımı %0 (pano) | Çok kiracılıda hesap başı BUC sınırları izlenmeli |
| WhatsApp Business Platform | Konuşma/mesaj başına ücret (Meta fiyatlandırması) | Kullanılmıyor | Faz 08'de güncel fiyat resmî sayfadan doğrulanacak; ücretli kullanım onay ister |
| TikTok Content Posting API | Ücretsiz; denetimsiz uygulamada gönderiler özel kalır | 2 uygulama (NaHaber, AIpostBee) | Audit durumu Faz 09'da incelenecek |
| X API | **Kullandıkça öde (kredi)** | Konsol: bakiye ≈ $9,98 (5 $ kredi + 4,98 $ ücretsiz); son 30 gün 1 istek, 0 post maliyeti; uygulamalar OnyediTivi (Development), AIpostBee (Production) | "Auto recharge" **açılmadı**. Her post ücretli olabilir → Faz 10'da hesap başı limit zorunlu |
| YouTube Data API | Ücretsiz kota (günlük birim) | Video yükleme yüksek birim harcar | Kota izleme eklenmeli |
| AI (Gemini, DeepSeek, Anthropic) | Token başına | Sistem Durumu: DeepSeek + Gemini yapılandırılmış | Gelen kutusu AI taslakları ve vekil editör maliyeti ölçülmüyor |
| Altyapı | Hetzner CPX32 + Coolify, Railway (workers), Firestore, Neon | Sosyal için ek servis yok | Ayrı worker'lar Railway maliyetini artırabilir — onayla |

## Kontrol önerileri

- Workspace + platform başına API çağrı sayacı (Faz 02/17).
- Ücret doğuran işlemler (X post, WhatsApp mesaj, AI üretim) için workspace bazlı günlük tavan.
- Polling yerine webhook: Meta yorum/mention webhook'u aboneliği (şu an yorumlar 7 gün polling ile okunuyor).
