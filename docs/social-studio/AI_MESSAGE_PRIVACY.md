# AI mesaj gizliliği — Faz 02

İki katman vardır; ikisi birlikte uygulanır.

1. **Platform politikası (K40, Faz 01):** `src/lib/social/inbox/aiPolicy.ts`.
   - DM varsayılan kapalı.
   - Arka planda yorum gönderilmez.
   - Yalnız izinli sağlayıcı kullanılır (varsayılan gemini).
   - E-posta, telefon, TC, IBAN, kart, bağlantı ve @kullanıcı maskelenir.
2. **Çalışma alanı politikası (Faz 02):** `src/lib/social/workspace/aiPolicy.ts → workspaceAiDecision`.
   - **NaHaber kurumsal, yayıncı ve kişisel (türetilmiş) alanlar:** Platform politikası aynen geçerli; davranış değişmedi.
   - **Müşteri alanları:** Varsayılan **kapalı**. Açmak için üç koşul gerekir:
     - Sahip açar (`ai:policy`).
     - Veri işleme sözleşmesi (DPA) kabul edilmiş olmalı.
     - Alanın seçtiği sağlayıcılar platform listesiyle kesişmeli. Gönderim yalnız kesişime yapılır.
   - **Alanı belirsiz hesap:** AI'ye gönderilmez.

## Uygulama noktası

- `inbox/ai.ts → draftReply` → `workspaceProviders(accountId)`: hesap kaydını bir kez okur, alanın kararını uygular, router'a `allowedProviders` verir. Hesap kaydı yoksa taslak üretilmez.
- Panel tarafındaki taslak çağrıları (`draftForComment`, `draftForConversation`) `accountId` geçirir. Müşteri alanı konuşmaları kurumsal panelde açılamaz.
- Haber üretimi AI motoru bu yoldan geçmez, **etkilenmedi**.

## Testler

`crossTenant.test.ts` T24: varsayılan kapalı; DPA yoksa red; ortak sağlayıcı yoksa red; alan yoksa red; kurumsal alanda platform politikası korunur.

## Açık konu

Müşteriye gösterilecek DPA metni ve gizlilik bildirimi hukuk metnidir; hazırlanmadı (uydurulmadı). AI'nin müşteri alanında açılması bu metne bağlı.
