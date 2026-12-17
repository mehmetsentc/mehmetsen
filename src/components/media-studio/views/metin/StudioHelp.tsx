'use client'

/** Sahne editörünün rehberi. Yerler V2 ekranlarına göredir; seçenek listeleri koddaki gerçek tanımlardan gelir. */
import { REEL_TEMPLATES } from '@/lib/reels/reelTemplates'
import { LOOK_LABEL } from '@/lib/reels/categoryLook'
import { STORY_STYLES, STYLE_THEME } from '@/lib/story/storyProject'
import { MOTION_INFO, MOTION_PACKS } from '@/lib/story/storyMotion'
import { GRAPHIC_HINT, GRAPHIC_LABEL, GRAPHIC_TYPES } from '@/lib/story/storyGraphic'
import { CHARACTER_PRESETS } from '@/lib/characters/characterPresets'
import { Pill } from '../../ui'
import { Fold } from './parts'

const COST = { free: ['Ücretsiz', 'ok'], quota: ['Ücretsiz kota', 'neutral'], paid: ['Ücretli', 'warn'] } as const
interface Item { title: string; text: string; where?: string; cost: keyof typeof COST; list?: string[] }

const EDITOR: Item[] = [
  { title: 'Sahneleri planlama', text: 'AI anlatımı yazar ve görüntülerinizi sahnelere yerleştirir.', where: 'Araçlar, AI', cost: 'quota' },
  { title: 'Video türü', text: 'Anlatım dilini, başlığı, sesi ve müziği birlikte değiştirir.', where: 'Araçlar, Görünüm', cost: 'free', list: STORY_STYLES.filter((s) => STYLE_THEME[s].genre).map((s) => `${STYLE_THEME[s].label}: ${STYLE_THEME[s].hint}`) },
  { title: 'Hareket dili', text: 'Fotoğrafların hareketi ve sahne geçişleri. Tek sahnede «Kamera hareketi» ile değişir.', where: 'Araçlar, Görünüm', cost: 'free', list: MOTION_PACKS.filter((m) => m !== 'otomatik').map((m) => `${MOTION_INFO[m].label}: ${MOTION_INFO[m].hint}`) },
  { title: 'Bilgi grafiği', text: 'Sayı, karşılaştırma, akış ve belge sahneleri hareketli çizilir.', where: 'Sahne paneli', cost: 'free', list: GRAPHIC_TYPES.map((t) => `${GRAPHIC_LABEL[t]}: ${GRAPHIC_HINT[t]}`) },
  { title: 'Yüz ve plaka gizleme', text: 'Görüntünün üzerine çizdiğiniz kutu videoda piksel ya da bulanık görünür.', where: 'Sahne paneli', cost: 'free' },
  { title: 'AI çizimi', text: 'Görüntüsü olmayan sahneye temsili çizim; videoda belirtilir.', where: 'Sahne paneli, Görüntü', cost: 'quota' },
  { title: 'Hareketlendirme ve dudak senkronu', text: 'Taslak saniyesi yaklaşık 0,005 dolar, 720p yaklaşık 0,02 dolar; aylık bütçeyle sınırlı.', where: 'Sahne paneli', cost: 'paid' },
  { title: 'Karakteri sahnenin içinde çizme', text: 'Ortama yapıştırma ücretsizdir; sahnenin içinde çizim yaklaşık 0,04 dolar.', where: 'Araçlar, Görünüm, Karakterler', cost: 'paid' },
]
const OTHER: Item[] = [
  { title: 'Kategori kartı', text: 'Reels şablonu seçilmezse haberin kategorisine göre hazırlanan görünüm.', cost: 'free', list: Object.values(LOOK_LABEL) },
  { title: 'Reels şablonları', text: 'Belirli bir görünüm istediğinizde seçilir.', cost: 'free', list: REEL_TEMPLATES.map((t) => `${t.label}: ${t.description}`) },
  { title: 'Müzik deposu', text: 'Kendi müziğinizi yükleyip kategorilere atayın.', cost: 'free' },
  { title: 'Sunucular ve sesler', text: 'Haber sunucusu ve seslendirme sesi.', cost: 'quota' },
  { title: 'Hazır karakterler', text: 'Seçince form dolar; iki adaydan birini onaylarsınız.', cost: 'quota', list: CHARACTER_PRESETS.map((c) => `${c.name}, ${c.group}`) },
]

const Items = ({ items }: { items: Item[] }) => (
  <ul className="divide-y divide-[rgb(var(--border-subtle))]">
    {items.map((t) => (
      <li key={t.title} className="py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold">{t.title}</p>
            <p className="st-meta mt-0.5">{t.text}</p>
            {t.where ? <p className="mt-1 text-[12px] text-[rgb(var(--text-secondary))]">Yeri: {t.where}</p> : null}
          </div>
          <Pill tone={COST[t.cost][1]}>{COST[t.cost][0]}</Pill>
        </div>
        {t.list ? <div className="mt-1 [&>details]:border-t-0"><Fold title={`${t.list.length} seçenek`}><ul className="st-meta space-y-1.5">{t.list.map((x) => <li key={x}>{x}</li>)}</ul></Fold></div> : null}
      </li>
    ))}
  </ul>
)

export function StudioHelp() {
  return (
    <div className="space-y-6">
      <section><h3 className="st-h3">Bu editörde</h3><Items items={EDITOR} /></section>
      <section><h3 className="st-h3">Stüdyonun diğer araçları</h3><Items items={OTHER} /></section>
    </div>
  )
}
