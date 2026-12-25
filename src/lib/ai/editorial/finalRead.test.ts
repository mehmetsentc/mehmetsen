import { describe, expect, it, vi } from 'vitest'
import { applyFinalRead, finalRead, FINAL_READ_SYSTEM } from './finalRead'

const SRC = "Mahkeme, motosiklet kazasında ölen gencin davasında sanığa 2 yıl 6 ay hapis verdi. Antalya'da motosikletiyle kamyonete çarpan 22 yaşındaki Sabri Sezan'ın ölümüne ilişkin davada tutuksuz sanık Orhan A. cezalandırıldı. Baba Yusuf Sezan, cezanın yeterli olmadığını söyledi."
const fix = (yanlis: string, dogru: string, kanit = 'davasında sanığa 2 yıl 6 ay hapis verdi') => ({ yanlis, dogru, kanit })

describe('son okuma', () => {
  it('dayanağı kaynakta olan düzeltme her alanda uygulanır', async () => {
    const wrong = 'Hayatını kaybeden gence 2 yıl 6 ay hapis cezası verildi.'
    const right = 'Hayatını kaybeden gencin davasında sanığa 2 yıl 6 ay hapis cezası verildi.'
    const r = await finalRead({ title: 'Kaza davasında karar çıktı', spot: `${wrong} Baba tepkili.`, content: `Giriş.\n\n${wrong}` }, SRC, async () => ({ duzeltmeler: [fix(wrong, right)] }))
    expect(r.checked).toBe(true)
    expect(r.fields.spot).toBe(`${right} Baba tepkili.`)
    expect(r.fields.content).toBe(`Giriş.\n\n${right}`)
  })
  it.each([
    ['uydurma sayı', fix('Sanık ceza aldı bugün.', 'Sanık 9 yıl ceza aldı.')],
    ['uydurma ad', fix('Sanık ceza aldı bugün.', 'Sanık olan Kemal Yıldız ceza aldı.')],
    ['uydurma dayanak', fix('Sanık ceza aldı bugün.', 'Sanık beraat etti.', 'mahkeme bütün suçlardan beraat kararı açıkladı')],
    ['metinde olmayan cümle', fix('Böyle bir cümle yok burada.', 'Sanık ceza aldı.')],
  ])('%s uygulanmaz', (_, f) => {
    const t = { script: 'Dava sürüyor. Sanık ceza aldı bugün.' }
    expect(applyFinalRead(t, [f], SRC).fields).toEqual(t)
  })
  it('dayanaksız cümle çıkar; giriş, başlık ve köşe yazısı cümlesi silinmez', () => {
    const add = 'Bölgede sık sık kaza oluyor.'
    const body = 'Mahkeme sanığa 2 yıl 6 ay hapis verdi. Karar Antalya 34. Asliye Ceza Mahkemesinde açıklandı ve baba karara tepki gösterdi.'
    expect(applyFinalRead({ content: `${body} ${add}` }, [fix(add, '', '')], SRC).fields.content).toBe(body)
    expect(applyFinalRead({ content: `${add} ${body}` }, [fix(add, '', '')], SRC).applied).toEqual([])
    expect(applyFinalRead({ content: `${body} ${add}` }, [fix(add, '', '')], SRC, { opinion: true }).applied).toEqual([])
    expect(applyFinalRead({ content: `${body} ${add}` }, [fix(add, '', '')], SRC, { minWords: 22 }).applied).toEqual([])
  })
  it('çağrı düşerse ya da kaynak yoksa metin aynen kalır', async () => {
    const t = { script: 'Metin.' }
    expect(await finalRead(t, SRC, async () => { throw new Error('x') })).toEqual({ fields: t, applied: [], checked: false })
    const ask = vi.fn()
    expect((await finalRead(t, 'kısa', ask)).checked).toBe(false)
    expect(ask).not.toHaveBeenCalled()
  })
  it('talimat bilinen bütün hata türlerini sayar', () => {
    for (const k of ['KİM KİME', 'SÖZÜN SAHİBİ', 'KİŞİNİN ROLÜ', 'ZAMAN', 'KESİNLİK', 'KAYNAKTA OLMAYAN']) expect(FINAL_READ_SYSTEM).toContain(k)
  })
})
