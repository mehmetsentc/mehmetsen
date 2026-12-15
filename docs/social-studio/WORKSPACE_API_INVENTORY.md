# Workspace API envanteri — Faz 02

Tüm uçlar `runtime=nodejs`, `dynamic=force-dynamic`. Yanıt başlıkları `Cache-Control: no-store` ve `Referrer-Policy: no-referrer`. Mutasyonlarda istek aynı kaynaktan gelmelidir. Hepsi önce oturum doğrular, sonra bayrağa bakar.

| Uç | Yöntem | İzin | Not |
|---|---|---|---|
| `/api/admin/social/workspaces` | GET | oturum | Seçici: türetilmiş alanlar + etkin üyelikler (bayrak açıksa) |
| `/api/admin/social/workspaces` | POST | platform super admin | Onboarding kapalıyken yalnız `isTest:true` |
| `/api/admin/social/workspaces/[id]` | GET / PATCH | `workspace:view` / `workspace:manage` | Rol ve izin listesini döner |
| `…/[id]/settings` | PATCH | `workspace:settings` (+ AI alanları için `ai:policy`) | Sağlayıcılar platform listesinin alt kümesi |
| `…/[id]/members` | GET / PATCH | `members:view` / `members:role` ya da `members:remove` | Kendi kaydını değiştiremez; son sahip korunur |
| `…/[id]/invitations` | GET / POST / DELETE | `members:invite` | E-posta gönderilmez; bağlantı bir kez döner |
| `/api/admin/social/workspaces/invitations/accept` | POST | oturum (doğrulanmış e-posta) | Tek kullanım, transaction |
| `…/[id]/brands` | GET / POST / PATCH | `brands:view` / `brands:manage` | NaHaber ağ markası salt okunur |
| `…/[id]/accounts` | GET | `accounts:view` | Yalnız herkese açık alanlar; token yok |
| `…/[id]/audit` | GET | `audit:view` | Son 100 kayıt |
| `…/[id]/media` | GET `?key=` | `media:view` | Anahtar alan kontrolü + 5 dk imzalı URL |
| `…/[id]/support` | POST / PATCH | platform admin talebi / sahip kararı (`ai:policy`) | ≤4 sa, gerekçe ≥20 karakter |
| `/api/admin/social/workspaces/platform` | GET | platform super admin | Yalnız sayılar ve üst veri |

## Değişen mevcut uçlar

Gelen kutusu, yorumlar ve moderasyon listeleri müşteri alanı kayıtlarını kurumsal ekrandan düşürür. Hesap listesine üye olunan alanlar eklenir. `social-platform-stats` müşteri hesaplarını saymaz. Hepsinin ayrıntısı: [WORKSPACE_ARCHITECTURE.md](WORKSPACE_ARCHITECTURE.md).
