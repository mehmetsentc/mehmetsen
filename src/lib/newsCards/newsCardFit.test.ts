import { describe, expect, it } from 'vitest'
import { NEWS_CARD_TEMPLATES, suggestCardTemplate, type NewsCardTemplate } from './newsCardModel'
import { cardTemplateFit, isSeriousForCards, safeCardTemplate, type CardFitInput } from './newsCardFit'

const news = (title: string, extra: Partial<CardFitInput> = {}): CardFitInput => ({ title, summary: '', body: '', categoryId: 'gundem', categoryLabel: 'Gündem', ...extra })
const open = (n: CardFitInput) => NEWS_CARD_TEMPLATES.filter((t) => cardTemplateFit(t, n).ok)
const reason = (t: NewsCardTemplate, n: CardFitInput) => {
  const f = cardTemplateFit(t, n)
  return f.ok ? null : f.reason
}

describe('newsCardFit: şablon ↔ haber uyumu (P0)', () => {
  it('Manşet kartı her haberde açıktır (güvenli varsayılan)', () => {
    for (const n of [news('Belediye meclisi toplandı'), news('Kazada 3 kişi hayatını kaybetti', { sensitivityLevel: 2 }), news('Çocuk istismarı davasında karar', { sensitivityLevel: 3 })]) {
      expect(cardTemplateFit('manset', n)).toEqual({ ok: true })
    }
  })

  it('ölümlü kaza: yalnız Manşet ve Vefat açık; bilgi / liste / skor şablonları açık nedenle kapalı', () => {
    const n = news('Otoyolda zincirleme kaza: 3 kişi hayatını kaybetti', { sensitivityLevel: 2, categoryId: 'saglik', categoryLabel: 'Sağlık' })
    expect(open(n)).toEqual(['vefat', 'manset'])
    expect(reason('saglik-seti', n)).toMatch(/Hassas haber/)
    expect(reason('dogru-yanlis', n)).toMatch(/Manşet kartını seçin/)
    expect(reason('rakam', n)).toMatch(/Hassas haber/)
  })

  it('sınıflayıcı 1 dese de (hafif yaralanmalı kaza, yangın, deprem) kart katmanı hassas sayar', () => {
    for (const t of ['Trafik kazasında 2 kişi yaralandı', 'Fabrikada yangın çıktı', 'Malatya’da 4,8 büyüklüğünde deprem', 'Sel suları mahalleyi bastı: selde araçlar sürüklendi', 'Okul önünde bıçakla saldırı']) {
      const n = news(t, { sensitivityLevel: 1 })
      expect(isSeriousForCards(n), t).toBe(true)
      expect(open(n), t).toEqual(['manset'])
    }
  })

  it('benzer yazılan zararsız sözcükler hassas saymaz', () => {
    for (const t of ['Şirket rekor kazanç açıkladı', 'Başkandan esnafa selam', 'Kazan dairesi yenilendi', 'Seçim sonuçları açıklandı', 'Ekim ayı enflasyonu açıklandı']) {
      expect(isSeriousForCards(news(t)), t).toBe(false)
    }
  })

  it('Vefat / anma kartı yalnız vefat bilgisi olan haberde açılır', () => {
    expect(reason('vefat', news('Belediye yeni otobüs hattını açtı'))).toMatch(/vefat ya da anma bilgisi yok/)
    expect(cardTemplateFit('vefat', news('Usta sanatçı son yolculuğuna uğurlandı'))).toEqual({ ok: true })
    expect(cardTemplateFit('vefat', news('Emekli öğretmen hayatını kaybetti', { sensitivityLevel: 2 }))).toEqual({ ok: true })
  })

  it('konuya özel şablonlar ilgisiz haberde kapalıdır, kendi konusunda açıktır', () => {
    const plain = news('Belediye meclisi bütçeyi görüştü')
    expect(reason('skor', plain)).toMatch(/Spor ya da maç haberi değil/)
    expect(reason('hava', plain)).toMatch(/Hava durumu haberi değil/)
    expect(reason('tarim-takvimi', plain)).toMatch(/Tarım haberi değil/)
    expect(reason('saglik-seti', plain)).toMatch(/Sağlık konulu haber değil/)
    expect(open(plain)).toEqual(['dogru-yanlis', 'mevsim-liste', 'rakam', 'manset'])
    expect(cardTemplateFit('skor', news('Derbide gol yağmuru', { categoryId: 'spor', categoryLabel: 'Spor' }))).toEqual({ ok: true })
    expect(cardTemplateFit('skor', news('Hafta sonu karşılaşması', { body: 'Karşılaşma Fenerbahçe 2-1 Galatasaray skoruyla bitti.' })).ok).toBe(true)
    expect(cardTemplateFit('hava', news('Meteoroloji’den sağanak uyarısı'))).toEqual({ ok: true })
    expect(cardTemplateFit('tarim-takvimi', news('Çiftçiler hasat için gün sayıyor'))).toEqual({ ok: true })
    expect(cardTemplateFit('saglik-seti', news('Uzmanlardan kış önerileri', { categoryId: 'saglik', categoryLabel: 'Sağlık' }))).toEqual({ ok: true })
  })

  it('her kapalı şablonun editöre gösterilecek nedeni vardır', () => {
    for (const n of [news('Kazada 2 kişi yaralandı'), news('Meclis toplandı')]) {
      for (const t of NEWS_CARD_TEMPLATES) {
        const f = cardTemplateFit(t, n)
        if (!f.ok) expect(f.reason.length).toBeGreaterThan(20)
      }
    }
  })

  it('önerilen şablon her zaman uygundur; değilse Manşet’e düşer', () => {
    const samples: CardFitInput[] = [
      news('Uzman uyardı: kazada yaralananlara ilk müdahale', { categoryId: 'saglik', categoryLabel: 'Sağlık' }),
      news('Ekonomi verileri açıklandı: depremde zarar 3 milyar lira', { categoryId: 'ekonomi', categoryLabel: 'Ekonomi', body: 'Zarar 3 milyar lira. Etkilenen 12 bin kişi. Hasarlı bina 450.' }),
      news('Tarım işçilerini taşıyan araç kaza yaptı: 5 yaralı', { categoryId: 'tarim', categoryLabel: 'Tarım' }),
      news('Belediye meclisi toplandı'),
    ]
    for (const n of samples) {
      const t = safeCardTemplate(suggestCardTemplate({ ...n, sensitive: (n.sensitivityLevel ?? 0) >= 2 }), n)
      expect(cardTemplateFit(t, n).ok, n.title).toBe(true)
    }
    expect(safeCardTemplate('saglik-seti', samples[0]!)).toBe('manset')
    expect(safeCardTemplate('tarim-takvimi', samples[2]!)).toBe('manset')
  })
})
