# Firestore Kuralları Yayın Planı — Faz 04B

**Sonuç: inceleyici erişimi için kural yayını ve production migration gerekmiyor.** Kurallar yayınlanmadı.

## Karşılaştırma (15 Ara 2026, canlıdan salt okunur)

Canlı kurallar depodakinden eski (sosyal koleksiyonlardan yalnız 5'i adıyla yazılı). Depodaki ek kuralların tamamı "okuma ve yazma kapalı" satırıdır; yeni izin veren satır yok. Canlıda genel izin (`/{document=**}`) kuralı olmadığı için adı geçmeyen her koleksiyon zaten kapalı.

| Kayıt | Canlı | Depo | Etki |
|---|---|---|---|
| Sosyal hesaplar, hesap anahtarları, OAuth, yayın defteri | Açıkça kapalı | Açıkça kapalı | Aynı |
| Çalışma alanı, üyelik, davet, denetim | Adı yok → kapalı | Açıkça kapalı | Aynı |
| Müşteri içeriği, medya kaydı | Adı yok → kapalı | Açıkça kapalı | Aynı |
| Sosyal mesajlar, uyum talepleri, inceleyici erişimi | Adı yok → kapalı | Açıkça kapalı | Aynı |

**İki ayrı katman:** kurallar yalnız tarayıcı SDK'sını durdurur. Sunucu (Admin SDK) kuralları atlar; orada koruma `authorizeWorkspace` ve inceleyici kapısıdır.

Emülatör: depodaki kurallarla 19/19 PASS.

## Yayın gerekirse (ayrı onay)

1. Canlı sürümü dosyaya kaydet ve sürüm adını not et; depodaki `firestore.rules` geçmişiyle birebir karşılaştır.
2. Farkı yeniden çıkar; izin veren satır eklenmişse dur.
3. Emülatör 19/19.
4. Yalnız `firestore:rules` yayınla; dizin ve depolama dokunulmaz.
5. Hemen denetle: haber okuma, yorum, beğeni, CMS taslakları, kullanıcı profili.
6. Geri dönüş: kaydedilen sürümü yeniden yayınla (saniyeler; veri değişmez).

**Öneri:** acil değil; bir sonraki bakım yayınında. PITR ve yedek açılmaz (D-025).
