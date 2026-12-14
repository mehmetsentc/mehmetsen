# Reviewer Workspace Planı

Kontrol tarihi: 14 Ara 2026. **Production'da reviewer hesabı açılmadı** (Faz 02 tenant izolasyonu yok).

## Gereksinim

Reviewer yalnız kendi alanını görür; 65 hesap, haber CMS'i, production mesajları, başka tokenlar, otomasyonlar ve super admin işlemleri kapalı. Production super admin hesabı asla verilmez.

## Model

- Ayrı workspace (`workspaceId`), sahibi reviewer kullanıcısı; rol `workspace_owner` (CMS rolü yok).
- Sosyal hesap sahipliği `ownerUid = reviewer uid` (mevcut `ownership.ownerUid` türü) → `canManageAccount` yalnız kendi hesaplarına izin verir.
- CMS rotaları: reviewer uid'i hiçbir CMS rolüne eklenmez.
- Gelen kutusu/yorumlar: hesap sahipliği filtresi.

## API kabul testleri (Faz 02'de yazılacak)

1. Reviewer oturumuyla `/api/admin/social/accounts` → yalnız kendi hesapları (0 NaHaber hesabı).
2. Başka hesap kimliğiyle yayın/bağlantı kes/kapsam → 403.
3. `/api/admin/*` CMS uçları → 403.
4. Inbox/comments listeleri başka hesap kaydı döndürmez.
5. Otomasyon kuralı oluşturma yalnız kendi hesabına.
6. Token uçları token parçası döndürmez (mevcut test).

## Ön koşullar

Faz 02 workspace; test FB/IG/Threads hesapları (oluşturma onay ister); Faz 01 arayüzü.
