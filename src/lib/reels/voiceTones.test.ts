import { describe, expect, it } from 'vitest'
import { classifySensitivity } from '@/lib/social/sensitiveNews'
import { VOICE_TONES, parseVoiceToneOverrides, resolveVoiceTone, toneForNews } from './voiceTones'

const t = (categoryId: string, title: string, breaking = false) => toneForNews({ categoryId, title, breaking, sensitivity: classifySensitivity({ title }) })

describe('seslendirme tarzı seçimi', () => {
  it('hassas haberler kategoriden önce gelir', () => {
    expect(t('yerel-asayis', 'Kazada 2 kişi hayatını kaybetti')).toBe('vefat')
    expect(t('gundem', 'Usta sanatçı Hikmet Çetin için cenaze töreni: hayatını kaybetti')).toBe('vefat')
    expect(t('gundem', 'Malatya’da 4,8 büyüklüğünde deprem')).toBe('afet')
    expect(t('yerel-asayis', 'Sahte pasaport soruşturmasında 11 şüpheli gözaltında')).toBe('asayis')
    expect(t('gundem', 'Merkez Bankası faiz kararını açıkladı', true)).toBe('sondakika')
  })
  it('kategoriye göre', () => {
    expect(t('futbol', 'Trabzonspor Göztepe’yi 1-0 yendi')).toBe('spor')
    expect(t('yerel-tarim', 'Fındık hasadı başladı')).toBe('tarim')
    expect(t('yerel-meteoroloji', 'Afyonkarahisar’da kar başladı')).toBe('hava')
    expect(t('siyaset', 'Meclis yeni haftaya başlıyor')).toBe('siyaset')
    expect(t('yerel-haber', 'Bünyan’da cam teraslara isim verildi')).toBe('yerel')
    expect(t('dunya', 'Trump: Türkiye’ye F-35’leri vereceğiz')).toBe('dunya') // 14 Ara 2026: dünya haberi kendi anlatımını alır
  })
  it('«oldu» fiili vefat sayılmaz', () => {
    expect(t('gundem', 'Galatasaray lider oldu')).toBe('genel')
  })
  it('vefat ve afet müziksiz; düzenlemeler sınırlarda', () => {
    expect(resolveVoiceTone('vefat').music).toBe('none')
    const o = parseVoiceToneOverrides({ spor: { rateFactor: 3, music: 'xx', prompt: '  Daha coşkulu  ' }, bilinmeyen: { prompt: 'x' } })
    expect(o).toEqual({ spor: { rateFactor: 1.15, prompt: 'Daha coşkulu' } })
    expect(resolveVoiceTone('spor', o).prompt).toBe('Daha coşkulu')
    expect(parseVoiceToneOverrides({ vefat: { rateFactor: 0.88 } }).vefat?.rateFactor).toBe(0.95)
  })
  it('depodan seçilen müzik saklanır; bozuk kimlik atılır', () => {
    const id = 'mu0123456789abcdef'
    expect(parseVoiceToneOverrides({ vefat: { musicTrackId: id }, spor: { musicTrackId: 'http://x' } })).toEqual({ vefat: { musicTrackId: id } })
    expect(resolveVoiceTone('vefat', { vefat: { musicTrackId: id } })).toMatchObject({ music: 'none', musicTrackId: id })
  })
  it('her kartın ayrı sesi, yazım talimatı var; ses Standard/WaveNet fiyatında', () => {
    const ids = Object.keys(VOICE_TONES) as Array<keyof typeof VOICE_TONES>
    for (const id of ids) {
      expect(VOICE_TONES[id].voice).toMatch(/^tr-TR-(Standard|Wavenet)-[A-E]$/)
      expect(VOICE_TONES[id].script.length).toBeGreaterThan(30)
      expect(VOICE_TONES[id].rateFactor).toBeGreaterThanOrEqual(0.95)
    }
    expect(new Set(ids.map((id) => VOICE_TONES[id].voice)).size).toBeGreaterThanOrEqual(5)
  })
})
