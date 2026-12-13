import { describe, expect, it } from 'vitest'
import { buildNewsScript, sentencesOf } from './director'

describe('YEDEK SESLENDİRME METNİ: aynı bilgi tekrar okunmaz (13 Ara 2026)', () => {
  it('Fenerbahçe örneği', () => {
    const s = buildNewsScript(
      "Fenerbahçe Kadıköy'de Trabzonspor'u 3-1 yendi, 9 maçlık seri bitti",
      "Fenerbahçe Kadıköy'de Trabzonspor'u 3-1 yendi. İlk yarı 1-1 biterken ikinci yarının ilk 5 dakikasında Vedat Muriç ve Mason Greenwood'un golleri geldi. Trabzonspor'un 9 maçlık galibiyet serisi bitti. Fenerbahçe puanını 27'ye çıkardı.",
      "Süper Lig'in 15. haftasında Kadıköy'de oynanan derbide Fenerbahçe, Trabzonspor'u 3-1 mağlup etti. Sarı-lacivertliler bu sonuçla rakibinin 9 maçlık galibiyet serisini sonlandırdı ve puanını 27'ye yükseltti. Trabzonspor 34 puanda kaldı, iki takım arasındaki fark 7'ye indi. Fenerbahçe önce geriye düştü, sonra penaltı kaçırdı.",
    )
    const ss = sentencesOf(s)
    expect(ss.filter((x) => /3-1/.test(x)).length).toBeLessThanOrEqual(2)
    expect(ss.some((x) => /^haftas/i.test(x))).toBe(false)
    expect(ss.filter((x) => /seri/.test(x))).toHaveLength(1)
    expect(s).toContain('34 puanda kaldı')
    expect(s).toContain('penaltı kaçırdı')
  })
  it('Serik örneği: olayın anlatımı bir kez', () => {
    const s = buildNewsScript(
      "Serik'te dereye düşen 2 kardeşi arama çalışması gece nedeniyle durdu",
      "Serik Tekke Mahallesi'nde 13 Aralık 2026 günü saat 14.00 sıralarında dereye düşen Murat Çakar (6) ile Berat Çakar (10) kardeşler için başlatılan arama çalışmasına havanın kararması nedeniyle ara verildi. Serik Kaymakamı Cemal Şahin, 70 personelle arama yapıldığını, su debisinin yüksek olduğunu söyledi.",
      "Serik ilçesi Tekke Mahallesi'nde 13 Aralık 2026 günü saat 14.00 sıralarında oyun oynayan Murat Çakar (6) ile Berat Çakar (10) kardeşler, yağış nedeniyle su seviyesi yükselen dereye düştü. Kardeşlerinin durumunu fark eden ağabeyleri babaları Sabri Çakar'a haber verdi. İhbarın ardından bölgeye AFAD, jandarma ve 112 Acil Sağlık ekipleri sevk edildi.",
    )
    expect(sentencesOf(s).filter((x) => /Tekke/.test(x))).toHaveLength(1)
    expect(s).toContain('AFAD')
  })
})
