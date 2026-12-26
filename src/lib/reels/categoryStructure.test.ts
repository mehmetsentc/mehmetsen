import { describe, expect, it } from 'vitest'
import { TONE_STRUCTURE, VOICE_TONE_IDS, VOICE_TONES, structureForNews, toneForNews } from './voiceTones'
import { categorySampleText } from './categorySample'
import { directorPrompt } from './director'

const persona = { name: 'Deniz', title: 'Sunucu', writingStyle: 'sade' } as any
const base = { title: 'Başlık', summary: 'Özet metni burada.', body: 'Metin.', categoryLabel: 'X' }

describe('kategoriye göre yazım yapısı (14 Ara 2026)', () => {
  it('her tür için yapı ve kart var', () => {
    for (const id of VOICE_TONE_IDS) {
      expect(TONE_STRUCTURE[id].length).toBeGreaterThan(80)
      expect(VOICE_TONES[id].label).toBeTruthy()
    }
  })

  it('astroloji ve yaşam kategorileri kendi türünü alır', () => {
    expect(toneForNews({ categoryId: 'astroloji', title: 'Koç burcu bugün' })).toBe('astroloji')
    expect(toneForNews({ categoryId: 'yasam', title: 'Kışın cilt bakımı' })).toBe('yasam')
    expect(toneForNews({ categoryId: 'asayis', title: 'Kaza' })).toBe('asayis')
    expect(toneForNews({ categoryId: 'turizm', title: 'Kapadokya rekor' })).toBe('turizm')
    expect(toneForNews({ categoryId: 'magazin', title: 'Ünlü şarkıcı' })).toBe('magazin')
  })

  it('sitedeki tüm kategoriler doğru türe gider', () => {
    const want: Record<string, string> = {
      gundem: 'genel', 'yerel-haber': 'yerel', 'yerel-gundem': 'yerel', 'yerel-canakkale': 'yerel', siyaset: 'siyaset', 'yerel-siyaset': 'siyaset',
      spor: 'spor', futbol: 'spor', 'yerel-futbol': 'spor', 'yerel-basketbol': 'spor', 'kibris-spor': 'spor',
      magazin: 'magazin', 'yerel-magazin': 'magazin', influencer: 'magazin', ekonomi: 'ekonomi', finans: 'ekonomi', 'yerel-emlak': 'ekonomi',
      dunya: 'dunya', 'kibris-haberleri': 'genel', teknoloji: 'teknoloji', bilim: 'bilim', egitim: 'egitim', 'cevre-iklim': 'cevre',
      'oyun-espor': 'oyun', 'din-inanc': 'din', saglik: 'saglik', yasam: 'yasam', 'yerel-yasam': 'yasam', otomobil: 'otomobil',
      gastronomi: 'gastronomi', 'yerel-gastronomi': 'gastronomi', kultur: 'kultur', 'yerel-konser': 'kultur', 'yerel-festival': 'kultur',
      turizm: 'turizm', gezi: 'turizm', 'yerel-turizm': 'turizm', asayis: 'asayis', 'yerel-asayis': 'asayis', tarih: 'tarih',
      astroloji: 'astroloji', 'yerel-duyuru': 'duyuru', 'yerel-meteoroloji': 'hava', 'yerel-tarim': 'tarim',
    }
    const got = Object.fromEntries(Object.keys(want).map((c) => [c, toneForNews({ categoryId: c, title: 'Başlık' })]))
    expect(got).toEqual(want)
    for (const c of Object.keys(want)) expect(categorySampleText(c).length).toBeGreaterThan(20)
  })

  it('yerel, Kıbrıs ve ulusal kapsam notu eklenir; astrolojiye eklenmez', () => {
    expect(structureForNews('yerel-asayis', 'asayis')).toContain('KAPSAM: yerel haber')
    expect(structureForNews('kibris-haberleri', 'genel')).toContain('KKTC')
    expect(structureForNews('ekonomi', 'ekonomi')).toContain('KAPSAM: ulusal')
    expect(structureForNews('dunya', 'dunya')).not.toContain('KAPSAM')
    expect(structureForNews('astroloji', 'astroloji')).not.toContain('KAPSAM')
  })

  it('editör talimatı kategorinin yapısını taşır; genel yapı yalnız yedek', () => {
    const astro = directorPrompt({ ...base, categoryId: 'astroloji', structure: TONE_STRUCTURE.astroloji } as any, persona, false).system
    expect(astro).toContain('BU BİR HABER DEĞİL, BURÇ YORUMUDUR')
    expect(astro).not.toContain('ters piramit')
    const asayis = directorPrompt({ ...base, categoryId: 'asayis', structure: TONE_STRUCTURE.asayis } as any, persona, false).system
    expect(asayis).toContain('ASAYİŞ ANLATIMI')
    expect(asayis).not.toContain('MAGAZİN ANLATIMI')
    const genel = directorPrompt({ ...base, categoryId: 'gundem' } as any, persona, false).system
    // yapısı verilmeyen haber de akan anlatımla yazılır (26 Ara 2026, storyFlow.ts)
    expect(genel).toContain('AKICI HABER ANLATIMI')
  })

  it('takip haberi kuralı her kategoride, kategori yapısından önce gelir', () => {
    for (const id of VOICE_TONE_IDS) {
      const sys = directorPrompt({ ...base, categoryId: id, structure: TONE_STRUCTURE[id] } as any, persona, false).system
      // düz haber türleri akan anlatımla yazılır, kategori yapısı orada da verilir (storyFlow.ts)
      if (/ANLATIMI \(öncelik sırasıyla\)/u.test(sys)) { if (TONE_STRUCTURE[id] && !/ÇOK İLDE|AFET BİLANÇOSU|AKAN OLAY/u.test(sys)) expect(sys, id).toContain('KATEGORİYE GÖRE YAPI'); continue }
      const focus = sys.indexOf('HABERİN ODAĞI')
      expect(focus).toBeGreaterThan(-1)
      expect(focus).toBeLessThan(sys.indexOf('KATEGORİYE GÖRE YAPI'))
    }
    const linked = directorPrompt({ ...base, categoryId: 'spor', structure: TONE_STRUCTURE.spor, history: 'OLAYIN GEÇMİŞİ — ...' } as any, persona, false).system
    expect(linked).toContain('KESİN OLARAK BİR TAKİP HABERİDİR')
    const plain = directorPrompt({ ...base, categoryId: 'spor', structure: TONE_STRUCTURE.spor } as any, persona, false).system
    expect(plain).not.toContain('KESİN OLARAK')
  })
})
