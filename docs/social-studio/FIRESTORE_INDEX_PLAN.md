# Firestore indeks planı — Faz 02

Eklenen sorgular ve gereken indeksler. `firestore.indexes.json` bu fazda **değiştirilmedi**. Tek alanlı eşitlik sorguları otomatik indeksle çalışır. Bileşik indeks gerektiren sorgu yazılmadı: sıralama bellekte yapılıyor.

| Koleksiyon | Sorgu | İndeks | Durum |
|---|---|---|---|
| socialWorkspaceMembers | `uid == X && status == active` (limit 100) | Bileşik (uid, status). Eşitlik + eşitlik: Firestore tek alan indeksleriyle birleştirir | Otomatik yeterli |
| socialWorkspaceMembers | `workspaceId == X` | Tek alan | Otomatik |
| socialWorkspaceInvitations | `workspaceId == X` | Tek alan | Otomatik |
| socialWorkspaceBrands | `workspaceId == X` | Tek alan | Otomatik |
| socialWorkspaceAudit | `workspaceId == X` (limit 200, bellekte sıralama) | Tek alan | Otomatik. Büyüyünce `(workspaceId, createdAt desc)` bileşik indeksi eklenmeli (Faz 17) |
| socialSupportGrants | `workspaceId == X && requestedBy == Y` | Eşitlik birleşimi | Otomatik |
| socialAccounts | `ownership.workspaceId in [...]` (30'arlı parçalar, parça başına limit 500) | Tek alan | Otomatik |
| socialAccounts | `ownership.workspaceId == X` (limit 500) | Tek alan | Otomatik |

Gelecek (Faz 11–17, yayın ve mesaj hacmi büyüyünce): `socialConversations (workspaceId, lastMessageAt desc)`, `socialPublishRecords (workspaceId, createdAt desc)`, `smmQueue (workspaceId, status, runAt)`. Bunlar sorgular yazıldığında eklenecek; erken eklenen indeks yazma maliyetini artırır.
