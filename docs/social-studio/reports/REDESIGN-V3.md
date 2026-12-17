# Sosyal Stüdyo yeniden tasarımı (V3) — teslim raporu

Tarih: 18 Ara 2026 · Dal: `feat/social-studio-redesign` · Canlıda: **hayır** (bayrak kapalı, yayın onayı bekliyor)

## 1. Ne yapıldı

- Yeni arayüz `/admin/sosyal` altında, yalnız `NEXT_PUBLIC_SOCIAL_STUDIO_V3=1` ile derlenirse açılır. Bayrak yoksa eski ekranlara yönlendiren bir not görünür; eski `/admin/social/*` ekranları olduğu gibi duruyor.
- Ana menü: Genel Bakış, Hesaplarım, Gelen Kutusu, Yorumlar, Paylaşımlar, İçerik Oluştur, Yayın Takvimi, Analizler. Yönetim: Otomasyonlar, İl ve Marka Ağı, Ekip ve Yetkiler, Platform İzinleri, Sistem Sağlığı, Ayarlar.
- Hesap çalışma alanı (`/admin/sosyal/hesap/<id>/<bölüm>`): Genel Bakış, Mesajlar, Yorumlar, Paylaşımlar, Yayın Takvimi, Analizler, Otomasyon, Hesap Ayarları. Üst çubukta Ctrl/⌘K hesap değiştirici.
- Açık / Koyu / Sistem teması; masaüstü, tablet ve telefon düzeni.

## 2. Arka uç değişiklikleri (mevcut yapı genişletildi, yeni servis yok)

| Dosya | Değişiklik |
|---|---|
| `src/lib/social/inbox/store.ts` | Konuşma «arşiv» durumu; `accountId` ile sunucuda süzme; platform gönderisi yorumlarına cevap/gizleme |
| `src/app/api/admin/social/inbox/conversations/route.ts` | `accountId` süzgeci; başka hesabın konuşması 404; arşiv eylemi |
| `src/lib/social/analytics/{report,load}.ts`, `analytics/route.ts` | Hesap bazlı rapor |
| `src/app/api/admin/social/scheduled-shares/route.ts` | `?accountId` süzgeci |
| `src/app/api/admin/social/studio/{accounts,avatars,comments,posts,platform-comments}` | Yeni okuma uçları (yalnız merkez sosyal medya yöneticisi; hesap kimliği sunucuda doğrulanır) |
| `src/lib/social/studio/{library,platformReads}.ts` | Hesap iş yükü sayaçları, yorum ve yayın kitaplığı, platform okumaları |
| `src/constants/turkeyRegions.ts` | 7 bölge → 81 il |
| `src/app/admin/layout.tsx` | Bayrak açıkken `/admin/sosyal` CMS çerçevesi olmadan açılır |
| `SocialAccountsWorkspace.tsx` | `?hesap=` ile doğrudan hesap ayarına geçiş |

Yayın motoru, kuyruk, OAuth, webhook, token şifreleme ve K75 düzeltmesine dokunulmadı. Paylaşım ve planlama mevcut `ManualShareFlow` ile yapılır. Belirsiz yayınlar yeniden gönderilmez, yalnız elle «gitti / gitmedi» işaretlenir.

## 3. Doğrulama

| Denetim | Sonuç |
|---|---|
| Tip denetimi (tsc) | PASS — yalnız bilinen 7 eski hata |
| Sosyal birim testleri (67 dosya, 875 test) | PASS |
| `nav.test.ts` (menü, rota, bölge eşlemesi) | PASS (6/6) |
| Tarayıcı testi `tests/social-studio-e2e/sosyal.e2e.mjs` — production derlemesi + gerçek Chrome + Firebase emülatörü | PASS (10/10) |
| Gerçek platformda mesaj/yorum/yayın | NOT TESTED — onaysız gerçek gönderim yapılmadı |
| Canlı veriyle ekran | NOT TESTED — yayın onayı gerekiyor |

Tarayıcı testindeki veri **sentetiktir** (her ad «TEST»); platform API'leri kapalıdır. Bu yüzden profil fotoğrafı ve «platformdaki gönderiler» test ortamında okunamaz; ekran bunu açıkça gösterir (sahte veri yok).

## 4. Tarayıcı testi kapsamı

Menü ve sayaçlar · müşteri ve başka alan hesaplarının görünmemesi · il/bölge/izin/mesaj süzgeçleri · hesap başına mesaj yalıtımı · hızlı hesap değiştirmede geç gelen eski yanıtın yazılmaması · yorumlarda haber başlığı (teknik kimlik yok) · cevaplanan/gizlenen süzgeçleri · yayın kitaplığında belirsiz/başarısız · platform okunamadı durumu · takvimde iki adımlı iptal (tarayıcı onay penceresi yok) · hesap analizi · eksik izin · birleşik gelen kutusu ve arşiv · Platform İzinleri · yetkisiz kullanıcıya sunucu reddi (401/403) ve menüde gizleme · yanıtlarda token olmaması · 1440/834/390 genişlikte yatay taşma olmaması · koyu ve sistem teması.

Ekran görüntüleri: `docs/social-studio/evidence/redesign-v3/`.

## 5. Güvenlik

- Her yeni uç sunucuda `requireAccountManager` / `requireActor` ile korunur; ön yüzdeki gizleme yalnız kolaylıktır.
- `accountId` her istekte merkez hesap mı diye denetlenir; müşteri çalışma alanı hesabı 404 döner.
- Özel mesajlar AI'a gönderilmez; mesaj ekranında AI taslak düğmesi yoktur.

## 6. 65 hesap ve izinler

Hesap kayıtları değiştirilmedi, toplu yeniden bağlama yapılmadı. Canlı kayıt okuması (18 Ara, yalnız okuma): Instagram'da mesaj, yorum ve istatistik izni kayıtlı hesap sayısı **12**, biri yeniden bağlama bekliyor. Yönergede geçen «9/60» sayısı güncel değil.

## 7. Maliyet ve sınırlar

- Yeni servis, abonelik ya da sürekli sorgu yok. Sayaçlar 90 sn önbellekli; profil fotoğrafları yalnız ekranda görünen hesaplar için toplu istenir.
- Platform başına serbest metin (her hesaba ayrı açıklama) yayın motorunda yok; besteci bunu açıkça yazar.
- Threads, YouTube ve TikTok özel mesajı desteklenmiyor; ekran «desteklenmiyor» der.
- Mesajlarda «okundu» bilgisi platformdan alınmıyor.

## 8. Sonraki adım

Kullanıcı kabulü için: canlıya bayrak açık bir derleme (yalnız `/admin/sosyal`, mevcut ekranlar aynı kalır). Paylaşımlara ara verilmesi ve ayrı yayın onayı gerekir. Meta incelemesi sürdüğü için önerilen zaman Meta kararı sonrasıdır.
