'use client'

/**
 * STÜDYO REHBERİ — hangi araç ne işe yarar, hangisi ücretsiz / ücretli. Listeler koddaki
 * gerçek tanımlardan (şablonlar, kategori görünümleri, video türleri, hareket dilleri,
 * grafik türleri, hazır karakterler) üretilir; yeni şablon eklenince rehber kendiliğinden güncellenir.
 */
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { REEL_TEMPLATES } from '@/lib/reels/reelTemplates'
import { LOOK_LABEL } from '@/lib/reels/categoryLook'
import { STORY_STYLES, STYLE_THEME } from '@/lib/story/storyProject'
import { MOTION_INFO, MOTION_PACKS } from '@/lib/story/storyMotion'
import { GRAPHIC_HINT, GRAPHIC_LABEL, GRAPHIC_TYPES } from '@/lib/story/storyGraphic'
import { CHARACTER_PRESETS } from '@/lib/characters/characterPresets'

type Cost = 'ucretsiz' | 'ucretli' | 'kota'
const COST: Record<Cost, string> = { ucretsiz: 'Ücretsiz', ucretli: 'Ücretli · isteğe bağlı', kota: 'Ücretsiz kota' }

function Badge({ c, dark }: { c: Cost; dark: boolean }) {
  const cls =
    c === 'ucretsiz'
      ? dark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
      : c === 'kota'
        ? dark ? 'bg-sky-500/15 text-sky-300' : 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300'
        : dark ? 'bg-amber-500/15 text-amber-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
  return <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold', cls)}>{COST[c]}</span>
}

type Item = { title: string; where: string; what: string; cost: Cost; list?: string[] }

const QUICK: Array<{ need: string; go: string }> = [
  { need: 'Haberi hızlıca Reels/TikTok videosu yapmak', go: 'Reels Stüdyosu → haberi seç → «Otomatik — kategori kartı» → Videoyu üret' },
  { need: 'Haberin kendi videosunu kullanmak', go: 'Reels Stüdyosu → «Videolu» filtresi; YouTube kaynaklıysa «Video Kütüphanesinden bağla»' },
  { need: 'Açıklayıcı / soruşturma haberi (grafikli, bölümlü)', go: 'Video Merkezi → Metinden Video → Tür: «Dosya / soruşturma» → AI ile planla' },
  { need: 'Kişinin yüzünü, plakayı gizlemek', go: 'Metinden Video → sahne → «Yüz / plaka gizleme» → kutu çiz' },
  { need: 'Karakterli skeç / hikâye', go: 'Karakter Stüdyosu → hazır karakter → çiz ve onayla → «Bu karakterle video»' },
  { need: 'Karakterin konuşması (dudak senkronu)', go: 'Metinden Video → sahne → «Hareketlendir» (ücretli, sahne başı)' },
  { need: 'Kendi müziğimi kullanmak', go: 'Reels Stüdyosu → «Müzik deposu» → yükle, kategori ata' },
]

export function StudioGuide({ dark = false }: { dark?: boolean }) {
  const [open, setOpen] = useState<string | null>('Hızlı başlangıç')
  const box = dark ? 'border-white/10 bg-white/[0.03]' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]'
  const muted = dark ? 'text-zinc-400' : 'text-[rgb(var(--color-muted))]'
  const items: Array<{ group: string; rows: Item[] }> = [
    {
      group: 'Reels Stüdyosu (haberden kısa video)',
      rows: [
        { title: 'Otomatik — kategori kartı', where: 'Reels → 2 · Ayarlar → Reels şablonu', what: 'Şablon seçilmezse haberin kategorisine göre kart: görsel ekranın 2/3’ünde, arkası flu; etiket, başlık, özet. Logo yalnız kapanışta.', cost: 'ucretsiz', list: Object.values(LOOK_LABEL) },
        { title: 'Reels şablonları', where: 'Reels → 2 · Ayarlar → Reels şablonu', what: 'Belirli bir görünüm istiyorsanız seçin.', cost: 'ucretsiz', list: REEL_TEMPLATES.map((t) => `${t.label} — ${t.description}`) },
        { title: 'Müzik deposu', where: 'Reels → Müzik deposu', what: 'Kendi müziğinizi yükleyin, başlangıç noktasını ve sesini ayarlayın, kategorilere atayın; otomatik paylaşımlar o kategorinin müziğini kullanır.', cost: 'ucretsiz' },
        { title: 'Sunucular ve sesler', where: 'Reels → Sunucular', what: 'Haber sunucusu (karakter) ve seslendirme sesi.', cost: 'kota' },
      ],
    },
    {
      group: 'Metinden Video (Video Merkezi)',
      rows: [
        { title: 'Video türleri', where: 'Editör → Tür', what: 'Tür; anlatım dilini, başlık görünümünü, sesi ve müziği birlikte değiştirir.', cost: 'ucretsiz', list: STORY_STYLES.filter((s) => STYLE_THEME[s].genre).map((s) => `${STYLE_THEME[s].label} — ${STYLE_THEME[s].hint}`) },
        { title: 'Hareket dili', where: 'Editör → Tür → Hareket dili', what: 'Fotoğrafların yakınlaşma / kayma hareketi ve sahne geçişleri; «Otomatik» türe ve haberin hassasiyetine göre seçer. Sahne bazında «Kamera hareketi» ile değiştirilebilir.', cost: 'ucretsiz', list: MOTION_PACKS.filter((m) => m !== 'otomatik').map((m) => `${MOTION_INFO[m].label} — ${MOTION_INFO[m].hint}`) },
        { title: 'Bilgi grafikleri', where: 'Sahne → Bilgi grafiği', what: 'Sayı, karşılaştırma, akış ve belge sahneleri hareketli çizilir. AI planlarken uygun sahnelere önerir; sayılar yalnız cümlede geçiyorsa kullanılır.', cost: 'ucretsiz', list: GRAPHIC_TYPES.map((t) => `${GRAPHIC_LABEL[t]} — ${GRAPHIC_HINT[t]}`) },
        { title: 'Yüz / plaka gizleme', where: 'Sahne → Yüz / plaka gizleme', what: 'Fotoğraf ya da çizim üzerinde kutu çizin; videoda piksel ya da bulanık görünür.', cost: 'ucretsiz' },
        { title: 'AI çizim', where: 'Sahne → Görüntü → AI çizimi', what: 'Görüntüsü olmayan sahneye temsili çizim (videoda «Temsili çizim» notu çıkar).', cost: 'kota' },
        { title: 'Hareketlendir (dudak senkronu)', where: 'Sahne → Hareketlendir', what: 'Fotoğraf/çizim kısa videoya döner; konuşan karakterin ağzı sesle eş zamanlı oynar. Taslak ~0,005 $/sn, 720p ~0,02 $/sn; aylık bütçeyle sınırlı.', cost: 'ucretli' },
      ],
    },
    {
      group: 'Karakter Stüdyosu',
      rows: [
        { title: 'Hazır karakterler', where: 'Karakter Stüdyosu → Hazır karakterler', what: 'Tıklayın, forma dolar; «Karakteri çiz» ile 2 aday gelir, birini onaylayın.', cost: 'kota', list: CHARACTER_PRESETS.map((c) => `${c.emoji} ${c.name} (${c.group})`) },
        { title: 'Karakterli sahne çizimi', where: 'Metinden Video → karakter seçili → Karakterli sahnelerin çizimi', what: '«Ücretsiz — yapıştırma»: ortam çizilir, karakter üstüne yerleştirilir. «Sahnenin içinde»: karakterler ortamın içinde rol yaparken çizilir (~0,04 $/sahne).', cost: 'ucretli' },
      ],
    },
  ]
  return (
    <div className="space-y-2 text-[12px]">
      <section className={cn('rounded-xl border p-2.5', box)}>
        <button type="button" onClick={() => setOpen(open === 'Hızlı başlangıç' ? null : 'Hızlı başlangıç')} className="w-full text-left text-[13px] font-black">
          Hızlı başlangıç — ne yapmak istiyorsunuz?
        </button>
        {open === 'Hızlı başlangıç' ? (
          <ul className="mt-2 space-y-1.5">
            {QUICK.map((q) => (
              <li key={q.need}>
                <b>{q.need}</b>
                <span className={cn('block text-[11px]', muted)}>→ {q.go}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {items.map((g) => (
        <section key={g.group} className={cn('rounded-xl border p-2.5', box)}>
          <button type="button" onClick={() => setOpen(open === g.group ? null : g.group)} className="w-full text-left text-[13px] font-black">
            {g.group}
          </button>
          {open === g.group ? (
            <div className="mt-2 space-y-2.5">
              {g.rows.map((r) => (
                <div key={r.title}>
                  <div className="flex items-start gap-2">
                    <b className="flex-1">{r.title}</b>
                    <Badge c={r.cost} dark={dark} />
                  </div>
                  <p className={cn('text-[11px]', muted)}>{r.what}</p>
                  <p className={cn('text-[10.5px] italic', muted)}>Nerede: {r.where}</p>
                  {r.list ? (
                    <details className="mt-0.5">
                      <summary className="cursor-pointer text-[11px] font-semibold">Seçenekler ({r.list.length})</summary>
                      <ul className={cn('mt-1 list-disc space-y-0.5 pl-4 text-[11px]', muted)}>
                        {r.list.map((x) => <li key={x}>{x}</li>)}
                      </ul>
                    </details>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ))}
    </div>
  )
}
