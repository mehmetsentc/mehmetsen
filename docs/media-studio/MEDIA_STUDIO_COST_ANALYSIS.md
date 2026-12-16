# Medya Stüdyosu — maliyet analizi

**Bu fazın ek maliyeti: $0.** GPU açılmadı, ücretli üretim ve yeni abonelik yok. Yerel denemeler bu bilgisayarda yapıldı.

## Gerçekleşen RunPod harcaması (salt okunur fatura kaydı)

Dönem: 16 Kasım – 16 Aralık 2026. İlk kayıt 6 Aralık; 16 Aralık günü tamamlanmamıştı.

| Kalem | Tutar |
|---|---|
| GPU | $10,58 (yaklaşık 4,8 saat) |
| Depolama | $6,11 |
| Geçici disk | $0,06 |
| **Toplam** | **$16,75** |

- GPU kapalıyken de depolama **günde $0,66**, ayda yaklaşık **$20** tutuyor.
- Depolama iki yerde: 220 GB'lık `nahaber-ai` ağ diski ve `ai-media-engine-model-cache` genel diski. İkisinde aynı modellerin bulunup bulunmadığı NOT VERIFIED.
- Elle açılmış bir A100 sunucusu **durdurulmuş** hâlde (saatlik $2,19). Çalışmadığı için GPU ücreti yazmıyor. Gerekli olup olmadığına siz karar verin; hiçbir şey silinmedi.
- Sunucusuz uç nokta yok.

## Diğer kalemler

| Kalem | Bugün | Tavan |
|---|---|---|
| Google TTS | 16 Aralık'ta Standard 2,72M, WaveNet 2,57M karakter kalmış. **Chirp 3 HD'de 950 binden yalnız 55 bin kalmış** | Var: %95'te durur |
| Gemini ses | Kullanım NOT VERIFIED | Varsayılan $10/ay |
| AI görsel | Kullanım NOT VERIFIED | $15/ay |
| Sahne canlandırma | Kullanım NOT VERIFIED | $5/ay |
| **AI Stüdyo GPU** | yukarıda | **YOK** |
| Metin AI | DeepSeek'te bakiye hatası görüldü | Elle yapılan editör işlemleri için varsayılan dolar tavanı bulunmadı |
| Video üretimi (ffmpeg) | Sunucu CPU'su; birim maliyet NOT VERIFIED | Reels'te aynı anda 1 iş |
| R2, Firebase Storage | Boyut NOT VERIFIED | Otomatik temizlik bulunmadı |

## GPU senaryoları (tahmin)

Varsayım: $2,19/saat; her oturumda 15–20 dakikalık açılış ve bekleme payı.

| Senaryo | Aylık GPU |
|---|---|
| Günde 1 kısa video, tek başına | ~$22–27 |
| Günde 5 kısa video, ayrı ayrı | ~$109–136 |
| Günde 5 kısa video, tek oturumda | ~$43–49 |
| GPU sürekli açık | ~$1.577 |

Depolama ($20/ay) ayrıca eklenir. En büyük tasarruf işleri toplu göndermektir.

## Öneriler

1. GPU'ya aylık ve günlük tavan; gönderimden önce dolar tahmini ve onay. (Tavan tutarı sizin kararınız.)
2. Ücretli olmayan işler için toplu gönderim: "Akşam 20.00 grubuna ekle".
3. Chirp 3 HD bitince WaveNet'e geçiş önerisi ekranda çıksın; ücretli kullanıma sessizce geçilmesin.
4. İki model diskinin karşılaştırılması. Silme ancak onayınızla.
5. Çöp kutusu ve kullanım denetimi kurulduktan sonra eski üretim dosyaları için saklama süresi.
6. Sağlayıcı bakiyesi bitince yöneticiye tek uyarı, üreticiye sade mesaj.

Yeni yapı için yeni sunucu, ikinci R2 alanı veya yeni AI aboneliği gerekmez.
