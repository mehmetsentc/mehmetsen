/**
 * Kategori sesi dinleme örnekleri — iki kısa cümle (tonlama aynı uygulanır), ≤ 200 karakter.
 * Saf modül. Örnekler gerçek haber değildir; yalnız ses denemesi içindir.
 */
import { toneForNews, type VoiceToneId } from './voiceTones'

const SAMPLES: Record<VoiceToneId, string> = {
  vefat: 'Usta sanatçı seksen iki yaşında hayatını kaybetti. Cenaze töreni yarın öğle namazının ardından kılınacak.',
  afet: 'Bölgede saat on dört otuzda dört büyüklüğünde deprem meydana geldi. AFAD ilk belirlemelere göre hasar olmadığını açıkladı.',
  asayis: 'Kentte düzenlenen operasyonda üç şüpheli gözaltına alındı. Soruşturmanın sürdüğü bildirildi.',
  sondakika: 'Son dakika. Ankara’da kabine toplantısı sona erdi; açıklama birazdan yapılacak.',
  spor: 'Ev sahibi ekip son dakikada attığı golle maçı iki bir kazandı. Bu sonuçla takım liderliğe yükseldi.',
  tarim: 'Bu yıl buğday rekoltesi yüzde on iki arttı. Üreticiler hasada yağmurdan önce başladı.',
  ekonomi: 'Merkez Bankası faizi sabit bıraktı. Karar sonrası borsa günü yüzde bir artıyla tamamladı.',
  siyaset: 'Meclis Genel Kurulu’nda yeni düzenleme kabul edildi. Teklif yüz on oyla yasalaştı.',
  saglik: 'Uzmanlar kış aylarında grip aşısının önemine dikkat çekti. Aşılar aile hekimlerinde ücretsiz yapılıyor.',
  egitim: 'Okullarda ara tatil pazartesi başlıyor. Öğrenciler yirmi bir Kasım’da derslere dönecek.',
  hava: 'Meteoroloji yarın için sarı kodlu uyarı yaptı. Öğleden sonra kuvvetli sağanak bekleniyor.',
  magazin: 'Ünlü oyuncu yeni dizisinin çekimlerine başladı. Dizinin ilk bölümü ocakta yayınlanacak.',
  kultur: 'Tarihi tiyatro binası restorasyonun ardından kapılarını yeniden açtı. İlk oyun cumartesi akşamı sahnelenecek.',
  teknoloji: 'Yerli teknoloji şirketi yeni yapay zekâ uygulamasını tanıttı. Uygulama bugünden itibaren ücretsiz indirilebiliyor.',
  yerel: 'Belediye, merkezdeki yeni parkı hizmete açtı. Parkta çocuk oyun alanı ve yürüyüş yolu bulunuyor.',
  genel: 'NaHaber’den gündem özeti. Günün öne çıkan gelişmelerini sizin için derledik.',
}

export function categorySampleText(categoryId: string): string {
  return SAMPLES[toneForNews({ categoryId, title: '' })]
}
