'use client'

/** Hesap seç → onayla → gönder → sonuç. Kurallar ve gönderim ManualShareFlow'dadır. */
import { ORIGINAL_HINT, ORIGINAL_OVERLAY_ID } from '@/lib/reels/originalOverlayRules'
import { CalendarClock, Loader2, RotateCcw, Send } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, type ReactNode } from 'react'
import { Button, Field, Note, Segmented, btn } from '../../ui'
import { SHARE_SKIN } from './skin'

type Lang = 'tr' | 'en' | 'ru' | 'de'
type Sig = { mode: 'nahaber' | 'none' | 'custom'; name: string; handle: string }
export interface ShareFlowCtl {
  stage: 'pick' | 'text' | 'confirm' | 'sending' | 'result'
  setStage: (s: 'pick' | 'confirm') => void
  onClose: () => void
  title: string
  modeText: string
  isVideo: boolean
  savedVideo: boolean
  count: number
  labels: string[]
  picker: ReactNode
  /** YENİDEN GÖNDER: yayımlanmış hesaplara ikinci kez gönderme anahtarı */
  republish?: { on: boolean; set: (v: boolean) => void }
  /** gönderi kartı stili (yalnız görselli gönderi) */
  post: { styles: Array<{ id: string; label: string }>; style: string; setStyle: (v: string) => void; aspects: string[]; aspect: string; setAspect: (v: string) => void } | null
  /** seslendirme metni: `inline` ise ilk ekranda, değilse ayrı adımda */
  text: { box: ReactNode; summary: ReactNode; blocked: boolean; inline: boolean; next: () => void; back: () => void } | null
  summary: { loading: boolean; edit: () => void } | null
  styles: Array<{ id: string; label: string }> | null
  style: string
  setStyle: (v: string) => void
  lang: Lang
  setLang: (l: Lang) => void
  eligible: number
  sendAll: (() => void) | null
  music: 'on' | 'off'
  setMusic: (v: 'on' | 'off') => void
  sig: Sig
  setSig: (s: Sig) => void
  when: 'now' | 'plan'
  setWhen: (v: 'now' | 'plan') => void
  date: string
  minDate: string
  setDate: (v: string) => void
  time: string
  setTime: (v: string) => void
  slots: Array<{ label: string; pick: () => void }>
  planErr: string | null
  planText: string
  confirm: () => void
  sendingText: string
  planned: { text: string; count: number; rejected: string[] } | null
  result: { tone: 'neutral' | 'warn' | 'err'; headline: string; notice: string | null; rows: ReactNode; uncertain: boolean; retryable: boolean } | null
  retryCount: number
  retry: () => void
}
const full = 'w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1.5'

export function ShareFlowV2({ c }: { c: ShareFlowCtl }) {
  const top = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  // aşama değişince panel başa döner; onay özeti kaydırılmış açılmaz
  useEffect(() => {
    if (first.current) first.current = false
    else top.current?.scrollIntoView({ block: 'start' })
  }, [c.stage])
  return (
    <div ref={top} className="scroll-mt-4">
      <ShareStages c={c} />
    </div>
  )
}

function ShareStages({ c }: { c: ShareFlowCtl }) {
  if (c.stage === 'sending') return <div role="status" className="flex gap-3 py-6"><Loader2 className="h-5 w-5 shrink-0 animate-spin text-[rgb(var(--color-brand))]" aria-hidden="true" /><p className="text-[14px]">{c.sendingText}</p></div>
  if (c.stage === 'result' && c.planned)
    return (
      <div className="space-y-3">
        <Note><p className="font-semibold">{c.planned.count} hesap için planlandı</p><p>{c.planned.text}, Türkiye saati</p></Note>
        {c.planned.rejected.length ? <Note tone="warn">Planlanmayan: {c.planned.rejected.join(' · ')}</Note> : null}
        <div className="flex gap-2"><Link href="/admin/planlananlar" className={btn('secondary')}>Planlananları aç</Link><Button variant="ghost" onClick={c.onClose}>Kapat</Button></div>
      </div>
    )
  if (c.stage === 'result' && c.result)
    return (
      <div className="space-y-3">
        <Note tone={c.result.tone}><p className="font-semibold">{c.result.headline}</p>{c.result.notice ? <p>{c.result.notice}</p> : null}</Note>
        <div className={SHARE_SKIN}>{c.result.rows}</div>
        {c.result.uncertain ? <p className="st-meta">Belirsiz sonuçlar otomatik tekrar edilmez. <Link href="/admin/social/shares" className="st-link">Sonucu belirsiz paylaşımlar</Link></p> : null}
        <div className="flex flex-wrap gap-2">
          {c.result.retryable ? <Button icon={RotateCcw} disabled={!c.retryCount} onClick={c.retry}>{c.retryCount ? `${c.retryCount} hedefi yeniden dene` : 'Yeniden denenecekleri seçin'}</Button> : null}
          <Button variant="ghost" onClick={c.onClose}>Kapat</Button>
        </div>
      </div>
    )
  if (c.stage === 'text' && c.text)
    return (
      <div className="space-y-4">
        <div className={SHARE_SKIN}>{c.text.box}</div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => c.setStage('pick')}>Geri</Button>
          <Button variant="primary" disabled={c.text.blocked} onClick={() => c.setStage('confirm')}>Metni onayla</Button>
        </div>
      </div>
    )
  if (c.stage === 'confirm')
    return (
      <div aria-label="Yayın onayı" className="space-y-4">
        <div>
          <h3 className="st-h2">Yayın onayı</h3>
          <p className="mt-1 text-[14px] font-medium">{c.title}</p>
          <p className="st-meta">{c.modeText}</p>
        </div>
        <div className="st-inset p-3"><p className="mb-1 text-[13px] font-semibold">{c.count} hedef hesap</p><ul className="st-scroll max-h-40 space-y-1 overflow-y-auto text-[13px]">{c.labels.map((l) => <li key={l}>{l}</li>)}</ul></div>
        {c.text ? <div className={SHARE_SKIN}>{c.text.summary}</div> : null}
        {c.isVideo && !c.savedVideo ? (
          <>
            {c.style === ORIGINAL_OVERLAY_ID ? <p className="st-meta">{ORIGINAL_HINT}</p> : <div><span className="st-label">Videoda müzik</span><Segmented label="Videoda müzik" options={[{ id: 'on', label: 'Müzikli' }, { id: 'off', label: 'Müziksiz' }]} value={c.music} onChange={c.setMusic} className={full} /></div>}
            <div>
              <span className="st-label">İmza</span>
              <Segmented<Sig['mode']> label="İmza" options={[{ id: 'nahaber', label: 'NaHaber' }, { id: 'none', label: 'İmzasız' }, { id: 'custom', label: 'Özel' }]} value={c.sig.mode} onChange={(mode) => c.setSig({ ...c.sig, mode })} className={full} />
              {c.sig.mode === 'custom' ? <div className="mt-2 grid grid-cols-2 gap-2"><input aria-label="İmza adı" value={c.sig.name} maxLength={40} onChange={(e) => c.setSig({ ...c.sig, name: e.target.value })} placeholder="Ad" className="st-input" /><input aria-label="İmza hesabı" value={c.sig.handle} maxLength={31} onChange={(e) => c.setSig({ ...c.sig, handle: e.target.value })} placeholder="@kullanici" className="st-input" /></div> : null}
              {c.sig.mode !== 'nahaber' ? <p className="st-meta mt-1.5">Bu imzayla ayrı video üretilir; NaHaber logosu ve bağlantısı olmaz.</p> : null}
            </div>
          </>
        ) : null}
        <div>
          <span className="st-label">Zaman</span>
          <Segmented label="Ne zaman paylaşılsın" options={[{ id: 'now', label: 'Hemen', icon: Send }, { id: 'plan', label: 'Planla', icon: CalendarClock }]} value={c.when} onChange={c.setWhen} className={full} />
          {c.when === 'plan' ? (
            <div className="mt-3 space-y-2">
              <div className="grid grid-cols-2 gap-2"><Field label="Tarih"><input type="date" value={c.date} min={c.minDate} onChange={(e) => c.setDate(e.target.value)} className="st-input" /></Field><Field label="Saat"><input type="time" step={300} value={c.time} onChange={(e) => c.setTime(e.target.value)} className="st-input" /></Field></div>
              <div className="flex flex-wrap gap-2">{c.slots.map((s) => <button key={s.label} type="button" onClick={s.pick} className="st-chip !h-9">{s.label}</button>)}</div>
              {c.planErr ? <Note tone="err">{c.planErr}</Note> : <p className="st-meta">{c.planText}</p>}
            </div>
          ) : null}
        </div>
        <p className="st-meta">Her hesap ayrı yayımlanır. Haber bir hesapta zaten yayımlandıysa oraya tekrar gönderilmez.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => (c.text ? c.text.back() : c.setStage('pick'))}>Geri</Button>
          <Button variant="primary" icon={c.when === 'plan' ? CalendarClock : Send} disabled={c.when === 'plan' && !!c.planErr} onClick={c.confirm}>{c.when === 'plan' ? `${c.count} hesap için planla` : `${c.count} hesapta paylaş`}</Button>
        </div>
      </div>
    )
  return (
    <div className="space-y-4">
      {c.summary ? (
        <div className="st-inset p-3">
          <div className="flex items-center justify-between"><p className="text-[13px] font-semibold">Paylaşılacak hesaplar · {c.count}</p><Button size="sm" variant="ghost" onClick={c.summary.edit}>Değiştir</Button></div>
          {c.labels.length ? <ul className="space-y-1 text-[13px]">{c.labels.map((l) => <li key={l}>{l}</li>)}</ul> : <p className="st-meta">{c.summary.loading ? 'Hesaplar yükleniyor' : 'Hesap seçilmedi'}</p>}
        </div>
      ) : null}
      {c.republish && !c.summary ? (
        <label className="flex items-start gap-2 text-[13px]">
          <input type="checkbox" className="mt-1" checked={c.republish.on} onChange={(e) => c.republish!.set(e.target.checked)} />
          <span><span className="font-semibold">Daha önce paylaşılan hesaplara yeniden gönder</span><br /><span className="st-meta">Hatalı video düzeltildiğinde. Yayımlanmış hesaplar seçilebilir olur; sonucu belirsiz olanlar yine engellidir.</span></span>
        </label>
      ) : null}
      <div hidden={!!c.summary} className={SHARE_SKIN}>{c.picker}</div>
      {c.post ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Kart stili"><select value={c.post.style} onChange={(e) => c.post!.setStyle(e.target.value)} className="st-input">{c.post.styles.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
          <Field label="Oran"><select value={c.post.aspect} onChange={(e) => c.post!.setAspect(e.target.value)} className="st-input">{c.post.aspects.map((a) => <option key={a}>{a}</option>)}</select></Field>
        </div>
      ) : null}
      {c.isVideo && c.savedVideo ? <p className="st-meta">Kayıtlı video olduğu gibi paylaşılır; yeniden üretilmez.</p> : null}
      {c.styles ? <Field label="Video tarzı" hint={c.style === 'auto' ? 'Otomatikte tarz, haberin video ve fotoğraflarına göre seçilir.' : c.style === ORIGINAL_OVERLAY_ID ? ORIGINAL_HINT : undefined}><select value={c.style} onChange={(e) => c.setStyle(e.target.value)} className="st-input">{c.styles.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field> : null}
      {c.isVideo && !c.savedVideo ? <div><span className="st-label">Video dili</span><Segmented<Lang> label="Video dili" options={[{ id: 'tr', label: 'Türkçe' }, { id: 'en', label: 'English' }, { id: 'ru', label: 'Русский' }, { id: 'de', label: 'Deutsch' }]} value={c.lang} onChange={c.setLang} className={full} /></div> : null}
      {c.text?.inline ? <div className={SHARE_SKIN}>{c.text.box}</div> : null}
      <Button variant="primary" className="w-full" disabled={!c.count || (!!c.text?.inline && c.text.blocked)} onClick={() => (c.text ? c.text.next() : c.setStage('confirm'))}>{c.count ? `Devam: ${c.count} hesap` : 'Hesap seçin'}</Button>
      {c.sendAll && c.eligible > 0 ? (
        <details>
          <summary className="cursor-pointer text-[14px] font-medium">Toplu gönderim</summary>
          <p className="st-meta my-2">Uygun bütün hesaplara varsayılan ayarlarla, onay adımı olmadan hemen gönderir.</p>
          <Button icon={Send} onClick={c.sendAll}>Tek tuşla {c.eligible} hesaba gönder</Button>
        </details>
      ) : null}
    </div>
  )
}
