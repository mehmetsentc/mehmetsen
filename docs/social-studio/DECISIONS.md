# Kararlar

Her karar: tarih, bağlam, karar, durum (Önerildi / Kabul / Reddedildi).

## D-001 — Mevcut sistem genişletilecek, yeniden yazılmayacak (14 Ara 2026, Kabul — master talimat)
Yeni hesap modeli (`socialAccounts` + şifreli `socialAccountSecrets` + `socialPublishRecords` defteri + `smmQueue`) temel alınır. Eski Onyeditivi yolu yeni modele taşınarak emekliye ayrılır; üçüncü bir sistem kurulmaz.

## D-002 — Kuyruk için şimdilik Firestore defteri korunur (14 Ara 2026, Önerildi)
Mevcut idempotency (deterministik iş kimliği + transaksiyonel claim + "uncertain asla otomatik tekrar") sağlam. Redis/BullMQ yalnız Faz 17'de ölçüm gerekirse ve maliyet onayıyla eklenir.

## D-003 — Platform kimlikleri string kalır (14 Ara 2026, Kabul — mevcut kod zaten uyumlu)
`accounts/types.ts` regex doğrulaması korunur; yeni kod `Number()` dönüşümü yapmaz, test ile korunur.

## D-004 — Faz sıralaması (14 Ara 2026, Önerildi — kullanıcı onayı bekliyor)
- Graph API v21.0'ın ~21 Oca 2027 sona ermesi nedeniyle küçük bir "Faz 00.1 Kritik bakım" önerilir.
- Meta App Review / Tech Provider süreci uzun olduğu için Faz 04 hazırlığının Faz 02'den önce yapılması önerilir.
- Diğer sıralama aynı kalır.

## D-005 — "Hesap Merkezi" adı (14 Ara 2026, Önerildi)
`/admin/hesap-merkezi` site içi NaHaber hesaplarını yönetiyor; Social Studio'daki "Account Center" ile karışmaması için Faz 01'de yeniden adlandırma ("Site Hesapları" vb.) önerilir. Rota korunur (geri uyumluluk).

## D-006 — Kanıt dosyaları (14 Ara 2026, Kabul)
Ekran görüntüleri `docs/social-studio/evidence/phase-NN/` altında; kişisel mesaj, token, e-posta içeren görüntü depoya eklenmez.
