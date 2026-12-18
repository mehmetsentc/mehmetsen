import { describe, expect, it } from 'vitest'
import { ensureNewsLead, leadPresentsNews, placeNames, scriptFlaws } from './director'
import { VOICE_LEAD_IN_S } from './timeline'

// GİRİŞ SERT KURAL (18 Ara 2026, canlı Gazipaşa videosu): ilk cümle haberi sunar — nerede, kim, ne oldu
const g = {
  title: "Gazipaşa'da bıçaklanan Özge Çelik 37 darbe aldığını söyledi",
  summary: "Gazipaşa'da 21 Haziran'da bıçaklanan Özge Çelik, Alanya 2. Ağır Ceza Mahkemesi'ndeki duruşmada yaşadıklarını anlattı. Sanık O.K. suçlamaları reddetti, tutukluluk devam ediyor.",
  place: 'antalya',
}

describe('haber girişi', () => {
  it('yer adları: il ve başlıktaki ilçe; tarih yer sayılmaz', () => {
    expect(placeNames(g.place, g.title, g.summary)).toEqual(['antalya', 'gazipasa'])
  })
  it('yeri söylemeyen ilk cümleye özetin giriş cümlesi konur (sıra sayısında bölünmeden)', () => {
    const r = ensureNewsLead('Özge Çelik, sırtında ve kafasında toplam 37 bıçak darbesi olduğunu söyledi. Sanık O.K. suçlamaları reddetti.', g)
    expect(r.fixed).toBe(true)
    expect(r.script.startsWith("Gazipaşa'da 21 Haziran'da bıçaklanan Özge Çelik, Alanya 2. Ağır Ceza Mahkemesi'ndeki duruşmada yaşadıklarını anlattı. Özge Çelik, sırtında")).toBe(true)
  })
  it('girişi olan metne dokunulmaz', () => {
    const s = "Antalya'nın Gazipaşa ilçesinde bıçaklanan Özge Çelik duruşmada konuştu. Çelik 37 darbe aldığını söyledi."
    expect(ensureNewsLead(s, g)).toEqual({ script: s, fixed: false })
  })
  it('olayı bilinen sayan açılış («Yangın, …») girişle değişir; aynı bilgiyi yineleyen cümle çıkar', () => {
    const r = ensureNewsLead("Yangın, Fatih Mahallesi'ndeki otoparkta çıktı. Bir sitenin otoparkında çıkan yangında 20 araç kullanılamaz hale geldi. İtfaiye söndürdü.", {
      title: "Aksaray'da otopark yangını: 20 araç kullanılamaz hale geldi",
      summary: "Aksaray'ın Fatih Mahallesi'nde bir sitenin otoparkında çıkan yangında 20 araç kullanılamaz hale geldi.",
      place: 'Aksaray',
    })
    expect(r.script).toBe("Aksaray'ın Fatih Mahallesi'nde bir sitenin otoparkında çıkan yangında 20 araç kullanılamaz hale geldi. İtfaiye söndürdü.")
  })
  it('genel yer sözcüğü yer adı sayılmaz; önündeki özel ad sayılır', () => {
    expect(placeNames(null, "Rapçi Ati242 Antalya Havalimanı'nda tutuklandı")).toEqual(['antalya'])
  })
  it('slug il adı Türkçe harfli yazımı tanır', () => {
    expect(leadPresentsNews("Çanakkale'de bir kaza oldu.", placeNames('canakkale'))).toBe(true)
  })
  it('yazara düzeltme olarak da söylenir', () => {
    expect(scriptFlaws('Özge Çelik 37 darbe aldığını söyledi. Sanık reddetti.', placeNames(g.place, g.title))).toContain('noplace:Özge Çelik 37 darbe aldığını söyledi.')
  })
  it('spiker videonun ilk anında konuşmaz: başlık ve müzikle açılış', () => {
    expect(VOICE_LEAD_IN_S).toBeGreaterThanOrEqual(1.2)
  })
})
