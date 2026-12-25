import { describe, expect, it } from 'vitest'
import { directReel, dropTwinOpening } from './director'
import { FINAL_READ_VOICE_SYSTEM } from '@/lib/ai/editorial/finalRead'
import { keepScope } from '@/lib/ai/editorial/scope'

const persona = { id: 'a', name: 'Ada', title: 'Sunucu', writingStyle: 'yalın' } as never
const pilot = "Bursa'da yaşayan 30 yaşındaki pilot Enis Arslanoğlu, 87 yaşındaki dedesi Şükrü Ar'ı cuma namazı için uçakla Konya'ya götürdü. Hayatında ilk kez küçük bir uçakla yolculuk yapan Şükrü Ar, heyecanını ve memnuniyetini dile getirdi. Hava koşullarının müsait olduğunu söyledi. Dönüş yolunda torunu, uçağın kumandalarını dedesine tanıttı."

describe('girişte kapsam daraltan sözcük düşmez', () => {
  it('ilk kez küçük bir uçakla ≠ ilk kez uçağa bindi', () => {
    expect(keepScope('87 yaşındaki dede, hayatında ilk kez uçağa bindi!', pilot)).toBe('87 yaşındaki dede, hayatında ilk kez küçük bir uçağa bindi!')
  })
  it('başka haberlerde de', () => {
    expect(keepScope('Türkiye ilk kez kupayı kazandı.', 'Türkiye, ilk kez 19 yaş altı kupayı kazandı.')).toBe('Türkiye ilk kez 19 yaş altı kupayı kazandı.')
    expect(keepScope('Kentin en büyük parkı açıldı.', 'Kentin en büyük kapalı parkı açıldı.')).toBe('Kentin en büyük kapalı parkı açıldı.')
  })
  it('doğru, kaynakta sınırsız da geçen ya da ilgisiz cümleye dokunmaz', () => {
    for (const [s, src] of [
      ['Dede ilk kez küçük bir uçağa bindi.', pilot],
      ['Dede ilk kez uçağa bindi.', `${pilot} Şükrü Ar ilk kez uçağa bindiğini anlattı.`],
      ['Torun, dedesini uçakla Konya’ya götürdü.', pilot],
      ['Dede ilk kez torunuyla yolculuk yaptı.', pilot],
      ['Takım ilk kez finale çıktı.', 'Takım ilk kez, rakibini yenerek finale çıktı.'],
    ] as const) expect(keepScope(s, src)).toBe(s)
  })
})

const rest = ["Kahramanmaraş'taki Ayser Çalık Ortaokulu'nda 15 Nisan'da yaşanan silahlı saldırıda yaralanan 11 yaşındaki Almina, 3 Mayıs'ta hayatını kaybetmişti.", "Ağaoğlu, Sputnik Radyo'da gazeteci Güçlü Özgan'ın programına konuk oldu.", "Yargı sürecinden de kalıcı ve emsal bir karar beklediklerini vurguladı."].join(' ')
const broken = "Almina Ağaoğlu'nun annesi, kızının adının okula verilmesini ve şehitlik talep ediyor."
const whole = "Almina Ağaoğlu'nun annesi Gülden Ağaoğlu, kızının adının okula verilmesini ve çocuklarına şehitlik unvanı verilmesini istiyor."

describe('giriş aynı bilgiyi iki kez söylemez', () => {
  it('Almina: eksik giriş düşer, tam cümle kalır', () => {
    expect(dropTwinOpening(`${broken} ${whole} ${rest}`)).toBe(`${whole} ${rest}`)
  })
  it('ikinci cümle daha eksikse o düşer', () => {
    expect(dropTwinOpening(`${whole} ${broken} ${rest}`)).toBe(`${whole} ${rest}`)
  })
  it('kısa sözcükler farklı ek alsa da yineleme yakalanır (canlı deneme, 25 Ara)', () => {
    const a = "Almina Ağaoğlu'nun annesi, kızının adının okula verilmesini ve şehitlik unvanı verilmesini talep ediyor."
    expect(dropTwinOpening(`${a} Almina Ağaoğlu'nun annesi kızı için okul adı ve şehitlik istiyor. ${rest}`)).toBe(`${a} ${rest}`)
  })
  it('yeni bilgi veren ikinci cümle ve kanca kalır', () => {
    for (const t of [
      `Kiracıya yüzde 40 zam sınırı geliyor. Düzenleme, ocak ayında Meclis'e sunulacak ve yeni sözleşmeleri kapsayacak. ${rest}`,
      `Enkazın altından 112'yi kendisi aradı! Konya'da çöken apartmandan kurtulan Mehmet henüz 7 yaşında. ${rest}`,
      `Kaldırım yeniden çöktü! Kocaeli'nin Derince ilçesinde kaldırım 5 katlı binanın önünde çöktü. ${rest}`,
    ]) expect(dropTwinOpening(t)).toBe(t)
  })
  it('seslendirme yolunun sonunda ikisi de uygulanır', async () => {
    const script = `87 yaşındaki dede, hayatında ilk kez uçağa bindi! Bursa'da yaşayan pilot Enis Arslanoğlu, dedesini cuma namazı için Konya'ya götürdü. Şükrü Ar, heyecanını ve memnuniyetini anlattı. Dönüş yolunda torunu, uçağın kumandalarını dedesine tanıttı.`
    const r = await directReel({ title: 'Bursalı pilot 87 yaşındaki dedesini uçakla cuma namazına götürdü', summary: 'Bursa’da yaşayan pilot, dedesini uçakla Konya’ya götürdü.', body: pilot, categoryId: 'yasam', categoryLabel: 'Yaşam' }, persona, async (s) => (s === FINAL_READ_VOICE_SYSTEM ? '{"duzeltmeler":[],"gecmis":[]}' : JSON.stringify({ style: 'haber', script })), { finalRead: true })
    expect(r.source).toBe('ai')
    expect(r.voiceText).not.toMatch(/ilk kez uçağa/)
  })
})
