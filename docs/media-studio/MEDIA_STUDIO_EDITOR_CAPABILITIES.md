# Medya Stüdyosu — editör yetenekleri (Görev E)

Ana editör Kurgu'dur: `src/components/admin/video/KurguEditor.tsx`, `src/lib/edit/*`, `editProjects`. "YEREL" aynı sürümde denendi, "KOD" yalnız okundu demektir.

## Yetenek tablosu

| Yetenek | Durum | Kanıt ve not |
|---|---|---|
| Sürükle-bırak | PARTIALLY WORKING | Klip sırası sürüklenir (KOD). Medya panelinden çizelgeye sürükleme yok; tıklayınca eklenir |
| Çok katmanlı video | NOT IMPLEMENTED | Tek sıralı `clips[]` |
| Görsel katmanı | NOT IMPLEMENTED | Görsel ana sırada klip olur; üst katman yalnız çıkartma |
| Metin katmanı | PARTIALLY WORKING | 66 hazır yazı; en çok 40 öge, hepsi tek satırda (KOD) |
| Altyazı düzenleme | NOT IMPLEMENTED | "Altyazı" yalnız yazı stili; zaman kodlu ya da otomatik altyazı yok |
| Ses katmanı | PARTIALLY WORKING | En çok 12 öge, tek satır; tek müzik (KOD) |
| Ses dalgası | NOT IMPLEMENTED | Çizim kodu yok |
| Kısaltma (trim) | NOT VERIFIED | Kenar tutacağı ve `[` `]` düğmeleri var (KOD) |
| Bölme | FULLY WORKING | YEREL: 1 klip 2 oldu ve kaydedildi |
| Çoğaltma, silme | FULLY WORKING | YEREL |
| Kırpma, ölçek, konum, döndürme, ayna | NOT VERIFIED | Denetimler var (KOD) |
| Çizelge yakınlaştırma | NOT VERIFIED | Düğmeler var (KOD) |
| Geri al / yinele | FULLY WORKING | YEREL; 80 adım, yalnız açık oturumda |
| Ses düzeyi | NOT VERIFIED | Klip ve müzik düzeyi var; düzey eğrisi yok |
| Geçişler | PARTIALLY WORKING | 9 geçiş; önizlemede görünmez (KOD) |
| Renk ve filtre | NOT VERIFIED | 6 filtre, parlaklık, karşıtlık, doygunluk |
| Keyframe | NOT IMPLEMENTED | Hazır giriş animasyonları var |
| Otomatik kayıt | PARTIALLY WORKING | 1,2 sn gecikmeli. Hızlı kapanışta kayıp (YEREL) |
| Proje geri yükleme | PARTIALLY WORKING | Son hâl geri geliyor (YEREL); sürüm geçmişi yok |
| Biçim dönüştürme | PARTIALLY WORKING | 9:16, 16:9, 1:1, 4:5, 4:3, özgün; 3:4 yok |
| Dışa aktarma | PARTIALLY WORKING | YEREL: 1 fotoğraflı proje 5,6 sn'lik MP4 oldu. Video, ses, yazı ve geçişli üretim denenmedi |
| Önizleme = üretim | NOT IMPLEMENTED | Önizleme tarayıcı yaklaşımı; müzik, geçiş ve kapanış yalnız dışa aktarımda |
| Çakışma koruması | NOT IMPLEMENTED | Son kayıt kazanır (YEREL) |
| Parça kilitleme, gizleme | NOT IMPLEMENTED | KOD |
| Çizelge yüksekliği | NOT IMPLEMENTED | Sabit 200–300 px |

Sınırlar: 60 medya, 60 klip, 180 saniye, video 200 MB, görsel 50 MB.

## Diğer editörler

| Editör | Veri | Öneri |
|---|---|---|
| `VideoEditor`, `StoryStudioPro` | `storyProjects`, aynı hook | İki arayüz; `VideoEditor` kanonik olsun |
| `VideoCutEditor`, `MediaProjectStudio` | `mediaProjects` | Kurgu'ya "birden çok parça çıkar" eklenince menüden çıkar |
| `ListStudio`, `AdStudio` | kendi modelleri | Korunur; üretimi zaten Kurgu motorunda |
| `ReelsStudio` | `reelVideos` | Quick Studio'nun temeli |

## Quick Studio ve Pro Editor

- **Quick Studio:** haber, şablon, ses, önizleme, dışa aktarma. Zaman çizelgesi göstermez.
- **Pro Editor:** Kurgu'nun geliştirilmiş hâli.

**Hızlıdan profesyonele aktarım bugün yok.** Öneri: hazır MP4 değil, *sahne listesi* aktarılsın.

1. Reels sahne planı veya hikâye sahneleri, Kurgu'nun `clips`, `texts`, `audio` alanlarına çevrilir.
2. Karşılığı olmayan şablon efekti kullanıcıya açıkça yazılır; sessizce atılmaz.
3. Yeni proje `sourceRef` ile kaynağına bağlanır. Aynı kaynak ikinci kez açılırsa var olan proje açılır.
4. Aktarım tek yönlüdür; Pro'daki değişiklik Quick projesini bozmaz.

## Yeni editör gerekli mi?

**Hayır. Öneri EXTEND.** Eksiklerin çoğu veri modeli ve arayüz eksiğidir. Üretim motoru ffmpeg olduğu için üst video katmanı, altyazı ve çok sesli karışım aynı motorda yapılabilir. Kanıtlanmış bir teknik engel bulunmadı.

İki noktanın küçük bir denemeyle ölçülmesi gerekir (NOT VERIFIED):

- Tarayıcıda 3–4 katmanlı önizlemenin akıcılığı.
- 180 saniyelik, çok katmanlı bir projenin canlı sunucuda üretim süresi ve belleği.

## Model genişletmesi

Bugünkü alanlar korunur; isteğe bağlı `tracks[]` eklenir. Eski proje açılınca tek "Video 1" parçası gibi okunur, kaydedilmeden dönüştürülmez. Böylece toplu migration gerekmez ve geri dönüş kolaydır.

Öncelik: (1) kayıp ve çakışma koruması, (2) panelden sürükleme, parça satırları, (3) altyazı ve ses dalgası, (4) üst video katmanı, (5) önizleme eşliği, (6) keyframe.
