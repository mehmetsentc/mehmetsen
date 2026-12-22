import { describe, expect, it } from 'vitest'
import { followUpMarkers, buildFollowUpContext } from './followUp'
import { headlineFocusProblem, numbersInSource, sourceTitleFits, HEADLINE_TOLL_REASON } from './headlineFocus'
import { HEADLINE_REPEAT_REASON } from './followUp'
import { NAHABER_HEADLINE_STYLE } from './headlineStyle'
import { gateKeep } from '@/services/newsroom/editors/stage4_gateKeeper'

const SRC = "Facia göz göre göre gelmiş! Konya'daki binayla ilgili skandal detay ortaya çıktı: Bu ilanla, bu fiyata daire satmaya çalışmışlar"
const BODY = "Konya'nın Karatay ilçesinde, gece saatlerinde 6 katlı apartman çökmüş ve arama kurtarma çalışmaları başlatılmıştı. Olayda 11 kişi sağ kurtarılırken 2 kişi yaşamını yitirdi. Çöken binayla ilgili çarpıcı bir ayrıntı ortaya çıktı. Dairelerden birinin ilan platformunda satışa çıkarıldığı belirlendi. 3+1 daire için 4 milyon 150 bin lira istendiği görüldü."
const BAD = "Karatay'da çöken 6 katlı binada 2 kişi hayatını kaybetti, 11 kişi kurtarıldı"
const GOOD = "Konya'da çöken binadaki daire 4 milyon 150 bin liraya satışa çıkarılmış"
const PREV = ["Karatay'da 6 katlı bina çöktü: 1 kişi hayatını kaybetti, 11 kişi kurtarıldı", 'Çöken binada 7 yaşındaki Mehmet Nur kurtarıldı']

describe('manşet odağı (Konya, 22 Ara 2026)', () => {
  it('yeni ayrıntı haberi gelişme sayılır', () => {
    expect(followUpMarkers(SRC, BODY)).toContain('olayın yeni ayrıntısı')
    expect(buildFollowUpContext({ now: 0, title: SRC, body: BODY, related: [] }).isFollowUp).toBe(true)
    expect(followUpMarkers('Yanan otelle ilgili dikkat çeken bir iddia gündeme geldi', '')).toContain('olayın yeni ayrıntısı')
  })
  it('olaya bağlı olmayan «çarpıcı gerçek» ve ilk haber gelişme sayılmaz', () => {
    expect(followUpMarkers('Kahve araştırmasında çarpıcı gerçek ortaya çıktı', 'Bilim insanları 10 bin kişiyi izledi.')).toEqual([])
    expect(followUpMarkers("Bursa'da bina çöktü", 'Binada 2 kişi yaralandı.')).toEqual([])
  })
  it('bilinen bilançoyu manşet yapan haber yakalanır, doğru manşet geçer', () => {
    const c = { sourceTitle: SRC, previousTitles: PREV, developing: true }
    expect(headlineFocusProblem({ ...c, title: BAD })).toBe(HEADLINE_TOLL_REASON)
    expect(headlineFocusProblem({ ...c, title: 'Çöken binada Mehmet Nur bulundu, aile bekliyor' })).toBe(HEADLINE_REPEAT_REASON)
    expect(headlineFocusProblem({ ...c, title: GOOD })).toBeNull()
  })
  it('ilk haberde ve sayı yeniyken can kaybı manşette kalır', () => {
    expect(headlineFocusProblem({ title: BAD, sourceTitle: "Konya'da korkunç olay! Görenler inanamadı", developing: false })).toBeNull()
    expect(headlineFocusProblem({ title: "Karatay'da çöken binada can kaybı 2'ye yükseldi", sourceTitle: "Konya'da çöken binada ölü sayısı 2'ye yükseldi", previousTitles: PREV, developing: true })).toBeNull()
    expect(headlineFocusProblem({ title: "Döşemealtı'ndaki kazada yaralanan sürücü hayatını kaybetti", sourceTitle: 'Kazada yaralanan sürücü kurtarılamadı, yaşamını yitirdi', developing: true })).toBeNull()
  })
  it('kaynakta olmayan sayı kabul edilmez; başka habere ait özgün manşet kullanılmaz', () => {
    expect(numbersInSource(GOOD, BODY)).toBe(true)
    expect(numbersInSource('Daire 5 milyon liraya satışa çıkarılmış', BODY)).toBe(false)
    expect(sourceTitleFits(SRC, BODY)).toBe(true)
    expect(sourceTitleFits(SRC, 'Beşiktaş deplasmanda Rizespor karşısında üç golle kazandı.')).toBe(false)
  })
  it('otomatik akışın kapısı da aynı manşeti geri çevirir', () => {
    const run = (title: string) => gateKeep({
      written: { aiWritten: true, title, spot: 'Spot cümlesi.', summary: 'Özet cümlesi.', content: `${BODY} `.repeat(6) } as never,
      factCheck: { score: 90, issues: [], flags: [], isBlocked: false } as never,
      category: { categoryId: 'gundem', confidence: 90, isBreaking: false } as never,
      sourceTitle: SRC, developing: true,
    })
    expect(run(BAD).reasons).toContain(HEADLINE_TOLL_REASON)
    expect(run(GOOD).reasons).not.toContain(HEADLINE_TOLL_REASON)
  })
  it('manşet sözleşmesi kaynağın manşetini yol gösterici sayar', () => {
    expect(NAHABER_HEADLINE_STYLE).toContain('KAYNAĞIN MANŞETİ YOL GÖSTERİR')
    expect(NAHABER_HEADLINE_STYLE).not.toContain('Varsa sayı şart.')
  })
})
