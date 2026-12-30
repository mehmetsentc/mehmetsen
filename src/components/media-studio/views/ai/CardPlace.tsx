'use client'

/** «Ekran kartı» seçimi: bu aracın kartını bulma, onaylayıp açma, süresini görme ve kapatma. Kart yalnız buradaki onay düğmesiyle açılır. */
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Cpu, Power, Search } from 'lucide-react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { CARDS, IDLE_CHOICES, isCardOn, type CardInfo, type CardKind, type CardView, type IdleMinutes, type PlannedOffer } from '@/lib/aiStudio/cardRules'
import { formatDuration } from '@/lib/aiStudio/model'
import { cn } from '@/lib/utils'
import { Button, Field, Note, Segmented, Toggle } from '../../ui'

export type CardChoice = { kind: CardKind | null; view: CardView | null }
const usd = (n: number, digits = 2) => `${n.toFixed(digits).replace('.', ',')} $`
const LABEL: Record<CardInfo['status'], string> = { kapali: 'Kapalı', kiralaniyor: 'Kiralanıyor', aciliyor: 'Hazırlanıyor', hazir: 'Hazır', kapaniyor: 'Siliniyor' }
export const cardLabel = (c: CardChoice) => (!c.kind ? 'Bu araçta yok' : !c.view ? 'Okunamadı' : LABEL[c.view.cards[c.kind].status])
/** Seçilen kartta neden üretilemiyor? Hazırlanan karta iş gönderilebilir; sırada bekler. */
export function cardBlock(c: CardChoice): string | null {
  if (!c.kind) return 'Bu araç ekran kartında çalışmıyor; başka bir üretim yeri seçin.'
  if (!c.view) return 'Ekran kartının durumu okunamadı.'
  const s = c.view.cards[c.kind].status
  return isCardOn({ status: s }) ? null : s === 'kapaniyor' ? 'Kart siliniyor; bitince yenisini açabilirsiniz.' : `${CARDS[c.kind].name} kapalı; önce kartı açın.`
}

const LIMITS = [0.5, 1, 2, 3, 5]
const IDLE = IDLE_CHOICES.map((n) => ({ id: String(n), label: `${n} dk` }))
const shell = 'mt-2 space-y-3 rounded-[14px] bg-[rgb(var(--color-surface))] p-3 text-[13px] text-[rgb(var(--color-body))]'
/** `onError` verilirse hata geçici uyarı yerine çağırana gider. */
type Post = (body: Record<string, unknown>, label: string, onError?: (message: string) => void) => Promise<Record<string, unknown> | null>

function OpenForm({ kind, block, info, busy, post }: { kind: CardKind; block: string | null; info: CardInfo; busy: string | null; post: Post }) {
  const spec = CARDS[kind]
  const [maxUsd, setMaxUsd] = useState(kind === 'video' ? 2 : 1)
  const [idle, setIdle] = useState<IdleMinutes>(10)
  const [once, setOnce] = useState(false)
  const [found, setFound] = useState<{ offers: PlannedOffer[]; credit: number | null } | null>(null)
  const [pick, setPick] = useState<number | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Süre tutara göre hesaplanır; tutar değişince eski liste geçersizdir.
  useEffect(() => (setFound(null), setPick(null)), [maxUsd])
  const offer = found?.offers.find((o) => o.offerId === pick) ?? null
  const search = async () => {
    setSearching(true)
    setError(null)
    setPick(null)
    const r = await reelsCall<{ offers: PlannedOffer[]; credit: number | null }>('POST', '/api/admin/ai-studio', { action: 'card-offers', kind, maxUsd })
    setSearching(false)
    if (r.ok) setFound(r.data)
    else (setFound(null), setError(r.error))
  }
  const rent = async () => {
    if (!offer) return
    setError(null)
    await post({ action: 'card-rent', kind, offerId: offer.offerId, usdPerHr: offer.usdPerHr, maxUsd, idleMinutes: idle, closeAfterJob: once }, 'card-rent', (m) => setError(`Kart açılamadı: ${m}`))
    // Sonuç ne olursa olsun ilan bir kez kullanılır; yeniden denemek için yeniden aranır.
    setFound(null)
    setPick(null)
  }
  return (
    <>
      <p><span className="font-medium text-[rgb(var(--color-text))]">{spec.name}: {spec.model}</span><span className="block">{spec.tier}, yalnız bu iş için. Hazırlanması yaklaşık {formatDuration(spec.setupMs / 1000)}.</span></p>
      {info.error ? <Note tone="err">{info.error}</Note> : info.last ? <p>Son kart kapandı: {info.last.reason.toLocaleLowerCase('tr-TR')}, yaklaşık {usd(info.last.usd)}.</p> : null}
      {block ? <Note tone="warn">{block} <Link href="/admin/api-merkezi/ai-servisleri" className="st-link text-[13px]">API Merkezi</Link></Note> : null}
      <Field label="En çok harcama" htmlFor="kart-tutar"><select id="kart-tutar" value={maxUsd} onChange={(e) => setMaxUsd(Number(e.target.value))} className="st-input !bg-[rgb(var(--color-bg))]">{LIMITS.map((n) => <option key={n} value={n}>{usd(n)}</option>)}</select></Field>
      <Field label="İş yoksa kapansın"><Segmented label="İş yoksa kapansın" value={String(idle)} onChange={(v) => setIdle(Number(v) as IdleMinutes)} options={IDLE} /></Field>
      <Toggle checked={once} onChange={setOnce} label="İşler bitince hemen kapat" />
      {error ? <Note tone="err">{error}</Note> : null}
      {found ? (
        found.offers.length ? (
          <div role="radiogroup" aria-label="Kart" className="-mx-1.5">
            {found.offers.map((o) => (
              <button key={o.offerId} type="button" role="radio" aria-checked={o.offerId === pick} onClick={() => setPick(o.offerId)} className="flex min-h-[52px] w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left hover:bg-[rgb(var(--st-hover))]">
                <span aria-hidden="true" className={cn('h-4 w-4 shrink-0 rounded-full', o.offerId === pick ? 'border-[5px] border-[rgb(var(--st-accent))]' : 'border-2 border-[rgb(var(--border-strong))]')} />
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium text-[rgb(var(--color-text))]">{o.gpuName}, {o.gpuRamGb} GB</span><span className="block text-[12.5px] leading-4 text-[rgb(var(--color-muted))]"><span className="block">Yaklaşık {formatDuration(o.setupMs / 1000)} içinde hazır</span>{o.place}, en çok {formatDuration(o.lifeMs / 1000)} açık kalır</span></span>
                <span className="shrink-0 text-right text-[12.5px] leading-4 tabular-nums"><span className="block text-[rgb(var(--color-text))]">{usd(o.usdPerHr)} / saat</span><span className="block text-[rgb(var(--color-muted))]">+ {usd(o.trafficUsd)} indirme</span></span>
              </button>
            ))}
          </div>
        ) : <p>Bu tutara uygun kart yok. Tutarı artırın ya da biraz sonra yeniden arayın.</p>
      ) : null}
      {found && found.credit !== null ? <p>Vast.ai bakiyesi {usd(found.credit)}</p> : null}
      {offer ? <Button variant="primary" icon={Power} busy={busy === 'card-rent'} disabled={!!busy || !!block} onClick={() => void rent()} className="w-full">Kartı aç, en çok {usd(maxUsd)}</Button> : null}
      <Button icon={Search} busy={searching} disabled={!!busy} onClick={() => void search()} className="w-full">{found ? 'Yeniden ara' : 'Uygun kartları göster'}</Button>
      <p className="st-meta">Hızlı hazırlanan kartlar üsttedir; süreler tahmindir. Aramak ücretsizdir. Kart, siz «Kartı aç» deyince kiralanır.</p>
    </>
  )
}

function OpenCard({ kind, info, busy, post }: { kind: CardKind; info: CardInfo; busy: string | null; post: Post }) {
  const closing = info.status === 'kapaniyor'
  const rows: Array<[string, string]> = [
    ['Kart', `${info.gpuName ?? '—'}, ${usd(info.usdPerHr)} / saat`],
    ['Harcanan', `yaklaşık ${usd(info.spentUsd)} / en çok ${usd(info.maxUsd)}`],
    ...(closing ? [] : [['Kalan süre', `en çok ${formatDuration(Math.max(0, info.endsAt - Date.now()) / 1000)}`] as [string, string]]),
  ]
  return (
    <>
      <p role="status"><span className="font-medium text-[rgb(var(--color-text))]">{CARDS[kind].name}: {LABEL[info.status].toLocaleLowerCase('tr-TR')}</span>{info.stage ? <span className="block">{info.stage}</span> : null}{closing && info.closeReason ? <span className="block">{info.closeReason}</span> : null}</p>
      {info.stuck ? <Note tone="err">Kartın silindiği doğrulanamadı; ücret işliyor olabilir. Vast.ai → Instances sayfasından denetleyin. Silme yinelenmeye devam ediyor.</Note> : closing ? <p>Vast.ai silindiğini bildirince «Kapalı» yazar.</p> : null}
      <dl className="space-y-1">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt>{k}</dt><dd className="text-right tabular-nums text-[rgb(var(--color-text))]">{v}</dd></div>)}</dl>
      {closing ? null : (
        <>
          <Field label="İş yoksa kapansın"><Segmented label="İş yoksa kapansın" value={String(info.idleMinutes)} onChange={(v) => void post({ action: 'card-set', kind, idleMinutes: Number(v) }, 'card-set')} options={IDLE} /></Field>
          <Toggle checked={info.closeAfterJob} disabled={!!busy} onChange={(v) => void post({ action: 'card-set', kind, closeAfterJob: v }, 'card-set')} label="İşler bitince hemen kapat" />
        </>
      )}
      <Button variant="danger" icon={Power} busy={busy === 'card-stop'} disabled={!!busy} onClick={() => void post({ action: 'card-stop', kind }, 'card-stop')} className="w-full">{closing ? 'Silmeyi yeniden dene' : 'Hemen kapat'}</Button>
    </>
  )
}

export function CardPlace({ choice, busy, post }: { choice: CardChoice; busy: string | null; post: Post }) {
  const { kind, view } = choice
  // Başka araç için açılmış kart burada da görünür: açık unutulmasın.
  const others = view ? (Object.keys(CARDS) as CardKind[]).filter((k) => k !== kind && view.cards[k].status !== 'kapali') : []
  return (
    <div className={shell}>
      {!kind || !view ? <p>{cardBlock(choice)}</p> : view.cards[kind].status === 'kapali' ? <OpenForm key={kind} kind={kind} block={view.block} info={view.cards[kind]} busy={busy} post={post} /> : <OpenCard kind={kind} info={view.cards[kind]} busy={busy} post={post} />}
      {others.map((k) => <div key={k} className="flex items-center gap-2 border-t border-[rgb(var(--color-border))] pt-3"><Cpu className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1">{CARDS[k].name} da açık, yaklaşık {usd(view!.cards[k].spentUsd)}</span><Button size="sm" variant="danger" disabled={!!busy} onClick={() => void post({ action: 'card-stop', kind: k }, 'card-stop')}>Kapat</Button></div>)}
    </div>
  )
}
