import { describe, expect, it } from 'vitest'
import { directReel, directorPrompt, type DirectorInput } from './director'
import { developmentOf, opensWithOldEvent } from '@/lib/ai/editorial/development'
import { headlineAnswer, headlineFocusProblem } from '@/lib/ai/editorial/headlineFocus'
import { voiceQuality } from './voiceEditor/quality'
import { dropLoadedWords, halfVerdict } from '@/lib/ai/editorial/verdict'
import { DEFAULT_PERSONAS } from './personas'

const persona = DEFAULT_PERSONAS[0]!
// Kullanıcının ekranı (24 Ara 2026): olay aylar önce, haber bugünkü mütalaa
const sourceTitle = 'Zihinsel engelli işçiyi vince asan 3 sanığın davasında mütalaa açıklandı'
const sourceBody = `Kentte iş makinesi parçaları üretimi yapılan atölyede çalışan yüzde 61 zihinsel engelli Hamza S., iş arkadaşları tarafından ayağından vince asılarak cep telefonuyla kayda alındı. Soruşturma kapsamında tutuklanan Kemal B., Mehmet Ali Ş. ve Niyazi A. hakkında 24'er yıla kadar hapis cezası istemiyle dava açıldı. Sanıklar, 18 Nisan'da görülen ilk duruşmada adli kontrol şartıyla tahliye edildi. Ankara 87'nci Asliye Ceza Mahkemesi'nde bugün devam edilen duruşmaya tutuksuz 3 sanık katıldı. Esas hakkındaki mütalaasını açıklayan Cumhuriyet savcısı, sanıkların Hamza S.'yi ayağından vince astıklarını belirtti. Savcı, 3 sanığın eziyet suçundan ayrı ayrı beraatini istedi. Savcı, sanıkların kişiyi hürriyetinden yoksun kılma suçundan 4 yıldan 14 yıla kadar hapisle cezalandırılmalarını istedi. Mahkeme, savunma için süre vererek duruşmayı erteledi.`
const news: DirectorInput = {
  title: 'Zihinsel engelli işçiyi vince asan 3 sanık için mütalaa açıklandı', sourceTitle, sourceBody,
  summary: "Ankara'da iş makinesi parçaları üretilen atölyede çalışan zihinsel engelli Hamza S., iş arkadaşları tarafından vince asılarak kayda alındı. Üç sanık hakkındaki dava görüşüldü.",
  body: sourceBody, categoryId: 'asayis', categoryLabel: 'Asayiş', place: 'Ankara',
}
const live = "Zihinsel engelli işçi vince asılarak kaydedildi! Ankara'da iş makinesi parçaları üretilen bir atölyede çalışan yüzde 61 zihinsel engelli Hamza, iş arkadaşları tarafından ayağından vince asıldı. Soruşturma kapsamında tutuklanan Kemal, Mehmet Ali ve Niyazi hakkında dava açıldı. Sanıklar 18 Nisan'da adli kontrol şartıyla tahliye edilmişti. Cumhuriyet savcısı, Ankara 87. Asliye Ceza Mahkemesi'nde bugün devam eden duruşmada mütalaasını açıkladı. Savcı, üç sanığın kişiyi hürriyetinden yoksun kılma suçundan 4 yıldan 14 yıla kadar hapis cezasıyla cezalandırılmasını istedi. Mahkeme, taraf avukatlarına savunma için süre vererek duruşmayı erteledi."

describe('eski olay yeni olmuş gibi verilmez', () => {
  it('odak eski olay değil, gelişmeyi söyleyen cümledir', () => {
    expect(headlineAnswer(sourceTitle, sourceBody).sentence).toContain('mütalaasını açıklayan')
    const { user } = directorPrompt(news, persona, false)
    expect(user).toContain('BU BİR GELİŞME HABERİDİR. YENİ OLAN: savcının mütalaası')
    expect(user).toContain('beraatini istedi')
  })
  it('ekrandaki metin kusurlu sayılır ve yazara nedeni söylenir', async () => {
    const asked: string[] = []
    const good = `Zihinsel engelli işçiyi vince asan üç sanık için savcı mütalaasını açıkladı. ${live.split('! ')[1]}`
    const r = await directReel(news, persona, async (_s, u) => { asked.push(u); return JSON.stringify({ style: 'haber', script: asked.length === 1 ? live : good }) })
    expect(asked[1]).toContain('eski olayı bugün olmuş gibi')
    expect(r.voiceText.startsWith('Zihinsel engelli işçiyi vince asan üç sanık için savcı')).toBe(true)
  })
  it('yapay zekâ düzeltemezse giriş başlıktaki gelişmeyle kurulur', async () => {
    for (const x of [news, { ...news, sourceTitle: null, sourceBody: null }]) {
      const r = await directReel(x, persona, async () => JSON.stringify({ style: 'haber', script: live }))
      expect(r.source).toBe('ai')
      expect(r.voiceText.startsWith('Zihinsel engelli işçiyi vince asan 3 sanık için mütalaa açıklandı.')).toBe(true)
      expect(r.voiceText).not.toContain('asılarak kaydedildi!')
    }
  })
  it('kalite denetimi uyarır', () => {
    const check = (t: string) => voiceQuality(t, { limit: 860, source: { title: news.title, summary: news.summary, body: sourceBody, place: 'Ankara' } }).find((c) => c.id === 'giris')!
    expect(check(live).note).toContain('önceki olayı')
    expect(check(live.replace('Zihinsel engelli işçi vince asılarak kaydedildi!', "Ankara'da işçiyi vince asan üç sanık için savcı hapis istedi!")).note).not.toContain('önceki olayı')
  })
  it('haber başlığı da ölçülür', () => {
    expect(headlineFocusProblem({ title: 'Zihinsel engelli işçi atölyede vince asıldı', sourceTitle, sourceBody, developing: false })).not.toBeNull()
    expect(headlineFocusProblem({ title: news.title, sourceTitle, sourceBody, developing: false })).toBeNull()
  })
  it('beraat tek suç içinse giriş yalnız «beraat» demez (canlı, 5480fa1)', async () => {
    const bad = `Savcı, işçiyi vince asan üç sanığın beraatini istedi. ${live.split('! ')[1]}`
    expect(halfVerdict(bad.split('. ')[0]!, sourceBody)).toBe(true)
    expect(halfVerdict('Savcı, üç sanığın eziyet suçundan beraatini istedi.', sourceBody)).toBe(false)
    expect(halfVerdict('Savcı üç sanığın beraatini istedi.', 'Savcı, üç sanığın beraatini istedi. Mahkeme duruşmayı erteledi.')).toBe(false)
    const r = await directReel(news, persona, async () => JSON.stringify({ style: 'haber', script: bad }))
    expect(r.voiceText.startsWith('Zihinsel engelli işçiyi vince asan 3 sanık için mütalaa açıklandı.')).toBe(true)
    expect(r.voiceText).not.toContain('üç sanığın beraatini istedi')
    expect(headlineFocusProblem({ title: 'Savcı işçiyi vince asan 3 sanığın beraatini istedi', sourceTitle, sourceBody, developing: false })).toContain('beraat')
  })
  it('kaynakta olmayan yargı sıfatı düşer', () => {
    expect(dropLoadedWords('Vince asılan işçi için savcıdan çelişkili mütalaa! Dava sürüyor.', sourceBody)).toBe('Vince asılan işçi için savcıdan mütalaa! Dava sürüyor.')
    expect(dropLoadedWords('Skandal karar çıktı. yeni dava yok.', sourceBody)).toBe('Karar çıktı. yeni dava yok.')
    expect(dropLoadedWords('Tartışmalı pozisyon izlendi.', 'Hakem tartışmalı pozisyonu izledi.')).toBe('Tartışmalı pozisyon izlendi.')
    expect(dropLoadedWords('İfadeler çelişkili bulundu.', sourceBody)).toBe('İfadeler çelişkili bulundu.')
  })
  it('gelişme manşetleri tanınır, sıradan manşetlere karışmaz', () => {
    const id = (t: string) => developmentOf(t)?.id ?? null
    expect(id("Sabri'nin öldüğü kazada sürücüye 2 yıl 6 ay hapis")).toBe('karar')
    expect(id('Gülhan Taş cinayetinde karar çıktı!')).toBe('karar')
    expect(id('2 işçinin öldüğü maden göçüğü davasında karar: Yeni bilirkişi raporu hazırlanacak')).toBe('rapor')
    expect(id('Kazada ölen iki kardeş toprağa verildi')).toBe('cenaze')
    for (const t of ['Merkez Bankası faiz kararını açıkladı', 'Kararlı duruş', '12 yıl hapis cezası bulunan firari yakalandı', 'Otel inşaatında iskele çöktü: 2 işçi hayatını kaybetti']) expect(id(t)).toBeNull()
  })
  it('«-mıştı» diye geçmişi anlatan kancadan sonra gelişme gelebilir', () => {
    expect(opensWithOldEvent(['İşçiyi ayağından vince asmışlardı!', 'Savcı üç sanık için hapis istedi.'], sourceTitle, sourceBody)).toBe(false)
    expect(opensWithOldEvent(['İşçi vince asıldı!', 'Savcı üç sanık için hapis istedi.'], sourceTitle, sourceBody)).toBe(true)
  })
})
