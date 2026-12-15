import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { buildThreadsCaption, THREADS_CAPTION_LIMIT } from './threads'
import type { SocialPublishPayload } from './types'

const title = 'Kirazlı altın madeninde 230 bin ağaç kesildi, çalışmalar sürüyor'
const first =
  "Çanakkale Kirazlı'da kesinleşmiş yargı kararına rağmen altın madeni çalışmalarının sürdüğü ileri sürüldü."
const description = `${first} ÇED raporunda 45 bin 650 ağaç kesimi öngörülürken 230 bin 314 ağacın kesildiği belirtildi. Duruşma 16 Aralık'ta görülecek. Çanakkale Kirazlı köyü yakınlarındaki altın madeni sahasında orman tahribatı genişlemeye devam ediyor.`
const url = (pad: number) =>
  `https://www.nahaber.com/haber/kirazli-altin-madeninde-230-bin-agac-kesildi-calismalar-suruyor?utm_source=threads&utm_medium=social&utm_campaign=post&utm_content=threads_${'1'.repeat(pad)}`

describe('buildThreadsCaption', () => {
  it('bağlantı uzasa da özet cümlesi kalır, 500 sınırı ve bağlantı korunur', () => {
    for (let pad = 1; pad <= 60; pad++) {
      const articleUrl = url(pad)
      const caption = buildThreadsCaption({
        newsId: 'n1', title, description, articleUrl, hashtags: ['#Çanakkale'],
      } as SocialPublishPayload)
      expect(caption.length).toBeLessThanOrEqual(THREADS_CAPTION_LIMIT)
      expect(caption).toContain(title)
      expect(caption).toContain(first)
      expect(caption.endsWith(articleUrl)).toBe(true)
    }
  })
})
