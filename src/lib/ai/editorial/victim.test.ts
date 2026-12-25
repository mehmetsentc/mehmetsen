import { describe, expect, it } from 'vitest'
import { blamesVictim, deadNames, rightVictim } from './victim'

const SRC = "Mahkeme, motosiklet kazasında ölen gencin davasında sanığa 2 yıl 6 ay hapis verdi\nAntalya'da motosikletiyle kamyonete çarpan 22 yaşındaki Sabri Sezan'ın ölümüne ilişkin açılan davada mahkeme, tutuksuz sanığı 2 yıl 6 ay hapisle cezalandırdı. Duruşmaya tutuksuz sanık Orhan A. katılmadı; maktul Sezan'ın babası müşteki Yusuf Sezan ile taraf avukatları hazır bulundu. Baba Sezan, acılarının dinmediğini söyledi. Sezan, cezanın yeterli olmadığını belirtti."

describe('ölen kişiye ceza ve söz yüklenmez', () => {
  it('canlıdaki metin düzelir', () => {
    expect(rightVictim("Kazada hayatını kaybeden gence 2 yıl 6 ay hapis kararı çıktı. Hakim, cezada indirim uygulamadı. Sezan, verilen cezanın kendileri için yeterli olmadığını söyledi.", SRC))
      .toBe("Kazada hayatını kaybeden gencin davasında sanığa 2 yıl 6 ay hapis kararı çıktı. Hakim, cezada indirim uygulamadı. Baba Yusuf Sezan, verilen cezanın kendileri için yeterli olmadığını söyledi.")
    expect(deadNames(SRC)).toContain('Sabri Sezan')
  })
  it.each([
    'Kazada ölen Sabri Sezan\'a 2 yıl 6 ay hapis cezası verildi.',
    'Kavgada öldürülen kişiye müebbet hapis cezası verildi.',
    'Kazada hayatını kaybeden sürücü tutuklandı.',
  ])('yanlış: %s', (s) => expect(blamesVictim(s)).toBe(true))
  it.each([
    'Kazada ölen gencin davasında sanığa 2 yıl 6 ay hapis cezası verildi.',
    'Kazada hayatını kaybeden gencin arkadaşı tutuklandı.',
    'Hayatını kaybeden Ali Kaya\'nın davasında 2 yıl 6 ay hapis kararı çıktı.',
    'Mahkeme, öldürülen kadının eski eşine ağırlaştırılmış müebbet hapis cezası verdi.',
    'Kazada 2 kişi hayatını kaybetti, sürücüye 5 yıl hapis cezası verildi.',
    'Kazada hayatını kaybeden 3 kişi toprağa verildi.',
  ])('doğru, dokunulmaz: %s', (s) => {
    expect(blamesVictim(s)).toBe(false)
    expect(rightVictim(s, SRC)).toBe(s)
  })
  it('düzeltilemeyen giriş yerine başlık gelir, ara cümle çıkar', () => {
    const src = 'Kazada hayatını kaybeden Ali Kaya toprağa verildi.'
    expect(rightVictim('Kazada hayatını kaybeden sürücü tutuklandı. Tören düzenlendi.', src, 'Ali Kaya toprağa verildi')).toBe('Ali Kaya toprağa verildi. Tören düzenlendi.')
    expect(rightVictim('Tören düzenlendi. Kazada hayatını kaybeden sürücü tutuklandı.', src)).toBe('Tören düzenlendi.')
  })
  it('yakını kaynakta yoksa ya da konuşan başkasıysa ad değişmez', () => {
    expect(rightVictim('Kaya, davayı izleyeceğini söyledi.', SRC)).toBe('Kaya, davayı izleyeceğini söyledi.')
    expect(rightVictim("Sezan, hastanede hayatını kaybetti.", SRC)).toBe("Sezan, hastanede hayatını kaybetti.")
  })
})
