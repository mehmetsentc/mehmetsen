import { describe, expect, it, vi } from 'vitest'
import { directorPrompt, directReel, scriptTarget, type DirectorInput } from '../director'
import { DEFAULT_PERSONAS } from '../personas'
import { articleSentences, mergeSiblings, sameEvent } from '@/lib/news/sameEvent'
import { newsDepth } from './newsDepth'
import { parseVoiceOptions } from './options'
import { voiceQuality } from './quality'

// Canlı haberler (25 Ara 2026); kişi adları değiştirildi
const kayseri = { title: 'Şehir Hastanesi acilinde tek birimin çalışması yoğunluğa yol açtı', summary: 'Yetkililerden konuyla ilgili çözüm bekleniyor.', body: 'Kayseri Şehir Hastanesi acilinde tek birimin çalışması nedeniyle yoğunluk yaşandığı vatandaşlar tarafından dile getirildi. Yetkililerden konuyla ilgili çözüm bekleniyor.' }
const mardin = {
  title: 'Sürücü, aracıyla çarptığı iki kadından birini bıçakladı',
  summary: "Artuklu ilçesinin Yalım Mahallesi'nde aracıyla iki kadına çarptığı iddia edilen sürücü, araçtan inerek kadınlardan birine bıçakla saldırdı. Ağır yaralanan kadın hayatını kaybetti, diğer kadın yaralandı.",
  body: "Mardin'in Artuklu ilçesinin Yalım Mahallesi'nde meydana gelen olayda, iddiaya göre bir sürücü aracıyla iki kadına çarptı. Ardından araçtan inen sürücü, kadınlardan birine bıçakla saldırdı. Çevredekilerin ihbarı üzerine bölgeye sağlık, itfaiye ve polis ekipleri sevk edildi.",
}
const other = "Olay, öğleden sonra Artuklu ilçesi Yalım Mahallesi’ndeki Çınar Park Sitesi önünde meydana geldi. Kimliği belirlenemeyen kişi, hafif ticari aracıyla yolda yürüyen 2 kardeşe çarptı. Araçtan inen şüpheli, kadınlardan Elif Yılmaz’ı (25) bıçaklayıp yaya olarak kaçtı. KADINLARDAN BİRİ HAYATINI KAYBETTİ İhbar üzerine bölgeye sağlık ve polis ekipleri sevk edildi. Yaralı Seda A. (19) ambulansla Mardin Eğitim ve Araştırma Hastanesi'ne kaldırıldı."
const unrelated = "Artuklu ilçesinde nefes borusuna ekmek kaçan öğrenci, öğretmeninin yaptığı Heimlich manevrasıyla kurtarıldı. Öğrenci Can Demir'in sağlık durumunun iyi olduğu öğrenildi."
const input = (n: typeof mardin, facts?: string): DirectorInput => ({ ...n, categoryId: 'yerel-asayis', categoryLabel: 'Yerel Asayiş', place: 'Mardin', facts })

describe('haber bilgi puanı', () => {
  it('iki cümlelik haber düşük puan alır ve eksikleri söyler', () => {
    const d = newsDepth(kayseri)
    expect(d.level).toBe('dusuk')
    expect(d.score).toBeLessThan(30)
    expect(d.missing).toEqual(expect.arrayContaining(['olaydaki kişiler (ad, yaş)', 'sayılar']))
  })
  it('editör bilgi ekledikçe puan yükselir; aynı cümleyi yinelemek yükseltmez', () => {
    const base = newsDepth(kayseri).score
    expect(newsDepth({ ...kayseri, notes: kayseri.body }).score).toBe(base)
    expect(newsDepth({ ...kayseri, notes: "Hasta yakını Ali Kaya, dün akşam saat 21.00'de acilde 3 saat beklediğini söyledi. Hastane yönetimi, ikinci birimin tadilat nedeniyle kapalı olduğunu açıkladı ve 5 gün içinde açılacağını duyurdu." }).score).toBeGreaterThan(base + 30)
  })
  it('dolu haber iyi puan alır', () => {
    expect(newsDepth({ ...mardin, facts: `${other} Şüpheli V.Ö., polis ekiplerinin takibiyle Mardin Havalimanı'nda yakalandı. Genç kadının iki çocuk annesi olduğu, eşiyle yaşadığı sorunlar nedeniyle ailesinin yanına taşındığı öğrenildi. Valilik, soruşturmanın çok yönlü sürdüğünü açıkladı.` }).level).toBe('iyi')
  })
})

describe('aynı olayın diğer kaynakları', () => {
  const ours = `${mardin.title}.\n${mardin.summary} ${mardin.body}`
  it('aynı olayı tanır, aynı ilçedeki başka olayı almaz', () => {
    // canlı kayıt: ilin adı hiç geçmiyor, ilçe ve mahalle geçiyor
    const noProvince = `Yolda yürüyen 2 kadına çarptı, sonra aracından inip bıçakladı.\n${other.replace('Mardin Eğitim ve Araştırma Hastanesi', 'hastane')}`
    expect(sameEvent(ours, noProvince, ['Mardin', 'Malatya'])).toBe(true)
    expect(sameEvent(ours, unrelated, ['Mardin'])).toBe(false)
    expect(sameEvent(`${kayseri.title}. ${kayseri.body}`, "Kayseri'de Şehir Hastanesi acil servisi önünde iki grup arasında kavga çıktı. Polis ekipleri olaya müdahale etti.", ['Kayseri'])).toBe(false)
  })
  it('ortak kurum adı ve sayfa sözü aynı olay sayılmaz (canlı: ünlü haberi ile motosiklet kazası)', () => {
    const a = "Ünlü oyuncu Deniz Ak, Mardin'de çektiği dizinin setinde mola verdi. Haberin Videosunu İzleyin ve Son Dakika gelişmelerini kaçırmayın. Oyuncunun yeni görüntüleri sosyal medyada paylaşıldı."
    const b = "Kızıltepe ilçesinde motosiklet kazasında bir kişi hayatını kaybetti. Haberin Videosunu İzleyin ve Son Dakika gelişmelerini kaçırmayın. Yaralı Mardin Eğitim ve Araştırma Hastanesi'ne kaldırıldı."
    expect(sameEvent(a, b, ['Mardin'])).toBe(false)
    // iki ayrı ilin polis operasyonu: ortak olan yalnız kurum adı
    const c = "Çeşme'de tekneye düzenlenen operasyonda 5 kişi yakalandı. Operasyonu İzmir Kaçakçılık ve Organize Suçlarla Mücadele Şube Müdürlüğü ekipleri yaptı. Şüpheliler sağlık kontrolünün ardından adliyeye sevk edildi."
    const d = "Canik'te bir eve düzenlenen operasyonda 5 kişi yakalandı. Operasyonu Samsun Kaçakçılık ve Organize Suçlarla Mücadele Şube Müdürlüğü ekipleri yaptı. Şüpheliler sağlık kontrolünün ardından adliyeye sevk edildi."
    expect(sameEvent(c, d, ['İzmir', 'Samsun'])).toBe(false)
    expect(sameEvent(c, d)).toBe(false)
    // aynı mahallede iki ayrı kaza (canlı, Eskişehir)
    const e = "Otomobil bariyere çarpıp takla attı: 1 yaralı.\nKaza, Odunpazarı ilçesine bağlı Gültepe Mahallesi'nde meydana geldi. Kayganlaşan yolda kontrolden çıkan otomobil refüjdeki bariyerlere çarparak takla attı. Yaralanan sürücü Aykut Y. hastaneye kaldırıldı."
    const f = "İki araç kafa kafaya çarpıştı: 3 yaralı.\nKaza, Odunpazarı ilçesi Gültepe Mahallesi Zümrüt Caddesi üzerinde yaşandı. İki araç henüz belirlenemeyen nedenle kafa kafaya çarpıştı. Çarpışmanın etkisiyle sürücüler ile bir yolcu yaralandı. İhbar üzerine olay yerine ekipler sevk edildi."
    expect(sameEvent(e, f, ['Eskişehir'])).toBe(false)
  })
  it('yalnız yeni bilgi taşıyan cümleler, kaynak adıyla alınır', () => {
    const r = mergeSiblings(ours, [{ source: 'Kaynak A', text: other }, { source: 'Kaynak B', text: other }])
    expect(r.sources).toEqual(['Kaynak A'])
    expect(r.text).toContain('Elif Yılmaz')
    expect(r.text).toContain('Seda A. (19)')
    expect(r.text).not.toContain('KADINLARDAN')
  })
  it('sayfa artıkları cümle sayılmaz', () => {
    expect(articleSentences('0\n\n   BEĞENDİM\nGüncel haberlere hemen abone ol ve kaçırma.\nPolis ekipleri şüphelinin yakalanması için çalışma başlattı.')).toEqual(['Polis ekipleri şüphelinin yakalanması için çalışma başlattı.'])
  })
})

describe('seslendirme ek bilgiyi kullanır', () => {
  it('hedef uzunluk ek bilgiyle büyür, bilgi yazara gider', () => {
    expect(scriptTarget(input(mardin, other)).hi).toBeGreaterThan(scriptTarget(input(mardin)).hi)
    expect(directorPrompt(input(mardin, other), DEFAULT_PERSONAS[0]!, false).user).toContain('Elif Yılmaz')
    expect(directorPrompt(input(mardin), DEFAULT_PERSONAS[0]!, false).user).not.toContain('EK BİLGİ')
  })
  it('ek bilgideki yaş ve ad «kaynakta yok» diye elenmez', async () => {
    const script = "Mardin'de iki kız kardeşe otomobille çarpan sürücü, birini bıçakladı. Olay Artuklu ilçesindeki Yalım Mahallesi'nde yaşandı. Yolda yürüyen 25 yaşındaki Elif Yılmaz ile 19 yaşındaki Seda A. aracın çarpmasıyla yaralandı. Araçtan inen sürücü Elif Yılmaz'a bıçakla saldırdı. Genç kadın hayatını kaybetti. Seda A. ise ambulansla Mardin Eğitim ve Araştırma Hastanesi'ne kaldırıldı. Şüpheli yaya olarak kaçtı."
    const llm = vi.fn(async () => JSON.stringify({ style: 'haber', script, hook: '' }))
    const r = await directReel(input(mardin, other), DEFAULT_PERSONAS[0]!, llm)
    expect(r.source).toBe('ai')
    expect(r.voiceText).toContain('25 yaşındaki Elif Yılmaz')
    expect(voiceQuality(r.voiceText, { limit: 860, source: { ...mardin, place: 'Mardin', facts: other } }).filter((c) => c.id === 'uydurma' || c.id === 'sadakat').every((c) => c.level === 'ok')).toBe(true)
  })
  it('bilgisi az haberin metni «denetimler uygun» görünmez', () => {
    const t = 'Kayseri Şehir Hastanesi acilinde yoğunluk yaşandığı dile getirildi. Vatandaşların aktardığına göre bunun nedeni tek birimin çalışması. Konuyla ilgili yetkililerden çözüm bekleniyor.'
    expect(voiceQuality(t, { limit: 860, source: { ...kayseri, place: 'Kayseri' } }).find((c) => c.id === 'bilgi')?.level).toBe('warn')
  })
  it('editörün eki istekten okunur, bağlantı atılır', () => {
    expect(parseVoiceOptions({ notes: ' Hastane 3 gün kapalı.  https://ornek.com/a ' }).notes).toBe('Hastane 3 gün kapalı.')
    expect(parseVoiceOptions({})).not.toHaveProperty('notes')
  })
})
