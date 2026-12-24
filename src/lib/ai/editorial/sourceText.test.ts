import { describe, expect, it } from 'vitest'
import { chooseSourceText, previousTextBlock } from './sourceText'

const rawTitle = `Muşspor galibiyetinin ardından "G.Saray'da günün en büyük kaybedini" diyerek açıkladı`
const rawBody = `Galatasaray, Muşspor'u 7-0 yendi. ${'Yazarlar maçı değerlendirdi. '.repeat(20)}Günün en büyük kaybedeni bence Deniz Gül'dü.`
const form = "Muşspor galibiyetinin ardından Galatasaray turladı\n\nGalatasaray, Muşspor'u 7-0 yenerek son 16 turuna yükseldi. Galibiyetin ardından yazarlar maçı değerlendirdi."

describe('Düzenle: haber kaynağın özgün metninden yazılır (24 Ara 2026)', () => {
  it('kaynak metni esas, bizim önceki haberimiz ek olur', () => {
    const c = chooseSourceText({ rawTitle, rawBody, formText: form })!
    expect(c.text.startsWith(rawTitle)).toBe(true)
    expect(c.text).toContain("Deniz Gül'dü")
    expect(c.previous).toBe(form)
    expect(previousTextBlock(c.previous)).toContain('BELİRLEMEZ')
  })
  it('formda zaten kaynak metni varsa ikinci kez gönderilmez', () => {
    const c = chooseSourceText({ rawTitle, rawBody, formText: `${rawTitle}\n\n${rawBody}` })!
    expect(c.previous).toBe('')
    expect(previousTextBlock('')).toBe('')
  })
  it('kaynak yok, kırpık ya da haber baştan değişmişse form kullanılır', () => {
    expect(chooseSourceText({ rawTitle, rawBody: '', formText: form })).toBeNull()
    expect(chooseSourceText({ rawTitle, rawBody: 'Galatasaray kazandı.', formText: form })).toBeNull()
    expect(chooseSourceText({ rawTitle, rawBody, formText: "İzmir'de belediye yeni otobüs seferlerini duyurdu. Hatlar pazartesi başlıyor." })).toBeNull()
  })
})
