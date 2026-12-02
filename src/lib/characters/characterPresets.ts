/**
 * HAZIR KARAKTERLER (pure) — Karakter Stüdyosu'nda tek tıkla forma dolan, özgün (gerçek kişi /
 * marka olmayan) karakter tarifleri. Çizim yine ücretsiz sağlayıcıyla yapılır; ad ve tarif
 * değiştirilebilir. gender: önerilecek seslendirme sesi için.
 */
import type { CharacterRole, CharacterStyle } from './characterModel'

export type CharacterPreset = {
  id: string
  group: 'Haber' | 'Mahalle' | 'Aile' | 'Komik' | 'Maskot'
  emoji: string
  name: string
  description: string
  personality: string
  style: CharacterStyle
  role: CharacterRole
  gender: 'MALE' | 'FEMALE'
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  { id: 'spiker-ece', group: 'Haber', emoji: '🎙️', name: 'Spiker Ece', description: 'Otuzlu yaşlarda kadın haber spikeri, omuz hizasında koyu kahve düz saç, lacivert blazer ceket ve beyaz bluz, küçük inci küpeler, güven veren sıcak gülümseme', personality: 'Net, sakin ve ölçülü konuşur; haberi kısa cümlelerle aktarır', style: '3d-animasyon', role: 'sunucu', gender: 'FEMALE' },
  { id: 'spiker-kerem', group: 'Haber', emoji: '🎙️', name: 'Spiker Kerem', description: 'Kırklı yaşlarda erkek haber spikeri, kısa kumral saç, hafif kirli sakal, gri takım elbise, açık mavi gömlek, kırmızı kravat', personality: 'Ciddi, güvenilir; önemli bilgiyi vurgulayarak anlatır', style: '3d-animasyon', role: 'sunucu', gender: 'MALE' },
  { id: 'muhabir-deniz', group: 'Haber', emoji: '📰', name: 'Muhabir Deniz', description: 'Yirmili yaşlarda genç kadın saha muhabiri, at kuyruğu saç, haki yelek, elinde kırmızı süngerli mikrofon, boynunda basın kartı', personality: 'Enerjik, meraklı; olay yerinden heyecanla aktarır', style: '3d-animasyon', role: 'hikaye', gender: 'FEMALE' },
  { id: 'polis-memduh', group: 'Haber', emoji: '👮', name: 'Komiser Memduh', description: 'Ellili yaşlarda göbekli, bıyıklı, iyi kalpli polis komiseri; lacivert üniforma, şapka, elinde not defteri (gerçek kurum logosu yok)', personality: 'Otoriter ama babacan; kuralları sabırla anlatır', style: '3d-animasyon', role: 'hikaye', gender: 'MALE' },
  { id: 'doktor-selin', group: 'Haber', emoji: '🩺', name: 'Doktor Selin', description: 'Otuzlu yaşlarda kadın doktor, beyaz önlük, boynunda steteskop, toplu saç, ince çerçeveli gözlük', personality: 'Şefkatli ve bilgili; sağlık önerilerini sade dille verir', style: '3d-animasyon', role: 'hikaye', gender: 'FEMALE' },
  { id: 'muhtar-haydar', group: 'Mahalle', emoji: '🏘️', name: 'Muhtar Haydar', description: 'Altmışlı yaşlarda mahalle muhtarı, kır saç, kalın bıyık, yelekli takım, cebinde tespih, elinde çay bardağı', personality: 'Her şeyi bilir, her şeye karışır; mahalle dedikodusunu sever, esprili', style: '3d-animasyon', role: 'hikaye', gender: 'MALE' },
  { id: 'esnaf-cemal', group: 'Mahalle', emoji: '🏪', name: 'Bakkal Cemal', description: 'Ellili yaşlarda mahalle bakkalı, önlüklü, kel, gür bıyıklı, kalemi kulağının arkasında, güler yüzlü', personality: 'Veresiye defteri olan, fiyatlardan şikâyet eden ama herkese yardım eden esnaf', style: '3d-animasyon', role: 'hikaye', gender: 'MALE' },
  { id: 'teyze-nazmiye', group: 'Mahalle', emoji: '🧶', name: 'Nazmiye Teyze', description: 'Yetmişli yaşlarda tombul, başörtülü, gözlüklü, hırkalı mahalle teyzesi; elinde örgü şişleri', personality: 'Her şeye öğüt verir, herkesi evlendirmek ister, çok tatlı ve biraz meraklı', style: '3d-animasyon', role: 'hikaye', gender: 'FEMALE' },
  { id: 'taksici-rambo', group: 'Mahalle', emoji: '🚕', name: 'Taksici Rıza', description: 'Kırklı yaşlarda taksi şoförü, güneş gözlüklü, kısa kollu gömlekli, kolunda saat, sarı taksinin yanında', personality: 'Her konuda fikri var; trafik, siyaset dışı gündem, futbol hakkında bol yorum yapar', style: 'karikatur', role: 'hikaye', gender: 'MALE' },
  { id: 'ogretmen-zeynep', group: 'Mahalle', emoji: '📚', name: 'Öğretmen Zeynep', description: 'Kırklı yaşlarda ilkokul öğretmeni, kısa kahve saç, hardal rengi hırka, elinde kitap, sıcak gülümseme', personality: 'Sabırlı ve öğretici; konuyu örnekle anlatır', style: 'cizgi-2d', role: 'hikaye', gender: 'FEMALE' },
  { id: 'anne-ayse', group: 'Aile', emoji: '👩', name: 'Ayşe Anne', description: 'Otuzlu yaşlarda anne, dalgalı saç, rahat kazak, mutfak önlüğü', personality: 'Pratik, esprili, ev bütçesini yöneten akıllı anne', style: '3d-animasyon', role: 'hikaye', gender: 'FEMALE' },
  { id: 'baba-murat', group: 'Aile', emoji: '👨', name: 'Murat Baba', description: 'Kırklı yaşlarda baba, hafif göbekli, gözlüklü, ekose gömlekli, elinde kumanda', personality: 'Saf ama iyi niyetli; her şeyi kendisi tamir etmeye kalkar', style: '3d-animasyon', role: 'hikaye', gender: 'MALE' },
  { id: 'cocuk-efe', group: 'Aile', emoji: '🧒', name: 'Efe', description: 'On yaşında meraklı erkek çocuk, kıvırcık saç, sırt çantası, renkli spor ayakkabı', personality: 'Çok soru sorar, zekice cevaplar verir', style: 'cizgi-2d', role: 'hikaye', gender: 'MALE' },
  { id: 'dede-kazim', group: 'Aile', emoji: '👴', name: 'Kâzım Dede', description: 'Seksenli yaşlarda dede, beyaz sakal, kasket, yelek, elinde baston', personality: 'Eski günleri anlatır, atasözleriyle konuşur, bilge ve komik', style: '3d-animasyon', role: 'hikaye', gender: 'MALE' },
  { id: 'havali-bocek', group: 'Komik', emoji: '🪳', name: 'Havalı Böcek', description: 'Güneş gözlüklü, altın zincirli, ters şapkalı, kahverengi sevimli bir hamam böceği; kırmızı spor ayakkabılar, iki ayak üstünde durur', personality: 'Kendini çok havalı sanır, her şeye laf yetiştirir, kısa ve esprili konuşur', style: '3d-animasyon', role: 'hikaye', gender: 'MALE' },
  { id: 'kedi-pamuk', group: 'Komik', emoji: '🐱', name: 'Pamuk Kedi', description: 'Beyaz tüylü, iri yeşil gözlü, boynunda kırmızı tasma olan sevimli sokak kedisi; iki ayak üstünde durabilen', personality: 'Kendini evin sahibi sanır, mızmız ama sevimli', style: '3d-animasyon', role: 'hikaye', gender: 'FEMALE' },
  { id: 'martı-memo', group: 'Komik', emoji: '🐦', name: 'Martı Memo', description: 'Kocaman sarı gagalı, tombul, simit seven sevimli martı; küçük denizci şapkası', personality: 'Simit için her şeyi yapar, sahil kasabasının dedikoducusu', style: 'cizgi-2d', role: 'hikaye', gender: 'MALE' },
  { id: 'robot-bit', group: 'Komik', emoji: '🤖', name: 'Robot Bit', description: 'Küçük, yuvarlak gövdeli, mavi ışıklı ekran yüzlü sevimli robot; tek antenli, tekerlekli', personality: 'Teknolojiyi basitçe anlatır, insan deyimlerini yanlış anlayıp komik durumlara düşer', style: '3d-animasyon', role: 'hikaye', gender: 'MALE' },
  { id: 'maskot-nabi', group: 'Maskot', emoji: '⭐', name: 'Habercik', description: 'Kırmızı-beyaz renkli, kocaman gözlü, gazete katlanmış şapka takan sevimli kanal maskotu; küçük mikrofon tutar', personality: 'Neşeli, kısa ve net; izleyiciyi takip etmeye davet eder', style: '3d-animasyon', role: 'maskot', gender: 'FEMALE' },
]

export const PRESET_GROUPS = ['Haber', 'Mahalle', 'Aile', 'Komik', 'Maskot'] as const
