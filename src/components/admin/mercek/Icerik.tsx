'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, Check as CheckIcon, Film, X } from 'lucide-react'
import { date, num } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Check, Confirm, F, FIELD, Modal, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { LABEL_TEXT, STATE_LABEL, VOICE_PROFILE_IDS, type ContentState } from '@/lib/mercek/config'
import { STUDIO } from '@/lib/mercek/steps'
import { cn } from '@/lib/utils'
import { H, type Ctx } from './Arastirma'
import { ShotList } from './Senaryo'
import { api, blobUrl, saveAs, stateTone, type ContentDetail, AREA } from './client'

const MUTED = 'text-[rgb(var(--color-muted))]'
const BOX = 'min-w-0 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]'
const editable = (c: ContentDetail['content']) => !c.newsId && !['PUBLISHED', 'ARCHIVED'].includes(c.state)

export function Editor({ c, ctx, back, opening }: { c: ContentDetail; ctx: Ctx; back: () => void; opening: boolean }) {
  const { run, busy, locked, s, d } = ctx
  const x = c.content
  const [f, setF] = useState({ title: x.title, spot: x.spot, body: x.body })
  const [ask, setAsk] = useState('')
  const [old, setOld] = useState<number | null>(null)
  const dirty = f.title !== x.title || f.spot !== x.spot || f.body !== x.body
  const can = editable(x) && !locked
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const video = x.group === 'VIDEO'
  const text = (
    <div className={cn(BOX, 'space-y-4 p-5 sm:p-6')}>
      <div className="flex flex-wrap items-center justify-between gap-2"><button type="button" onClick={back} className={cn('inline-flex items-center gap-1 text-sm', MUTED)}><ArrowLeft className="h-4 w-4" aria-hidden />Bütün metinler</button><span className="flex flex-wrap items-center gap-2 text-xs"><Badge tone="mute">{LABEL_TEXT[x.label]}</Badge><span className={MUTED}>{x.typeName} · sürüm {x.revision}</span><Badge tone={stateTone(x.state)}>{STATE_LABEL[x.state]}</Badge></span></div>
      {x.meta.warnings?.length ? <section aria-label="Kontrol etmeniz gerekenler" className="rounded-xl bg-amber-500/10 p-3 text-sm"><h3 className="font-semibold">Kontrol etmeniz gerekenler</h3><ul className="mt-1 list-disc space-y-1 pl-5">{x.meta.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></section> : null}
      {x.stateReason ? <p className="text-sm text-amber-700 dark:text-amber-300">{x.stateReason}</p> : null}
      <F label="Başlık"><input className={cn(FIELD, 'text-base font-semibold')} readOnly={!can} maxLength={240} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></F>
      {x.meta.alternativeTitles?.length && can ? <div className="flex flex-wrap gap-1.5">{x.meta.alternativeTitles.map((t) => <button key={t} type="button" onClick={() => setF({ ...f, title: t })} className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1 text-left text-xs hover:bg-slate-500/10">{t}</button>)}</div> : null}
      {video ? null : <F label="Spot"><textarea rows={2} className={AREA} readOnly={!can} maxLength={600} value={f.spot} onChange={(e) => setF({ ...f, spot: e.target.value })} /></F>}
      <F label={video ? 'Seslendirme metni' : 'Metin'} hint={video ? `${num(f.body.length, 0)} karakter` : `${num(f.body.split(/\s+/).filter(Boolean).length, 0)} sözcük. Ara başlık için satıra ## ile başlayın.`}><textarea rows={video ? 12 : 22} className={cn(AREA, 'text-[15px] leading-relaxed')} readOnly={!can} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></F>
      {can ? <div className="flex flex-wrap items-center gap-3"><Btn kind="primary" busy={busy} disabled={!dirty} onClick={() => void run(() => api('PATCH', `contents/${x.id}`, { revision: x.revision, ...f }), 'Kaydedildi')}>Kaydet</Btn>{dirty && x.state === 'APPROVED' ? <span className="text-sm text-amber-700 dark:text-amber-300">Kaydederseniz onay düşer.</span> : null}</div> : <p className={cn('text-sm', MUTED)}>{x.newsId ? 'Haber Masası’na aktarıldı; bundan sonra orada düzenlenir.' : 'Bu içerik düzenlenemez.'}</p>}
      {can ? <form className="space-y-2 border-t border-[rgb(var(--color-border))] pt-4" onSubmit={(e) => { e.preventDefault(); void run(() => api('POST', `contents/${x.id}/revise`, { instruction: ask })) }}><F label="AI’dan düzeltme iste" hint={dirty ? 'Önce değişikliklerinizi kaydedin.' : 'Yeni bir sürüm oluşturur; eski sürüm geçmişte kalır.'}><textarea rows={2} required maxLength={1500} className={AREA} placeholder="Ör. girişi daha somut yap, ikinci bölümü kısalt" value={ask} onChange={(e) => setAsk(e.target.value)} /></F><Btn type="submit" busy={busy} disabled={dirty || !s.ready || d.research.busy} title={s.blockText ?? undefined}>Yeniden yazdır</Btn></form> : null}
      {x.meta.socialCaption ? <details><summary className="cursor-pointer text-sm font-semibold">Sosyal medya açıklaması</summary><p className="mt-2 whitespace-pre-line text-sm">{x.meta.socialCaption}</p></details> : null}
      {c.revisions.length > 1 ? <details><summary className="cursor-pointer text-sm font-semibold">Sürümler</summary><ul className="mt-2 divide-y divide-[rgb(var(--color-border))]">{c.revisions.map((r) => <li key={r.revision} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{r.revision}. {r.ai ? 'AI' : 'Editör'} <span className={cn('text-xs', MUTED)}>{date(r.at)}</span></span>{can && r.revision !== x.revision ? <Btn onClick={() => setOld(r.revision)}>Bu sürüme dön</Btn> : null}</li>)}</ul></details> : null}
      {old ? <Confirm title={`${old}. sürüme dön`} action="Geri dön" text="Eski metin yeni bir sürüm olarak eklenir; hiçbir sürüm silinmez. Varsa onay düşer." run={() => run(() => api('POST', `contents/${x.id}/revert`, { revision: old }))} onClose={() => setOld(null)} /> : null}
    </div>
  )
  if (!video) return <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">{text}<aside aria-label="Yayın kontrolü" className={cn(BOX, 'space-y-5 p-5')}><ContentPanel c={c} ctx={ctx} /></aside></div>
  const dead = ['REJECTED', 'ARCHIVED'].includes(x.state)
  return (
    <div className="space-y-5">
      <section aria-label="Stüdyo" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[rgb(17_18_21)] px-5 py-5 text-white sm:px-6">
        <div className="min-w-0 flex-1 basis-72">{c.tooLong ? <><h2 className="text-lg font-semibold !text-white">Bu metin stüdyoya sığmıyor</h2><p className="mt-1 text-sm text-white/70">{c.tooLong}</p></> : <><h2 className="text-lg font-semibold !text-white">{x.projectId ? 'Video stüdyoda sizi bekliyor' : 'Senaryo hazır, sıra stüdyoda'}</h2><p className="mt-1 text-sm text-white/70">Sesi seçip oluşturun; hangi görüntünün nereye geleceğini stüdyo sırayla söyler.</p></>}</div>
        {c.tooLong || dead ? null : ctx.locked ? (x.projectId ? <Link href={STUDIO(x.projectId)} className="text-sm underline">Projeyi aç</Link> : null) : <Btn kind="primary" busy={opening} disabled={dirty || d.research.busy} title={dirty ? 'Önce değişiklikleri kaydedin' : undefined} onClick={() => void ctx.studio(x.id)}><Film className="h-4 w-4" aria-hidden />Stüdyoyu aç</Btn>}
      </section>
      {text}
      {c.tooLong ? <section className={cn(BOX, 'p-5')}><Voice c={c} ctx={ctx} /></section> : null}
      <details className={BOX}><summary className="cursor-pointer px-5 py-4 text-sm font-semibold">Çekim listesi ve otomatik kurgu</summary><div className="px-5 pb-5"><ShotList c={c} ctx={ctx} /></div></details>
      <details className={BOX}><summary className="cursor-pointer px-5 py-4 text-sm font-semibold">Yayın kontrolü, durum ve dosyalar</summary><div className="space-y-5 px-5 pb-5"><ContentPanel c={c} ctx={ctx} />{c.tooLong ? null : <section><H>Dosyalar</H><Files c={c} /></section>}</div></details>
    </div>
  )
}

export function ContentPanel({ c, ctx }: { c: ContentDetail; ctx: Ctx }) {
  const { run, busy, locked, s } = ctx
  const x = c.content
  const [move, setMove] = useState<ContentState | null>(null)
  const [reason, setReason] = useState('')
  const [ask, setAsk] = useState<'approve' | 'send' | null>(null)
  const review = s.can.approve && editable(x) && x.state !== 'APPROVED' && !locked
  const save = (body: object) => run(() => api('POST', `contents/${x.id}/checks`, { revision: x.revision, ...body }))
  const NEXT: Partial<Record<ContentState, string>> = { FACT_CHECK: 'Doğrulamaya gönder', EDITORIAL_REVIEW: 'Editör incelemesine gönder', DRAFT: 'Taslağa al', NEEDS_SOURCES: 'Kaynak iste', NEEDS_RESPONSE: 'Cevap hakkı bekle', REJECTED: 'Reddet', ARCHIVED: 'Arşivle' }
  const primary = x.state === 'DRAFT' || x.state === 'NEEDS_SOURCES' || x.state === 'NEEDS_RESPONSE' ? 'FACT_CHECK' : x.state === 'FACT_CHECK' ? 'EDITORIAL_REVIEW' : null
  const open = c.checks.filter((k) => k.block && !k.ok).length
  const go = (to: ContentState) => (['REJECTED', 'NEEDS_SOURCES', 'NEEDS_RESPONSE'].includes(to) ? setMove(to) : void run(() => api('POST', `contents/${x.id}/move`, { to })))
  return (
    <>
      <section><H>Yayın öncesi kontrol</H>
        <ul className="space-y-2 text-sm">{c.checks.filter((k) => !(k.id in c.humanChecks)).map((k) => <li key={k.id} className="flex items-start gap-2">{k.ok ? <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Tamam" /> : k.block ? <X className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-label="Eksik" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-label="Uyarı" />}<span>{k.text}</span></li>)}</ul>
        <div className="mt-3 space-y-2 border-t border-[rgb(var(--color-border))] pt-3">{Object.entries(c.humanChecks).map(([k, t]) => <Check key={k} disabled={!review || busy} checked={x.manual.human?.[k as 'legal'] === true} onChange={(v) => void save({ human: { [k]: v } })}>{t}</Check>)}
          <F label="Cevap hakkı"><select className={FIELD} disabled={!review || busy} value={x.manual.reply ?? 'UNSET'} onChange={(e) => void save({ reply: e.target.value })}>{Object.entries(c.replyStates).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></F></div>
      </section>
      {locked ? null : <section id="mercek-durum" className="scroll-mt-20"><H>Durum</H><div className="flex flex-wrap gap-2">
        {x.state === 'EDITORIAL_REVIEW' && s.can.approve ? <Btn kind="primary" busy={busy} disabled={open > 0} title={open ? `${open} kontrol eksik` : undefined} onClick={() => setAsk('approve')}>Onayla</Btn> : null}
        {x.state === 'APPROVED' && c.canBecomeNews && !x.newsId && s.can.approve ? <Btn kind="primary" busy={busy} disabled={!s.flags.MERCEK_PUBLISH_ENABLED} title={s.flags.MERCEK_PUBLISH_ENABLED ? undefined : 'Aktarım bu sunucuda kapalı (MERCEK_PUBLISH_ENABLED)'} onClick={() => setAsk('send')}>Haber Masası’na gönder</Btn> : null}
        {primary && c.moves.includes(primary) ? <Btn kind="primary" busy={busy} onClick={() => go(primary)}>{NEXT[primary]}</Btn> : null}
        {c.moves.filter((m) => m !== primary && !(m === 'REJECTED' && !s.can.approve) && !(x.newsId && m !== 'ARCHIVED')).map((m) => <Btn key={m} kind={m === 'REJECTED' ? 'danger' : 'ghost'} busy={busy} onClick={() => go(m)}>{NEXT[m]}</Btn>)}
      </div>
        {x.state === 'EDITORIAL_REVIEW' && open ? <p className={cn('mt-2 text-xs', MUTED)}>Onay için {open} kontrol eksik.</p> : null}
        {x.state === 'APPROVED' && !s.flags.MERCEK_PUBLISH_ENABLED && c.canBecomeNews && !x.newsId ? <p className={cn('mt-2 text-xs', MUTED)}>Haber Masası’na aktarım bu sunucuda kapalı.</p> : null}
        {x.newsId ? <p className="mt-2 text-sm"><Link className="text-[rgb(var(--text-link))] underline" href={`/admin/news/${x.newsId}`}>Haber Masası’nda aç</Link></p> : null}
      </section>}
      {move ? <Modal title={NEXT[move]!} onClose={() => setMove(null)}><F label="Gerekçe"><textarea rows={3} maxLength={500} className={AREA} value={reason} onChange={(e) => setReason(e.target.value)} /></F><div className="flex justify-end gap-2"><Btn onClick={() => setMove(null)}>Vazgeç</Btn><Btn kind="primary" busy={busy} disabled={!reason.trim()} onClick={async () => { if (await run(() => api('POST', `contents/${x.id}/move`, { to: move, reason }), 'Kaydedildi')) { setMove(null); setReason('') } }}>Kaydet</Btn></div></Modal> : null}
      {ask === 'approve' ? <Confirm title="İçeriği onayla" action="Onayla" text={`“${x.title}” ${x.revision}. sürüm olarak onaylanacak. Onay hiçbir yerde yayımlamaz; metin değişirse düşer.`} run={() => run(() => api('POST', `contents/${x.id}/approve`, { revision: x.revision }))} onClose={() => setAsk(null)} /> : null}
      {ask === 'send' ? <Confirm title="Haber Masası’na gönder" action="Gönder" text="Haber, onay bekleyen olarak kaydedilir. Sitede görünmez; yayımlama kararı Haber Masası’nda verilir." run={() => run(() => api('POST', `contents/${x.id}/hand-off`), 'Haber Masası’na aktarıldı')} onClose={() => setAsk(null)} /> : null}
    </>
  )
}

function Files({ c }: { c: ContentDetail }) {
  const x = c.content
  const { busy: loading, act } = useAction()
  return (
    <div className="flex flex-wrap gap-2">
      <Btn busy={loading} onClick={() => void act(async () => { const { srt } = await api<{ srt: string }>('GET', `contents/${x.id}/subtitles`); saveAs(URL.createObjectURL(new Blob([srt], { type: 'text/plain;charset=utf-8' })), 'mercek-altyazi.srt') })}>Altyazıyı indir</Btn>
      {x.voice ? <Btn busy={loading} onClick={() => void act(async () => saveAs(await blobUrl(`contents/${x.id}/audio`), 'mercek-ses.wav'))}>Sesi indir</Btn> : null}
    </div>
  )
}

/** Yalnız stüdyoya sığmayan (20 dakikadan uzun) metinlerde; öbür videolar stüdyoda seslendirilir. */
type Estimate = { text: string; chars: number; seconds: number; freeLeft: number | null; overFree: boolean; cost: string; voice: { name: string } }
function Voice({ c, ctx: { run, busy, locked, s, d } }: { c: ContentDetail; ctx: Ctx }) {
  const x = c.content
  const [p, setP] = useState(x.meta.voiceProfile ?? 'arastirmaci-erkek')
  const [e, setE] = useState<Estimate | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const { busy: loading, act } = useAction()
  const at = x.voice?.at
  useEffect(() => { setSrc(null) }, [at])
  useEffect(() => () => { if (src) URL.revokeObjectURL(src) }, [src])
  const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`
  return (
    <section id="mercek-ses" className="scroll-mt-20 space-y-3"><H>Ses</H>
      <p className="text-sm">Süre {mmss((c.duration?.ms ?? 0) / 1000)} <span className={MUTED}>({c.duration?.measured ? 'ses dosyasından' : 'tahmini'})</span></p>
      {x.voice ? <div className="space-y-2">{x.voice.stale ? <p className="text-sm text-amber-700 dark:text-amber-300">Ses eski metne ait; yeniden seslendirin.</p> : null}{x.voice.note ? <p className="text-sm text-amber-700 dark:text-amber-300">{x.voice.note}</p> : null}{src ? <audio controls src={src} className="w-full" /> : <Btn busy={loading} onClick={() => void act(async () => setSrc(await blobUrl(`contents/${x.id}/audio`)))}>Dinle</Btn>}</div> : null}
      {locked ? null : <><F label="Ses profili"><Sel value={p} onChange={setP} options={VOICE_PROFILE_IDS.map((v) => [v, s.names.voices[v]!] as const)} /></F>
        <Btn busy={loading} disabled={!s.flags.MERCEK_TTS_ENABLED || d.research.busy} onClick={() => void act(async () => setE(await api<Estimate>('GET', `contents/${x.id}/voice-estimate?profile=${p}`)))}>{x.voice ? 'Yeniden seslendir' : 'Seslendir'}</Btn>
        {!s.flags.MERCEK_TTS_ENABLED ? <p className={cn('text-xs', MUTED)}>Seslendirme bu sunucuda kapalı (MERCEK_TTS_ENABLED).</p> : null}</>}
      <Files c={c} />
      {e ? <Modal title="Seslendirme onayı" onClose={() => setE(null)}>
        <p className="text-sm"><strong>{num(e.chars, 0)}</strong> karakter, yaklaşık {mmss(e.seconds)}. Ses: {e.voice.name}. {e.cost}.</p>
        {e.freeLeft !== null ? <p className={cn('text-sm', e.overFree ? 'text-red-600' : MUTED)}>Bu ayki ücretsiz kotadan kalan: {num(e.freeLeft, 0)} karakter.</p> : null}
        <div className="max-h-64 overflow-y-auto rounded-lg bg-slate-500/10 p-3 text-sm leading-relaxed">{e.text}</div>
        <div className="flex justify-end gap-2"><Btn onClick={() => setE(null)}>Vazgeç</Btn><Btn kind="primary" busy={busy} onClick={async () => { if (await run(() => api('POST', `contents/${x.id}/voice`, { profile: p, chars: e.chars }))) setE(null) }}>Seslendir</Btn></div>
      </Modal> : null}
    </section>
  )
}
