import { describe, expect, it } from 'vitest'
import { newsProsodySsml, supportsSsmlProsody } from './newsProsody'

describe('haber spikeri tonlaması', () => {
  const text = 'Batman’da yeni köprü açıldı. Köprü iki mahalleyi birleştiriyor. Açılışa vali katıldı.'
  it('canlı: perde oynatılmaz, girişten sonra kısa nefes, telaffuz korunur', () => {
    const s = newsProsodySsml(text.replace('’', "'"), 'lively')!
    expect(s).not.toContain('pitch=')
    expect(s).toContain('<break time="250ms"/>')
    expect(s).toContain('<phoneme alphabet="ipa"')
    expect(s).toContain('Açılışa vali katıldı.</speak>')
  })
  it('sakin: yükselme yok, uzun nefes', () => {
    const s = newsProsodySsml('Kazada iki kişi hayatını kaybetti. Cenazeler yarın kaldırılacak.', 'calm')!
    expect(s).not.toContain('+1.5st')
    expect(s).toContain('<break time="350ms"/>')
  })
  it('tek cümle ve telaffuz yoksa düz metin; Chirp SSML almaz; karakter kaçışı', () => {
    expect(newsProsodySsml('Tek cümle.', 'lively')).toBeNull()
    expect(supportsSsmlProsody('tr-TR-Wavenet-A')).toBe(true)
    expect(supportsSsmlProsody('tr-TR-Chirp3-HD-Kore')).toBe(false)
    expect(newsProsodySsml('A & B anlaştı. Fiyat 1.200 lira oldu.', 'lively')).toContain('A &amp; B')
    expect(newsProsodySsml('A & B anlaştı. Fiyat 1.200 lira oldu.', 'lively')).toContain('1.200 lira')
  })
})
