/** MERCEK ekranlarının ortak yolu (saf): Malzeme → Senaryo → Stüdyo. Bir dosyada sıradaki tek iş nedir? */
import { MERCEK_ROOT } from './nav'
import type { ResearchState } from './config'

export const STUDIO = (projectId: string) => `/admin/video?e=${projectId}`
type R = { id: string; own: boolean; state: ResearchState; sources: number }
type C = { id: string; group: string; state: string; projectId: string | null }
/** `done`: tamamlanan adım sayısı (0–3). `step` sıradaki işin adımıdır. */
export type NextStep = { done: 0 | 1 | 2 | 3; label: string; href: string }

const file = (id: string, q = '') => `${MERCEK_ROOT}/arastirma/${id}${q}`
/** `contents` en yenisi başta gelir. Reddedilen ve arşivlenen içerik yolu belirlemez. */
export function nextStep(r: R, contents: C[]): NextStep {
  const live = contents.filter((c) => !['REJECTED', 'ARCHIVED'].includes(c.state))
  const video = live.find((c) => c.group === 'VIDEO')
  if (r.state === 'RESEARCHING') return { done: 0, label: 'Araştırmayı izle', href: file(r.id) }
  if (video?.projectId) return { done: 2, label: 'Stüdyoda aç', href: STUDIO(video.projectId) }
  if (video) return { done: 2, label: 'Senaryoyu aç', href: file(r.id, `?icerik=${video.id}`) }
  if (live[0]) return { done: 2, label: 'Yazıyı aç', href: file(r.id, `?icerik=${live[0].id}`) }
  const ready = r.own ? r.sources > 0 : r.state === 'RESEARCH_COMPLETE'
  if (ready) return { done: 1, label: 'Senaryo yazdır', href: file(r.id, '?bolum=yaz') }
  return { done: 0, label: r.own ? 'Malzeme ekle' : r.state === 'DRAFT' ? 'Planı gör' : 'Araştırmayı sürdür', href: file(r.id) }
}

/** Dosya ekranındaki yönlendirme: sıradaki tek iş ve açık ekranda ne yapılacağı. `to: 'studyo'` stüdyoyu açar. */
export type GuideView = 'masa' | 'plan' | 'kaynaklar' | 'iliskiler' | 'kronoloji' | 'sohbet' | 'bulgular' | 'yaz' | 'editor' | 'cekim' | 'yayin'
export type GuideState = { own: boolean; busy: boolean; hasPlan: boolean; ready: boolean; checks: number; /** yolu belirleyen metin */ text: { video: boolean; state: string; project: boolean } | null }
export type Guide = { title: string; say: string; action: { label: string; to: Exclude<GuideView, 'masa'> | 'studyo' } | null }

const HERE: Record<GuideView, string> = {
  masa: 'Burası dosyanın özetidir. Yukarıdaki numaralı adımlara basarak istediğiniz bölüme geçebilirsiniz.',
  plan: 'Planı okuyun, gerekiyorsa düzenleyin. Araştırma, siz tutarı onaylayınca başlar.',
  kaynaklar: 'Metin yapıştırın, belge yükleyin ya da bağlantı ekleyin. Senaryo yalnız buradaki malzemeden yazılır.',
  iliskiler: 'Kişi ve kurumların bağlantılarını gösterir. Doldurmanız şart değildir.',
  kronoloji: 'Olayların tarih sırasıdır. Doldurmanız şart değildir.',
  sohbet: 'Dosyadaki kaynaklara soru sorabilirsiniz. Zorunlu bir adım değildir.',
  bulgular: 'Her iddiayı kaynağıyla karşılaştırıp karar verin.',
  yaz: 'Video ya da yazı seçin, uzunluğu belirleyin ve yazdırın. Tutar düğmenin yanında yazar.',
  editor: 'Bölüm seçin, metni düzeltin, sonra «Değişiklikleri kaydet»e basın. İsterseniz «AI’a düzelttirin» kutusuna ne istediğinizi yazın.',
  cekim: 'Her bölümde hangi görüntünün gerektiği yazar. Görüntüleri stüdyoda tek tuşla da hazırlatabilirsiniz.',
  yayin: 'Metni kaynaklarla karşılaştırın, maddeleri işaretleyin ve onaylayın. Onay hiçbir yerde paylaşım yapmaz.',
}
function next(s: GuideState): Guide {
  const g = (title: string, say: string, label?: string, to?: Exclude<GuideView, 'masa'> | 'studyo'): Guide => ({ title, say, action: label && to ? { label, to } : null })
  if (s.busy) return g('İşin bitmesini bekleyin', 'Bitince bu ekran kendiliğinden yenilenir. Sayfayı kapatabilirsiniz.')
  if (s.text) {
    const { video, state, project } = s.text
    const approved = ['APPROVED', 'PUBLISHED'].includes(state)
    if (state === 'PUBLISHED') return g('Bu iş tamamlandı', 'İsterseniz aynı malzemeden yeni bir video ya da yazı hazırlatabilirsiniz.', 'Yeni metin yazdır', 'yaz')
    if (!video) return approved ? g('Yazıyı Haber Masası’na aktarın', 'Yazı onaylandı. Aktarmak yayımlamak değildir; son karar Haber Masası’nda verilir.', 'Yayın kontrolünü aç', 'yayin') : g('Yazıyı okuyup onaylayın', 'Metni düzeltin, sonra yayın kontrolünden onaylayın.', 'Yayın kontrolüne geç', 'yayin')
    if (!project) return g('Senaryoyu okuyun, sonra stüdyoyu açın', 'Stüdyoda ses seçilir, görüntüler, müzik ve geçişler tek tuşla hazırlanır.', 'Stüdyoyu aç', 'studyo')
    return approved ? g('Videoyu stüdyoda üretin', 'Senaryo onaylı. Stüdyoda son kez izleyip «Dışa aktar»a basın.', 'Stüdyoyu aç', 'studyo') : g('Videoyu stüdyoda tamamlayın', 'Ses, görüntü, müzik ve geçişler orada hazırlanır. Video üretilmeden önce senaryoyu yayın kontrolünden onaylamanız gerekir.', 'Stüdyoya devam et', 'studyo')
  }
  if (s.ready) return g('Şimdi metni yazdırın', s.checks ? `Dosyada ${s.checks} açık kontrol var; yazdırmadan önce bulgulara bakmanız iyi olur.` : 'Malzeme hazır. Ne istediğinizi ve uzunluğu seçin; gerisini AI yazar.', 'Senaryo ya da yazı yazdır', 'yaz')
  if (s.own) return g('Önce malzeme ekleyin', 'Metin yapıştırın, belge yükleyin ya da bağlantı ekleyin.', 'Malzeme ekle', 'kaynaklar')
  return s.hasPlan ? g('Planı okuyup araştırmayı başlatın', 'Sağ üstteki «Araştırmayı başlat» tutarı gösterir; onaylamadan harcama olmaz.', 'Planı aç', 'plan') : g('Önce araştırma planını hazırlatın', 'Planı AI hazırlayabilir ya da siz yazabilirsiniz.', 'Plana git', 'plan')
}
/** Sıradaki iş açık ekrandaysa düğme yerine o ekranda ne yapılacağı yazar. */
export function guide(view: GuideView, s: GuideState): Guide {
  const n = next(s)
  if (view === 'masa' || s.busy) return n
  const same = n.action?.to === view
  const say = view === 'yaz' && s.text ? 'Hazırladığınız senaryo ve yazılar aşağıda. Düzeltmek için metni açın.' : HERE[view]
  return { title: n.title, say, action: same ? null : n.action }
}
