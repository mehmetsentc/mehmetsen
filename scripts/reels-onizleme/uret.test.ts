/**
 * ŞABLON ÖNİZLEMELERİNİ ÜRETİR — her şablon ve kategori kartı, yayındaki çizim yoluyla (renderReel / renderScenes).
 * Ücretsiz ve yerel: ses `say` ile üretilir (macOS), yapay zekâ ya da ağ çağrısı yoktur. Haberler örnektir.
 *   npx vitest run --config scripts/reels-onizleme/vitest.config.ts
 *   ONLY=d_spor,altyazili  yalnız bu şablonlar · SHARD=0/4  dörde bölünmüş üretimin ilk parçası
 * Sonra templateGallery.ts içindeki PREVIEW_REV artırılır.
 */
import { it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { promises as fs, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import ffmpegPath from 'ffmpeg-static'
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { REEL_TEMPLATES, templateHasVoice } from '@/lib/reels/reelTemplates'
import { designFor, type CategoryDesignId } from '@/lib/reels/categoryDesigns'
import { categoryLook, type CategoryLookId } from '@/lib/reels/categoryLook'
import { renderReel } from '@/lib/reels/renderReel'
import { renderScenes } from '@/lib/reels/renderScenes'
import { renderOriginalOverlay } from '@/lib/reels/originalOverlay'
import { KONU_ORNEK } from './konuOrnek'
import { isTopicId } from '@/lib/reels/topicFacts'
const D = path.join(os.tmpdir(), 'nahaber-reels-onizleme')
const ORNEK = path.resolve('scripts/reels-onizleme/ornek')
const OUT = { out: path.resolve('public/reels/sablonlar'), kart: path.resolve('public/reels/kartlar') }
const FF = ffmpegPath as unknown as string
/** Kategori tasarımlarının örnek haberleri: kategori, başlık, özet, yer (kurgu) */
const ORNEK_HABER: Record<CategoryDesignId, [string, string, string, string | null]> = {
  son_dakika: ['Gündem', 'Marmara Denizi açıklarında yük gemisi karaya oturdu', 'Kıyı Emniyeti ekipleri bölgeye sevk edildi. Mürettebat güvende.', 'İstanbul'],
  gundem: ['Gündem', 'Emekli maaşı ödemelerinde yeni takvim açıklandı', 'Ödemeler ay başında hesaplara yatırılacak.', null],
  yerel: ['Yerel', 'Belediye eski çarşıda yol yenileme çalışmasına başladı', 'Çalışma üç hafta sürecek.', 'Çanakkale'],
  asayis: ['Yerel Asayiş', 'Kaçak sigara operasyonunda 12 kişi gözaltına alındı', 'Aramalarda çok sayıda ürün ele geçirildi.', 'Gaziantep'],
  kaza: ['Yerel Asayiş', 'Kavşakta iki otomobil çarpıştı: 3 kişi hafif yaralandı', 'Ekipler yolu kısa sürede trafiğe açtı.', 'Bursa'],
  siyaset: ['Siyaset', 'Bütçe görüşmeleri Meclis Genel Kurulu’nda başladı', 'Görüşmeler 12 gün sürecek.', null],
  dunya: ['Dünya', 'Avrupa Birliği liderleri enerji gündemiyle toplandı', 'Zirvede ortak açıklama bekleniyor.', null],
  ekonomi: ['Ekonomi', 'Altının gram fiyatı haftaya düşüşle başladı', 'Uzmanlar küresel faiz beklentilerine dikkat çekiyor.', null],
  emlak: ['Emlak', 'Konut satışları kasım ayında yüzde 8 arttı', 'En çok satış İstanbul’da yapıldı.', null],
  kariyer: ['Kariyer', 'Bakanlık 2 bin sözleşmeli personel alacak', 'Başvurular e-Devlet üzerinden yapılacak.', null],
  teknoloji: ['Teknoloji', 'Yerli gözlem uydusu ilk görüntüleri gönderdi', 'Uydu 680 kilometre yükseklikte görev yapıyor.', null],
  saglik: ['Sağlık', 'Grip vakalarında artış: uzmanlardan aşı uyarısı', 'Risk grubundakilere aşı öneriliyor. Vakalar yüzde 30 arttı.', null],
  egitim: ['Eğitim', 'YKS başvuru tarihleri belli oldu', 'Adaylar başvurularını internetten yapabilecek.', null],
  cevre: ['Çevre', 'Kaz Dağları’nda bin 500 fidan toprakla buluştu', 'Gönüllüler gün boyu çalıştı.', 'Balıkesir'],
  tarim: ['Tarım', 'Zeytin hasadında verim beklentinin üzerine çıktı', 'Üreticiler fiyat açıklamasını bekliyor.', 'Edremit'],
  oyun: ['Oyun', 'Türk ekibi dünya espor şampiyonasında finale kaldı', 'Final pazar günü oynanacak.', null],
  magazin: ['Magazin', 'Ünlü oyuncu yeni projesi için saçlarını kısacık kestirdi', 'Dizi ocak ayında başlıyor.', null],
  spor: ['Basketbol', 'Milli takım Avrupa Şampiyonası’na galibiyetle başladı', 'Maçın yıldızı 27 sayı attı.', null],
  futbol: ['Futbol', 'Galatasaray 3-1 Trabzonspor', 'Galatasaray derbide Trabzonspor’u 3-1 yendi.', null],
  kultur: ['Kültür Sanat', 'Troya Müzesi’nde yeni sergi ziyarete açıldı', 'Sergide 120 eser yer alıyor.', 'Çanakkale'],
  muzik: ['Müzik', 'Yılın albümü ödülü genç sanatçının oldu', 'Ödül töreni İstanbul’da yapıldı.', null],
  sinema: ['Sinema', 'Ödüllü yönetmenin yeni filmi vizyona giriyor', 'Film 81 ilde gösterilecek.', null],
  yasam: ['Yaşam', 'Sahilde gün batımı izleyenler bankları doldurdu', 'Ilık hava hafta sonu sürecek.', null],
  yasam_hikaye: ['Yaşam', 'Kırk yıllık saat ustası dükkânını gençlere açtı', 'Atölyede haftada iki gün ücretsiz ders veriliyor.', 'Eskişehir'],
  yasam_ev: ['Ev & Yaşam', 'Kışın evde nem dengesini korumanın yolları', 'Uzmanlar günde iki kez havalandırma öneriyor.', null],
  yasam_moda: ['Moda & Güzellik', 'Bu kışın öne çıkan renkleri: bordo ve krem', 'Tasarımcılar yün dokuları öne çıkarıyor.', null],
  yasam_aile: ['Anne & Çocuk', 'Çocuklarla hafta sonu için beş etkinlik önerisi', 'Önerilerin çoğu evde yapılabiliyor.', null],
  astroloji: ['Astroloji', 'Akrep burcu bugün: eski bir konu yeniden gündemde', 'Duygusal konularda acele etmeyin.', null],
  gastronomi: ['Gastronomi', 'Ezogelin çorbasının püf noktası usta şeften', 'Mercimeği kavurmadan haşlamayın.', null],
  otomobil: ['Otomobil', 'Akaryakıta indirim geliyor: yeni fiyatlar belli oldu', 'Fiyatlar gece yarısı değişecek.', null],
  meteoroloji: ['Hava Durumu', 'Kar yağışı geliyor: sıcaklık -4 dereceye düşecek', 'Meteoroloji çarşamba için uyardı.', 'Erzurum'],
  yangin: ['Yerel Asayiş', 'Sanayi sitesinde iş yerinde yangın çıktı', 'İtfaiye ekipleri yangını iki saatte söndürdü.', 'Kocaeli'],
  sel: ['Yerel Gündem', 'Sağanak sonrası dere taştı, sel yolları kapattı', 'Ekipler mahsur kalan araçları çıkardı.', 'Antalya'],
  hayvancilik: ['Tarım', 'Besicilere büyükbaş hayvan desteği arttı', 'Destek ödemeleri ay sonunda hesaplara yatacak.', 'Kars'],
  deprem: ['Gündem', 'Ege Denizi’nde 4.8 büyüklüğünde deprem', 'AFAD sarsıntının 7 kilometre derinlikte olduğunu açıkladı.', 'Muğla'],
  turizm: ['Gezi', 'Kapadokya’da balon turlarına yoğun ilgi', 'Kış sezonunda doluluk yüzde 85.', 'Nevşehir'],
  turizm_sektor: ['Turizm', 'Otellerde yılbaşı doluluğu yüzde 85’e ulaştı', 'En çok rezervasyon Kapadokya ve Uludağ’a yapıldı.', 'Nevşehir'],
  turizm_deniz: ['Turizm', 'Mavi bayraklı plaj sayısı bu yıl da arttı', 'Yeni plajlar haziranda açılacak.', 'Muğla'],
  turizm_ucus: ['Turizm', 'Yeni yılda iki kente doğrudan uçuş başlıyor', 'Seferler haftada üç gün yapılacak.', 'Antalya'],
  din: ['Din', 'Regaip Kandili bu gece idrak edilecek', 'Camilerde özel program düzenlenecek.', null],
  ...(Object.fromEntries(Object.entries(KONU_ORNEK).map(([id, o]) => [id, o.haber])) as Record<keyof typeof KONU_ORNEK, [string, string, string, string | null]>),
  etkinlik: ['Etkinlik', 'Kitap fuarı 20 Aralık’ta kapılarını açıyor', 'Fuarda 300 yayınevi yer alacak.', 'Bursa'],
}
/** Kategori Kartı örnekleri: her görünüm kendi konusundan bir haberle (aksi hâlde hepsi aynı tasarıma düşer) */
const KART_ORNEK: Partial<Record<string, CategoryDesignId>> = { sondakika: 'son_dakika', hava: 'meteoroloji' }
const ANMA: [string, string, string, string | null] = ['Gündem', 'Usta edebiyatçı düzenlenen törenle anıldı', 'Törene ailesi ve okurları katıldı.', null]
const BASE = { headline: 'Sağanak yağış caddeleri göle çevirdi', summary: 'Şehir merkezinde su baskınları yaşandı, ekipler bölgede çalışıyor.', category: 'Gündem', place: 'Gaziantep' as string | null, captions: "Gaziantep'te bu sabah başlayan yağmur şehir merkezinde su baskınlarına neden oldu. Ekipler bölgede çalışıyor. Sürücülerin dikkatli olması istendi." }
/** Yeni montaj şablonlarının örnek bilgileri (kişi ve kurum uydurmadır). */
const EK: Record<string, { s?: object; extras?: object; at?: number; kisi?: boolean; ornek?: CategoryDesignId }> = {
  montaj_cizgili: { s: { headline: 'Sağanak yağış şehir merkezinde hayatı durdurdu' }, at: 4 },
  montaj_konusan: { s: { headline: 'Yağış ne zaman duracak? İşte son tahmin' }, extras: { person: { name: 'Elif Kara', title: 'NaHaber Sunucusu' } }, at: 5, kisi: true },
  montaj_halka: { s: { headline: 'Su seviyesi araçların kapısına kadar yükseldi' }, extras: { ring: { x: 0.3, y: 0.52, r: 0.2 } }, at: 4 },
  montaj_gonderi: { s: { headline: 'Belediyeden sürücülere yağış uyarısı' }, extras: { post: { author: 'Örnek Belediyesi', handle: '@ornekbelediye', text: 'Merkezde su tahliyesi sürüyor. Zorunlu olmadıkça trafiğe çıkmayınız.', date: '17 Aralık 2026 · 14.20' } }, at: 4 },
  montaj_bolunmus: { s: { headline: 'Kent sular altında, kriz merkezi devrede' }, at: 3 },
  sosyal_haber: { at: 2.5 },
  // ses seçenekleri: görünüm haberin kategorisinden gelir; örnekler ayırt edilsin diye farklı kategoriden
  standart: { ornek: 'gundem' },
  altyazili: { ornek: 'turizm' },
  altyazili_orijinal: { ornek: 'yerel' },
}
const ff = (a: string[]) => execFileSync(FF, ['-v', 'error', '-y', ...a])
/** ücretsiz yerel ses: yalnız altyazı hızı gerçek olsun diye; önizleme sessizdir */
async function wav(id: string, text: string) {
  const f = path.join(D, 'wav', id + '.wav')
  if (!existsSync(f)) execFileSync('say', ['-v', 'Yelda', '-o', f, '--file-format=WAVE', '--data-format=LEI16@24000', text], { timeout: 30_000 }) // macOS `say` arada asılı kalabiliyor
  return fs.readFile(f)
}
const IMG = ['haber1', 'haber3'] as const
async function cut(id: string, mp4: string, seconds: number, dir: 'out' | 'kart', at?: number) {
  const len = Math.min(6, seconds)
  const peak = at ?? Math.min(Math.max(3.2, seconds * 0.45), Math.max(0.5, seconds - 2.5))
  ff(['-i', mp4, '-t', len.toFixed(2), '-an', '-vf', 'fps=24,scale=288:512:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT[dir], id + '.mp4')])
  ff(['-ss', peak.toFixed(2), '-i', mp4, '-frames:v', '1', '-vf', 'scale=360:640:flags=lanczos', '-q:v', '5', path.join(OUT[dir], id + '.jpg')])
}
it('gerçek önizlemeler', async () => {
  for (const x of ['wav', 'full']) await fs.mkdir(path.join(D, x), { recursive: true })
  const [n, of] = (process.env.SHARD ?? '0/1').split('/').map(Number) as [number, number]
  const only = process.env.ONLY?.split(',')
  const img = Object.fromEntries(await Promise.all(['haber1', 'haber3', 'sokak', 'sokak2'].map(async (x) => [x, await fs.readFile(path.join(ORNEK, x + '.jpg'))]))) as Record<string, Buffer>
  const looks = new Map<CategoryLookId, { categoryId: string; name: string; breaking?: boolean; grave?: boolean }>()
  looks.set('sondakika', { categoryId: 'gundem', name: 'Gündem', breaking: true })
  looks.set('anma', { categoryId: 'gundem', name: 'Gündem', grave: true })
  for (const c of [...DEFAULT_CATEGORIES.filter((x) => categoryLook({ categoryId: x.id }).id === x.id), ...DEFAULT_CATEGORIES.filter((x) => !x.parentId), ...DEFAULT_CATEGORIES]) {
    const lk = categoryLook({ categoryId: c.id, breaking: false })
    if (!looks.has(lk.id)) looks.set(lk.id, { categoryId: c.id, name: c.name })
  }
  const jobs: Array<{ id: string; dir: 'out' | 'kart'; run: () => Promise<void> }> = []
  for (const t of REEL_TEMPLATES) jobs.push({ id: t.id, dir: 'out', run: async () => {
    const ek = EK[t.id]
    const ornekId = t.design ?? ek?.ornek
    const ornek = ornekId ? ORNEK_HABER[ornekId] : null
    const s = { ...BASE, ...ek?.s, ...(ornek ? { category: ornek[0], headline: ornek[1], summary: ornek[2], place: ornek[3], captions: `${ornek[1]}. ${ornek[2]}` } : {}) }
    const [p, q] = IMG
    const konu = isTopicId(ornekId) ? KONU_ORNEK[ornekId] : null
    const konuFoto = konu ? await fs.readFile(path.join(ORNEK, 'konu', konu.foto + '.jpg')) : null
    const video = path.join(ORNEK, 'sel.mp4')
    if ((t.id as string) === 'orijinal_video') return cut(t.id, video, 14, 'out', 3)
    if ((t.id as string) === 'orijinal_filigran') { const o = await renderOriginalOverlay({ input: video, text: s.headline }); await cut(t.id, o.path, o.seconds, 'out', 2.5); return }
    const vid = t.needsVideoAudio || /^video(_|5|10)/.test(t.audioMode)
    const input = {
      headline: s.headline, summary: s.summary, category: s.category, breaking: ornekId === 'son_dakika' /* şablonun kendi kartı «Son Dakika» */, place: s.place ?? null, dateLabel: '18 Aralık 2026',
      voiceWav: templateHasVoice(t) ? await wav(t.id, s.captions) : null, style: 'haber', intro: 'none', outro: 'mini', music: t.music,
      captions: s.captions, layout: 'dinamik', accent: '#e31b23', audioMode: t.audioMode, textStyle: t.textStyle, design: ornekId ?? designFor({ categoryId: s.category.toLocaleLowerCase('tr'), headline: s.headline, summary: s.summary }), effect: null /* yayında şablon efekti kendiliğinden uygulanmaz */,
      media: vid ? { kind: 'video', path: video } : konuFoto ? { kind: 'image', data: konuFoto } : { kind: 'image', data: img[p], more: [img[q]] }, sourceText: konu?.metin ?? null,
    }
    let sceneMedia: object[] = [{ kind: 'video', path: video, duration: 14, hasAudio: true, width: 720, height: 1280 }, { kind: 'image', data: img.haber1 }, { kind: 'image', data: img.sokak }]
    // fotoğrafla başlar: yağmur haberindeki hafif yağmur efekti önizlemede görünsün
    if (t.id === 'montaj_cizgili') sceneMedia = sceneMedia.slice(1)
    if (t.id === 'montaj_bolunmus') sceneMedia.splice(1, 2, { kind: 'image', data: await fs.readFile(path.resolve('public/ai-studio/sunucu-1.jpg')) })
    if (ek?.kisi) {
      const k = path.join(D, 'kisi.mp4')
      if (!existsSync(k)) ff(['-loop', '1', '-i', path.resolve('public/ai-studio/sunucu-1.jpg'), '-f', 'lavfi', '-i', 'anullsrc=r=44100', '-t', '20', '-vf', 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280', '-r', '25', '-pix_fmt', 'yuv420p', k])
      sceneMedia = [{ kind: 'video', path: k, duration: 20, hasAudio: true, width: 720, height: 1280 }]
    }
    const r = t.textStyle === 'scenes'
      ? await renderScenes({ ...input, sceneMedia, extras: ek?.extras ?? null, sceneLook: t.sceneLook, montaj: t.montaj } as never)
      : await renderReel(input as never)
    const f = path.join(D, 'full', t.id + '.mp4')
    await fs.writeFile(f, r.mp4)
    await cut(t.id, f, r.seconds, 'out', ek?.at)
  } })
  for (const [id, k] of looks) jobs.push({ id, dir: 'kart', run: async () => {
    const look = categoryLook({ categoryId: k.categoryId, breaking: !!k.breaking, grave: !!k.grave, place: 'Gaziantep' })
    const [, headline, summary, place] = id === 'anma' ? ANMA : ORNEK_HABER[(KART_ORNEK[id] ?? id) as CategoryDesignId]
    const captions = `${headline}. ${summary}`
    const r = await renderReel({ ...BASE, headline, summary, place, captions, sensitive: !!k.grave, category: k.name, dateLabel: '17 Aralık 2026', voiceWav: await wav('kart-' + id, captions), style: 'haber', intro: 'none', outro: 'mini', music: 'none', layout: 'kategori', accent: look.accent, look, breaking: !!k.breaking, media: { kind: 'image', data: img.haber1, more: [img.haber3] } } as never)
    const f = path.join(D, 'full', 'kart-' + id + '.mp4')
    await fs.writeFile(f, r.mp4)
    await cut(id, f, r.seconds, 'kart')
  } })
  console.log('toplam', jobs.length, 'kart', looks.size)
  for (const [i, j] of jobs.entries()) {
    if (only ? !only.includes(j.id) : i % of !== n) continue
    const t0 = Date.now()
    try { await j.run(); console.log('OK', j.dir, j.id, ((Date.now() - t0) / 1000).toFixed(0)) } catch (e) { console.log('HATA', j.dir, j.id, String(e).slice(0, 300)) }
  }
}, 14_400_000)
