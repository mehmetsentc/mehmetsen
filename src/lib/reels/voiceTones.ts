/**
 * Seslendirme tarzları — haber kategorisine / hassasiyetine göre okuma kartı (Aralık 2026).
 *
 * Her kart: varsayılan ses (WaveNet), tonlama, AI yazım talimatı, Gemini-TTS okuma talimatı, hız
 * çarpanı ve müzik tercihi. Kart haberden otomatik
 * seçilir (vefat > afet > asayiş > son dakika > kategori). Editör kartın talimatını, hızını ve
 * müziğini Reels ayarlarından değiştirebilir (voiceTones), kart seçimi kuralı değişmez.
 * Saf modül (I/O yok).
 */
import type { ReelMusic } from './reelOptions'
import { isTrackId } from './musicModel'
import type { ProsodyMood } from './newsProsody'

export const VOICE_TONE_IDS = ['vefat', 'afet', 'asayis', 'sondakika', 'spor', 'tarim', 'ekonomi', 'siyaset', 'saglik', 'egitim', 'hava', 'magazin', 'kultur', 'teknoloji', 'yerel', 'duyuru', 'dunya', 'bilim', 'cevre', 'din', 'gastronomi', 'otomobil', 'tarih', 'oyun', 'turizm', 'yasam', 'astroloji', 'genel'] as const
export type VoiceToneId = (typeof VOICE_TONE_IDS)[number]

export type VoiceTone = {
  label: string
  /** Gemini-TTS «nasıl okunsun» talimatı (≤ 400 karakter). */
  prompt: string
  /** AI seslendirme metni yazarına kategori talimatı (≤ 400 karakter). */
  script: string
  /** Varsayılan Google sesi (WaveNet: Standard ile aynı fiyat, 4 $/1M karakter, ayda 4M ücretsiz). */
  voice: string
  /** Tonlama: lively = giriş yükselir; calm = yükselme yok, uzun nefes aralığı. */
  mood: ProsodyMood
  /** Sunucu hızına çarpan (0.95–1.15). Duygu yavaşlatmayla verilmez. */
  rateFactor: number
  /** 'auto' = haber kuralı; 'none' = müzik yok. */
  music: ReelMusic
  /** Müzik deposundan seçilen müzik (`music`in önüne geçer; silinir ya da kapatılırsa `music` geçerli olur) */
  musicTrackId?: string
}

const ANCHOR = 'Uluslararası haber kanallarındaki deneyimli bir spiker gibi oku: akıcı, net, kendinden emin. '
/** tr-TR WaveNet: A, C, D kadın · B, E erkek */
export const VOICE_TONES: Record<VoiceToneId, VoiceTone> = {
  vefat: { label: 'Vefat / ölüm', voice: 'tr-TR-Wavenet-B', mood: 'calm', rateFactor: 0.97, music: 'none',
    prompt: ANCHOR + 'Ton alçak ve saygılı; ses yavaşlamaz, cümle aralarında kısa sessizlik olur. Heyecan ve dramatik vurgu yok.',
    script: 'Saygılı, sade ve ölçülü yaz. Ölüm ayrıntısına girme; kim, nerede, ne oldu bilgisini yalın ver. Son cümle cenaze/taziye bilgisi varsa onu söylesin.' },
  afet: { label: 'Deprem / afet', voice: 'tr-TR-Wavenet-E', mood: 'calm', rateFactor: 0.99, music: 'none',
    prompt: ANCHOR + 'Sakin ve güven veren; büyüklük, saat ve yer bilgisi net. Panik yaratma.',
    script: 'İlk cümle: büyüklük, yer, saat. Sonra can kaybı/hasar bilgisi (yalnızca resmî açıklamada varsa) ve yetkililerin uyarısı. Panik dili yok.' },
  asayis: { label: 'Asayiş', voice: 'tr-TR-Wavenet-B', mood: 'calm', rateFactor: 1.0, music: 'sakin',
    prompt: ANCHOR + 'Soğukkanlı ve tarafsız; abartı ve yargı tonu yok.',
    script: 'Tarafsız adli haber dili: «iddia edilen», «gözaltına alınan», «şüpheli». Suçluluk ima etme, olay anlatımında ayrıntıya boğma.' },
  sondakika: { label: 'Son dakika', voice: 'tr-TR-Wavenet-D', mood: 'lively', rateFactor: 1.07, music: 'auto',
    prompt: ANCHOR + 'Son dakika enerjisiyle: ilk cümle vurgulu ve yükselen, devamı kısa ve kesin.',
    script: 'İlk cümle haberin kendisi (ne oldu) — kanca gibi. Kısa cümleler, şimdiki zaman hissi; sonda «gelişmeleri aktarmaya devam edeceğiz» gibi kalıp yok.' },
  spor: { label: 'Spor', voice: 'tr-TR-Wavenet-E', mood: 'lively', rateFactor: 1.08, music: 'auto',
    prompt: ANCHOR + 'Canlı bir spor spikeri gibi; skor ve yıldız oyuncu adında vurgu, tempo yüksek.',
    script: 'Önce sonuç ve skor, sonra maçın kırılma anı ve yıldızı, en son puan durumu/sonraki maç. Canlı ama abartısız.' },
  tarim: { label: 'Tarım', voice: 'tr-TR-Wavenet-C', mood: 'lively', rateFactor: 1.02, music: 'akustik',
    prompt: ANCHOR + 'Sıcak ve anlaşılır; ürün, fiyat ve verim bilgisi net.',
    script: 'Üreticiye dokunan bilgi önce: ürün, fiyat, verim, destek. Sade köy-kasaba dili değil, net haber dili.' },
  ekonomi: { label: 'Ekonomi', voice: 'tr-TR-Wavenet-B', mood: 'lively', rateFactor: 1.03, music: 'kurumsal',
    prompt: ANCHOR + 'Ağırbaşlı ve açıklayıcı; rakam ve yüzdelerde hafif vurgu.',
    script: 'Önce rakam ve değişim (ne kadar arttı/düştü), sonra cebimize etkisi, en son kimin açıkladığı. Jargonu bir cümlede aç.' },
  siyaset: { label: 'Siyaset', voice: 'tr-TR-Wavenet-A', mood: 'calm', rateFactor: 1.03, music: 'kurumsal',
    prompt: ANCHOR + 'Tamamen tarafsız ve düz; hiçbir tarafa yakınlık sezdiren vurgu yok.',
    script: 'Kim ne dedi, sahibine atfederek. Tarafların sözlerine eşit mesafe; sıfat ve yorum yok.' },
  saglik: { label: 'Sağlık', voice: 'tr-TR-Wavenet-C', mood: 'lively', rateFactor: 1.01, music: 'sakin',
    prompt: ANCHOR + 'Sakin, güven veren ve açıklayıcı; korku yaratmadan.',
    script: 'Önce ne değişti/ne öneriliyor, sonra kimi ilgilendiriyor, uzman veya kurum açıklaması. Korku dili ve kesin tedavi vaadi yok.' },
  egitim: { label: 'Eğitim', voice: 'tr-TR-Wavenet-A', mood: 'lively', rateFactor: 1.04, music: 'sakin',
    prompt: ANCHOR + 'Anlaşılır ve düzenli; tarih ve sınav adlarında net.',
    script: 'Veli ve öğrenci için ne değişiyor: tarih, sınav, başvuru. Pratik bilgi önce.' },
  hava: { label: 'Hava durumu', voice: 'tr-TR-Wavenet-D', mood: 'lively', rateFactor: 1.04, music: 'sakin',
    prompt: ANCHOR + 'Net ve akıcı; sıcaklık, uyarı rengi ve saatler tane tane.',
    script: 'Önce uyarı ve etkilenecek yerler, sonra sıcaklık/yağış ve saat aralığı, en son öneri.' },
  magazin: { label: 'Magazin', voice: 'tr-TR-Wavenet-C', mood: 'lively', rateFactor: 1.06, music: 'auto',
    prompt: ANCHOR + 'Samimi ve gülümseyen; hafif neşeli vurgu.',
    script: 'Kişi ve yeni gelişme başta, sonra haberdeki bilgi. Dedikodu, yorum ve iddia yok.' },
  kultur: { label: 'Kültür-sanat', voice: 'tr-TR-Wavenet-A', mood: 'lively', rateFactor: 1.03, music: 'lofi',
    prompt: ANCHOR + 'Zarif ve ilgi uyandıran; eser ve sanatçı adlarında özen.',
    script: 'Ne, kim, nerede, ne zaman; okuyucuyu davet eden ama reklam olmayan bir kapanış.' },
  teknoloji: { label: 'Teknoloji', voice: 'tr-TR-Wavenet-E', mood: 'lively', rateFactor: 1.06, music: 'modern',
    prompt: ANCHOR + 'Modern, net ve meraklı; ürün ve şirket adları doğal telaffuzla.',
    script: 'İlk cümle: ne yeni, kime ne kazandırıyor. Teknik terimi tek cümlede aç; fiyat/tarih varsa net ver.' },
  yerel: { label: 'Yerel haber', voice: 'tr-TR-Wavenet-D', mood: 'lively', rateFactor: 1.04, music: 'auto',
    prompt: ANCHOR + 'Yakın ve samimi bir yerel sunucu; mahalle ve ilçe adları doğru.',
    script: 'Yer adı ilk cümlede; mahalleliyi doğrudan ilgilendiren bilgi önce (yol, su, etkinlik, karar).' },
  duyuru: { label: 'Duyuru / kesinti', voice: 'tr-TR-Wavenet-D', mood: 'calm', rateFactor: 1.02, music: 'sakin',
    prompt: ANCHOR + 'Net ve yardımsever; tarih ve saatleri vurgulu ve anlaşılır söyle.',
    script: 'Ne, nerede, ne zaman ve kimi etkiliyor; hizmet bilgisi önce, süs yok.' },
  dunya: { label: 'Dünya', voice: 'tr-TR-Wavenet-B', mood: 'calm', rateFactor: 1.03, music: 'kurumsal',
    prompt: ANCHOR + 'Ciddi ve dengeli; yabancı adları sakin ve net söyle.',
    script: 'Ülke ve gelişme önce; bağlamı tek cümlede ver; tarafları sahibine atfet, taraf tutma.' },
  bilim: { label: 'Bilim', voice: 'tr-TR-Wavenet-A', mood: 'lively', rateFactor: 1.03, music: 'modern',
    prompt: ANCHOR + 'Meraklı ve açıklayıcı; anlatır gibi, abartısız.',
    script: 'Ne bulundu, kim buldu, araştırmacı ne diyor; terimi sade dille aç, abartma.' },
  cevre: { label: 'Çevre / iklim', voice: 'tr-TR-Wavenet-C', mood: 'calm', rateFactor: 1.02, music: 'akustik',
    prompt: ANCHOR + 'Ciddi ama sakin; endişe değil bilgi veren ton.',
    script: 'Veri ve kaynağı önce; kıyamet dili ve suçlama yok.' },
  din: { label: 'Din / inanç', voice: 'tr-TR-Wavenet-B', mood: 'calm', rateFactor: 0.99, music: 'none',
    prompt: ANCHOR + 'Saygılı, sakin ve ölçülü; vaaz tonu değil haber tonu.',
    script: 'Saygılı ve tarafsız; resmî açıklamayı sahibine atfet, hüküm kurma.' },
  gastronomi: { label: 'Gastronomi', voice: 'tr-TR-Wavenet-C', mood: 'lively', rateFactor: 1.04, music: 'akustik',
    prompt: ANCHOR + 'Sıcak ve iştah açan; gülümseyen ama abartısız.',
    script: 'Lezzeti özel kılan somut bilgi önce; mekân reklamı ve «en iyi» iddiası yok.' },
  otomobil: { label: 'Otomobil', voice: 'tr-TR-Wavenet-E', mood: 'lively', rateFactor: 1.05, music: 'modern',
    prompt: ANCHOR + 'Dinamik ve net; rakamları vurgulu söyle.',
    script: 'Marka, model, fiyat ve özellik net; reklam dili yok, güvenlik bilgisi önce.' },
  tarih: { label: 'Tarih', voice: 'tr-TR-Wavenet-B', mood: 'calm', rateFactor: 0.99, music: 'lofi',
    prompt: 'Belgesel anlatıcısı gibi oku: sakin, derin ve akıcı; acele etme.',
    script: 'Olay ve tarih önce, kısa öykü geçmiş zamanla, sonra bugünle bağı.' },
  oyun: { label: 'Oyun / e-spor', voice: 'tr-TR-Wavenet-E', mood: 'lively', rateFactor: 1.08, music: 'enerjik',
    prompt: ANCHOR + 'Genç, enerjik ve canlı; yine de haber tonu.',
    script: 'Oyun, turnuva ya da takım ve sonuç önce; argo ve reklam yok.' },
  turizm: { label: 'Turizm / gezi', voice: 'tr-TR-Wavenet-D', mood: 'lively', rateFactor: 1.04, music: 'akustik',
    prompt: ANCHOR + 'Ferah, davetkâr ve canlı; heyecanlı reklam tonu değil.',
    script: 'Yeri ve neyi görülmeye değer kıldığını önce ver; sayı, tarih, fiyat net. Reklam ve abartılı sıfat yok.' },
  yasam: { label: 'Yaşam', voice: 'tr-TR-Wavenet-C', mood: 'lively', rateFactor: 1.03, music: 'akustik',
    prompt: ANCHOR + 'Sıcak, samimi ve rahat; gülümseyen ama abartısız.',
    script: 'Günlük hayata dokunan pratik bilgi önce; sıcak ve samimi dil, öğüt verir gibi değil. Reklam ve kesin vaat yok.' },
  astroloji: { label: 'Astroloji / burç yorumu', voice: 'tr-TR-Wavenet-A', mood: 'calm', rateFactor: 1.0, music: 'lofi',
    prompt: 'Haber spikeri gibi değil; sakin, sıcak ve hafif gizemli bir anlatıcı gibi oku. Acele etme, kesinlik vurgusu yapma.',
    script: 'Yorum dili kullan; kesin kehanet, tarih ve tavsiye yok; her burç için tek kısa cümle.' },
  genel: { label: 'Genel haber', voice: 'tr-TR-Wavenet-A', mood: 'lively', rateFactor: 1.04, music: 'auto',
    prompt: ANCHOR + 'Ciddi, net, güven veren; giriş cümlesi vurgulu, kapanış inen tonda.',
    script: 'Klasik ters piramit: ne oldu, nerede, kim; sonra ayrıntı ve açıklamalar; son durumla kapat.' },
}

function fold(t: string): string {
  return ` ${t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ')} `
}
const has = (hay: string, words: string[]) => words.some((w) => hay.includes(` ${w}`))

/**
 * Kategoriye göre YAZIM YAPISI ve SUNUM (14 Ara 2026). AI editörün genel haber yapısının
 * yerine geçer: astroloji haber değildir, asayiş ile magazin ve yaşam aynı anlatılmaz.
 * Ayarlardan değiştirilmez (kısa kategori talimatı «script» ayrıca eklenir).
 */
export const TONE_STRUCTURE: Record<VoiceToneId, string> = {
  vefat: 'VEFAT ANLATIMI: 1) kim (haberdeki unvanıyla), nerede, ne zaman hayatını kaybetti; 2) kısaca kim olduğu (yalnızca haberde yazan); 3) varsa cenaze ya da taziye bilgisi. Ölüm nedeninin ayrıntısı, acı tasviri, kaza ya da şiddet sahnesi yok. Kısa, sakin cümleler.',
  afet: 'AFET ANLATIMI: 1) afetin türü ya da büyüklüğü, yer ve saat; 2) can kaybı ve hasar yalnızca resmî açıklamayla (AFAD, valilik), açıklayan kurumla birlikte; 3) yetkililerin uyarısı ve yönlendirmesi (toplanma alanı, kapanan yol); 4) son durum. Panik ve felaket dili yok; doğrulanmamış sayı yok.',
  asayis: 'ASAYİŞ ANLATIMI: soğukkanlı adli haber dili. 1) olay ve yer tek cümlede; 2) müdahale ve sonuç: yaralı ya da gözaltı sayısı, kaldırıldıkları hastane; 3) resmî açıklama (emniyet, valilik, savcılık) sahibine atfedilerek; 4) soruşturma ya da tedavinin son durumu. Şüpheliye «şüpheli», iddiaya «iddia edilen» de, kimseyi suçlu ilan etme; kan, şiddet ayrıntısı, silah ya da yöntem tarifi yok; mağdurun kimliğini belli edecek ayrıntı ve çocukların adı söylenmez.',
  sondakika: 'SON DAKİKA ANLATIMI: 1) gelişmenin kendisi, dinleyeni yakalayan kısa bir giriş cümlesinde (gerekirse ünlemle); 2) olay sırasıyla şu ana kadar bilinen somut ayrıntılar (saat, yer, müdahale eden ekipler); 3) yetkililerin açıklamaları, unvan ve adıyla; 4) son durumu çerçeveleyen kapanış. Bilinmeyeni tahmin etme; «gelişmeleri aktarmaya devam edeceğiz» gibi kalıp yok. Kısa ve net cümleler.',
  spor: 'SPOR ANLATIMI: canlı tempolu ama tarafsız. 1) maç sonucu haberinde sonuç ve skor, transferde kim nereye, değerlendirme ve açıklama haberinde kimin ne dediği (skor ikinci cümlede); 2) maçın kırılma anı ve öne çıkan oyuncu; 3) teknik direktör ya da oyuncu açıklaması; 4) puan durumu ya da sonraki maç. HAFTA ÖZETİNDE (birden çok maç) tek maça indirme: haftanın genel tablosu, öne çıkan takımların durumu ve seriler, sonra bütün sonuçlar kısa kısa. Hakem ve pozisyon tartışmasında görüşleri sahibine atfet; taraftar dili ve takım tutma yok.',
  tarim: 'TARIM ANLATIMI: 1) ürün ve üreticiye etkisi (fiyat, verim, destek); 2) rakamlar; 3) açıklayan kurum; 4) başvuru tarihi ya da yürürlük (haberde varsa). Net haber dili.',
  ekonomi: 'EKONOMİ ANLATIMI: 1) rakam ve değişim (ne kadar arttı ya da düştü); 2) haberde yazıyorsa vatandaşın cebine etkisi (maaş, fatura, kredi, fiyat); 3) açıklayan kurum; 4) yürürlük tarihi ya da beklenti (haberde yazıyorsa). Terimi tek cümlede aç; yatırım tavsiyesi ya da «al, sat» yönlendirmesi yok.',
  siyaset: 'SİYASET ANLATIMI: 1) kim ne söyledi ya da ne karar verildi; 2) bağlam tek cümlede; 3) karşı tarafın tepkisi haberde varsa ona da yer ver; 4) sonraki adım (oylama, görüşme, yürürlük). Sözleri sahibine atfet; sıfat, yorum ve taraf yok.',
  saglik: 'SAĞLIK ANLATIMI: 1) ne değişti ya da ne öneriliyor; 2) kimi ilgilendiriyor (yaş grubu, hasta grubu); 3) uzman ya da kurum açıklaması, unvanıyla; 4) pratik bilgi (belirti, başvuru yeri) haberde varsa. Korku dili, kesin tedavi vaadi, ilaç ya da doz önerisi, «mucize» gibi sözcük yok.',
  egitim: 'EĞİTİM ANLATIMI: 1) ne değişiyor (sınav, takvim, başvuru); 2) tarih ve koşullar net; 3) kimi etkiliyor; 4) nereden başvurulur ya da bakılır (haberde varsa). Veliye ve öğrenciye konuşur gibi açık.',
  hava: 'HAVA DURUMU ANLATIMI: 1) uyarı ve etkilenecek iller; 2) ne zaman (gün, saat aralığı) ve ne bekleniyor (yağış, rüzgâr, sıcaklık); 3) yetkililerin önerisi. Sayıları kaynakta olduğu gibi ver.',
  magazin: 'MAGAZİN / DİZİ VE TV ANLATIMI: canlı, meraklandırıcı ve akıcı, ama olgu dili. 1) kişinin adı ve olayın en çarpıcı olgusu tek cümlede, gerekirse ünlemle; merak kuran tek soru olabilir; 2) olayın akışı ve dönüm noktası («Ancak…», «Üstelik…»); 3) kişinin kendi sözleri ve tarafların söyledikleri, sahibine atfedilerek; 4) kapanışta son durum ya da izleyiciye tek soru. Dedikodu, özel hayat tahmini, dış görünüş yorumu yok; iddiayı gerçek gibi sunma.',
  kultur: 'KÜLTÜR-SANAT ANLATIMI: 1) eser ya da etkinlik, kim, nerede, ne zaman; 2) içeriği kısaca; 3) sanatçının ya da düzenleyicinin sözü; 4) davet eden ama reklam olmayan kapanış (tarih, yer).',
  teknoloji: 'TEKNOLOJİ ANLATIMI: 1) ne yeni ve kime ne kazandırıyor; 2) nasıl çalıştığı, teknik terim tek cümlede açılır; 3) fiyat, tarih, hangi cihaz; 4) şirket açıklaması. Reklam dili yok.',
  yerel: 'YEREL HABER ANLATIMI: 1) yer (il ve ilçe) ve olay; 2) mahalleliyi ilgilendiren pratik bilgi (yol, su kesintisi, etkinlik saati); 3) belediye ya da kurum açıklaması; 4) ne zaman başlayacağı ya da biteceği.',
  duyuru: 'DUYURU ANLATIMI: kısa ve hizmet odaklı. 1) ne duyuruldu (su ya da elektrik kesintisi, yol kapanması, başvuru, etkinlik) ve nerede; 2) tarih ve saat aralığı net; 3) etkilenen mahalle ya da kişiler; 4) duyuran kurum ve varsa alternatif ya da başvuru yolu (haberde yazıyorsa). Süs, yorum ve uzun giriş yok.',
  dunya: 'DÜNYA ANLATIMI: 1) ülke (gerekirse şehir) ve gelişme tek cümlede; 2) bağlam: izleyicinin bilmeyebileceği arka plan tek cümlede, haberde yazdığı kadar; 3) tarafların açıklamaları sahibine ve kaynağına (resmî kurum, ajans) atfedilerek; 4) Türkiye\'yi ilgilendiren yanı haberde varsa, sonra son durum. Yabancı kişi ve kurumu ilk geçişte kim olduğuyla söyle; taraf tutan sıfat yok; savaş ve çatışmada doğrulanmamış kayıp sayısı yok.',
  bilim: 'BİLİM ANLATIMI: 1) ne bulundu ya da ne yapıldı, sade dille tek cümlede; 2) kim yaptı (kurum, üniversite) ve nerede yayımlandı (haberde varsa); 3) bulgunun haberde yazan anlamı, sahibine atfedilerek, terim tek cümlede açılarak; 4) sınırlılık ya da sonraki adım haberde varsa. «Çığır açtı», «kesin çözüm» gibi abartı yok; ön sonucu kesin bilgi gibi sunma.',
  cevre: 'ÇEVRE-İKLİM ANLATIMI: 1) gelişme ve yer; 2) ölçülen veri (sıcaklık, kirlilik, etkilenen alan) kaynağıyla; 3) uzman ya da kurum açıklaması; 4) alınan ya da önerilen önlem. Kıyamet dili ve suçlama yok; bulguyu abartma.',
  din: 'DİN-İNANÇ ANLATIMI: saygılı ve ölçülü haber dili. 1) ne, nerede, ne zaman (kandil, bayram, ibadet takvimi, açıklama); 2) haberdeki bilgi ve varsa resmî kurumun açıklaması sahibine atfedilerek; 3) pratik bilgi (vakit, tarih) haberde varsa. Hiçbir inancı ya da mezhebi yüceltme veya küçümseme; dinî hüküm verir gibi konuşma.',
  gastronomi: 'GASTRONOMİ ANLATIMI: iştah açan ama ölçülü. 1) yemek, ürün ya da etkinlik ve yer; 2) onu özel kılan somut bilgi (yöresel geçmiş, malzeme, coğrafi işaret); 3) usta, üretici ya da kurumun sözü; 4) etkinlik tarihi ya da nerede bulunacağı (haberde varsa). Mekân reklamı, fiyat övgüsü ve «en iyi» iddiası yok.',
  otomobil: 'OTOMOBİL ANLATIMI: 1) marka, model ve yenilik (tanıtım, fiyat, geri çağırma, yasal düzenleme); 2) somut özellikler: fiyat, menzil, motor, tarih, kaynaktaki rakamlarla; 3) şirket ya da kurum açıklaması; 4) sürücüyü ne zaman ve nasıl etkilediği. Geri çağırma ve güvenlik bilgisini öne al; reklam ve marka övgüsü yok.',
  tarih: 'TARİH ANLATIMI: belgesel anlatıcısı gibi sakin. 1) hangi olay ya da yer, ne zaman (yıl, yüzyıl); 2) kısa öyküsü, geçmiş zamanla ve haberde yazdığı kadar; 3) bugünle bağı (yıl dönümü, kazı, sergi, restorasyon); 4) kapanış. Tarihî tartışmada taraf tutma; haberde olmayan tarih bilgisi ekleme.',
  oyun: 'OYUN-ESPOR ANLATIMI: genç ve canlı ama haber dili. 1) oyun, turnuva ya da takım ve gelişme (çıkış tarihi, sonuç, ödül); 2) somut bilgi: platform, tarih, fiyat, skor; 3) geliştirici ya da oyuncu açıklaması; 4) sonraki adım. Argo ve reklam yok; terim tek cümlede açılır.',
  turizm: 'TURİZM ANLATIMI: davetkâr ama haber dili. 1) yer (il, ilçe ya da ülke) ve haberin özü tek cümlede (yeni rota, rekor ziyaretçi, sezon açılışı, festival); 2) yeri ilgi çekici yapan somut bilgi (tarih, doğa, etkinlik) haberde yazdığı kadar; 3) rakamlar: ziyaretçi sayısı, doluluk, fiyat, tarih; 4) açıklayan kurum ya da işletmeci, sonra ziyaretçiye pratik bir kapanış (ne zaman, nasıl gidilir; haberde varsa). «Cennet», «muhteşem», «kaçırılmayacak» gibi reklam sıfatları yok; tur ya da otel tanıtımı yapma.',
  yasam: 'YAŞAM ANLATIMI: sohbet tadında, sıcak ve pratik. 1) konuyu günlük hayata bağlayan, dinleyeni yakalayan bir giriş cümlesi; 2) haberdeki öneri ve bilgiler, madde sayar gibi değil akıcı cümlelerle; 3) uzman ya da kaynak varsa sahibine atfet; 4) izleyicinin uygulayabileceği bir kapanış. Kesin sağlık vaadi ve ürün reklamı yok.',
  astroloji: 'BU BİR HABER DEĞİL, BURÇ YORUMUDUR. Haber kalıplarını kullanma («açıklandı», «yetkililer», «son dakika», yer adıyla giriş yok). 1) giriş: günün ya da haftanın genel gökyüzü teması tek cümlede, yorum olduğu belli («astrolojik yorumlara göre», «gökyüzünde bugün»); 2) metinde geçen burçlar için, burç adıyla başlayan birer kısa cümle; 3) yumuşak bir kapanış. Dil: «olabilir», «uygun bir gün», «dikkatli olmak iyi olur». Kesin kehanet, olay ya da tarih öngörüsü, sağlık, para ve yatırım tavsiyesi yok; metinde olmayan burç için yorum uydurma.',
  genel: 'HABER ANLATIMI (ters piramit): 1) giriş: haberin özü tek cümlede (ne oldu, nerede); 2) ayrıntılar: kim, ne zaman, nasıl, rakamlar ve somut bilgiler; 3) açıklamalar: yetkililerin ya da tarafların söyledikleri, sahibine atfederek; 4) kapanış: son durum ya da beklenen gelişme (yalnızca haberde yazıyorsa).',
}

/**
 * HABERİN ODAĞI (14 Ara 2026) — tüm kategoriler için. Maç sonucundan sonra gelen yorum ya da
 * gelişme haberi, «kayboldu» haberinden sonra gelen «arama sürüyor» haberi baştan ana olay gibi
 * anlatılmaz. Kategori yapısındaki sıra yalnız ana olay haberi içindir.
 */
export const NEWS_FOCUS_RULE =
  'HABERİN ODAĞI (TÜM KATEGORİLER, kategori yapısından önce gelir): önce başlığa ve haber metnine bakıp bu haberin ASIL KONUSUNU bul. ' +
  'Haber daha önce olmuş bir olayın gelişmesi, sonucu, devamı ya da o olay hakkında yapılan yorum, değerlendirme, açıklama veya tepki ise bu bir TAKİP HABERİDİR: ' +
  'giriş cümlesi BUGÜNKÜ GELİŞMEDİR, ana olay değil; ana olay yalnızca bağlam için en fazla bir yan cümleyle ya da "-mişti" ile geçer, ayrıntısı (skor, sayı, saat, olay anı) yeniden anlatılmaz. ' +
  'Kategori yapısındaki sıra ANA OLAY haberi içindir; takip haberinde 1. adımın yerine gelişme gelir, kalan adımlar gelişmeyi anlatır. ' +
  'Örnekler: maç sonrası hakem yorumu → "Eski hakemler, Fenerbahçe-Trabzonspor maçındaki tartışmalı pozisyonları değerlendirdi." (skorla açma); ' +
  'kayıp haberinin devamı → "Iğdır\'da iki gündür haber alınamayan çoban için arama çalışmaları sürüyor." ("kayboldu" diye açma); ' +
  'kaza sonrası → "kazada yaralanan sürücü hastanede hayatını kaybetti"; soruşturma → "gözaltına alınan şüpheli tutuklandı"; ' +
  'açıklanmış bir karara tepki → tepkiyle aç; transfer görüşmesinin devamı → bugünkü adımla aç.'

/** Kapsam notu: yerel, Kıbrıs ya da ulusal haber (kategori yapısına eklenir). */
export function scopeNote(categoryId: string): string {
  const cat = (categoryId || '').toLowerCase()
  if (cat.startsWith('yerel')) return 'KAPSAM: yerel haber; il ve ilçe adı girişte bir kez, o ilde yaşayanları ilgilendiren bilgi önce; yerel kurum ve kişileri haberdeki unvanıyla an.'
  if (cat.startsWith('kibris')) return 'KAPSAM: Kıbrıs haberi; KKTC ve Güney Kıbrıs adlandırmasını haberde yazıldığı gibi koru, yer ve kurumu açık söyle.'
  if (/^dunya/.test(cat)) return ''
  return 'KAPSAM: ulusal haber; Türkiye genelindeki izleyiciye anlatılır.'
}

/** Haber için tam yazım yapısı: kategori yapısı + kapsam notu. */
export function structureForNews(categoryId: string, toneId: VoiceToneId): string {
  const scope = scopeNote(categoryId)
  return scope && toneId !== 'astroloji' ? `${TONE_STRUCTURE[toneId]} ${scope}` : TONE_STRUCTURE[toneId]
}

const AFET = ['deprem', 'sarsinti', 'afad', 'sel ', 'selde', 'heyelan', 'cig ', 'orman yangini', 'tsunami', 'kasirga']

/**
 * Haber için okuma kartı. Öncelik: vefat (hassas sınıflandırıcı «ölüm» ya da seviye 3) → afet → asayiş → son dakika → kategori.
 * sensitivity: lib/social/sensitiveNews classifySensitivity sonucu.
 */
export function toneForNews(input: { categoryId: string; title: string; summary?: string; breaking?: boolean; sensitivity?: { level: number; reasons: string[] } }): VoiceToneId {
  const cat = (input.categoryId || '').toLowerCase()
  const text = fold(`${input.title} ${input.summary ?? ''}`)
  const sens = input.sensitivity?.level ?? 0
  if (/astroloji|burc/.test(cat)) return 'astroloji'
  if (sens >= 3 || input.sensitivity?.reasons.includes('ölüm')) return 'vefat'
  if (/deprem|afet/.test(cat) || has(text, AFET)) return 'afet'
  if (/asayis/.test(cat) || sens >= 2) return 'asayis'
  if (input.breaking) return 'sondakika'
  if (/oyun|espor/.test(cat)) return 'oyun'
  if (/spor|futbol|basketbol|voleybol|hentbol|tenis|atletizm|gures|motor|yuzme|karate/.test(cat)) return 'spor'
  if (/duyuru|kesinti/.test(cat)) return 'duyuru'
  if (/^dunya|-dunya$|uluslararasi/.test(cat)) return 'dunya'
  if (/tarim/.test(cat)) return 'tarim'
  if (/ekonomi|finans|borsa|emlak|enerji|kariyer/.test(cat)) return 'ekonomi'
  if (/siyaset/.test(cat)) return 'siyaset'
  if (/saglik/.test(cat)) return 'saglik'
  if (/egitim/.test(cat)) return 'egitim'
  if (/meteoroloji|hava/.test(cat)) return 'hava'
  if (/magazin|influencer/.test(cat)) return 'magazin'
  if (/cevre|iklim/.test(cat)) return 'cevre'
  if (/(^|-)din(-|$)|inanc/.test(cat)) return 'din'
  if (/gastronomi|yemek|mutfak/.test(cat)) return 'gastronomi'
  if (/otomobil|otomotiv/.test(cat)) return 'otomobil'
  if (/bilim|uzay/.test(cat)) return 'bilim'
  if (/tarih|arkeoloji/.test(cat)) return 'tarih'
  if (/kultur|sinema|tiyatro|konser|festival|sanat|muzik/.test(cat)) return 'kultur'
  if (/teknoloji/.test(cat)) return 'teknoloji'
  if (/turizm|seyahat|gezi|tatil/.test(cat)) return 'turizm'
  if (/yasam|kadin|aile|moda|guzellik|dekorasyon|evcil/.test(cat)) return 'yasam'
  if (cat.startsWith('yerel')) return 'yerel'
  return 'genel'
}

/** Kayıtlı düzenlemeler (Reels ayarları → voiceTones). Geçersiz alanlar atılır. */
export type VoiceToneOverrides = Partial<Record<VoiceToneId, Partial<Pick<VoiceTone, 'prompt' | 'script' | 'voice' | 'rateFactor' | 'music' | 'musicTrackId'>>>>

const MUSIC_OK = new Set<string>(['sakin', 'modern', 'akustik', 'kurumsal', 'enerjik', 'sondakika', 'lofi', 'none', 'auto'])
export function parseVoiceToneOverrides(raw: unknown): VoiceToneOverrides {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: VoiceToneOverrides = {}
  for (const id of VOICE_TONE_IDS) {
    const v = r[id]
    if (!v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>
    const item: NonNullable<VoiceToneOverrides[VoiceToneId]> = {}
    if (typeof o.prompt === 'string' && o.prompt.trim()) item.prompt = o.prompt.trim().slice(0, 400)
    if (typeof o.script === 'string' && o.script.trim()) item.script = o.script.trim().slice(0, 400)
    if (typeof o.voice === 'string' && /^tr-TR-[A-Za-z0-9-]{3,40}$/.test(o.voice)) item.voice = o.voice
    const rf = Number(o.rateFactor)
    // 3 Ara 2026: yavaş okuma yapay duruyordu — alt sınır 0,95 (eski kayıtlı 0,88 de 0,95'e çekilir)
    if (Number.isFinite(rf)) item.rateFactor = Math.min(1.15, Math.max(0.95, Math.round(rf * 100) / 100))
    if (typeof o.music === 'string' && MUSIC_OK.has(o.music)) item.music = o.music as ReelMusic
    if (isTrackId(o.musicTrackId)) item.musicTrackId = o.musicTrackId
    if (Object.keys(item).length) out[id] = item
  }
  return out
}

export function resolveVoiceTone(id: VoiceToneId, overrides?: VoiceToneOverrides): VoiceTone {
  return { ...VOICE_TONES[id], ...(overrides?.[id] ?? {}) }
}

/**
 * Kategori sesi atanmamışsa o kategorideki sıradan bir haberi okuyacak ses (önerilen ses).
 * Vefat / afet / asayiş haberleri yine kendi sakin sesine geçer; bu yüzden önerilen yapılandırma
 * kategoriyi boş (otomatik) bırakmaktır, bu fonksiyon panelde «otomatik: …» etiketini verir.
 */
export function autoVoiceForCategory(categoryId: string, overrides?: VoiceToneOverrides): { voice: string; toneId: VoiceToneId; label: string } {
  const toneId: VoiceToneId = categoryId === 'son-dakika' ? 'sondakika' : toneForNews({ categoryId, title: '' })
  const t = resolveVoiceTone(toneId, overrides)
  return { voice: t.voice, toneId, label: t.label }
}
