# NaHaber Social Studio — Master Plan

Güncel ana direktif: [MASTER_DIRECTIVE.md](MASTER_DIRECTIVE.md) (14 Ara 2026).

Mevcut NaHaber CMS sosyal medya modüllerini, çok kullanıcılı ve çok platformlu profesyonel bir yönetim sistemine dönüştürmek. Sıfırdan proje yok; çalışan özellikler korunur, aynı işi yapan ikinci sistem kurulmaz.

Hedef platformlar: Facebook, Instagram, Threads, WhatsApp Business, TikTok, X (sonra YouTube, LinkedIn, Pinterest).

## Kurallar (özet)

- Her faz ayrı yürütülür, sonunda durulur; sonraki faza kendiliğinden geçilmez.
- Production migration, veri silme, token iptali, secret/DNS değişikliği, production deploy, ücretli servis, gerçek hesapta test paylaşımı, App Review son gönderimi → **kullanıcı onayı**.
- Gerçek sosyal hesaplarda **asla** paylaşım yapılmaz (CLAUDE.md).
- Yalnız resmî API ve OAuth; kullanıcı adı/şifre toplanmaz.
- Mock veri gerçek gibi gösterilmez; test edilmeyen şey PASSED yazılmaz.

## Fazlar

| Faz | Ad | Durum |
|---|---|---|
| 00 | Sistem denetimi (genişletilmiş, 2. tur) | ✅ Tamamlandı (READY WITH LIMITATIONS) — [rapor](reports/PHASE-00.md) |
| 00.1 | Kritik bakım (Graph v25, OAuth state, cron sırrı) | ✅ Canlıda (`d5f4220`, 14 Ara) — [rapor](reports/PHASE-00.1.md) |
| 00.2 | Acil güvenlik (S12 GET ile yayın, S4, S15, K3, K17) | ✅ Canlıda (`d5f4220`, 14 Ara) — [rapor](reports/PHASE-00.2.md) |
| 00.3 | Production Stabilization (yayın + canlı doğrulama + rotasyon hazırlığı) | ⚠️ READY WITH LIMITATIONS — [rapor](reports/PHASE-00.3.md) |
| 00.4 | Meta Public Access Readiness (izin matrisi, App Review / Tech Provider, callback'ler) | ⚠️ READY WITH LIMITATIONS — [rapor](reports/PHASE-00.4.md) |
| 04A | Meta compliance callback'leri, FB Login config, izin, webhook token | ⚠️ READY WITH LIMITATIONS — [rapor](reports/PHASE-04A.md) |
| 04A.1 | Compliance finalization, production deploy ve doğrulama | ⚠️ READY WITH LIMITATIONS — canlı `e3d8bfb` — [rapor](reports/PHASE-04A.1.md) |
| 01 | Profesyonel admin paneli ve navigasyon ([plan](ADMIN_REDESIGN.md)) | ⚠️ READY WITH LIMITATIONS — canlı `c9ecbf8` (15 Ara) — [rapor](reports/PHASE-01.md) |
| 02 | Multi-Tenant Foundation | ⚠️ READY WITH LIMITATIONS — kod özellik dalında, bayrak kapalı; production migration onay bekliyor — [rapor](reports/PHASE-02.md) |
| 03 | Universal Account Center & Customer Social Studio | ⚠️ READY WITH LIMITATIONS — canlı `6df4750`, bayrak kapalı — [rapor](reports/PHASE-03.md) |
| 03.1 | Security Closure, Customer Publishing & Review Readiness | ⚠️ READY WITH LIMITATIONS — canlıda (`783b720`), bayraklar kapalı — [rapor](reports/PHASE-03.1.md) |
| 04B | Meta Tech Provider, gerçek platform doğrulaması, App Review | ⚠️ READY WITH LIMITATIONS — kod özellik dalında, kapalı; gerçek testler onay bekliyor — [rapor](reports/PHASE-04B.md) |
| 04B.2 | Meta üretim doğrulaması, Gönderi Merkezi, test varlıkları | ⚠️ READY WITH LIMITATIONS — canlıda (`584cc84`), genel erişim kapalı; Facebook gerçek testi yapıldı; K75 04B.3 ile kapandı — [rapor](reports/PHASE-04B.2.md) |
| 04B.3 | Production stabilization, App Review hazırlığı | ⚠️ READY WITH LIMITATIONS — canlıda (`4fe8927`); gönderim BLOCKED — [rapor](reports/PHASE-04B.3.md) |
| 04C.1 | Facebook App Review yürütme | ⛔ BLOCKED — Tech Provider beyanı, üç izinli gerçek bağlantı, üç kayıt, simge ve yasal metin onayı bekliyor — [rapor](reports/PHASE-04C.1.md) |
| 05 | Facebook | Bekliyor |
| 06 | Instagram | Bekliyor |
| 07 | Threads | Bekliyor |
| 08 | WhatsApp Business | Bekliyor |
| 09 | TikTok | Bekliyor |
| 10 | X | Bekliyor |
| 11 | Universal Composer | Bekliyor |
| 12 | Publishing Calendar | Bekliyor |
| 13 | Unified Inbox | Bekliyor |
| 14 | Community Management | Bekliyor |
| 15 | Social Analytics | Bekliyor |
| 16 | AI ve Automation | Bekliyor |
| 17 | Worker Infrastructure | Bekliyor |
| 18 | Commercial SaaS | Bekliyor |
| 19 | Production Launch | Bekliyor |

## Faz 00 sonrası sıralama önerisi (karar kullanıcıda)

Ayrıntı ve gerekçe: [DECISIONS.md](DECISIONS.md) D-004.

1. ✅ **Faz 00.1 — Kritik bakım (kullanıcı onayladı, 14 Ara 2026):** Graph API sürüm yükseltmesi (v21 süresi ~21 Oca 2027), sürümün tek yerden okunması, eski BYO OAuth state düzeltmesi, `?secret=` kabulünün kaldırılması.
2. **Faz 01 — Admin paneli/navigasyon** (değişmedi; referans ürün incelemesi bu faza dahil).
3. **Faz 04 öne alınsın (Faz 02'den önce veya paralel hazırlık):** Tech Provider + App Review haftalar sürer; başvuru materyalleri erken hazırlanırsa bekleme süresi geliştirmeyle örtüşür. Gönderimin kendisi onaya bağlı.
4. Faz 02 → 03 sırası korunur (workspace olmadan Account Center'ın çok kiracılı hali yapılamaz).
