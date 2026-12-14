# Social Studio — Değişiklik Günlüğü

## 2026-12-14 — Faz 00.1 (Kritik bakım, lokal)
- Meta Graph API v21.0 → v25.0; sürüm tek kaynak (`graphConfig.ts`), `meta-webhook-register` içindeki sabit sürüm kaldırıldı.
- Eski BYO Facebook OAuth state: bağlama çerezi, tek kullanım, 10 dk, cms_session + güncel yetki kontrolü.
- `isNewsroomAuthorized`: `?secret=`/`?cron_secret=` kabulü kaldırıldı, sabit zamanlı karşılaştırma.
- `push_football_fix3.command` içindeki açık sır maskelendi (geçmişte duruyor → rotasyon önerisi).
- 18 yeni regresyon testi (`criticalMaintenance.p001.test.ts`).
- Canlıya alınmadı.

## 2026-12-14 — Faz 00 (Sistem denetimi)
- `docs/social-studio/` belge seti oluşturuldu (MASTER_PLAN, CURRENT_STATE, ARCHITECTURE, PLATFORM_CAPABILITIES, META_APPROVAL_STATUS, SECURITY, API_COSTS, KNOWN_ISSUES, DECISIONS, CHANGELOG, NEXT_TASK).
- `reports/PHASE-00.md` denetim raporu.
- `evidence/phase-00/` altında Overview ekran görüntüsü.
- Uygulama kodunda, veritabanında, platform ayarlarında değişiklik **yok**.
