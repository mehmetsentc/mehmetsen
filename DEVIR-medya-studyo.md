# Devir: Medya Stüdyosu (29 Ara 2026, 15:45)

**Klasör:** `/Users/user/nahaber/.claude/worktrees/nahaber-media-studio-audit-fed246` · **dal:** `feat/konu-sablonlari`
**Canlı:** site ve reel-worker `98905dc`; crawler-tick `cd653e2`. Canlı dal: `claude/nahabber-project-architecture-NZhLO`.

## Yerelde, canlıda değil (yayın sorusu soruldu, yanıt gelmedi)
- `8013152`: HDR (iPhone) video bembeyaz çıkmaz; MERCEK kaynak adında HTML kodu görünmez.
- `d19ab8a`: MERCEK anlatımı. Paragraflar ayrı okunur, cümle sonu durağı 480-700 ms, bölüm arası 950 ms (`synthesizeStory`, `storySsml`). Altyazı ve görüntü ses ölçüsüne göre yerleşir. «Örnek dinle» senaryonun girişini okur. İki Chirp sesi eklendi. Yeniden seslendirmede müzik taşınır.
- İkisi de canlı dalın üstünde, ileri sarılabilir (15:38'de bakıldı).
- Denetim: değişiklik öncesi ve sonrası hata listesi aynı (35 dosya, çoğu yerelde eksik paketten). Veritabanı isteyen 47 test atlandı. Gerçek sesle dinlenmedi, tarayıcıda denenmedi.

## Pendik videosu
- Proje `epf5de1a81874e1874`, içerik `mct_088105db15444101ad8bd88c26391cff` (onaylı), 98 klip, 16:9.
- Üretilen son video (15:21, eski sesle, paylaşılmadı): `https://storage.googleapis.com/nahaberapp.firebasestorage.app/edit/epf5de1a81874e1874/0b5b05a9eef8.mp4`
- Kullanıcı sonra sesi yaklaşık 1,15 kat hızlandırdı; o hâli üretilmedi. Proje Chrome'da açık, kullanıcı kullanıyor.
- Kullanıcının son isteği: «video oluştur», ama önce ses: cümleler bitmemiş gibi, iniş çıkış duyguyu vermiyor.
- Neden: metin sese tek parça düz yazı gidiyordu; noktalama doğru.
- Yeniden okutma yaklaşık 12.650 karakter (WaveNet, ayda 4 milyon ücretsiz). Chirp hakkı 25 Ara'da doldu, 1 Ocak'ta yenilenir.

## Kalan
1. Yayın (kullanıcı «Canlıya al» derse), kısa örnek, ses seçimi, yeniden seslendirme, video üretimi ve denetimi.
2. Paylaşım metnine eklenmedi: "Görüntüler (Wikimedia Commons): Metuboy, Justinianus, Modern primat, Kurmanbek (CC BY-SA 4.0); Annikat53 (CC BY-SA 3.0); Dennis G. Jarvis (CC BY-SA 2.0). Bazıları kırpıldı, birleştirildi ya da üzerine yazı eklendi."
3. Söz verilen: «Bul» iyileştirmesi (önce kendi arşivimiz), «Üst görüntü» katmanı.

## Kullanıcının kuralları
- Türkçe, kısa. Yayın, silme ve ücretli işlem kullanıcının kendi sözünü ister; ücret önce söylenir. Yeni ücretli TTS ayrıca onay ister.
- Sosyal hesaplarda paylaşım yok. Gerçek kişi ya da olay için yapay görüntü yok. `.env.local` üretim bilgileri kullanılmaz.
- Başkasının dosyası silinmez; `docs/media-studio/` içindeki izlenmeyen dosyalar kullanıcının.
- Bütün kurallar: `CLAUDE.md`; bellek: `~/.claude/projects/-Users-user-nahaber/memory/`.

## Sonraki komut (yalnız kullanıcı «Canlıya al» derse)
`git fetch origin && git push origin HEAD:claude/nahabber-project-architecture-NZhLO`
Site kendiliğinden derlenir (`/api/health` sürümü gösterir); reel-worker Railway'den elle derlenir.
