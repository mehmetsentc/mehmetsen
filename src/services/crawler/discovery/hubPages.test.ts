import { describe, expect, it } from 'vitest'
import { isFeedHubOrTemplateUrl } from './hubPages'

describe('akıştaki bölüm / şablon sayfaları', () => {
  it('astrostyle bölüm, şablon ve stil kayıtları elenir', () => {
    for (const u of [
      'https://astrostyle.com/horoscopes/daily/',
      'https://astrostyle.com/horoscopes/weekly/',
      'https://astrostyle.com/horoscopes/daily/daily-individual-sign/',
      'https://astrostyle.com/horoscopes/weekly/weekly-individual-sign/',
      'https://astrostyle.com/?gblocks_styles=gbp-button-primary',
      'https://astrostyle.com/',
    ]) expect(isFeedHubOrTemplateUrl(u), u).toBe(true)
  })
  it('asıl yorum yazıları ve haberler kalır', () => {
    for (const u of [
      'https://astrostyle.com/daily-horoscope/friday-december-11-2026/',
      'https://astrostyle.com/daily-horoscope/daily-horoscopes-for-saturday-december-12-sunday-december-13-2026/',
      'https://astrostyle.com/saturn-direct/',
      'https://astrostyle.com/horoscopes/daily/aries/',
      'https://www.example.com/gundem/2026/12/14/haber-basligi',
    ]) expect(isFeedHubOrTemplateUrl(u), u).toBe(false)
  })
})
