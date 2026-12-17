'use client'

/** Kart taslağı: şablonun kendi renkleriyle içerik yerleşimi. Gerçek JPEG «Kartları üret» ile sunucuda çizilir. */
import { NEWS_CARD_INFO, type NewsCardTemplate } from '@/lib/newsCards/newsCardModel'
import type { CardContent } from './useNewsCard'

export function CardDraft({ tpl, c, image, brand }: { tpl: NewsCardTemplate; c: CardContent; image?: string | null; brand: string }) {
  const i = NEWS_CARD_INFO[tpl]
  const photo = tpl === 'manset' && image
  const list = c.items.filter((x) => x.title || x.text)
  return (
    <div className="absolute inset-0 [container-type:inline-size]" style={{ background: i.bg, color: i.text }}>
      {photo ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
        </>
      ) : null}
      <div className={`relative flex h-full flex-col gap-[3cqw] p-[8cqw] ${photo ? 'justify-end text-white' : 'justify-center'}`}>
        <span className="h-[1.2cqw] w-[14cqw] shrink-0 rounded" style={{ background: i.accent }} />
        {c.kicker ? <p className="line-clamp-1 text-[3.6cqw] font-bold" style={{ color: photo ? undefined : i.accent }}>{c.kicker}</p> : null}
        <p className="line-clamp-5 text-[7cqw] font-extrabold leading-[1.15]">{c.headline || 'Başlık'}</p>
        {(tpl === 'manset' || tpl === 'vefat' || tpl === 'dogru-yanlis') && c.sub ? <p className="line-clamp-3 text-[3.8cqw] leading-snug opacity-85">{c.sub}</p> : null}
        {tpl === 'dogru-yanlis' && c.verdict ? <p className="self-start rounded-[1.5cqw] px-[4cqw] py-[1.5cqw] text-[6cqw] font-black" style={{ background: i.accent, color: i.bg }}>{c.verdict === 'dogru' ? 'DOĞRU' : 'YANLIŞ'}</p> : null}
        {tpl === 'skor' && c.score ? (
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-[3cqw] text-center"><span className="text-[4.4cqw] font-bold">{c.score.home || 'Ev sahibi'}</span><span className="text-[13cqw] font-black tabular-nums" style={{ color: i.accent }}>{c.score.hs}-{c.score.as}</span><span className="text-[4.4cqw] font-bold">{c.score.away || 'Deplasman'}</span></div>
        ) : null}
        {tpl === 'hava' && c.weather ? <div>{c.weather.temp ? <p className="mb-[2cqw] text-[18cqw] font-black leading-none" style={{ color: i.accent }}>{c.weather.temp.replace(/°.*$/, '')}°</p> : null}<p className=" text-[4.6cqw] font-semibold">{[c.weather.place, c.weather.cond].filter(Boolean).join(', ')}</p></div> : null}
        {tpl === 'rakam' ? c.facts.filter((f) => f.value).map((f, n) => <div key={n}><p className="text-[9cqw] font-black leading-none" style={{ color: i.accent }}>{f.value}</p><p className="mt-[1cqw] line-clamp-2 text-[3.4cqw] opacity-85">{f.label}</p></div>) : null}
        {tpl === 'mevsim-liste' || tpl === 'tarim-takvimi' || tpl === 'saglik-seti' || tpl === 'dogru-yanlis' ? (
          <ul className="space-y-[2cqw] text-[3.6cqw] leading-snug">
            {list.slice(0, 5).map((x, n) => <li key={n} className="flex gap-[2.5cqw]"><b style={{ color: i.accent }}>{n + 1}</b><span className="line-clamp-2"><b>{x.title}</b>{x.title && x.text ? ': ' : ''}{x.text}</span></li>)}
          </ul>
        ) : null}
        {brand ? <p className="mt-[2cqw] text-[3.4cqw] font-bold opacity-80">{brand}</p> : null}
      </div>
    </div>
  )
}
