import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { commaSplice, directorPrompt, directReel, placeHeavyLead, frontLoaded, headlineVerbStem, leadProblem, scriptFlaws } from './director'

const TITLE = "30 ay hapis cezasıyla aranan rapçi Ati242 Antalya Havalimanı'nda tutuklandı"
const BAD =
  "Hakkında kesinleşmiş 30 ay hapis cezası bulunan rapçi Ati242, Antalya Havalimanı'nda gözaltına alındı. " +
  "Sahne adıyla tanınan 29 yaşındaki Atilla Serin, 14 Aralık'ta Almanya'nın Frankfurt kentinden Antalya'ya gelmişti. " +
  'Serin, basit yaralama suçundan iki ayrı dosyadan toplam 30 ay hapis cezasıyla aranıyordu. ' +
  'Polis ekipleri onu gözaltına aldı, adliyeye sevk edilen rapçi nöbetçi hakimlik tarafından tutuklandı. Rapçi cezaevine gönderildi.'
const GOOD =
  "Rapçi Ati242 Antalya'da tutuklandı. Sanatçının asıl adı Atilla Serin. 29 yaşındaki Serin, 14 Aralık'ta Frankfurt'tan Antalya'ya geldi. " +
  "Polis onu havalimanında gözaltına aldı. Serin'in basit yaralama suçundan kesinleşmiş 30 ay hapis cezası vardı. " +
  'Adliyeye götürülen sanatçı, hakimlik kararıyla cezaevine gönderildi.'

describe('kulak denetimi (18 Ara 2026, Ati242 videosu)', () => {
  it('videodaki metnin bütün sorunlarını bulur', () => {
    const f = scriptFlaws(BAD).map((x) => x.split(':')[0])
    expect(f).toEqual(expect.arrayContaining(['front', 'splice', 'alias', 'event', 'role']))
    expect(leadProblem(BAD, TITLE)).toBe('lead_not_latest:tutuklan')
  })
  it('kulak için yazılmış metinde sorun bulmaz', () => {
    expect(scriptFlaws(GOOD)).toEqual([])
    expect(leadProblem(GOOD, TITLE)).toBeNull()
  })
  it('başlığın yüklem kökü', () => {
    expect(headlineVerbStem(TITLE)).toBe('tutuklan')
    expect(headlineVerbStem('Fenerbahçe derbiyi kazandı')).toBe('kazan')
    expect(headlineVerbStem('Kazada yaralanan sürücü hayatını kaybetti')).toBe('kaybet')
    expect(headlineVerbStem("Galatasaray'dan 3-1'lik galibiyet")).toBeNull()
    expect(headlineVerbStem('TCMB faizi sabit bıraktı')).toBe('bırak')
  })
  it('olağan cümlelerde yanlış alarm yok', () => {
    for (const s of [
      "Bursa'nın İnegöl ilçesinde, sabah saatlerinde, ekipler adrese ulaştı.",
      'Sınavı kazanan öğrenciler yarın okula başlıyor.',
      'Galatasaray, Fenerbahçe derbisini 3-1 kazandı.',
      "Kazada yaralanan 3 kişi, Yatağan Devlet Hastanesi'ne kaldırıldı.",
      'Vali, yağış nedeniyle okulların yarın tatil olduğunu açıkladı.',
      "185 milletvekili karşı oy kullandı, 20'si çekimser kaldı.",
      'S.T. tutuklandı, E.C. adli kontrol şartıyla serbest bırakıldı.',
    ]) {
      expect(frontLoaded(s), s).toBe(false)
      expect(commaSplice(s), s).toBe(false)
    }
  })
  it('talimat temel kuralları ve olgu-önce biçimini taşır', () => {
    const p = directorPrompt({ title: TITLE, summary: '', categoryId: 'gundem', categoryLabel: 'Gündem', body: 'x' }, { name: 'Ece', title: 'Sunucu', writingStyle: 'sade' } as never, false)
    expect(p.system).toContain('TEMEL KURALLAR')
    expect(p.system).toContain('"facts"')
    expect(p.system.indexOf('TEMEL KURALLAR')).toBeLessThan(p.system.indexOf('SESLENDİRME YAZIMI'))
    const one = directorPrompt({ title: TITLE, summary: '', categoryId: 'gundem', categoryLabel: 'Gündem' }, { name: 'Ece', title: 'Sunucu', writingStyle: 'sade' } as never, true)
    expect(one.system).not.toContain('"facts"')
  })
  it('AI\'a neyin yanlış olduğu söylenir; düzeltilmiş metin kullanılır', async () => {
    const asks: string[] = []
    const llm = async (_s: string, u: string) => (asks.push(u), JSON.stringify({ style: 'haber', facts: {}, script: asks.length === 1 ? BAD : GOOD }))
    const body = BAD
    const d = await directReel({ title: TITLE, summary: '', body, categoryId: 'sanatci-haberleri', categoryLabel: 'Sanatçı Haberleri' }, { name: 'Ece', title: 'Sunucu', writingStyle: 'sade' } as never, llm)
    expect(asks).toHaveLength(2)
    expect(asks[1]).toContain('başlık "tutuklan…" diyor')
    expect(asks[1]).toContain('özne çok geç geliyor')
    expect(d).toMatchObject({ source: 'ai', voiceText: GOOD })
  })
  it('yer öbeğiyle uzayan giriş (18 Ara canlı deneme)', () => {
    const lead = "İzmir'in Karşıyaka ilçesinde iklimlendirmeli kenevir serasına ilişkin soruşturmada 32 yaşındaki şüpheli tutuklandı."
    expect(placeHeavyLead(lead)).toBe(true)
    expect(scriptFlaws(`${lead} Polis evde arama yaptı.`)[0]).toMatch(/^placelead:/)
    for (const s of [
      "İzmir'de 32 yaşındaki bir kişi kenevir serası nedeniyle tutuklandı.",
      "Eskişehir'in Tepebaşı ilçesindeki silahlı kavgayla bağlantılı iki kişi tutuklandı.",
      "Rapçi Ati242 Antalya'da tutuklandı.",
      "Polis, İzmir'in Karşıyaka ilçesinde bir evde iklimlendirmeli kenevir serası buldu ve iki kişiyi gözaltına aldı.",
    ]) expect(placeHeavyLead(s), s).toBe(false)
    // yalnız ilk cümle: sonraki cümlede yer öbeği serbest
    expect(scriptFlaws(`İzmir'de bir kişi tutuklandı. ${lead}`).some((f) => f.startsWith('placelead:'))).toBe(false)
  })
})
