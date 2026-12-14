# Tech Provider ve Access Verification Durumu

Kaynak: Meta Developer paneli, 14 Ara 2026, salt okunur inceleme.

## Panelde görülen

- **Pano:** "Become a Tech Provider — Become a Tech Provider to submit to App Review and request access to user data and data from other businesses."
  - Meta'ya göre, NaHaber uygulamasının App Review'a başvurması ve başka işletmelerin verisine erişmesi için önce Tech Provider olarak tanımlanması gerekiyor.
- **Düğmeye basınca açılan pencere:** "Are you building this app to provide services for a client or another business?"
  - Açıklama: Bu seçenek, başka business portföylerine ait verilere hizmet vermek için erişmesi gereken işletmeler içindir. Yayından önce ek veri soruları ve App Review onayı gerekir.
  - Uyarı: **"This decision cannot be reversed after you've been identified as a Tech Provider."**
  - Adımlar: İşletme doğrulaması, ardından Uygulama İncelemesi (veri kullanımı, veri işleme ve veri koruma soruları).
- **Pencerede ne yapıldı:** "Go back" ile çıkıldı. **Beyan yapılmadı.**

## Değerlendirme

- NaHaber'in hedefi, bağımsız müşterilerin kendi hesaplarını bağlaması (direktif §1, §3). Bu tanım Tech Provider'a uyuyor.
- Bu beyan yapılmadan rolsüz kullanıcıya açılım mümkün görünmüyor.
- Beyan **geri alınamaz ve bağlayıcı**. Direktif §5 ve §14 gereği son adım proje sahibine aittir.
- **Business Verification:** Önceki denetimde tamamlandığı raporlandı. Pencere bunu ilk adım olarak sayıyor; tamam görünmesi beklenir. Beyan sonrası ekranda teyit edilecek.
- **Access Verification:** Panelde ayrı bir ekran görülmedi. Meta'nın Tech Provider akışında beyan sonrası istenebilir. Varsayılmadı; beyan sonrası incelenecek.
- **Data Use Checkup ve veri koruma soruları:** Beyan sonrası açılır. Taslak cevapların hazırlanması Faz 04'tedir.

## Beyandan önce hazır olması önerilenler

Bunlar App Review'da sorulacak; beyanı bekletmezler.

1. Veri silme callback'i ve deauthorize callback'i (`DATA_DELETION_COMPLIANCE.md`).
2. Facebook Login for Business configuration'ı (`OAUTH_PUBLIC_FLOW.md`).
3. İzole bir reviewer workspace'i (direktif §13). Faz 02 workspace temeli olmadan sınırlı yapılabilir.

## Proje sahibinin kararı

**"Yes, I'm a Tech Provider"** beyanı ne zaman yapılsın?

- **Öneri:** Callback'ler canlıya alındıktan sonra (Faz 04 başı).
- **Neden:** Beyan sonrası App Review soruları bu endpoint'leri isteyecek.
- **Kim yapar:** Proje sahibi onay verince düğmeye proje sahibi kendisi basar. Asistan bağlayıcı beyanı göndermez.
