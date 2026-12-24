import { describe, expect, it } from 'vitest'
import { directReel, directorPrompt, sentencesOf, type DirectorInput } from './director'
import { developmentOf, dropsNaming, fixReversedNaming, isOldEvent, missesDemand, opensWithOldDate, ownerlessLead, settleOldEvent } from '@/lib/ai/editorial/development'
import { fixHeadlineFocus, headlineAnswer, newsBeforeOldEvent, opensOffStory, sourceFocusBlock } from '@/lib/ai/editorial/headlineFocus'
import { buildBodyBlocksFromAi } from '@/lib/articleBlocksFromAi'
import { voiceQuality } from './voiceEditor/quality'
import { DEFAULT_PERSONAS } from './personas'

const persona = DEFAULT_PERSONAS[0]!
const now = new Date(2026, 11, 25, 12).getTime()
// Kullanıcının ekranı (25 Ara 2026): haber annenin çağrısı; saldırı ve ölüm aylar önce
const sourceTitle = "Okul saldırısında yaşamını yitiren Almina'nın annesinden çağrı: Çocuklarımıza şehitlik verilsin"
const old = "Kahramanmaraş'taki Ayser Çalık Ortaokulu'nda 15 Nisan'da düzenlenen silahlı saldırıda ağır yaralanan 11 yaşındaki Almina Ağaoğlu, 18 günlük tedavinin ardından 3 Mayıs'ta hayatını kaybetti."
const sourceBody = `${old} Kızını kaybeden Gülden Ağaoğlu, Sputnik Radyo'da gazeteci Güçlü Özgan'ın programına konuk oldu. Ağaoğlu, kızının hayat dolu olduğunu anlattı. Ağaoğlu, Almina'nın mezun olduğu ilkokula adının verilmesi için başvuruda bulunduklarını söyledi. TBMM'de kurulan komisyondan beklentilerini aktaran Ağaoğlu, "En önemli beklentilerimizden biri yavrularımıza şehitlik verilmesi" dedi. Benzer bir saldırının yaşanmaması için emsal bir karar verilmesini istedi.`
const title = "Almina Ağaoğlu'nun annesi, kızının adının okula verilmesini ve şehitlik talep ediyor"
const spot = "15 Nisan'daki okul saldırısında ağır yaralanan 11 yaşındaki Almina Ağaoğlu, 3 Mayıs'ta hayatını kaybetti. Annesi Gülden Ağaoğlu, kızının adının okula verilmesini ve çocuklarına şehitlik verilmesini istedi."
const news: DirectorInput = { title, sourceTitle, sourceBody, summary: spot, body: sourceBody, categoryId: 'gundem', categoryLabel: 'Gündem', place: 'Kahramanmaraş' }
const live = "Saldırıda yaralanan 11 yaşındaki Almina Ağaoğlu, 18 günlük tedavinin ardından 3 Mayıs'ta hayatını kaybetti. Almina'nın adının bir okula verilmesi için başvuru yapıldı. Kahramanmaraş'taki Ayser Çalık Ortaokulu'nda 15 Nisan'da silahlı saldırı düzenlendi. Kızını kaybeden annesi Gülden Ağaoğlu, Sputnik Radyo'da gazeteci Güçlü Özgan'ın programına konuk oldu. Ağaoğlu, Almina'nın hayat dolu bir çocuk olduğunu anlattı. Ağaoğlu, TBMM'de kurulan komisyondan en önemli beklentilerinin çocuklarına şehitlik verilmesi olduğunu söyledi."

describe('çağrı haberi eski olayla açılmaz', () => {
  it('haber annenin talebidir, ölüm değil', () => {
    expect(developmentOf(sourceTitle)?.id).toBe('cagri')
    expect(headlineAnswer(sourceTitle, sourceBody).sentence).toContain('şehitlik')
    expect(directorPrompt(news, persona, false).user).toContain('konuşan kişinin çağrısı')
    expect(sourceFocusBlock(sourceTitle, sourceBody)).toContain('konuşan kişinin çağrısı')
  })
  it('yapay zekâ hep eski olayla açsa da giriş taleple kurulur, eski olay «-mişti» olur', async () => {
    const asked: string[] = []
    const r = await directReel(news, persona, async (_s, u) => { asked.push(u); return JSON.stringify({ style: 'haber', script: live }) })
    expect(asked[1]).toContain('eski olayı bugün olmuş gibi')
    expect(r.voiceText.slice(0, 200)).toContain(`${title}.`)
    expect(r.voiceText.indexOf(title)).toBe(0)
    expect(r.voiceText).toContain("3 Mayıs'ta hayatını kaybetmişti.")
    expect(r.voiceText).toContain("15 Nisan'da silahlı saldırı düzenlenmişti.")
  })
  it('kalite denetimi ekrandaki metni uygun saymaz', () => {
    expect(JSON.stringify(voiceQuality(live, { limit: 860, source: { title: sourceTitle, summary: spot, body: sourceBody } as never }))).toContain('önceki olayı')
  })
  it('haber editörü: spot ve ilk paragraf eski olayla açılıyorsa düzelttirilir', async () => {
    expect(opensOffStory(old, sourceTitle, sourceBody, title)).toBe(true)
    const good = "Gülden Ağaoğlu, okul saldırısında yitirdiği kızı Almina'nın adının mezun olduğu ilkokula verilmesini ve çocuklara şehitlik tanınmasını istedi. Kızı 3 Mayıs'ta hayatını kaybetmişti."
    const r = await fixHeadlineFocus({ title, spot, summary: spot, content: old }, { sourceTitle, sourceBody, developing: false, facts: sourceBody }, async () => ({ title, spot: good, lead: good }))
    expect(r.fields.spot).toBe(good)
    expect(r.fields.content.startsWith(good)).toBe(true)
  })
})

describe('canlıda çıkan kusurlar (86089ad)', () => {
  const rest = "Saldırıda yaralanan 11 yaşındaki Almina, 3 Mayıs'ta hayatını kaybetmişti. Gülden Ağaoğlu, kızının hayat dolu biri olduğunu anlattı. Okuldan haber beklediklerini ekledi. TBMM'deki komisyondan çocuklarına şehitlik verilmesini istedi. Kalıcı ve emsal bir karar alınmasını da vurguladı."
  const say = (script: string) => directReel(news, persona, async () => JSON.stringify({ style: 'haber', script }))
  it('«Annesi …» diye sahipsiz açılmaz, asıl talep girişte olur, giriş yinelenmez', async () => {
    for (const lead of ['Annesi, kızı için okul ismi ve şehitlik istiyor.', 'Kızını kaybeden anne, adının okula verilmesini istiyor.', 'Annesi, kızının adının bir okula verilmesini talep ediyor.', "Almina Ağaoğlu'nun annesi, kızının adının okula verilmesini istiyor.", `${title}. Ağaoğlu ayrıca çocuklarına şehitlik verilmesini talep ediyor.`]) {
      const { voiceText } = await say(`${lead} ${rest}`)
      expect(voiceText.slice(0, 190)).toBe(`${title}. ${rest}`.slice(0, 190))
    }
  })
  it('düzeltme çağrısı işe yaramasa da haberin ilk paragrafı eski ölümle açılmaz', async () => {
    const summary = "Okul saldırısında yaşamını yitiren Almina Ağaoğlu'nun annesi Gülden Ağaoğlu, kızının adının okula verilmesini ve çocuklarına şehitlik verilmesini istedi."
    const content = `${old}\n\nKızını anlattı\n\nAğaoğlu, kızının hayat dolu olduğunu anlattı.`
    const facts = { sourceTitle, sourceBody, developing: false, facts: sourceBody }
    for (const ask of [async () => ({}), async () => { throw new Error('zaman aşımı') }]) {
      const { fields } = await fixHeadlineFocus({ title, spot: summary, summary, content }, facts, ask)
      expect(fields.content.startsWith(`${summary}\n\nKahramanmaraş'taki`)).toBe(true)
      expect(fields.content).toContain("3 Mayıs'ta hayatını kaybetmişti.")
      expect(fields.content).toContain('Kızını anlattı')
    }
    expect(newsBeforeOldEvent(`${summary}\n\n${old}`, [summary], sourceTitle)).toBe(`${summary}\n\n${old}`)
    expect(newsBeforeOldEvent(content, [old], sourceTitle)).toBe(content)
  })
  it('spotla aynı ilk paragraf silinince gövde eski ölümle açılmaz (köşe yazısına dokunulmaz)', () => {
    const summary = "Okul saldırısında yaşamını yitiren Almina Ağaoğlu'nun annesi Gülden Ağaoğlu, kızının adının okula verilmesini ve çocuklarına şehitlik verilmesini istedi."
    const next = "Gülden Ağaoğlu, Sputnik Radyo'da gazeteci Güçlü Özgan'ın programına konuk oldu. Ağaoğlu, kızının adının okula verilmesini talep etti."
    const body = (newsFirst: boolean, content: string) => buildBodyBlocksFromAi({ title, spot: summary, summary, content, newsFirst }).map((b) => ('text' in b ? String(b.text) : ''))
    for (const o of [old, old.replace('kaybetti.', 'kaybetmişti.')]) {
      const texts = body(true, `${summary}\n\n${o}\n\n${next}`)
      expect(texts[0]).toBe(next)
      expect(texts[1]).toContain("3 Mayıs'ta hayatını kaybetmişti.")
      expect(texts).toHaveLength(2)
    }
    expect(body(false, `${old}\n\n${next}`)[0]).toBe(old)
    expect(body(true, `${next}\n\n${old}`)[0]).toBe(next)
  })
  it('eski ölüm ile haber aynı paragraftaysa haber cümlesi öne geçer (canlı, 25 Ara)', () => {
    const past = "Kahramanmaraş'taki Ayser Çalık Ortaokulu'nda 15 Nisan'da düzenlenen silahlı saldırıda ağır yaralanan 11 yaşındaki Almina Ağaoğlu, 18 günlük yaşam mücadelesinin ardından 3 Mayıs'ta hayatını kaybetmişti."
    const news = "Kızını kaybeden annesi Gülden Ağaoğlu, Almina'nın adının okula verilmesini ve çocuklarına şehitlik verilmesini istedi."
    for (const t of ["Kahramanmaraş'taki okul saldırısında yaşamını yitiren Almina'nın annesinden çağrı", "Okul saldırısında hayatını kaybeden Almina'nın annesi çağrı yaptı", "Almina Ağaoğlu'nun annesi, kızının adının okula verilmesini istedi"]) {
      const blocks = buildBodyBlocksFromAi({ title: t, spot: '', summary: '', content: `## Annenin talebi\n\n${past} ${news}\n\nAğaoğlu, ilkokula başvuru yaptıklarını söyledi.`, newsFirst: true })
      expect(blocks.map((b) => ('text' in b ? String(b.text) : '')).slice(0, 2)).toEqual(['Annenin talebi', `${news} ${past}`])
    }
    // Olayın kendisini anlatan haberde cümlelerin yeri değişmez
    const incident = "Olay, 15 Kasım Pazar günü saat 18.30 sıralarında Sarıyer İstinye'de meydana geldi. Edinilen bilgiye göre, kuyumcuya gelen şüpheli 20 adet altın verip karşılığında 20 gramlık altın aldı."
    const [first] = buildBodyBlocksFromAi({ title: 'Sahte altınla kuyumcuyu dolandırırken yakalandı', spot: '', summary: '', content: incident, newsFirst: true })
    expect(first && 'text' in first ? first.text : '').toBe(incident)
  })
  it('sahipsiz giriş ve eksik talep ölçülür', () => {
    expect(ownerlessLead('Annesi Gülden Ağaoğlu konuştu.')).toBe(true)
    expect(ownerlessLead("Almina'nın annesi konuştu.")).toBe(false)
    expect(ownerlessLead('Kızılay kan istedi.')).toBe(false)
    expect(missesDemand('Annesi kızının adının okula verilmesini istiyor.', sourceTitle, sourceBody)).toBe(true)
    expect(missesDemand(title, sourceTitle, sourceBody)).toBe(false)
  })
  it('ters yazılan ad verme düzelir', () => {
    expect(fixReversedNaming("Almina'nın mezun olduğu ilkokulun adının kızına verilmesi için başvurdu.")).toBe("Almina'nın mezun olduğu ilkokula kızının adının verilmesi için başvurdu.")
    expect(fixReversedNaming('Parkın yeni adı belli oldu; okulun adının oğluna verilmesini istedi.')).toBe('Parkın yeni adı belli oldu; okula oğlunun adının verilmesini istedi.')
    expect(fixReversedNaming(sourceBody)).toBe(sourceBody)
  })
})

describe('eski tarihli olay (bütün kategoriler)', () => {
  it('yalnız on günden eski, tarihli ve ana yüklemi olay olan cümle', () => {
    expect(isOldEvent(old, now)).toBe(true)
    expect(isOldEvent("Kaza 23 Aralık'ta meydana geldi.", now)).toBe(false)
    expect(isOldEvent("15 Nisan'daki saldırıda ölen Almina'nın annesi şehitlik istedi.", now)).toBe(false)
    expect(isOldEvent("Sınav 15 Nisan'da yapılacak.", now)).toBe(false)
    expect(isOldEvent("Mustafa Kemal Atatürk 10 Kasım 1938'de hayatını kaybetti.", now)).toBe(false)
    expect(isOldEvent("Kaza 28 Aralık'ta meydana geldi.", new Date(2027, 0, 3).getTime())).toBe(false)
    expect(opensWithOldDate("Deprem 6 Şubat'ta meydana geldi.", "6 Şubat'ta ne oldu?", now)).toBe(false)
  })
  it('yalnız yüklemin zamanı değişir', () => {
    expect(settleOldEvent("Kaza 5 Ekim'de meydana geldi.", now)).toBe("Kaza 5 Ekim'de meydana gelmişti.")
    expect(settleOldEvent("Kaza 5 Ekim'de oldu.", now)).toBe("Kaza 5 Ekim'de olmuştu.")
    expect(settleOldEvent('Yangın dün çıktı.', now)).toBe('Yangın dün çıktı.')
  })
  it('adı düşen talep yanlış anlaşılır', () => {
    expect(dropsNaming("Almina'nın annesi kızı için okul ve şehitlik talep ediyor.", sourceBody)).toBe(true)
    expect(dropsNaming(title, sourceBody)).toBe(false)
    expect(dropsNaming('Mahalleli yeni okul istiyor.', 'Mahalleli yeni okul istiyor.')).toBe(false)
  })
  it('tırnaktan sonra küçük harfle süren cümle bölünmez', () => {
    expect(sentencesOf('Savcı, "Seni bırakmayız." sözlerinin tehdit olduğunu söyledi. Dava sürüyor.')).toHaveLength(2)
  })
})
