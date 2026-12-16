# Sonraki Görev

**Durum (16 Ara 2026, Faz 04C.1):** READY WITH LIMITATIONS ([rapor](reports/PHASE-04C.1.md)). App Review gönderildi, Meta incelemesi sürüyor. **10 Ocak 2027'de inceleyici erişimi denetlenmeli** (bitiş 15 Ocak). **Proje sahibi kararı (16 Ara 2026): K80 kodu Meta kararı gelene kadar canlıya alınmaz;** karar gelince yeniden sorulur. K81 için Cloudflare kuralı ayrıca onay bekliyor. Adımlar: [izleme belgesi](APP_REVIEW_MONITORING.md). Yeni faz başlatılmadı.

**Durum (16 Ara 2026, Faz 04B.3):** READY WITH LIMITATIONS ([rapor](reports/PHASE-04B.3.md)). Canlıda (`4fe8927`), K75 kapandı. Sıradaki iş proje sahibinin kararlarını bekliyor (rapor §14). Faz 05 başlatılmadı.

**Durum (16 Ara 2026, Faz 04B.2):** READY WITH LIMITATIONS ([rapor](reports/PHASE-04B.2.md)). Canlıda (`584cc84`). A paketi yapıldı: Facebook bağlama, yayın ve düzenleme gerçek Sayfada çalıştı. Sıradaki iş: K75 düzeltmesinin canlıya alınması ve silme kaydının kapatılması (onay bekliyor), sonra B paketi. Sonraki faz başlatılmadı.

**Durum (15 Ara 2026, Faz 04B):** READY WITH LIMITATIONS ([rapor](reports/PHASE-04B.md)). Kod özellik dalında, canlıda değil. Faz 05 başlatılmadı.

Proje sahibinin karar paketi:
1. Deponun özele alınması ([plan](PRIVATE_REPOSITORY_MIGRATION.md)).
2. Üç test hesabı, sonra bağlama ve 5 deneme gönderisi ([hesaplar](META_REAL_OAUTH_TESTS.md), [içerik](META_REAL_PUBLISH_TESTS.md)).
3. Faz 04B'nin canlıya alınması ve inceleyici bayrağı ([sıra](REVIEWER_WORKSPACE_PLAN.md)).
4. Yasal metinler ([taslak](PRIVACY_TEXT_DRAFT.md)).
5. Testlerden sonra: Tech Provider beyanı, en son App Review gönderimi.

**Durum (15 Ara 2026, Faz 03.1):** READY WITH LIMITATIONS ([rapor](reports/PHASE-03.1.md)). Canlıda (`783b720`), bayraklar kapalı. Faz 04B otomatik başlatılmadı.

Proje sahibinden beklenenler:
1. Deponun özele alınması kararı; önce Coolify ve Railway yetkisi ([plan](PRIVATE_REPOSITORY_MIGRATION.md)).
2. Faz 04B için: test Facebook Sayfası, Instagram ve Threads hesapları; Tech Provider beyanı.

Ertelendi (proje sahibinin kararı, 15 Ara 2026): S-02 ve S-03 mobil anahtar işlemleri ([plan](SECRET_ROTATION_PLAN.md)). Risk açık kalır; yeni mobil sürümden önce yeniden ele alınmalı.

Ana klasör güncellenmeden (pull/merge) önce: yerel imza dosyaları depodan çıkarıldığı için ana klasörde silinecek. Kullanılıyorsa önce depo dışına kopyalanmalı.

**Durum (15 Ara 2026, Faz 03):** READY WITH LIMITATIONS ([rapor](reports/PHASE-03.md)). Faz 04B otomatik başlatılmadı.

Proje sahibinden beklenenler:
1. **K54:** depodaki eski anahtar dosyaları ve deponun görünürlüğü.
2. ✅ Faz 03 canlıda (`6df4750`). İlk yeni YouTube bağlantısı izlenmeli.
3. Faz 04B kararı: gerçek yayın test alanıyla sınırlı olarak müşteri paneline bağlansın mı.
4. Sunucu dışı derlemeye geçiş (CI_BUILD_ARCHITECTURE).
5. Migration Apply: manifest yedek yerine kabul ediliyor mu.

**Durum (15 Ara 2026, Faz 02):**
- Faz 02 kodu canlıda (`a0fc0141`, bayraklar kapalı). Sonuç: READY WITH LIMITATIONS ([rapor](reports/PHASE-02.md)).
- Faz 03 otomatik başlatılmadı.
- Proje sahibinden beklenen kararlar:
  1. Coolify derleme belleği: swap 12 GB yapıldı (15 Ara); sonraki yayında izlenecek. Kalıcı çözüm sunucu dışı derleme (altyapı onayı).
  2. Yedekleme kapalı, ek maliyet istenmiyor (D-025). 6 hesap teyit edildi (D-024). Migration Apply bekliyor; sistem onsuz çalışır.
  3. İzole E2E ortamı: emülatör + test Postgres + test CMS kullanıcıları. Editör rolü testi bunu bekliyor.

**Durum (15 Ara 2026):**
- Faz 01 kodu hazır: `b1c18c4` (özellik dalı). Sonuç: READY WITH LIMITATIONS ([rapor](reports/PHASE-01.md)).
- Canlıda: `c9ecbf8`. Canlı tarayıcı kontrolü yapıldı. Açık: editör rolüyle yetki testi, Coolify derleme belleği.
- Faz 02 otomatik başlatılmadı.


**Durum (14 Ara 2026):**
- Faz 04A.1 tamamlandı. Canlı commit: `e3d8bfb`.
- Sonuç: READY WITH LIMITATIONS ([rapor](reports/PHASE-04A.1.md)).
- Faz 01 otomatik başlatılmadı; proje sahibinin onayını bekliyor.

## Proje sahibinden beklenenler (öncelik sırası)

1. **Cron sırrı uyuşmazlığı (K45)**
   - `EVENTS_SYNC_SECRET`, `CRON_SECRET` ile aynı değil.
   - Etkisi: news-mirror-reconcile 14:40 UTC'den beri 401 alıyor. events-sync, eczane, iskur ve paribu görevleri de etkileniyor.
   - Önerilen çözüm: Coolify'dan `EVENTS_SYNC_SECRET`'i silip yeniden başlatmak (onay gerekli).
2. **`SOCIAL_META_WEBHOOK_VERIFY_TOKEN`**
   - Üretin: `openssl rand -hex 32 | tr -d '\n' | pbcopy`
   - Coolify'a Runtime değişkeni olarak ekleyin, ardından Restart.
   - İsteğe bağlı: Meta → Webhooks → "Verify and save".
3. **TikTok (K46)**
   - Portaldaki iki uygulama (NaHaber: Draft; AIpostBee: In review, aipostbee.com) nahaber.com için çalışmıyor.
   - nahaber.com callback'ini kullanan TikTok uygulamasının hangi geliştirici hesabında olduğunu bildirin.
4. IG ve Threads callback protokolleri için kanıt; ardından paneldeki kayıt.
5. Tech Provider beyanı ve App Review gönderimi (proje sahibi).
6. Önceki listeden açık kalanlar:
   - K18
   - Railway `crawler-tick`
   - Hetzner 2FA

## Faz 00.4 — tamamlandı ([rapor](reports/PHASE-00.4.md), READY WITH LIMITATIONS)

Bulgular:
- Advanced Access 0.
- App Review'ın ön koşulu Tech Provider beyanı; beyan geri alınamaz.
- Silme ve deauthorize callback'leri yok.
- FB Login configuration'ı yok.
- `instagram_content_publish` izni eklenmemiş.

## Faz 04A — canlıda (`e3d8bfb`), 04A.1 ile kapandı ([rapor](reports/PHASE-04A.md))

Kalan (sırayla):
1. Canlı dala push (`e592a92` + belgeler) → Coolify build → smoke test (imzasız POST 400, GET 405, ana sayfa/CMS, 65 hesap, cron).
2. Meta paneline callback URL'leri (META_CALLBACK_INVENTORY): FB Login for Business Ayarlar, Instagram business login settings, Threads Settings.
3. **Proje sahibi — webhook verify token:**
   - Üret: `openssl rand -hex 32 | tr -d '\n' | pbcopy`
   - Coolify → Environment Variables → Add: `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` (Runtime). Ardından Restart.
   - İsteğe bağlı: Meta → Instagram → Webhooks → Verify token alanına aynı değer → "Verify and save" (abonelikler korunur).
4. **Proje sahibi — Graph API Explorer test çağrıları (salt okunur, izin başına 1):** instagram_business_manage_insights (`/{ig-user-id}/insights`), instagram_business_manage_comments (`/{media-id}/comments` GET), instagram_basic, instagram_manage_comments (GET), pages_read_user_content (`/{page-id}/feed`), pages_manage_metadata (`/{page-id}/subscribed_apps` GET), threads_manage_insights (`/{threads-user-id}/threads_insights`), threads_read_replies (`/{thread-id}/replies`). Yazma isteyenler (pages_manage_engagement, pages_messaging, threads_manage_replies) için test hesabı gerekli.

## Sonra: Faz 01 — Profesyonel admin paneli

- Plan: [ADMIN_REDESIGN.md](ADMIN_REDESIGN.md).
- Direktif §16'daki 14 öğeli navigasyon esas alınır.

**Çalışma dalı:** `claude/nahaber-social-studio-32cc1c` (worktree).
