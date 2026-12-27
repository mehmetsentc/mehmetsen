# NaHaber MERCEK

Araştırmacı gazetecilik bölümü. Panelde `/admin/mercek`.
Akış: konu → plan → kaynak → belge → analiz → doğrulama → dosya → içerik → editör onayı → Haber Masası (onay bekleyen) ya da Media Studio projesi.

Doğrudan yayın yolu yoktur. Crawler, AI dispatcher, Smart Feed ve Publisher'a dokunmaz.

## Bayraklar (hepsi varsayılan kapalı, yalnız `true` açar)

| Değişken | Ne açar |
|---|---|
| `MERCEK_ENABLED` | API ve ekranlar |
| `NEXT_PUBLIC_MERCEK_ENABLED` | Menüde bölüm. Derleme sırasında okunur; değişince yeniden derlemek gerekir |
| `MERCEK_AI_ENABLED` | Ücretli Claude çağrıları. Ayrıca panelde anahtar, bütçe ve etkinleştirme ister |
| `MERCEK_TTS_ENABLED` | Seslendirme |
| `MERCEK_PUBLISH_ENABLED` | Onaylı yazının Haber Masası'na `pending` olarak aktarılması |
| `MERCEK_AUTO_RESEARCH_ENABLED` | Takip edilen sayfaların zamanlanmış denetimi |

Anahtar kasası API Merkezi ile ortaktır: `API_CENTER_KEK` ve `API_CENTER_ENVIRONMENT` web sunucusunda tanımlı olmalıdır. Kayıtlar ayrı tablodadır (`mercek_keys`). Ortamdaki `ANTHROPIC_API_KEY` hiçbir durumda kullanılmaz.

## Kurulum sırası

1. `src/db/manual-migrations/0049_mercek.manual.sql` uygulanır. Yalnız yeni `mercek_*` tablo ve işlevleri ekler; yinelenebilir.
2. `MERCEK_ENABLED` ve `NEXT_PUBLIC_MERCEK_ENABLED` açılıp yayınlanır. Elle dosya tutmak bu adımda çalışır; ücretli çağrı yoktur.
3. AI ve bütçe ekranında anahtar eklenir, test edilir, sınırlar girilir.
4. `MERCEK_AI_ENABLED` açılır, panelden «AI'yı etkinleştir» denir.
5. Seslendirme ve aktarım ayrı ayrı açılır.

Zamanlanmış takip istenirse saatte bir `GET /api/cron/mercek` çağrılır (`Authorization: Bearer $CRON_SECRET`). Bugün hiçbir zamanlayıcıya bağlı değildir.

## Geri alma

`MERCEK_ENABLED` kapatılınca API 404 döner, veri durur. Kod geri alınırsa tablolar zararsız kalır. `0049_mercek.rollback.sql` bütün MERCEK verisini **siler**; yalnız açık onayla çalıştırılır.

## Yetkiler

`mercek:read`, `mercek:research`, `mercek:approve`: süper yönetici ve yönetici. `mercek:configure` (anahtar, bütçe, ayar): yalnız süper yönetici.

## Güvenceler

- AI hiçbir iddiayı «doğrulandı» yapamaz. Kararı kod (alıntı okunan metinde geçiyor ve en az iki bağımsız site) ya da editör verir.
- Yalnız arama sonucunda gerçekten dönen adres kaynak olabilir; sayfa sunucuda okunur, alıntı metinde aranır.
- Yüklenen belgenin içeriği web araması yapan çağrıya gönderilmez.
- Bütçe, çağrıdan önce veritabanında ayrılır; sonucu belirsiz çağrı otomatik yinelenmez ve üst tahminle sayılır.
- Metin değişince onay düşer.

## Kendi araştırmam

Editör metnini, belgelerini ve bağlantılarını ekler; Claude plan, arama ve analiz yapmaz, tek çağrıyla yalnız yazar (`start_kind = 'OWN'`).

- Dosya açmak ve tutar tahmini ücretsizdir. PDF ve görseller yazma çağrısına eklenir (toplam en çok 20 MB).
- MERCEK iddia doğrulaması yapmaz; onay için editör «kendi araştırmam ve belgelerimle karşılaştırdım» kutusunu işaretler.
- Çelişen, eksik ya da desteksiz noktalar metnin üstünde «Kontrol etmeniz gerekenler» olarak çıkar.

## Senaryo ve çekim listesi

Video türlerinde Claude metni bölüm bölüm yazar ve her bölüm için editörün ekleyeceği görüntüleri sıralar: ne eklenecek, nereden bulunur, malzemedeki hangi belge, hangi sözcükte ekrana girer. Süre sınırı Reels'te 3, YouTube'da 20 dakikadır (`maxSeconds`). Liste `src/lib/mercek/shots.ts` içinde zamanlanır; ses üretildiyse gerçek süreye göre, değilse tahmine göre. Elle düzenlemede değişmeyen bölüm kendi listesini korur.

## Bilinen sınırlar

- Anthropic kalan bakiyeyi API'den vermez. Gösterge, bu sistemin yaptığı çağrılardan hesaplanır; anahtar başka yerde de kullanılıyorsa «Hakkı düzelt» ile eşitlenir.
- Video/ses dosyası yazıya dökülmez; döküm elle yapıştırılır.
- «Kendi araştırmam» yazımı varsayılan olarak Sonnet 5.6 ile yapılır (Ayarlar → Modeller). Metinden 20 dakikalık senaryo yaklaşık 0,3 $ ayırır; Opus ile yaklaşık 0,6 $. Sınır yetmezse ekran yazdırmadan önce söyler.
- Otomatik kurgu (`editPlan.ts`): her bölümün geçişi, görüntü efekti, ses efekti ve müziği aktarımda projeye uygulanır. Editör bölüm bölüm değiştirir ya da tümünü kapatır; metin sürümü ve onay etkilenmez.
- Belgeler ve kartlar efektsiz kalır. Vuruşlu efekt yalnız bölümün ilk görüntüsünde çalışır. Efektsiz fotoğraf hafifçe yakınlaşır. Müzik 15 saniyeden sık değişmez.
- Ağır konuda (ölüm, ağır şiddet, çocuk mağdur, istismar) müzik ve ses efekti eklenmez; flaş, sarsıntı ve glitch seçilemez.
- Ses efekti Kurgu'da `kind: 'sfx'` ses kaydıdır. Videoyu üreten reel-worker eski sürümdeyse efekti atlar.
- Kurgu 16:9 projede 20 dakika, diğer oranlarda 3 dakika alır. Reels dışındaki 3 dakikadan uzun senaryo 16:9 kurulur.
- 3 dakikadan uzun (ya da 60 klipten, 40 yazıdan kalabalık) proje bölüm bölüm üretilir (`editSections.ts`). Bu iş yalnız reel-worker'da çalışır; reel-worker eski sürümdeyse uzun video üretilemez.
- Üretilen 20 dakikalık dosya en çok ~1,2 GB olur. Kurgu’daki paylaşım düğmesi YouTube’a yalnız Shorts (3 dakika) gönderir; uzun video indirilip YouTube’a elle yüklenir.
- Giriş ya da ödeme isteyen kaynaklar (MERSİS, UYAP vb.) okunamaz; Ayarlar'da listelidir.
- Videoda yalnız NaHaber'in kendi görselleri ve üretilen kartlar kendiliğinden kullanılır.

## Testler

```bash
sh tests/api-center/pg.sh start <klasör> 54329
API_CENTER_TEST_PG=54329 npx vitest run src/lib/mercek
```

Tarayıcı testi (`tests/mercek/mercek.e2e.mjs`): emülatör ve bağımlılık adımları [api-center/TESTING.md](../api-center/TESTING.md) ile aynıdır; derleme `NEXT_PUBLIC_MERCEK_ENABLED=true` ile alınır.

```bash
API_CENTER_TEST_PG=54329 node --test --test-force-exit tests/mercek/mercek.e2e.mjs
```

Claude, ses ve web sayfaları `tests/mercek/` içinde taklittir. Gerçek Claude ile iki araştırma yapıldı (24 Aralık 2026). «Kendi araştırmam» yazımı, gerçek ses ve bitmiş video henüz gerçek hizmetle denenmedi.
`evidence/` klasöründeki ekranlar bu taklit veriyle alınmıştır.

## Çekim listesine görüntü ekleme

- Dosya tarayıcıdan `news-images|news-videos/{uid}/mercek/{içerik}/` altına yüklenir. Sunucu yalnız bu yoldaki dosyayı kabul eder; görselin türünü, videonun süresini denetler (en az 1 sn).
- Dosyalar içeriğin `meta.media` havuzunda durur, görüntü satırı yalnız kimliğini tutar. Metin sürümü ve onay değişmez. Senaryo yeniden yazılırsa dosyalar havuzda kalır.
- Aktarımda eklenen görüntü önce gelir; eksik satırın süresi aynı bölümdeki diğer görüntüye geçer, hiç yoksa kapak ya da belge kartı konur. Kısa video tekrarlanır, videonun kendi sesi kapalı gelir.
- Görüntü, ses ya da metin değişince yeniden aktarım yeni proje açar; eski proje durur. Listeden kaldırılan dosya depodan silinmez.
- Müzik ve ses efektleri önizlemede çalmaz, dışa aktarılan videoda duyulur.
