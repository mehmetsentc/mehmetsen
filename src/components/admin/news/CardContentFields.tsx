'use client'

/** Kart içeriğinin düzenleme alanları: «Şablona gönder» paneli ve telefondaki post akışı aynı alanları kullanır. */
import { useState } from 'react'
import { cn } from '@/lib/utils'

export type CardContent = {
  kicker: string
  headline: string
  sub: string
  items: Array<{ title: string; text: string }>
  facts: Array<{ value: string; label: string }>
  score: { home: string; away: string; hs: number; as: number; note: string } | null
  weather: { place: string; temp: string; cond: string; alert: string } | null
  verdict: 'dogru' | 'yanlis' | null
  note: string
  imageUrl?: string | null
  theme?: string
  focus?: { x: number; y: number; zoom: number }
}

export const CARD_FIELD = 'w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1 text-[12px] text-[rgb(var(--color-text))]'

/** Şablonun zorunlu alanı boşsa nedeni; kart bu durumda çizilmez. */
export function cardFieldProblem(tpl: string, content: CardContent | null): string | null {
  if (!content) return null
  if (tpl === 'dogru-yanlis' && !content.verdict) return 'Cevabı seçin: doğru ya da yanlış'
  if (tpl === 'skor' && !content.score) return 'Skoru girin'
  if (tpl === 'saglik-seti' && content.items.length < 2) return 'En az 2 madde yazın'
  if (tpl === 'rakam' && content.facts.length < 2) return 'En az 2 rakam yazın'
  return null
}

const pairs = (t: string) => t.split('\n').map((l) => { const [a, ...r] = l.split('|'); return [(a ?? '').trim(), r.join('|').trim()] as const })

/** Satır satır liste. Yazılan ham metin korunur; yoksa her tuşta kırpılıp boşluk ve yeni satır yutulur. */
function LinesField<T>({ rows, value, format, parse, onChange }: { rows: number; value: T[]; format: (v: T[]) => string; parse: (t: string) => T[]; onChange: (v: T[]) => void }) {
  const [raw, setRaw] = useState(() => format(value))
  // İçerik dışarıdan değiştiyse (başka şablon) ham metin bırakılır
  const shown = format(parse(raw)) === format(value) ? raw : format(value)
  return <textarea className={CARD_FIELD} rows={rows} value={shown} onChange={(e) => { setRaw(e.target.value); onChange(parse(e.target.value)) }} />
}

export function CardContentFields({ tpl, content, set }: { tpl: string; content: CardContent; set: (p: Partial<CardContent>) => void }) {
  return (
    <>
      <label className="block">
        <span className="font-bold">Üst etiket</span>
        <input className={CARD_FIELD} value={content.kicker} maxLength={60} onChange={(e) => set({ kicker: e.target.value })} />
      </label>
      <label className="block">
        <span className="font-bold">Başlık</span>
        <textarea className={CARD_FIELD} rows={2} value={content.headline} maxLength={160} onChange={(e) => set({ headline: e.target.value })} />
      </label>
      {tpl === 'vefat' || tpl === 'dogru-yanlis' ? (
        <label className="block">
          <span className="font-bold">Alt metin</span>
          <textarea className={CARD_FIELD} rows={2} value={content.sub} maxLength={240} onChange={(e) => set({ sub: e.target.value })} />
        </label>
      ) : null}
      {tpl === 'dogru-yanlis' ? (
        <div className="flex gap-2">
          {(['dogru', 'yanlis'] as const).map((v) => (
            <button key={v} type="button" onClick={() => set({ verdict: v })} className={cn('rounded-md border px-3 py-1 font-black', content.verdict === v ? (v === 'dogru' ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-red-600 bg-red-600 text-white') : 'border-[rgb(var(--color-border))]')}>
              {v === 'dogru' ? 'DOĞRU' : 'YANLIŞ'}
            </button>
          ))}
        </div>
      ) : null}
      {tpl === 'skor' ? (
        <div className="grid grid-cols-[1fr_48px_48px_1fr] items-center gap-1.5">
          <input className={CARD_FIELD} placeholder="Ev sahibi" value={content.score?.home ?? ''} onChange={(e) => set({ score: { home: e.target.value, away: content.score?.away ?? '', hs: content.score?.hs ?? 0, as: content.score?.as ?? 0, note: content.score?.note ?? '' } })} />
          <input className={CARD_FIELD} type="number" min={0} max={99} value={content.score?.hs ?? 0} onChange={(e) => set({ score: { home: content.score?.home ?? '', away: content.score?.away ?? '', hs: Number(e.target.value), as: content.score?.as ?? 0, note: content.score?.note ?? '' } })} />
          <input className={CARD_FIELD} type="number" min={0} max={99} value={content.score?.as ?? 0} onChange={(e) => set({ score: { home: content.score?.home ?? '', away: content.score?.away ?? '', hs: content.score?.hs ?? 0, as: Number(e.target.value), note: content.score?.note ?? '' } })} />
          <input className={CARD_FIELD} placeholder="Deplasman" value={content.score?.away ?? ''} onChange={(e) => set({ score: { home: content.score?.home ?? '', away: e.target.value, hs: content.score?.hs ?? 0, as: content.score?.as ?? 0, note: content.score?.note ?? '' } })} />
        </div>
      ) : null}
      {tpl === 'hava' ? (
        <div className="grid grid-cols-3 gap-1.5">
          <input className={CARD_FIELD} placeholder="Yer" value={content.weather?.place ?? ''} onChange={(e) => set({ weather: { place: e.target.value, temp: content.weather?.temp ?? '', cond: content.weather?.cond ?? '', alert: content.weather?.alert ?? '' } })} />
          <input className={CARD_FIELD} placeholder="Sıcaklık (°C)" value={content.weather?.temp ?? ''} onChange={(e) => set({ weather: { place: content.weather?.place ?? '', temp: e.target.value, cond: content.weather?.cond ?? '', alert: content.weather?.alert ?? '' } })} />
          <input className={CARD_FIELD} placeholder="Durum" value={content.weather?.cond ?? ''} onChange={(e) => set({ weather: { place: content.weather?.place ?? '', temp: content.weather?.temp ?? '', cond: e.target.value, alert: content.weather?.alert ?? '' } })} />
        </div>
      ) : null}
      {tpl === 'rakam' ? (
        <label className="block">
          <span className="font-bold">Rakamlar (her satır: değer | açıklama)</span>
          <LinesField rows={3} value={content.facts} format={(l) => l.map((f) => `${f.value} | ${f.label}`).join('\n')} parse={(t) => pairs(t).map(([value, label]) => ({ value, label })).filter((f) => f.value).slice(0, 3)} onChange={(facts) => set({ facts })} />
        </label>
      ) : null}
      {['saglik-seti', 'mevsim-liste', 'tarim-takvimi', 'dogru-yanlis'].includes(tpl) ? (
        <label className="block">
          <span className="font-bold">Maddeler (her satır: başlık | açıklama)</span>
          <LinesField rows={5} value={content.items} format={(l) => l.map((x) => `${x.title} | ${x.text}`).join('\n')} parse={(t) => pairs(t).map(([title, text]) => ({ title, text })).filter((x) => x.title || x.text).slice(0, 8)} onChange={(items) => set({ items })} />
        </label>
      ) : null}
    </>
  )
}
