# Faz 00.2 — Acil güvenlik ve veri doğruluğu

## 1. Faz bilgileri
| | |
|---|---|
| Faz | 00.2 — Acil güvenlik (S12, S4, S15) ve veri doğruluğu (K3, K17) |
| Tarih | 14 Ara 2026 |
| Dal | `claude/nahaber-social-studio-32cc1c` (lokal commit; push/deploy yok) |
| Onay | Kullanıcı: "Evet, Faz 00.2" |

## 2. Tamamlanan işler
- **S12:** `isNewsroomAuthorized(request, { allowViewerRead })`. `ai:use` görüntüleme izni (author, video_editor, editor) artık yalnız açıkça izin veren salt okunur GET rotalarında geçer: `ai/status`, `ai/logs`, `ai/queue`. Diğer 20+ cron/yayın rotası (ör. `cron/social`, `cron/social-automation`, `ai/pipeline` GET, `cron/news-ingest`) bu izinle artık açılmaz. `test-facebook` GET ihracı kaldırıldı.
  - Değişmeyen: Bearer cron sırrı (Coolify görevleri GET ile çağırır), `cron:trigger`/`ai:configure` yetkili personel, admin arayüzünün POST çağrıları.
- **S4:** `writeLegacySocialTokens` — `config/socialMedia` tokenları AES-256-GCM ile `*Enc` alanlarına, düz metin alanlar silinerek yazılır; yeni IG tokenı verilmezse eski IG tokenı kaybolmaz, şifreliye taşınır. Şifreleme anahtarı yoksa yazım reddedilir (503). Okuma önce şifreliyi, sonra (göç edilmemiş) düz metni dener.
- **S4/S13/S15:** `update-token` sırrı sabit zamanlı karşılaştırır, denetim kaydı yazar.
- **S15:** `cron/social-automation` ve `force-reshare` CRON_SECRET karşılaştırması `secretsEqual`. Denetimdeki "OAuth bağlama çerezi temizlenmiyor" iddiası ana akış için yanlış çıktı (`flows.ts:248` siliyor).
- **K3:** `listSmmQueue` sunucuda `orderBy('createdAt','desc')`.
- **K17:** Genel Bakış "Belirsiz sonuç" sayacı Paylaşım Masası paneliyle aynı uçtan (`/api/admin/social/publish-records`) okunur; yetki yoksa "—" gösterir, sahte 0 göstermez; belirsiz varsa masaya bağlantılı uyarı.
  - Kök neden: sayaç `/api/social/history` örneğinden geliyordu (en çok 20 hesap × hesap başına 30 kayıt).

## 3. Değişen dosyalar
`src/lib/newsroomAuth.ts`, `src/lib/social/tokenStore.ts`, `src/app/api/admin/social/{token,update-token,test-facebook,force-reshare}/route.ts`, `src/app/api/cron/social-automation/route.ts`, `src/app/api/ai/{status,logs,queue}/route.ts`, `src/services/newsroomOs/smmQueueService.ts`, `src/app/admin/social/overview/page.tsx`; testler: `src/lib/social/securityHotfix.p002.test.ts` (yeni), `src/lib/social/accounts/auditAndAuthz.test.ts` (anahtar gereksinimi).

## 4. Tarayıcı işlemleri
Yok.

## 5. Platform izinleri
Değişiklik yok.

## 6. Veritabanı
Migration yok. Yeni alanlar (`facebookPageTokenEnc`, `instagramTokenEnc`) yalnız bir sonraki token kaydında yazılır; mevcut düz metin değerler o zamana kadar durur (S1 göçü Faz 03). `createdAt` tek alan sıralaması otomatik indeks kullanır.

## 7. Test sonuçları
| Test | Sonuç |
|---|---|
| Yeni `securityHotfix.p002.test.ts` | 13/13 geçti |
| Sosyal + cron + ai + newsroomOs suite (52 dosya) | 583 testin 582'si geçti; tek başarısız (`auditAndAuthz` token POST, anahtar gereksinimi) test güncellenip geçti (36/36 hedefli tekrar). 2 dosya bilinen bağımlılık eksikliğiyle yüklenemedi (`@anthropic-ai/sdk`, `@napi-rs/canvas`) |
| tsc | 54 hata = taban; değişen dosyalarda hata yok |
| Canlı test | NOT TESTED (deploy yok) |

## 8. Güvenlik
S12 çözüldü, S4 kısmen (mevcut düz metin veri göçü bekliyor), S15 sosyal kapsamda çözüldü; sosyal dışı rotalardaki `===`/`?secret=` kontrolleri SECURITY.md'de listelendi. S11 (cron sırrı rotasyonu) hâlâ onay bekliyor.

## 9. Hesap durumu
Dokunulmadı. Paylaşım yapılmadı.

## 10. Maliyet
Yok.

## 11. Riskler / engeller
- Canlıda `SECRET_ENCRYPTION_KEY` (veya `GMAIL_TOKEN_ENCRYPTION_KEY`) tanımlı değilse eski token kaydı 503 döner (güvenli hata). BYO Facebook uygulaması ve hesap sırları zaten aynı anahtarı kullandığı için tanımlı olması beklenir; canlıda doğrulanmadı.
- Author/video_editor rolündeki biri daha önce bu GET uçlarını kullanıyorduysa artık 401 alır (admin arayüzü bu uçları GET ile çağırmıyor; kontrol edildi).

## 12. Kabul kriterleri
| Kriter | Durum |
|---|---|
| `ai:use` GET ile yayın/cron rotası açılmıyor | PASS (test) |
| Cron sırrı ve operatör yetkisi çalışmaya devam ediyor | PASS (test) |
| Eski token düz metin yazılmıyor, anahtar yoksa ret | PASS (test) |
| update-token timing-safe + denetim kaydı | PASS (test) |
| Kuyruk en yeni kayıtları gösteriyor | PASS (test) |
| Genel Bakış belirsiz sayacı masa ile aynı | PASS (kod), canlı NOT TESTED |
| Mevcut suite / tsc yeni hata yok | PASS |

## 13. Son durum
**READY WITH LIMITATIONS** — lokal tamam; canlı doğrulama deploy sonrası.

## 14. Sonraki adım
Faz 00.1 + 00.2 birlikte tek deploy (kullanıcı onayı). Ardından Faz 01.
