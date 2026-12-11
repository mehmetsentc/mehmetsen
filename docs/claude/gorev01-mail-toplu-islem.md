# Görev 01 — Mail Kutusu toplu işlem hatası

Tarih: 11 Aralık 2026 · Hesap: bilgi@nahaber.com (Gmail API) · Dal: `claude/nahabber-project-architecture-NZhLO`

## Sorun

Mail Kutusu'nda birkaç mesaj seçilip toplu silme yapıldığında sol listede
"Toplu işlem başarısız oldu" ve "Tekrar dene" çıkıyordu.

## İncelenen dosyalar

- `src/app/admin/inbox/page.tsx` — istemci (seçim, toplu çubuk, sonuç)
- `src/app/api/admin/gmail/messages/bulk/route.ts` — toplu uç
- `src/services/gmailService.ts` — `bulkModifyGmailMessages`, token yenileme
- `src/lib/gmail/client.ts` — `batchModifyMessages`, `trashMessage`
- `src/lib/gmail/errors.ts`, `src/lib/gmail/http.ts` — hata eşleme ve istemci yanıtı
- `src/lib/gmail/scopes.ts`, `src/app/api/admin/gmail/callback/route.ts` — scope kontrolü

## Kök neden (kodda doğrulandı)

1. **İstemci hatayı yanlış gösteriyordu.** `runBulk` her `!r.ok` yanıtında
   `setMsgError('Toplu işlem başarısız oldu')` çağırıyordu. Sunucunun döndürdüğü
   gerçek hata kodu ve mesajı okunmuyordu. `msgError` ise liste alanını tamamen
   "Tekrar dene" ekranıyla değiştirdiği için liste de kayboluyordu.
2. **Sunucu yanıtı tek hata koduna indirgiyordu.** Toplu işlemde kısmi başarı
   bilgisi (hangi mailler işlendi) hiç yoktu.
3. **Çöpe taşıma `batchModify` ile TRASH etiketi eklenerek yapılıyordu.** Bu yol
   Gmail'de güvenilir biçimde desteklenmiyor olabilir; çöpe taşıma artık
   `messages.trash` ile tek tek yapılıyor.
4. **Parça sınırı yoktu.** `batchModify` en çok 1000 kimlik kabul ediyor; istek
   sınırı 100'dü ama parçalama yoktu.

## Yapılan düzeltmeler

- `src/lib/gmail/bulk.ts` (yeni, saf fonksiyonlar): `chunkIds` (1000'lik parçalar),
  `bulkChange` (işlem → etiket değişikliği), `runLimited` (en çok 8 eşzamanlı
  istek), `bulkFailureText` (Türkçe, sayılı sonuç ve sebep).
- `gmailService.bulkModifyGmailMessages`: sonuç artık `{succeededIds, failedIds,
  errorCode}`. Parça bazında hata izole edilir; biri başarısız olsa diğerleri
  devam eder. Çöpe taşıma tek tek yapılır.
- `bulk/route.ts`: en çok 1000 mail; yanıt `{ok, succeededIds, failedIds,
  errorCode, message}`; `message` Türkçe ve sayılı.
- `inbox/page.tsx`: hata artık `bulkNotice` şeridinde gösterilir (liste
  kaybolmaz). Başarılı mailler listeden çıkar, başarısızlar seçili kalır.
  Kısmi başarıda hem işlenen hem başarısız sayısı görünür.
- `errors.ts`: `INSUFFICIENT_SCOPE` mesajı artık okuma özelinde değil; "Yeniden bağla"
  yönlendirmesi içeriyor.

## Doğrulama

- `bulk.test.ts` (vitest, repo standardı): parçalama, eşleme, eşzamanlılık sınırı,
  hata izolasyonu, Türkçe metin. Saf fonksiyonlar Node ile de çalıştırılıp
  geçti (9/9). Bu ortamda `node_modules` yok, vitest çalıştırılamadı.
- `tsc`: değişen dosyalarda gerçek tip hatası kalmadı. Kalan uyarılar
  (`key`/prop tipleri, `server-only`, React tipleri) bu ortamda node_modules
  eksik olduğu için proje genelinde zaten var.
- Gerçek Gmail'de **denenmedi**: test postası silmek için onayınız gerekiyor.
  Önerilen test: konu satırında "NHTEST" geçen 3-4 mail seçip çöp kutusuna taşıma.

## Canlı durum

- Canlıdaki sürüm `4e30d39` (`/api/health`), yani eski toplu işlem kodu canlıda.
  Bu düzeltme henüz canlıda değil; `[deploy]` onayınız bekleniyor.

## Kalan engeller

1. **Vercel runtime logları okunamadı.** MCP ile `nahaber` projesine erişim 403/404
   döndü; takım `shenteam1` (`team_l9fJWKsf8Je8FR5MMx87ES1Q`) altında proje listede yok.
   Vercel CLI bu ortamda kurulu değil. Gerçek Gmail hata kodunu doğrulamak için
   logları siz bakmalısınız (aşağıdaki adım 1).
2. **Kayıtlı token scope'u okunamadı.** Firestore'a üretim bilgileriyle erişmek
   CLAUDE.md'ye aykırı. Kod yolu: `callback/route.ts` modify scope'u olmayan onayı
   reddeder (`missing_scope`), yani yeni bağlantılarda scope doğru olmalı. Eski bir
   bağlantı varsa scope eksik olabilir (aşağıdaki adım 2).
3. **Google tarafı riski:** Proje "External / In production" ve organizasyona
   bağlı değil; `gmail.modify` kısıtlı (restricted) bir scope. Google, doğrulanmamış
   uygulamalarda uyarı gösterebilir ya da kısıt uygulayabilir. Workspace'e bağlanıp
   "Internal" yapılması bu riski ortadan kaldırır (sizin Google Cloud ayarınız).

## Sizden istenenler

1. **Logları kontrol edin:** Vercel → proje `nahaber` → Logs → arama kutusuna
   `bulk` yazın; 11 Aralık akşamı için `INSUFFICIENT_SCOPE`, `RATE_LIMITED`,
   `GOOGLE_API_ERROR` gibi bir kod görürseniz bana yazın. (Kod ve mesaj yeterli,
   token içeren satırları paylaşmayın.)
2. **Bağlantı izinlerini kontrol edin:** myaccount.google.com/permissions →
   "NaHaber CMS Gmail" → izinlerde Gmail okuma/yazma/gönderme görünmeli. Görünmüyorsa
   aşağıdaki yeniden bağlama adımlarını izleyin.
3. **Yeniden bağlama (bilgi@nahaber.com):**
   1. myaccount.google.com/permissions adresinde "NaHaber CMS Gmail" uygulamasının
      erişimini kaldırın.
   2. NaHaber CMS → Mail Kutusu'na gidin; "Yeniden bağla" düğmesine basın.
   3. Google ekranında **bilgi@nahaber.com** hesabını seçin.
   4. İzin ekranında Gmail ile ilgili kutuların tümünü işaretleyin, "Devam" deyin.
   5. Mail Kutusu'na dönün; listenin yüklendiğini doğrulayın.
4. **Canlıya alma onayı:** Bu düzeltmenin `[deploy]` ile canlıya alınmasını onaylar mısınız?
5. **Test onayı:** "NHTEST" konulu test postalarıyla gerçek bir toplu çöp kutusu
   denemesi için onay verir misiniz?

## Sonraki adım

Logdaki gerçek hata kodu gelince ilgili yolu düzeltip test ekleyeceğim; onayınızla
`[deploy]` commit'i atacağım.
