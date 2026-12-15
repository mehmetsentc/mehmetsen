# Social Studio kimlik ve yetki — Faz 03

- **Kimlik:** Firebase Auth (mevcut). İkinci giriş sistemi yok. İstekler `Authorization: Bearer <ID token>` taşır.
- **Yetki:** `requireWorkspace` her istekte sırayla oturum, bayrak, alan, üyelik (etkin, süresi geçmemiş), rol izni ve kaynak kökenini denetler.
- **CMS rolü alan kazandırmaz.** Editör ve platform süper yöneticisi açık üyelik olmadan 404 alır (E2E 2, 3).
- **Müşteriye CMS rolü verilmez.** `/api/admin` korumaları gevşetilmedi. CMS rolü istemeyen 8 yönetici ucu (üyeler, markalar, ayarlar, denetim, alan, davet kabulü) aynı korumayla müşteri adresinden yeniden dışa aktarılır.
- **İstemci kimliğine güven yok.** Adresteki `workspaceId` yalnız üyelik sorgusunda kullanılır. Hesap, medya, içerik ve marka kimlikleri kayıttan okunur ve alanı doğrulanır. Başka alanın kimliği 404 döner.
- **Yeni bağlantı kapısı:** `SOCIAL_WORKSPACE_ONBOARDING` kapalıyken yalnız `isTest` alanları bağlantı başlatabilir (`409 public_onboarding_closed`).
- **Alan değişimi:** önbellek alana bağlıdır, değişimde boşalır; geç gelen yanıt atılır. Yetkisiz yanıt üyelik listesini yeniler.
- **Çıkış:** Firebase oturumu ve sunucu oturum çerezi birlikte kapanır.

## Arayüz yetkisi

Menü ve düğmeler izinlere göre gizlenir; bu yalnız kolaylıktır. Testler isteği doğrudan API'ye göndererek sunucu reddini doğrular (E2E 12, 15).
