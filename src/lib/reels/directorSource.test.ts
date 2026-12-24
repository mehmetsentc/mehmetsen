import { describe, expect, it } from 'vitest'
import { directReel, directorPrompt, storyToFront, type DirectorInput } from './director'
import { attributeOpinion, openingMissesStory, storyExcerpt } from '@/lib/ai/editorial/headlineFocus'
import { DEFAULT_PERSONAS } from './personas'

const persona = DEFAULT_PERSONAS[0]!
// Canlı deneme (24 Ara 2026, 943ee23): seslendirme kayıtlı eski haberden yazılıyor, arka planla açılıyordu
const karatay: DirectorInput = {
  title: "Karatay'da çöken apartmanda 3 kişi hayatını kaybetti, 6 kişi kurtarıldı",
  sourceTitle: "Enkazdaki çocuğun kahramanlığı ortaya çıktı | Konya'daki apartmandan çarpıcı detaylar: Kurtulan vatandaş konuştu",
  summary: "Karatay'daki Talha Sitesi'nin çökmesinin ardından enkazdan 6 kişi sağ çıkarıldı. Enkazda kalan 7 yaşındaki çocuk 112'yi arayarak ihbarda bulundu.",
  body: "Konya'nın Karatay ilçesindeki Talha Sitesi'nde pazartesi günü saat 23.30 sıralarında kısmi çökme yaşandı. AFAD, UMKE, 112 Acil Sağlık ekipleri bölgeye sevk edildi. Enkazda 836 personel çalıştı. Ekipler ilk anda 6 kişiyi sağ kurtardı. Serpil Şener hayatını kaybetti. Enkaz altındayken cep telefonuyla 112 Acil Çağrı Merkezi'ni arayan 7 yaşındaki Mehmet Nur sağ kurtarıldı.",
  categoryId: 'gundem', categoryLabel: 'Gündem', place: 'Konya',
}
const live = "Çöken apartmanın enkazından 6 kişi sağ çıkarıldı. Konya'nın Karatay ilçesinde Talha Sitesi, pazartesi gecesi saat 23.30 sıralarında kısmen çöktü. AFAD, UMKE ve itfaiye ekipleri bölgeye sevk edildi. Ekipler, 836 personelle enkazda arama kurtarma çalışması yürüttü. 7 yaşındaki çocuk Mehmet Nur, enkaz altında elindeki cep telefonuyla 112'yi aradı. Serpil Şener hayatını kaybetti. Konya'da yıkım çalışmaları başladı."
const gsTitle = `Muşspor galibiyetinin ardından "G.Saray'da günün en büyük kaybedini" diyerek açıkladı`
const gsSource = `${gsTitle}\n\nGalatasaray, Muşspor'u 7-0 yendi. Sarı-kırmızılı ekip son 16 turuna yükseldi.\n\nLevent Tüzemen: Sane'ye dikkat\nSane iyi oynadı. Berat Luş iki gol attı.\n\nSerkan Korkmaz: Luş ve Muş\nGalatasaray ligin ikinci yarısına hazırlanıyor. Bitshiabu çok umut vermedi. Günün en büyük kaybedeni bence Deniz Gül'dü. Zayıf bir rakip karşısında daha dominant olmalıydı.`
const gs: DirectorInput = {
  title: "Muşspor galibiyetinin ardından Galatasaray turladı", sourceTitle: gsTitle, sourceBody: gsSource,
  summary: "Galatasaray, Muşspor'u 7-0 yenerek son 16 turuna yükseldi.",
  body: "Galatasaray, Muşspor'u 7-0 mağlup etti. Berat Luş iki gol attı. Levent Tüzemen, Sane'yi övdü. Serkan Korkmaz ise Deniz Gül'ün daha etkili olması gerektiğini yazdı.",
  categoryId: 'spor', categoryLabel: 'Spor',
}

describe('seslendirme asıl haberle açılır', () => {
  it('tek ortak sözcük («enkaz») yetmez', () => {
    const b = `${karatay.summary}\n${karatay.body}`
    expect(openingMissesStory('Çöken apartmanın enkazından 6 kişi sağ çıkarıldı.', karatay.sourceTitle, b)).toBe(true)
    expect(openingMissesStory("Enkaz altındaki 7 yaşındaki çocuk 112'yi aradı!", karatay.sourceTitle, b)).toBe(false)
    expect(openingMissesStory('Herhangi bir giriş.', null, b)).toBe(false)
  })
  it('yapay zekâ düzeltemezse çocuğun cümlesi öne alınır, sözcük değişmez', async () => {
    const r = await directReel(karatay, persona, async () => JSON.stringify({ style: 'haber', script: live }))
    expect(r.source).toBe('ai')
    expect(r.voiceText.startsWith('7 yaşındaki çocuk Mehmet Nur')).toBe(true)
    expect(r.voiceText).toContain('6 kişi sağ çıkarıldı')
  })
  it('kanca başta kalır, asıl haber hemen arkasından gelir', () => {
    const s = "Galatasaray'ın büyük galibiyetinin bir de kaybedeni var! Galatasaray, Muşspor'u 7-0 mağlup etti. Berat Luş iki gol attı. Serkan Korkmaz ise Deniz Gül'ün daha etkili olması gerektiğini yazdı."
    expect(storyToFront(s, gsTitle, gsSource)).toMatch(/^Galatasaray'ın büyük galibiyetinin bir de kaybedeni var! Serkan Korkmaz Deniz Gül'ün/)
  })
  it('yazarın «bence»si sunucunun görüşü gibi okunmaz (canlı, 6779e9b)', async () => {
    const script = "Günün en büyük kaybedeni bence Deniz Gül'dü. Galatasaray, Ziraat Türkiye Kupası'nda Muşspor'u 7-0 mağlup etti. Levent Tüzemen, Sane'yi övdü."
    const r = await directReel(gs, persona, async () => JSON.stringify({ style: 'spor', script }))
    expect(r.voiceText.startsWith("Serkan Korkmaz'a göre günün en büyük kaybedeni Deniz Gül'dü.")).toBe(true)
    // Sahibi bilinmiyorsa cümle çıkar; tırnaklı söz ve sıradan metin aynen kalır
    expect(attributeOpinion(script, null)).not.toContain('kaybedeni')
    for (const t of ['Korkmaz, "Kaybeden bence Deniz Gül" dedi.', 'Güvence bedeli arttı. Eğlence sürdü.']) expect(attributeOpinion(t, 'Serkan Korkmaz')).toBe(t)
    expect(attributeOpinion("Deniz Gül bence kötüydü.", 'Ali Kaya')).toBe("Ali Kaya'ya göre Deniz Gül kötüydü.")
  })
  it('golcünün gol sayısı kaynağın listesine göre düzelir', async () => {
    const list = "Karşılaşmada Berat Luş (2), Lesley Ugochukwu, Renato Nhaga (2), İlkay Gündoğan ve Ada Yüzgeç'in attığı gollerle rakibini 7-0 mağlup etti."
    const script = "Serkan Korkmaz'a göre günün en büyük kaybedeni Deniz Gül! Galatasaray, Ziraat Türkiye Kupası'nda Muşspor'u 7-0 mağlup etti. Lesley Ugochukwu ile Renato Nhaga'nın ikişer golü skoru büyüttü. Serkan Korkmaz, Deniz Gül'ün daha etkili olması gerektiğini yazdı."
    const r = await directReel({ ...gs, sourceBody: `${gsSource}\n${list}` }, persona, async () => JSON.stringify({ style: 'spor', script }))
    expect(r.voiceText).toContain("Lesley Ugochukwu'nun bir, Renato Nhaga'nın iki golü")
  })
  it('kaynağın yalnız ilgili bölümü ve sözün sahibi verilir', () => {
    const x = storyExcerpt(gsTitle, gsSource, gs.body!)
    expect(x).toMatch(/^Serkan Korkmaz yazdı:/)
    expect(x).toContain("Deniz Gül'dü")
    expect(x).not.toContain('Sane')
    // Ad bizim haberimizde yoksa kimseye mal edilmez
    expect(storyExcerpt(gsTitle, gsSource, 'Galatasaray kazandı.')).not.toContain('Korkmaz yazdı')
    const { user } = directorPrompt(gs, persona, false)
    expect(user).toContain('ODAĞIN KAYNAKTAKİ BÖLÜMÜ')
    expect(user).not.toContain('Sane iyi oynadı')
    expect(directorPrompt({ ...gs, sourceBody: null }, persona, false).user).not.toContain('KAYNAKTAKİ BÖLÜMÜ')
  })
})
