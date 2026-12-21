'use client'

/**
 * KAYDIRMALI VİDEO GÖNDERİ (18 Ara 2026): haberin videoları kendi sesleriyle, NaHaber filigranlı 4:5 kareler
 * olarak tek Instagram gönderisinde. Önce kareler hazırlanıp gösterilir; hesaplar seçilir; satır içi onaydan
 * sonra her hesaba ayrı ayrı gönderilir. Sonucu belirsiz kalan gönderi kendiliğinden yeniden gönderilmez.
 */
import { useEffect, useState } from 'react'
import { CheckCircle2, Images, Send } from 'lucide-react'
import { reelsCall, runReelJob } from '@/components/admin/social/reelsApi'
import { Button, EmptyState, ErrorState, Note, Pill, Skeleton } from '../../ui'

type Account = { accountId: string; platform: string; displayName: string | null; username: string | null; selectable: boolean; reason: string | null; /** UI-OS-1 */ matchReason?: string | null }
type Slide = { kind: 'video' | 'image'; url: string; seconds: number | null }
type Row = { accountId: string; name: string; state: 'ok' | 'uncertain' | 'err'; text: string }
const PATH = '/api/admin/social/reels/share'
const nameOf = (a: Account) => (a.username ? `@${a.username}` : a.displayName || 'Instagram hesabı')

export function CarouselShareV2({ newsId }: { newsId: string }) {
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [slides, setSlides] = useState<Slide[] | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [prepErr, setPrepErr] = useState<string | null>(null)
  const [sel, setSel] = useState<string[]>([])
  const [ask, setAsk] = useState(false)
  const [sending, setSending] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)

  const load = () => {
    setLoadErr(null)
    setAccounts(null)
    void reelsCall<{ accounts: Account[] }>('GET', `${PATH}?newsId=${encodeURIComponent(newsId)}&format=carousel`).then((r) => (r.ok ? setAccounts(r.data.accounts) : setLoadErr(r.error)))
  }
  useEffect(load, [newsId])

  const prepare = async () => {
    setPreparing(true)
    setPrepErr(null)
    const r = await runReelJob(PATH, { newsId, format: 'carousel', prepare: true })
    setPreparing(false)
    if (!r.ok) return setPrepErr(r.error)
    const out = r.job.result as { slides?: Slide[]; notice?: string | null } | null
    setSlides(out?.slides ?? [])
    setNotice(out?.notice ?? null)
  }

  const send = async () => {
    setAsk(false)
    const list = (accounts ?? []).filter((a) => sel.includes(a.accountId))
    const out: Row[] = []
    for (const [i, a] of list.entries()) {
      setSending(`${i + 1}/${list.length} · ${nameOf(a)} gönderiliyor (Instagram videoları işlerken birkaç dakika sürebilir)`)
      const j = await runReelJob(PATH, { newsId, format: 'carousel', accountId: a.accountId, async: true })
      const d = j.ok ? (j.job.result as { result?: { reason?: string; reel?: { instagram?: { success?: boolean; error?: string; ledgerStatus?: string } } } } | null) : null
      const ig = d?.result?.reel?.instagram
      const uncertain = !!ig && !ig.success && /uncertain/i.test(ig.ledgerStatus ?? '')
      out.push(
        !j.ok ? { accountId: a.accountId, name: nameOf(a), state: 'err', text: j.error }
        : ig?.success ? { accountId: a.accountId, name: nameOf(a), state: 'ok', text: 'Yayımlandı' }
        : uncertain ? { accountId: a.accountId, name: nameOf(a), state: 'uncertain', text: 'Sonuç belirsiz: Instagram’da kontrol edin, yeniden gönderilmedi' }
        : { accountId: a.accountId, name: nameOf(a), state: 'err', text: ig?.error ?? d?.result?.reason ?? 'Gönderilemedi' },
      )
      setRows([...out])
    }
    setSending(null)
    setSel([])
  }

  const ig = (accounts ?? []).filter((a) => a.platform === 'instagram')
  return (
    <div className="space-y-4">
      <Note>Haberin videoları kendi sesleriyle, NaHaber filigranlı 4:5 kareler olur; ilk karede başlık yazar. Haberde tek video varsa fotoğrafları eklenir. Yalnız Instagram (Facebook ve Threads videolu kaydırmalı gönderiyi API’den kabul etmiyor). Ücretli işlem yok.</Note>

      {slides === null ? (
        <div className="space-y-2">
          <Button variant="primary" icon={Images} busy={preparing} onClick={() => void prepare()}>{preparing ? 'Kareler hazırlanıyor…' : 'Kareleri hazırla ve önizle'}</Button>
          {prepErr ? <Note tone="err">{prepErr}</Note> : null}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="st-label">{slides.length} kare · {slides.filter((s) => s.kind === 'video').length} video</p>
          <div className="flex snap-x gap-2 overflow-x-auto pb-1">
            {slides.map((s, i) => (
              <div key={s.url} className="w-[160px] shrink-0 snap-start">
                <div className="aspect-[4/5] overflow-hidden rounded-lg bg-black">
                  {s.kind === 'video' ? <video src={s.url} controls playsInline preload="metadata" className="h-full w-full object-contain" /> : <img src={s.url} alt="" className="h-full w-full object-contain" />}
                </div>
                <p className="st-meta mt-1">{i + 1}. {s.kind === 'video' ? `video${s.seconds ? ` · ${Math.round(s.seconds)} sn` : ''}` : 'fotoğraf'}</p>
              </div>
            ))}
          </div>
          {notice ? <Note tone="warn">{notice}</Note> : null}
        </div>
      )}

      {loadErr ? <ErrorState compact text={loadErr} onRetry={load} /> : accounts === null ? <Skeleton className="h-24" /> : !ig.length ? (
        <EmptyState compact icon={Images} title="Instagram hesabı yok" text="Bu haber için kullanabileceğiniz Instagram hesabı bulunamadı." />
      ) : (
        <fieldset className="space-y-1.5" disabled={!!sending}>
          <legend className="st-label mb-1">Instagram hesapları</legend>
          {ig.map((a) => (
            <label key={a.accountId} className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" disabled={!a.selectable} checked={sel.includes(a.accountId)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, a.accountId] : s.filter((x) => x !== a.accountId)))} />
              <span className={a.selectable ? '' : 'opacity-60'}>{nameOf(a)}</span>
              {!a.selectable && a.reason ? <span className="st-meta">· {a.reason}</span> : null}
              {a.selectable && a.matchReason ? <span className="st-meta">· Uygun: {a.matchReason}</span> : null}
            </label>
          ))}
        </fieldset>
      )}

      {sending ? <Note>{sending}</Note> : ask ? (
        <div className="space-y-2 rounded-lg border border-[rgb(var(--color-border))] p-3">
          <p className="text-[14px]">{sel.length} Instagram hesabında {slides?.length ?? 0} karelik kaydırmalı video gönderi yayımlanacak. Emin misiniz?</p>
          <div className="flex gap-2"><Button variant="primary" icon={Send} onClick={() => void send()}>Evet, gönder</Button><Button variant="ghost" onClick={() => setAsk(false)}>Vazgeç</Button></div>
        </div>
      ) : (
        <Button variant="primary" icon={Send} disabled={!slides || slides.length < 2 || !sel.length} onClick={() => setAsk(true)}>Gönder{sel.length ? ` (${sel.length} hesap)` : ''}</Button>
      )}

      {rows?.length ? (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.accountId} className="flex flex-wrap items-center gap-2 text-[14px]">
              <Pill tone={r.state === 'ok' ? 'ok' : r.state === 'uncertain' ? 'warn' : 'err'} icon={r.state === 'ok' ? CheckCircle2 : undefined}>{r.name}</Pill>
              <span>{r.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
