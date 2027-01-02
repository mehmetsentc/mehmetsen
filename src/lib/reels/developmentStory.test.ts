import { describe, expect, it } from 'vitest'
import { byTime, developmentCue, developmentLabel, developmentLine, inTimeOrder, istanbulClock, readSegments, tidyClock, type DevelopmentSegment } from './developmentStory'
import { developmentPrompt, parseDevelopment, ruleDevelopment, segmentTime, type DevelopmentStory } from './developmentWriter'
import { editorSchema } from './directorLlm'
import { toSpokenTurkish } from './ttsNormalize'

const at = (iso: string) => Date.parse(`${iso}+03:00`)
const story = (i: number, sourceAt: string | null, body: string): DevelopmentStory => ({ newsId: `haber${i}`, title: `Gelişme ${'abc'[i]}`, summary: body, body, sourceAt: sourceAt ? at(sourceAt) : null })
const STORIES = [
  story(0, '2027-01-02T14:20:00', "İran devlet televizyonu Tahran'da patlama sesleri duyulduğunu bildirdi. Patlamalar saat 13.45'te başladı."),
  story(1, '2027-01-02T14:20:00', "İsrail'de sirenler çaldı ve ülke genelinde olağanüstü hal ilan edildi."),
  story(2, '2027-01-02T15:05:00', 'ABD Başkanı saldırıları duyurdu. Açıklamanın saat 21.00 için planlandığı belirtildi.'),
]
const reply = (g: Array<{ haber: string; zaman: string; metin: string }>, baslik = 'ABD-İran Hattında Son Gelişmeler') => JSON.stringify({ baslik, gelismeler: g })
const seg = (time: string, day = '2027-01-02', kind: 'olay' | 'haber' = 'olay', id = time): DevelopmentSegment => ({ newsId: id, time, day, kind, text: 'Bu bölümün okunan metni burada yer alıyor.' })

describe('gelişme haberi: saat', () => {
  it('İstanbul saati ve yazım', () => {
    expect(istanbulClock(Date.parse('2027-01-01T21:05:00Z'))).toEqual({ day: '2027-01-02', time: '00.05' })
    expect(istanbulClock(null)).toEqual({ day: '', time: '' })
    expect([tidyClock('9:05'), tidyClock('14.20'), tidyClock('25.00'), tidyClock('öğlen')]).toEqual(['09.05', '14.20', '', ''])
  })
  it('olay saati yalnız haberde yazıyorsa ve yayından önceyse kabul edilir', () => {
    expect(segmentTime('13.45', STORIES[0]!)).toMatchObject({ time: '13.45', kind: 'olay' })
    expect(segmentTime('12.30', STORIES[0]!)).toMatchObject({ time: '14.20', kind: 'haber' })
    expect(segmentTime('21.00', STORIES[2]!)).toMatchObject({ time: '15.05', kind: 'haber' })
    expect(segmentTime('', { ...STORIES[1]!, sourceAt: null })).toEqual({ time: '', day: '', kind: 'haber' })
  })
  it('kaynağın saati olay saati gibi okunmaz; aynı dakika yinelenmez', () => {
    const s = [seg('13.45'), seg('14.20', undefined, 'haber'), seg('14.20', undefined, 'haber'), seg('')]
    expect(s.map((_, i) => developmentCue(s, i))).toEqual(['Öğle saat 13.45.', 'Öğleden sonra saat 14.20 itibarıyla gelen bilgi.', '', ''])
    expect(toSpokenTurkish(developmentLine(s, 1), null, { exact: true })).toMatch(/^Öğleden sonra saat iki yirmi itibarıyla gelen bilgi\./)
  })
  it('birden çok günde gün de söylenir', () => {
    const s = [seg('23.40', '2027-01-01'), seg('00.10'), seg('09.00')]
    expect(s.map((_, i) => developmentCue(s, i))).toEqual(['1 Ocak, gece saat 23.40.', '2 Ocak, gece saat 00.10.', 'Sabah saat 09.00.'])
    expect(developmentLabel(s, 0)).toBe('1 Ocak 23.40')
  })
  it('saate göre sıralama; seçim sırası kendiliğinden değişmez', () => {
    const s = [seg('15.05'), seg('13.45'), seg('23.00', '2027-01-01')]
    expect(inTimeOrder(s, (x) => x)).toBe(false)
    expect(byTime(s, (x) => x).map((x) => x.time)).toEqual(['23.00', '13.45', '15.05'])
  })
})

describe('gelişme haberi: metin', () => {
  it('istem ve yanıt biçimi aynı alanları taşır', () => {
    const { system, user } = developmentPrompt(STORIES)
    expect(Object.keys(editorSchema(system).properties as object)).toEqual(['baslik', 'gelismeler'])
    expect(user).toContain('HABER 1 (kaynağın yayımladığı an: 2 Ocak 14.20)')
  })
  it('seçim sırası korunur, başa yazılan saat ayıklanır', () => {
    const p = parseDevelopment(reply([
      { haber: '2', zaman: '', metin: "Saat 14.20. İsrail'de sirenler çaldı ve olağanüstü hal ilan edildi." },
      { haber: '1', zaman: '13.45', metin: "İran devlet televizyonu, Tahran'da patlama sesleri duyulduğunu bildirdi." },
      { haber: '3', zaman: '', metin: 'ABD Başkanı, saldırıları kendi hesabından duyurdu.' },
    ]), STORIES)!
    expect(p.segments.map((s) => s.newsId)).toEqual(['haber0', 'haber1', 'haber2'])
    expect(p.segments[1]!.text).toMatch(/^İsrail'de sirenler/)
    expect(p).toMatchObject({ title: 'ABD-İran Hattında Son Gelişmeler', source: 'ai' })
  })
  it('haberde olmayan sayı taşıyan bölümün yerine haberin özeti konur', () => {
    const p = parseDevelopment(reply([
      { haber: '1', zaman: '', metin: "Tahran'daki patlamalarda 87 kişi hayatını kaybetti." },
      { haber: '2', zaman: '', metin: "İsrail'de sirenler çaldı ve olağanüstü hal ilan edildi." },
    ], 'Savaşta 87 Ölü Var Denildi'), STORIES)!
    expect(p.segments[0]!.text).not.toContain('87')
    expect(p.segments[0]!.text).toContain('patlama sesleri')
    expect(p.segments[2]!.text).toContain('ABD Başkanı')
    expect(p.title).toBe('Dakika Dakika Gelişmeler')
  })
  it('kullanılamayan yanıt null; kurallı metin her haberi taşır', () => {
    expect(parseDevelopment('olmadı', STORIES)).toBeNull()
    expect(parseDevelopment(reply([]), STORIES)).toBeNull()
    expect(ruleDevelopment(STORIES).segments).toHaveLength(3)
  })
  it('editörden dönen metin denetlenir', () => {
    const ok = seg('14.20', undefined, 'olay', 'a1b2')
    expect(readSegments([ok], ['a1b2'])).toEqual({ segments: [ok] })
    expect(readSegments([ok], ['a1b2', 'c3d4'])).toHaveProperty('error')
    expect(readSegments([{ ...ok, time: '99' }], ['a1b2'])).toHaveProperty('error')
  })
})
