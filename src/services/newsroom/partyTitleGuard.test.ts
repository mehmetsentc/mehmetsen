import { describe, expect, it } from 'vitest'
import { guardPartyTitles, partyMentions } from './partyTitleGuard'

const SOURCE =
  "Özgür Özel yarın Diyarbakır'da! YENİ Parti Genel Başkanı Özgür Özel, Mardin'deki temaslarının ardından yarın Diyarbakır'a gelecek. " +
  "YENİ Parti Genel Başkanı Özgür Özel'in Mardin ve Diyarbakır'ı kapsayan program çerçevesinde kente gelecek. " +
  "Saat kaçta olacak? Mardin programının ardından Diyarbakır'a gelecek olan CHP Genel Başkanı Özgür Özel, partisinin il başkanlığında vatandaşlarla buluşacak."

describe('parti / unvan koruyucusu', () => {
  it('kaynaktaki kişileri partisiyle bulur', () => {
    const m = partyMentions(SOURCE)
    expect(m.map((x) => `${x.party.key}:${x.name}`)).toEqual(['YENI:Özgür Özel', 'YENI:Özgür Özel', 'CHP:Özgür Özel'])
  })
  it('AI metnindeki yanlış partiyi kaynağın gövdesindekiyle değiştirir, çelişkiyi bildirir', () => {
    const r = guardPartyTitles(SOURCE, {
      title: 'Özgür Özel Diyarbakır\'da saat 16.00\'da vatandaşlarla buluşacak',
      spot: 'CHP Genel Başkanı Özgür Özel, 15 Aralık Salı günü Diyarbakır\'da vatandaşlarla bir araya gelecek.',
      description: "Diyarbakır'da yarın Cumhuriyet Halk Partisi Genel Başkanı Özgür Özel ile buluşmak isteyen vatandaşlar il başkanlığına gelebilecek.",
    })
    expect(r.fields.spot).toBe("Yeni Parti Genel Başkanı Özgür Özel, 15 Aralık Salı günü Diyarbakır'da vatandaşlarla bir araya gelecek.")
    expect(r.fields.description).toContain('Yeni Parti Genel Başkanı Özgür Özel ile')
    expect(r.fields.title).toContain('Özgür Özel Diyarbakır')
    expect(r.changes).toHaveLength(2)
    expect(r.conflicts).toEqual([{ name: 'özgür özel', parties: ['YENI', 'CHP'] }])
  })
  it('doğru parti ve başka kişiler dokunulmaz', () => {
    const src = 'MHP Genel Başkanı Devlet Bahçeli açıklama yaptı. CHP Genel Başkanı Özgür Özel yanıt verdi.'
    const r = guardPartyTitles(src, {
      description: 'Milliyetçi Hareket Partisi Genel Başkanı Devlet Bahçeli konuştu. AK Parti Grup Başkanı Abdullah Güler de katıldı.',
    })
    expect(r.changes).toEqual([])
    expect(r.conflicts).toEqual([])
    expect(r.fields.description).toContain('Milliyetçi Hareket Partisi Genel Başkanı Devlet Bahçeli')
  })
})

describe('video metni', () => {
  it('seslendirmedeki açık parti adı da düzelir', () => {
    const r = guardPartyTitles('Yeni Parti Genel Başkanı Özgür Özel yarın Diyarbakır\'da.', {
      v: "Diyarbakır'da yarın saat 16'da vatandaşlar Cumhuriyet Halk Partisi Genel Başkanı Özgür Özel ile bir araya gelecek.",
    })
    expect(r.fields.v).toBe("Diyarbakır'da yarın saat 16'da vatandaşlar Yeni Parti Genel Başkanı Özgür Özel ile bir araya gelecek.")
  })
})
