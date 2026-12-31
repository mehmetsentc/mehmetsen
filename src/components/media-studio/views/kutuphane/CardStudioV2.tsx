'use client'

/** HABER KARTLARI — solda haber, ortada gerçek oranlı önizleme, sağda şablon ve ayarlar. Liste mantığı CardStudio'dadır. */
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { Ban, Calendar, ChevronLeft, ChevronRight, Download, ImageIcon, Images, Newspaper, Plus, RefreshCw, Share2, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { categoryLabel } from '@/lib/social/automation/match'
import { NEWS_CARD_INFO, NEWS_CARD_TEMPLATES, type NewsCardTemplate } from '@/lib/newsCards/newsCardModel'
import { StudioActions } from '../../shell/StudioActions'
import { Button, Drawer, EmptyState, ErrorState, Field, IconButton, Note, Pill, PreviewStage, SearchInput, Segmented, Skeleton, Thumb, btn } from '../../ui'
import { Workbench, type Pane } from '../../ui/Workbench'
import { CardDraft } from './CardDraft'
import { useNewsCard, type CardAspect, type NewsCardCtl } from './useNewsCard'
import { NewsContextMenu } from '@/components/media-studio/shell/NewsContextMenu'
import { NewsContextLink, isNewsDocId } from '@/components/media-studio/shell/NewsContextLink'
import { useSearchParams } from 'next/navigation'

/** Bilinmeyen kategori kimliği ham hâliyle görünmesin: hava-durumu → Hava durumu */
const catName = (id: string) => {
  const name = categoryLabel(id)
  return name === id ? id.charAt(0).toLocaleUpperCase('tr-TR') + id.slice(1).replace(/-/g, ' ') : name
}

export interface CardNews { newsId: string; title: string; category: string; city: string | null; publishedAt: number | null; imageUrl: string | null; hasVideo: boolean }
export interface CardStudioCtl {
  q: string
  setQ: (v: string) => void
  filter: string
  setFilter: (v: string) => void
  filters: ReadonlyArray<readonly [string, string]>
  items: CardNews[] | null
  error: string | null
  hasMore: boolean
  more: boolean
  onMore: () => void
  onRetry: () => void
  ago: (ts: number | null) => string
}
const SIZE: Record<CardAspect, string> = { '4:5': '1080 × 1350', '9:16': '1080 × 1920', '1:1': '1080 × 1080' }
/** Kartın katmanları: basınca sağdaki ilgili alana götürür. Olmayan yetenek (maske) açıkça söylenir. */
function Layers({ k, image }: { k: NewsCardCtl; image: string | null }) {
  const go = (id: string) => {
    const el = document.getElementById(id)
    el?.closest('details')?.setAttribute('open', '')
    el?.scrollIntoView({ block: 'center' })
    ;(el?.matches('input,textarea,button') ? el : el?.querySelector<HTMLElement>('input,textarea,button'))?.focus()
  }
  const rows: Array<[string, string, string | null]> = [
    ['Metin ve başlık', k.content?.headline || 'başlık boş', 'kart-baslik'],
    ['Kaynak görsel', image ? 'haberin görseli' : 'haberde görsel yok', null],
    ['Marka / logo', k.sig.mode === 'nahaber' ? 'Hesabın adı' : k.sig.mode === 'custom' ? 'özel imza' : 'imzasız', 'kart-imza'],
    ['Arka plan', k.tpl ? NEWS_CARD_INFO[k.tpl].label : 'şablon', 'kart-sablon'],
    ['Maskeler', 'kart şablonlarında maske yok', null],
  ]
  return (
    <div className="space-y-2 border-b border-[rgb(var(--border-subtle))] p-3">
      {rows.map(([t, d, id]) =>
        id ? <button key={t} type="button" onClick={() => go(id)} className="st-tile block w-full px-3 py-2"><span className="st-h3 block">{t}</span><span className="st-meta block truncate">{d}</span></button>
          : <div key={t} className="st-inset px-3 py-2"><span className="st-h3 block">{t}</span><span className="st-meta block">{d}</span></div>,
      )}
    </div>
  )
}
const RATIO: Record<CardAspect, number> = { '4:5': 4 / 5, '9:16': 9 / 16, '1:1': 1 }
const LISTED: NewsCardTemplate[] = ['saglik-seti', 'mevsim-liste', 'tarim-takvimi', 'dogru-yanlis']

function Rows({ label, value, max, names, onChange }: { label: string; value: ReadonlyArray<readonly [string, string]>; max: number; names: [string, string]; onChange: (v: Array<[string, string]>) => void }) {
  const rows = value.map(([a, b]): [string, string] => [a, b])
  const put = (n: number, k: 0 | 1, v: string) => onChange(rows.map((r, i): [string, string] => (i === n ? (k ? [r[0], v] : [v, r[1]]) : r)))
  return (
    <fieldset>
      <legend className="st-label">{label}</legend>
      <ul className="space-y-3">
        {rows.map((r, n) => (
          <li key={n} className="flex gap-2">
            <div className="min-w-0 flex-1 space-y-2">
              <input aria-label={`${n + 1}. ${names[0]}`} placeholder={names[0]} className="st-input" value={r[0]} onChange={(e) => put(n, 0, e.target.value)} />
              <textarea aria-label={`${n + 1}. ${names[1]}`} placeholder={names[1]} rows={2} className="st-input" value={r[1]} onChange={(e) => put(n, 1, e.target.value)} />
            </div>
            <IconButton icon={Trash2} label={`${n + 1}. satırı sil`} onClick={() => onChange(rows.filter((_, i) => i !== n))} />
          </li>
        ))}
      </ul>
      {rows.length < max ? <Button size="sm" icon={Plus} className="mt-3" onClick={() => onChange([...rows, ['', '']])}>Satır ekle</Button> : null}
    </fieldset>
  )
}

function Settings({ k }: { k: NewsCardCtl }) {
  const { content: c, tpl, info } = k
  if (!c || !tpl || !info) return <div className="space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
  const score = c.score ?? { home: '', away: '', hs: 0, as: 0, note: '' }
  const weather = c.weather ?? { place: '', temp: '', cond: '', alert: '' }
  return (
    <div className="space-y-5 p-4">
      <div id="kart-sablon" role="group" aria-label="Kart şablonu" className="grid grid-cols-3 gap-2">
        {NEWS_CARD_TEMPLATES.map((t) => {
          const i = NEWS_CARD_INFO[t]
          // Şablon ↔ haber uyumu sunucudan gelir (lib/newsCards/newsCardFit.ts): uygun olmayan şablon seçilemez.
          const blocked = k.blockedReason(t)
          return (
            <button key={t} type="button" aria-pressed={t === tpl} aria-disabled={blocked ? true : undefined} aria-describedby={blocked ? 'card-tpl-blocked' : undefined} title={blocked ?? i.desc} disabled={k.loading || k.rendering} onClick={() => (blocked ? toast.error(blocked) : t !== tpl && void k.load(t))} className={cn('st-tile flex flex-col', blocked && 'cursor-not-allowed opacity-45')}>
              <span aria-hidden="true" className="relative flex h-14 w-full shrink-0 flex-col justify-end gap-1 p-2" style={{ background: i.bg }}>
                <span className="h-1 w-5 rounded" style={{ background: i.accent }} /><span className="h-1 w-full rounded opacity-80" style={{ background: i.text }} /><span className="h-1 w-2/3 rounded opacity-50" style={{ background: i.text }} />
                {blocked ? <Ban className="absolute right-1.5 top-1.5 h-4 w-4" style={{ color: i.text }} /> : i.set ? <Images className="absolute right-1.5 top-1.5 h-4 w-4" style={{ color: i.text }} /> : null}
              </span>
              <span className="block px-2 py-1.5 text-[12px] font-semibold leading-tight">{i.label}{blocked ? <span className="block font-medium text-[rgb(var(--color-muted))]">Bu habere uygun değil</span> : t === info.suggested ? <span className="block font-medium text-[rgb(var(--st-ok))]">Önerilen</span> : null}</span>
            </button>
          )
        })}
      </div>
      {NEWS_CARD_TEMPLATES.some((t) => k.blockedReason(t)) ? (
        <div id="card-tpl-blocked" role="note" className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3 text-[13px] leading-5">
          <p className="flex items-center gap-2 font-semibold"><Ban className="h-4 w-4 shrink-0" aria-hidden="true" /> Bazı şablonlar bu haberde kapalı</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[rgb(var(--color-muted))]">
            {[...new Set(NEWS_CARD_TEMPLATES.map((t) => k.blockedReason(t)).filter((r): r is string => Boolean(r)))].map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      ) : null}
      {k.textWarnings.length ? (
        <div role="note" data-card-text-warnings className="rounded-lg border border-[rgb(var(--st-warn)/0.4)] bg-[rgb(var(--st-warn)/0.08)] p-3 text-[13px] leading-5">
          <p className="font-semibold">Metin yarım görünüyor — üretmeden önce düzeltin</p>
          <ul className="mt-1 list-disc pl-5 text-[rgb(var(--color-muted))]">{k.textWarnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      ) : null}
      {info.review ? <Note tone="warn">Hassas haber: kartı paylaşmadan önce başlığı ve metni bir editör okuyup onaylamalı. Kart kendiliğinden paylaşılmaz.</Note> : null}
      {NEWS_CARD_INFO[tpl].set ? <p className="st-meta flex items-center gap-2"><Images className="h-4 w-4" aria-hidden="true" /> Kaydırmalı set: kapak, maddeler ve kaynak ayrı karelerdir.</p> : null}
      <div><span className="st-label">Boyut</span><Segmented<CardAspect> label="Boyut" value={k.aspect} onChange={k.setAspect} options={[{ id: '4:5', label: 'Gönderi 4:5' }, { id: '1:1', label: 'Kare 1:1' }, { id: '9:16', label: 'Dikey 9:16' }]} /></div>
      <Field label="Başlık"><textarea id="kart-baslik" className="st-input" rows={3} maxLength={160} value={c.headline} onChange={(e) => k.set({ headline: e.target.value })} /></Field>
      <Field label="Üst etiket"><input className="st-input" maxLength={60} value={c.kicker} onChange={(e) => k.set({ kicker: e.target.value })} /></Field>
      {tpl === 'manset' || tpl === 'vefat' || tpl === 'dogru-yanlis' ? <Field label="Alt metin"><textarea className="st-input" rows={3} maxLength={240} value={c.sub} onChange={(e) => k.set({ sub: e.target.value })} /></Field> : null}
      {tpl === 'dogru-yanlis' ? <div><span className="st-label">Cevap</span><Segmented<'dogru' | 'yanlis' | ''> label="Cevap" value={c.verdict ?? ''} onChange={(v) => v && k.set({ verdict: v })} options={[{ id: 'dogru', label: 'Doğru' }, { id: 'yanlis', label: 'Yanlış' }]} /></div> : null}
      {tpl === 'skor' ? (
        <div className="grid grid-cols-[1fr_76px] gap-3">
          <Field label="Ev sahibi"><input className="st-input" value={score.home} onChange={(e) => k.set({ score: { ...score, home: e.target.value } })} /></Field>
          <Field label="Gol"><input type="number" min={0} max={99} className="st-input" value={score.hs} onChange={(e) => k.set({ score: { ...score, hs: Number(e.target.value) } })} /></Field>
          <Field label="Deplasman"><input className="st-input" value={score.away} onChange={(e) => k.set({ score: { ...score, away: e.target.value } })} /></Field>
          <Field label="Gol"><input type="number" min={0} max={99} className="st-input" value={score.as} onChange={(e) => k.set({ score: { ...score, as: Number(e.target.value) } })} /></Field>
        </div>
      ) : null}
      {tpl === 'hava' ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Yer"><input className="st-input" value={weather.place} onChange={(e) => k.set({ weather: { ...weather, place: e.target.value } })} /></Field>
          <Field label="Sıcaklık (°C)"><input className="st-input" value={weather.temp} onChange={(e) => k.set({ weather: { ...weather, temp: e.target.value } })} /></Field>
          <Field label="Durum" className="col-span-2"><input className="st-input" value={weather.cond} onChange={(e) => k.set({ weather: { ...weather, cond: e.target.value } })} /></Field>
        </div>
      ) : null}
      {tpl === 'rakam' ? <Rows label="Rakamlar" max={3} names={['Değer', 'Açıklama']} value={c.facts.map((f) => [f.value, f.label] as const)} onChange={(v) => k.set({ facts: v.map(([value, label]) => ({ value, label })) })} /> : null}
      {LISTED.includes(tpl) ? <Rows label="Maddeler" max={8} names={['Başlık', 'Açıklama']} value={c.items.map((x) => [x.title, x.text] as const)} onChange={(v) => k.set({ items: v.map(([title, text]) => ({ title, text })) })} /> : null}
      <details className="border-t border-[rgb(var(--border-subtle))] pt-4">
        <summary className="cursor-pointer text-[14px] font-semibold">İmza</summary>
        <div id="kart-imza" className="mt-3 space-y-3">
          <Segmented label="İmza" value={k.sig.mode} onChange={(mode) => k.setSig({ mode })} options={[{ id: 'nahaber', label: 'Hesabın adı' }, { id: 'none', label: 'İmzasız' }, { id: 'custom', label: 'Özel' }]} />
          {k.sig.mode === 'custom' ? <div className="grid grid-cols-2 gap-3"><Field label="Ad"><input className="st-input" maxLength={40} value={k.sig.name} onChange={(e) => k.setSig({ name: e.target.value })} /></Field><Field label="Kullanıcı adı"><input className="st-input" maxLength={31} placeholder="@kullanici" value={k.sig.handle} onChange={(e) => k.setSig({ handle: e.target.value })} /></Field></div> : null}
        </div>
      </details>
    </div>
  )
}

export function CardStudioV2(p: CardStudioCtl) {
  const [picked, setPicked] = useState<CardNews | null>(null)
  const [pane, setPane] = useState<Pane>('left')
  const [at, setAt] = useState(0)
  const [share, setShare] = useState(false)
  const k = useNewsCard(picked?.newsId ?? null)
  const first = p.items?.[0]
  // Haber Masasından gelen bağlantı haberi taşır (?haber=<id>): haber listede yoksa bile kartı açılır, yeniden aranmaz.
  const want = useSearchParams()?.get('haber') ?? ''
  const wanted = isNewsDocId(want) ? want : ''
  useEffect(() => {
    if (!p.items) return
    setPicked((x) => {
      if (x) return x
      if (wanted) return p.items!.find((i) => i.newsId === wanted) ?? { newsId: wanted, title: '', category: '', city: null, publishedAt: null, imageUrl: null, hasVideo: false }
      return first ?? null
    })
  }, [first, wanted, p.items])
  const urls = k.out?.urls ?? []
  const n = Math.min(at, Math.max(0, urls.length - 1))
  const render = () => void k.render().then((ok) => ok && (setAt(0), setPane('center')))

  const left = (
    <div className="p-3">
      <SearchInput value={p.q} onChange={p.setQ} placeholder="Başlık, il ya da kategori" label="Haber ara" />
      <select aria-label="Haber süzgeci" value={p.filter} onChange={(e) => p.setFilter(e.target.value)} className="st-input mt-2">{p.filters.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
      {p.items === null ? <div className="mt-3 space-y-2">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[68px]" />)}</div>
        : !p.items.length ? (p.error ? <ErrorState compact text={p.error} onRetry={p.onRetry} /> : <EmptyState compact icon={Newspaper} title="Eşleşen haber yok" />)
          : (
            <ul className="mt-3 space-y-1">
              {p.items.map((x) => (
                <li key={x.newsId}>
                  <button type="button" aria-pressed={picked?.newsId === x.newsId} onClick={() => (setPicked(x), setPane('center'))} className={cn('flex w-full items-center gap-3 rounded-lg p-2 text-left', picked?.newsId === x.newsId ? 'bg-[rgb(var(--st-info-soft))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
                    <Thumb src={x.imageUrl} icon={ImageIcon} className="h-14 w-14 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1"><span className="st-h3 line-clamp-2">{x.title}</span><span className="st-meta block truncate">{[x.category && catName(x.category), x.city, p.ago(x.publishedAt)].filter(Boolean).join(' · ')}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      {p.items && p.hasMore ? <Button className="mt-3 w-full" busy={p.more} onClick={p.onMore}>Daha fazla haber</Button> : null}
    </div>
  )

  const brand = k.sig.mode === 'nahaber' ? 'Hesabın adı' : k.sig.mode === 'custom' ? [k.sig.name, k.sig.handle].filter(Boolean).join('  ') : ''
  const middle = (x: ReactNode) => <div className="flex h-full flex-col justify-center">{x}</div>
  const center = !picked ? middle(p.items === null ? <Skeleton className="mx-auto aspect-[4/5] h-[70%]" /> : <EmptyState icon={Newspaper} title="Haber seçin" text="Kart, seçtiğiniz haberin metninden hazırlanır." />)
    : k.error ? middle(<ErrorState title="Haber okunamadı" text={k.error} onRetry={() => void k.load()} />)
      : !k.content || !k.tpl ? <div className="flex h-full items-center justify-center p-6"><Skeleton className="aspect-[4/5] h-[70%]" /></div>
        : (
          <div className="h-full p-4 max-lg:h-[62dvh]">
            <PreviewStage
              ratio={RATIO[k.aspect]}
              frameClassName="!bg-transparent"
              footer={urls.length > 1 ? (
                <div className="flex items-center gap-2"><IconButton icon={ChevronLeft} label="Önceki kare" disabled={n === 0} onClick={() => setAt(n - 1)} /><span className="text-[14px] font-semibold tabular-nums">{n + 1} / {urls.length}</span><IconButton icon={ChevronRight} label="Sonraki kare" disabled={n === urls.length - 1} onClick={() => setAt(n + 1)} /></div>
              ) : urls.length ? null : <p className="st-meta text-center">Taslak görünüm. Kesin hâli kart üretilince çizilir.</p>}
            >
              {urls[n] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={urls[n]} alt={`Kart ${n + 1}`} className="absolute inset-0 h-full w-full object-contain" />
              ) : <CardDraft tpl={k.tpl} c={k.content} image={picked.imageUrl} brand={brand} />}
              {urls.length ? null : <span className="absolute right-3 top-3"><Pill>Taslak</Pill></span>}
            </PreviewStage>
          </div>
        )

  return (
    <>
      <StudioActions><Link href="/admin/etkinlik-studyosu" prefetch={false} className={btn('secondary')}><Calendar aria-hidden="true" /> Etkinlik kartları</Link></StudioActions>
      <Workbench
        id="haber-kartlari"
        pane={pane}
        onPane={setPane}
        left={{ title: 'Katmanlar ve araçlar', content: <>{picked && k.content ? <Layers k={k} image={picked.imageUrl} /> : null}{left}</>, size: [272, 240, 440] }}
        center={{ title: 'Önizleme', content: center ? <div className="flex min-h-0 flex-1 flex-col"><p className="st-meta shrink-0 text-center font-semibold">{`Tuval • ${SIZE[k.aspect]}`}</p><div className="min-h-0 flex-1">{center}</div></div> : null }}
        right={{ title: 'Tasarım ayarları', content: (picked || p.items === null) && !k.error ? <Settings k={k} /> : <p className="st-meta p-4">Önce haber seçin.</p>, size: [328, 300, 520] }}
        footer={(
          <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-3">
            <div className="mr-auto min-w-0 max-w-full flex-1 basis-[200px] text-[13px]">
              {picked ? <p className="truncate text-[14px] font-semibold">{picked.title || k.content?.headline || 'Seçilen haber'}</p> : null}
              {picked ? <span className="flex flex-wrap gap-x-4"><NewsContextLink newsId={picked.newsId} label="Haberi aç" /><NewsContextMenu newsId={picked.newsId} current="kart" /></span> : null}
              <p className="truncate" role="status">
                {k.problem ? <span className="text-[rgb(var(--st-warn))]">{k.problem}</span> : k.info?.review || k.info?.sensitive ? <span className="text-[rgb(var(--st-warn))]">Hassas haber: yalnız sade şablonlar açık; paylaşmadan önce metni bir editör kontrol etsin.</span> : picked && k.tpl ? <span className="text-[rgb(var(--color-muted))]">{[NEWS_CARD_INFO[k.tpl].label, k.aspect, urls.length > 1 ? `${urls.length} karelik set hazır` : urls.length ? 'Kart hazır' : null].filter(Boolean).join(' · ')}</span> : null}
              </p>
            </div>
            {urls.length ? (
              <>
                <Button icon={RefreshCw} busy={k.rendering} onClick={render}>Yeniden üret</Button>
                <a href={urls[n]} target="_blank" rel="noreferrer" className={cn(btn('secondary'), 'max-sm:hidden')}><Download aria-hidden="true" /> Görseli aç</a>
                <Button variant="primary" icon={Share2} onClick={() => setShare(true)}>Paylaş</Button>
              </>
            ) : <Button variant="primary" icon={ImageIcon} busy={k.rendering} disabled={!k.content || Boolean(k.problem) || k.loading} onClick={render}>{k.tpl && NEWS_CARD_INFO[k.tpl].set ? 'Set varyantını kaydet' : 'Varyantı kaydet'}</Button>}
          </div>
        )}
      />
      <Drawer open={share && urls.length > 0} onClose={() => setShare(false)} title="Hesap seçip paylaş">
        {!k.info?.published ? <Note tone="warn">Haber yayımlanınca paylaşılabilir.</Note> : !k.info.accounts.length ? <EmptyState compact icon={Share2} title="Bağlı hesap yok" text="Yetkili olduğunuz Instagram ya da Facebook hesabı bulunamadı." /> : (
          <>
            <p className="st-text mb-3">{urls.length > 1 ? `${urls.length} kare kaydırmalı gönderi olur.` : 'Tek görsel gönderilir.'} Her hesap ayrı ayrı paylaşılır.</p>
            <ul className="divide-y divide-[rgb(var(--border-subtle))]">
              {k.info.accounts.map((a) => {
                const s = k.sharing[a.accountId]
                return (
                  <li key={a.accountId} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1"><span className="st-h3 block truncate">{a.displayName}</span><span className="st-meta block">{a.reason ?? (a.platform === 'instagram' ? 'Instagram' : 'Facebook')}</span></span>
                    <Button size="sm" busy={s === 'busy'} disabled={!a.selectable || s === 'ok'} onClick={() => void k.share(a)}>{s === 'ok' ? 'Paylaşıldı' : s === 'err' ? 'Tekrar dene' : 'Paylaş'}</Button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Drawer>
    </>
  )
}
