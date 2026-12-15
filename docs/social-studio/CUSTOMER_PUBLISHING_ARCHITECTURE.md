# Müşteri yayın mimarisi (K55) — Faz 03.1

**Durum:** kod hazır, izole ortamda doğrulandı, **canlıda kapalı**. Gerçek hiçbir hesaba gönderim yapılmadı.

## Akış

```
Panel → POST …/content/{id} {action: publish}
  → oturum, üyelik, yetki, bayrak, onay, içerik kuralları, hesap ve medya sahipliği
  → smmQueue (hedef başına bir iş) → 202
  → çalışan: yeniden denetim → defter kaydı (tek hak) → kapsayıcı → yeniden denetim → yayın
  → gönderi platformdan geri okunur → YAYINLANDI
```

| Parça | Yer |
|---|---|
| Geçit ve çalışan | `src/lib/social/studio/publish.ts` |
| Platform çağrıları | `src/lib/social/providers/customerPublish.ts`, `adapters.ts` |
| Tek hak ve sonuç | mevcut `accounts/targetedPublish.ts`, `accounts/publishLedger.ts` |
| Rota | `api/social-studio/workspaces/[workspaceId]/content/[contentId]` |
| Zamanlama | mevcut 5 dakikalık `cron/social-automation` |

İkinci bir motor yok: aynı kuyruk, aynı defter, aynı hesap anahtarı çözümü. Müşteri işleri kurumsal sorguların okumadığı ayrı zaman alanlarını kullanır; haber otomasyonu müşteri işini almaz ve beklemez.

## Desteklenen gönderiler

| Platform | Metin | Bağlantı | Görsel | Video | Sonuç |
|---|---|---|---|---|---|
| Facebook Sayfası | Var | Var | JPEG, PNG | Yok | gönderi kimliği, bağlantı |
| Instagram | Yok | Yok | JPEG | Reels | kapsayıcı, medya kimliği, bağlantı |
| Threads | Var (500) | Var | JPEG, PNG | Yok | kapsayıcı, gönderi kimliği, bağlantı |
| TikTok, WhatsApp, X, YouTube | Yok | Yok | Yok | Yok | nedeni arayüzde yazar |

Instagram'ın iki giriş türü ayrı sunucu adresine gider (Instagram ile giriş / Facebook ile giriş). Gönderi başına tek medya; kaydırmalı gönderi yok. Görselin ölçüsü ve en-boy oranı önceden denetlenmez; platform reddederse neden gösterilir.

## Sınırlar

Hesap başına günlük 50 (Facebook, Instagram) / 100 (Threads), alan başına 200, içerik başına 10 hedef, zamanlama 5 dk – 60 gün.

## Bayraklar

`SOCIAL_WORKSPACES_ENABLED` ve `SOCIAL_WORKSPACE_PUBLISHING` açık olmalı. Test alanı dışındaki müşteri için ayrıca `SOCIAL_WORKSPACE_ONBOARDING` gerekir. Üçü de canlıda kapalı. Yayın bayrağı kapalıyken kuyruktaki iş de durur ve çalışan hiç okuma yapmaz.
