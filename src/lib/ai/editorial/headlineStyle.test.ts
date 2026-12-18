import { describe, expect, it } from 'vitest'
import { NAHABER_HEADLINE_STYLE, NAHABER_SOCIAL_SHARE_STYLE } from './headlineStyle'

describe('NAHABER_HEADLINE_STYLE', () => {
  it('asks for curiosity without cheap shock clickbait', () => {
    expect(NAHABER_HEADLINE_STYLE).toMatch(/çarpıcı/)
    expect(NAHABER_HEADLINE_STYLE).toMatch(/ŞOK/)
    expect(NAHABER_HEADLINE_STYLE).toMatch(/5 kişi hayatını kaybetti/)
    expect(NAHABER_HEADLINE_STYLE).toMatch(/Büyük kaza/)
    expect(NAHABER_HEADLINE_STYLE).toMatch(/haberi saklamaz/)
  })

  it('separates social headline from share summary', () => {
    expect(NAHABER_SOCIAL_SHARE_STYLE).toMatch(/socialHeadline/)
    expect(NAHABER_SOCIAL_SHARE_STYLE).toMatch(/PAYLAŞIM ÖZETİ/)
    expect(NAHABER_SOCIAL_SHARE_STYLE).toMatch(/socialCaption/)
  })
})

describe('ölüm dili (Karaman örneği)', () => {
  it('başlık ve spotta «öldü» → «hayatını kaybetti»; talimat yeni dili öğretir', async () => {
    const { neutralNewsLine, NAHABER_HEADLINE_STYLE } = await import('./headlineStyle')
    expect(neutralNewsLine("Karaman'da İl Özel İdaresi tırıyla çarpışan motokurye Şahin Yaşar öldü")).toBe("Karaman'da İl Özel İdaresi tırıyla çarpışan motokurye Şahin Yaşar hayatını kaybetti")
    expect(neutralNewsLine('Zincirleme kaza: 5 ölü')).toBe('Zincirleme kaza: 5 kişi hayatını kaybetti')
    expect(NAHABER_HEADLINE_STYLE).toContain('ÖLÜM DİLİ')
    expect(NAHABER_HEADLINE_STYLE).not.toContain('"5 ölü" yaz')
  })
})

describe('fixIdentityHeadline (kimlik manşeti)', () => {
  it('«X\'in kimliği belirlendi» → «kişinin X olduğu belirlendi»', async () => {
    const { fixIdentityHeadline, neutralNewsLine } = await import('./headlineStyle')
    expect(fixIdentityHeadline("Yatağan'da evinde hayatını kaybeden Adnan Demir'in kimliği belirlendi")).toBe(
      "Yatağan'da evinde hayatını kaybeden kişinin Adnan Demir olduğu belirlendi",
    )
    expect(neutralNewsLine("Evinde hareketsiz bulunan 32 yaşındaki Ali Veli Kaya'nın kimliği belli oldu")).toBe(
      'Evinde hareketsiz bulunan 32 yaşındaki kişinin Ali Veli Kaya olduğu belli oldu',
    )
  })
  it('isimsiz ya da doğru kurulmuş manşete dokunmaz', async () => {
    const { fixIdentityHeadline } = await import('./headlineStyle')
    for (const t of [
      "Yatağan'da evinde ölü bulunan kişinin kimliği belirlendi",
      "Yatağan'da evinde ölü bulunan kişinin Adnan Demir olduğu belirlendi",
      "Ankara'da kazada ölen sürücünün kimliği belli oldu",
    ]) expect(fixIdentityHeadline(t)).toBe(t)
  })
  it('manşet sözleşmesinde kimlik ve olay karıştırma kuralı var', () => {
    expect(NAHABER_HEADLINE_STYLE).toMatch(/KİMLİK HABERİ/)
    expect(NAHABER_HEADLINE_STYLE).toMatch(/ikinci vaka/)
  })
})

describe('yarım manşet (18 Ara 2026, Efeler)', () => {
  it('yüklemsiz isim öbeği yarım sayılır, tam manşetler sayılmaz', async () => {
    const { isVerblessHeadline } = await import('./headlineStyle')
    expect(isVerblessHeadline("Efeler'de evinde hayatını kaybetmiş halde bulunan 60 yaşındaki Bilal Karabudak")).toBe(true)
    expect(isVerblessHeadline('Kazada yaralanan 3 çocuğun annesi')).toBe(true)
    for (const ok of [
      'Yakınları Haber Alamayınca Ortaya Çıktı: Evinde Hayatını Kaybetmiş Halde Bulundu',
      "Efeler'de 60 yaşındaki Bilal Karabudak evinde hayatını kaybetmiş halde bulundu",
      "Yatağan'da evinde ölü bulunan kişinin Adnan Demir olduğu belirlendi",
      "Küçükçekmece'deki kazada otomobil sürücüsü tutuklandı",
      'TCMB faizi yüzde 50\'de sabit bıraktı',
      "Galatasaray'dan 3-1'lik galibiyet",
      "Fenerbahçe'yi yenen Trabzonspor zirvede",
      'Ankara\'da zincirleme kaza: 5 kişi hayatını kaybetti',
      'Sınavı kazanan öğrenciler yarın okula başlıyor',
      'Depremde yıkılan okul yeniden yapılacak',
    ]) expect(isVerblessHeadline(ok), ok).toBe(false)
  })
  it('yarım AI manşeti yerine kaynak manşet; kaynak da yarımsa AI manşeti kalır', async () => {
    const { completeHeadlineOr } = await import('./headlineStyle')
    const ai = "Efeler'de evinde hayatını kaybetmiş halde bulunan 60 yaşındaki Bilal Karabudak"
    const src = 'Yakınları Haber Alamayınca Ortaya Çıktı: Evinde Hayatını Kaybetmiş Halde Bulundu'
    expect(completeHeadlineOr(ai, src)).toBe(src)
    expect(completeHeadlineOr("Efeler'de 60 yaşındaki Bilal Karabudak evinde hayatını kaybetmiş halde bulundu", src)).toContain('Karabudak')
    expect(completeHeadlineOr(ai, 'Evinde ölü bulunan 60 yaşındaki adam')).toBe(ai)
    expect(completeHeadlineOr(ai, '')).toBe(ai)
  })
})
