/**
 * UI-OS fikstür: haber kartı ucu (`GET /api/admin/news/:id/cards`) — YALNIZ geliştirme + fikstür bayrağı.
 * Şablon uyumu, öneri ve içerik GERÇEK saf fonksiyonlarla hesaplanır (newsCardFit / newsCardModel /
 * sensitiveNews); yalnız haber metni sahtedir. Çizim ve paylaşım kapalıdır (yazma yok).
 */
import type { FixtureRoute } from './uiOsFixtureApiTypes'
import { NEWS_CARD_INFO, NEWS_CARD_TEMPLATES, buildCardContent, contentProblem, isNewsCardTemplate, suggestCardTemplate, type NewsCardInput } from '@/lib/newsCards/newsCardModel'
import { cardTemplateFit, isSeriousForCards, safeCardTemplate, type CardFitInput } from '@/lib/newsCards/newsCardFit'
import { classifySensitivity } from '@/lib/social/sensitiveNews'

type Sample = NewsCardInput & { categoryId: string }

/** Kimlikler uiOsFixtureApiMedia NEWS_ITEMS ile aynıdır; fx-news-009 hassas haber örneğidir. */
const SAMPLES: Record<string, Sample> = {
  'uios-fixture-1': { title: 'Belediye meclisinde ulaşım bütçesi ve yeni otobüs hatları için uzun süren görüşme tamamlandı', summary: 'Meclis, 1.200 durağı kapsayan ulaşım bütçesini 42 oyla kabul etti.', body: '<p>Meclis 1.200 durağı kapsayan bütçeyi kabul etti.</p><ul><li>Yeni hat: Sahil ile merkez arasında 18 durak olacak.</li><li>Ücret: Öğrenciler yüzde 50 indirimli binecek.</li><li>Başlangıç: Seferler mart ayında başlayacak.</li></ul><p>Toplam 350 milyon lira ayrıldı. Yüzde 50 indirim öğrencilere uygulanacak.</p>', categoryId: 'gundem', categoryLabel: 'Gündem', cityName: 'Ankara', source: 'Fikstür Ajans', imageUrl: '/reels/kartlar/dunya.jpg' },
  'fx-news-001': { title: 'Kordon yürüyüş yolu yenilenen haliyle bugün yeniden açıldı', summary: 'Yenilenen yürüyüş yolu sabah saatlerinde ziyaretçilere açıldı.', body: 'Çalışmalar üç ay sürdü. Yol boyunca yeni aydınlatma ve oturma alanları yapıldı.', categoryId: 'yerel-haber', categoryLabel: 'Yerel', cityName: 'Çanakkale' },
  'fx-news-003': { title: 'Fikstür Gücü SK deplasmanda 2-1 kazandı, seri dört maça çıktı', summary: 'Karşılaşma Fikstür Gücü 2-1 Örnekspor skoruyla tamamlandı.', body: 'Maç Fikstür Gücü 2-1 Örnekspor skoruyla bitti. Takım dördüncü galibiyetini aldı.', categoryId: 'spor', categoryLabel: 'Spor', cityName: 'İzmir' },
  'fx-news-007': { title: 'Hava sıcaklığı hafta sonu 5 derece düşecek, kuzey rüzgârı kuvvetleniyor', summary: 'Meteoroloji hafta sonu için sağanak ve rüzgâr uyarısı yaptı.', body: 'Sıcaklık 12 dereceye düşecek. Parçalı bulutlu hava bekleniyor.', categoryId: 'hava-durumu', categoryLabel: 'Hava durumu', cityName: 'Çanakkale' },
  'fx-news-009': { title: 'Fikstür: Çevre yolunda zincirleme kaza: 3 kişi hayatını kaybetti, 5 yaralı', summary: 'Sabah saatlerinde meydana gelen kazada üç kişi hayatını kaybetti.', body: 'Yaralılar hastaneye kaldırıldı. Uzmanlar sisli havada takip mesafesine dikkat edilmesi gerektiğini belirtti.', categoryId: 'gundem', categoryLabel: 'Gündem', cityName: 'Çanakkale' },
}
const FALLBACK: Sample = { title: 'Fikstür haberi', summary: 'Fikstür özet metni.', body: 'Fikstür gövde metni.', categoryId: 'gundem', categoryLabel: 'Gündem', cityName: 'Çanakkale' }

const CARDS = /^\/api\/admin\/news\/([^/]+)\/cards$/

export const CARD_FIXTURE_ROUTES: FixtureRoute[] = [
  {
    method: 'GET',
    path: CARDS,
    note: 'Haber kartı: şablon uyumu gerçek kuralla (newsCardFit), haber metni fikstür',
    respond: ({ pathname, search }) => {
      const id = decodeURIComponent(CARDS.exec(pathname)?.[1] ?? '')
      const n = SAMPLES[id] ?? FALLBACK
      const level = classifySensitivity({ title: n.title, summary: n.summary, body: n.body }).level
      const fit: CardFitInput = { ...n, sensitivityLevel: level }
      const suggested = safeCardTemplate(suggestCardTemplate({ ...n, sensitive: level >= 2 }), fit)
      const tq = search.get('template')
      const asked = isNewsCardTemplate(tq) ? tq : null
      const askedFit = asked ? cardTemplateFit(asked, fit) : null
      const blocked = asked && askedFit && !askedFit.ok ? { template: asked, reason: askedFit.reason } : null
      const template = blocked ? suggested : asked ?? suggested
      const content = buildCardContent(template, n)
      return {
        json: {
          templates: NEWS_CARD_TEMPLATES.map((t) => {
            const f = cardTemplateFit(t, fit)
            return { id: t, label: NEWS_CARD_INFO[t].label, desc: NEWS_CARD_INFO[t].desc, set: NEWS_CARD_INFO[t].set, blocked: f.ok ? null : f.reason }
          }),
          template,
          suggested,
          content,
          contents: Object.fromEntries(NEWS_CARD_TEMPLATES.filter((t) => cardTemplateFit(t, fit).ok).map((t) => [t, buildCardContent(t, n)])),
          images: n.imageUrl ? [n.imageUrl, '/reels/kartlar/egitim.jpg', '/reels/kartlar/asayis.jpg'] : ['/ai-studio/sunucu-1.jpg', '/reels/kartlar/tarim.jpg'],
          caption: `${n.title}\n\n${n.summary}`,
          problem: contentProblem(template, content),
          blocked,
          sensitive: level >= 2,
          review: isSeriousForCards(fit),
          published: true,
          accounts: [],
        },
      }
    },
  },
  { method: 'POST', path: CARDS, note: 'yazma kapalı (çizim / paylaşım yok)', respond: () => ({ status: 403, json: { error: 'UI-OS fikstür: çizim ve paylaşım kapalı', code: 'fixture_read_only' } }) },
]
