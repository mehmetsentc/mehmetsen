import { describe, expect, it } from 'vitest'
import { toSpokenTurkish } from './ttsNormalize'

const say = (s: string) => toSpokenTurkish(s).replace(/\s+/g, ' ').trim()

describe('SESLENDİRME: parti adı ve yaş (13 Ara 2026)', () => {
  it('açılım + parantezli kısaltma bir kez okunur', () => {
    expect(say('Cumhuriyet Halk Partisi (CHP) İstanbul Milletvekili konuştu.')).toBe('Cumhuriyet Halk Partisi İstanbul Milletvekili konuştu.')
    expect(say('Milliyetçi Hareket Partisi (MHP) Genel Başkanı açıklama yaptı.')).toBe('Milliyetçi Hareket Partisi Genel Başkanı açıklama yaptı.')
    expect(say('Ak Parti (AKP) Grup Başkanı konuştu.')).toBe('Ak Parti Grup Başkanı konuştu.')
    expect(say('Türkiye Büyük Millet Meclisi (TBMM) toplandı.')).toBe('Türkiye Büyük Millet Meclisi toplandı.')
  })
  it('açılımı geçen parti ikinci kez tam ada açılmaz, kısaltma iki kez söylenmez', () => {
    const t = say("Cumhuriyet Halk Partisi İstanbul Milletvekili Salıcı, CHP Genel Merkezi'nde konuşacak.")
    expect(t.match(/Cumhuriyet Halk Partisi/g)).toHaveLength(1)
    expect(say('CHP İstanbul Milletvekili açıklama yaptı.')).toBe('Cumhuriyet Halk Partisi İstanbul Milletvekili açıklama yaptı.')
  })
  it('ad + parantezli yaş → «10 yaşındaki Ad Soyad»', () => {
    expect(say('Murat Çakar (6) ile Berat Çakar (10) kardeşler dereye düştü.')).toBe('altı yaşındaki Murat Çakar ile on yaşındaki Berat Çakar kardeşler dereye düştü.')
    expect(say('Kazada Ahmet Yılmaz (45) yaralandı.')).toBe('Kazada kırk beş yaşındaki Ahmet Yılmaz yaralandı.')
  })
  it('baş harfli kişi harf harf değil yaşıyla söylenir', () => {
    expect(say('Kayıp çocuklar A.T. (10) ve B.Y. (5) için arama sürüyor.')).toBe('Kayıp çocuklar on yaşındaki çocuk ve beş yaşındaki çocuk için arama sürüyor.')
    expect(say('Şüpheli M.K. (34) tutuklandı.')).toBe('Şüpheli otuz dört yaşındaki kişi tutuklandı.')
  })
  it('tek kelimelik ad + sayı yaş sayılmaz', () => {
    expect(say('Fenerbahçe (3) maçı')).not.toContain('yaşındaki')
  })
})

describe('YABANCI AD KURALI Türkçe kelimeye dokunmaz', () => {
  it('şüpheli / şüphe', () => {
    expect(say('Şüpheli yakalandı, şüphe sürüyor.')).toBe('Şüpheli yakalandı, şüphe sürüyor.')
    expect(say('Phu Quoc adası')).not.toMatch(/Ph|Q/)
  })
})
