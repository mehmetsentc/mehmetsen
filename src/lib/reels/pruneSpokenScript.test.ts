import { describe, expect, it } from 'vitest'
import { pruneSpokenScript } from './spokenScriptRules'

describe('pruneSpokenScript', () => {
  it('baş harfli kişi rolüyle anılır', () => {
    expect(pruneSpokenScript('Baş harfleri M.E.K. olan sürücünün kullandığı araç devrildi.')).toBe('Sürücünün kullandığı araç devrildi.')
    expect(pruneSpokenScript('Kazada baş harfleri A.T. olan sürücü yaralandı.')).toBe('Kazada sürücü yaralandı.')
    expect(pruneSpokenScript('Araçta sıkışan sürücü M.E.K. kurtarıldı.')).toBe('Araçta sıkışan sürücü kurtarıldı.')
    expect(pruneSpokenScript('Ekipler sürücü M.E.K. Araçtan çıkarıldı.')).toBe('Ekipler sürücü. Araçtan çıkarıldı.')
    expect(pruneSpokenScript('M.E.K. isimli sürücü yaralandı.')).toBe('sürücü yaralandı.')
  })
  it('soyadı baş harfli ad yalnız adla okunur', () => {
    expect(pruneSpokenScript('Polis, Seyithan Ç. gözaltına aldı.')).toBe('Polis, Seyithan gözaltına aldı.')
    expect(pruneSpokenScript('Şüpheli Seyithan Ç., kaçmaya çalıştı.')).toBe('Şüpheli Seyithan, kaçmaya çalıştı.')
  })
  it('kurum kısaltması ve sıra sayısı bozulmaz', () => {
    const t = 'AFAD ekipleri 281. Cadde üzerinde çalıştı. CHP açıklama yaptı.'
    expect(pruneSpokenScript(t)).toBe(t)
  })
  it('bilgi yok cümlesinden yalnız ilki kalır', () => {
    const t = 'Sürücü kurtarıldı. Sürücünün sağlık durumuna ilişkin resmi bir açıklama henüz yapılmadı. Kazanın nedeni de şu ana kadar belirlenemedi.'
    expect(pruneSpokenScript(t)).toBe('Sürücü kurtarıldı. Sürücünün sağlık durumuna ilişkin resmi bir açıklama henüz yapılmadı.')
  })
})
