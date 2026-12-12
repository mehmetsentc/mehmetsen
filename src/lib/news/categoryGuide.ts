/**
 * KATEGORİ REHBERİ — asayiş / sağlık / eğitim (ve yakın kategoriler) nasıl ayrılır.
 * Tek kaynak: AI sınıflandırıcı talimatları (aiCategoryClassifier, stage3_categoryEditor) ve
 * ücretsiz anahtar kelime önerisi (yerelKeywordSubcategory) aynı kurala uyar.
 *
 * TEMEL İLKE: Haberi OLAY belirler, geçtiği YER ya da etkilenen KİŞİ belirlemez.
 *   «Öğrenci yurdunda yangın» → asayiş (olay yangın; yurt ve öğrenci yalnız yer/kişi).
 *   «Kazada yaralananlar hastaneye kaldırıldı» → asayiş (hastane yalnız sonuç).
 *   «Okulda kavga, öğrenci bıçaklandı» → asayiş.
 *   «Yeni devlet hastanesi açıldı» / «Şehir hastanesinde robotik ameliyat» → sağlık.
 *   «Kar nedeniyle okullar tatil» / «LGS sonuçları açıklandı» → eğitim.
 */
export const CATEGORY_GUIDE_TR = `KATEGORİ AYRIMI — OLAY BELİRLER, YER/KİŞİ BELİRLEMEZ:
- ASAYİŞ (asayis / yerel-asayis / kibris-asayis): Olay bir suç, kaza ya da acil durumsa: yangın, patlama, trafik/iş kazası, boğulma, kayıp-arama-kurtarma, mahsur kalma, cinayet, yaralama, kavga, silahlı/bıçaklı saldırı, hırsızlık, gasp, dolandırıcılık, uyuşturucu, kaçakçılık, polis/jandarma operasyonu, gözaltı, tutuklama, mahkeme-dava-hapis cezası, firari, polisten kaçma, hakaret/tehdit soruşturması. Olay okulda, yurtta, hastanede geçse ya da yaralılar hastaneye kaldırılsa bile ASAYİŞ'tir.
- SAĞLIK (saglik / yerel-saglik): Haberin KONUSU sağlık hizmeti ya da tıbbın kendisiyse: hastalık, salgın, aşı, ilaç, tedavi yöntemi, ameliyat başarısı, hastane/sağlık merkezi açılışı-hizmeti, doktor/hemşire ataması, sağlık taraması, kampanya, beslenme ve halk sağlığı uyarısı. «Hastaneye kaldırıldı», «sağlık ekipleri», «ambulans», «tedavi altına alındı» gibi ifadeler bir kaza/suç haberinin sonucudur; tek başına sağlık YAPMAZ.
- EĞİTİM (egitim / yerel-egitim): Haberin KONUSU eğitimin kendisiyse: okul açılışı, kar/okul tatili, sınav (LGS, YKS), karne, burs, öğretmen ataması, müfredat, üniversite kararı, öğrenci başarısı, eğitim projesi. Okulda/yurtta yaşanan yangın, kaza, kavga, suç → ASAYİŞ; «öğrenci», «yurt», «okul» kelimeleri tek başına eğitim YAPMAZ.
- METEOROLOJİ: Hava durumu, MGM uyarısı, kar/yağış/fırtına tahmini. Fırtınanın yol açtığı kaza → asayiş; kar tatili → eğitim; donan göl/kar manzarası → meteoroloji (ya da yaşam).
- SİYASET: Parti, seçim, milletvekili, meclis kararı. Siyasetçiye hakaret nedeniyle tutuklama → ASAYİŞ (olay tutuklama).
- KARARSIZSAN: Önce «Ne oldu?» sorusunu sor. Cevap bir suç/kaza/acil olaysa ASAYİŞ; bir hizmet, karar ya da gelişmeyse konusunun kategorisi.`
