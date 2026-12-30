'use client'

/** Yayın öncesi kontrol: editoryal kontrol · çıktılar · yayın ve maliyet. Metin onayı, çıktı ve gönderim ayrı kararlardır (Master Talimat s.64). */
import Link from 'next/link'
import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Film, FileText, Lock, Smartphone, XCircle } from 'lucide-react'
import { Check, Confirm, Modal } from '@/components/admin/apiMerkezi/ui'
import { Button, btn, Field, Note } from '@/components/media-studio/ui'
import { Column, Columns, Fact, ReasonButton } from '@/components/media-studio/ui/Columns'
import { CONTENT_TYPES, STATE_LABEL, type ContentState } from '@/lib/mercek/config'
import { openChecks, sourceCode } from '@/lib/mercek/evidence'
import { shotProgress, shotsOf } from '@/lib/mercek/shots'
import { STUDIO } from '@/lib/mercek/steps'
import type { Ctx, Go } from './Arastirma'
import { api, usd, type ContentDetail } from './client'
import { editable, Files, staleOf } from './Icerik'
import { Mark, StatePill } from './ortak'
import { useRenders } from './useRenders'

const NEXT: Partial<Record<ContentState, string>> = { FACT_CHECK: 'Doğrulamaya gönder', EDITORIAL_REVIEW: 'Editör incelemesine gönder', DRAFT: 'Taslağa al', NEEDS_SOURCES: 'Kaynak iste', NEEDS_RESPONSE: 'Cevap hakkı bekle', REJECTED: 'Reddet', ARCHIVED: 'Arşivle' }
const LINES = [{ id: 'long', name: 'Uzun video / 16:9', icon: Film }, { id: 'text', name: 'Yazı / analiz', icon: FileText }, { id: 'short', name: 'Kısa türev / 9:16', icon: Smartphone }] as const

export function PublishCheck({ c, ctx, go, opening }: { c: ContentDetail; ctx: Ctx; go: Go; opening: boolean }) {
  const { d, s, run, busy, locked } = ctx
  const x = c.content
  const [ask, setAsk] = useState<'approve' | 'send' | null>(null)
  const [move, setMove] = useState<ContentState | null>(null)
  const [reason, setReason] = useState('')
  const [preflight, setPreflight] = useState(false)
  const renders = useRenders(d.contents.some((k) => k.project_id))
  const video = x.group === 'VIDEO'
  const review = s.can.approve && editable(x) && x.state !== 'APPROVED' && !locked
  const save = (body: object) => run(() => api('POST', `contents/${x.id}/checks`, { revision: x.revision, ...body }))
  const blocks = c.checks.filter((k) => k.block && !k.ok)
  const file = openChecks(d.claims, d.notes)
  const stale = staleOf(c, d)
  const shots = (x.meta.scenes ?? []).flatMap(shotsOf)
  const drawn = shots.filter((z) => z.kind === 'REPRESENTATIVE').length
  const counter = d.notes.filter((n) => n.kind === 'COUNTERVIEW')
  const live = d.contents.filter((k) => k.state !== 'REJECTED' && k.state !== 'ARCHIVED')
  const of = (id: (typeof LINES)[number]['id']) => live.filter((k) => (CONTENT_TYPES[k.type].group !== 'VIDEO' ? 'text' : k.type === 'REELS' ? 'short' : 'long') === id)
  const progress = shotProgress(x.meta.scenes ?? [], x.meta.media ?? [])
  const go2 = (to: ContentState) => (['REJECTED', 'NEEDS_SOURCES', 'NEEDS_RESPONSE'].includes(to) ? setMove(to) : void run(() => api('POST', `contents/${x.id}/move`, { to })))
  const primary = ['DRAFT', 'NEEDS_SOURCES', 'NEEDS_RESPONSE'].includes(x.state) ? 'FACT_CHECK' : x.state === 'FACT_CHECK' ? 'EDITORIAL_REVIEW' : null
  const approved = ['APPROVED', 'PUBLISHED'].includes(x.state)
  const ok = (t: boolean) => (t ? 'ok' as const : 'warn' as const)
  const ahead: Array<[boolean, string]> = video ? [
    [!c.tooLong, c.tooLong ?? 'Süre stüdyo sınırına sığıyor'],
    [approved && !stale.length, approved ? (stale.length ? 'Metin onayı güncel değil' : 'Metin onaylı') : 'Metin onayı yok; onaysız video üretilmez'],
    [!!x.voice && !x.voice.stale, x.voice ? (x.voice.stale ? 'Ses eski metne ait' : 'Ses bu sürüme ait') : 'MERCEK’te kayıtlı ses yok; stüdyoda seslendirdiyseniz orada görünür'],
    [progress.ready === progress.total, `Çekim listesinde ${progress.total} görüntünün ${progress.ready} tanesi bağlı; stüdyoda eklenenler burada sayılmaz`],
    [!!x.projectId && c.projectCurrent !== false, x.projectId ? (c.projectCurrent === false ? 'Medya projesi eski sürümden kurulmuş' : 'Medya projesi bu sürüme ait') : 'Medya projesi kurulmadı'],
    [renders(x.projectId)[1] === 'ok', renders(x.projectId)[0]],
  ] : [[approved && !stale.length, approved ? (stale.length ? 'Metin onayı güncel değil' : 'Metin onaylı') : 'Metin onayı yok'], [!!x.newsId, x.newsId ? 'Haber Masası’na aktarıldı' : 'Haber Masası’na aktarılmadı']]

  return (
    <div className="space-y-4">
      <div><h2 className="st-h2">Yayın öncesi kontrol ve çıktı</h2><p className="st-meta">Onaylı metin, çıktı ve gönderim ayrıdır. Eksik kontrol varken metin onaylanamaz.</p></div>
      {stale.length ? <Note tone="warn"><p className="font-semibold">Güncel değil (STALE)</p>{stale.map((t) => <p key={t}>{t}.</p>)}</Note> : null}
      <Columns className="lg:!grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] 2xl:!grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Column title="Editoryal kontrol">
          <p className="st-text font-semibold">{x.title}</p>
          <Fact label="Kaynak bağlantıları" tone={x.meta.sources?.length ? undefined : 'warn'}>{x.meta.sources?.length ? x.meta.sources.map((i) => sourceCode(d.sources, i)).join(', ') : 'Yok'}</Fact>
          <Fact label="Açık iddia ve çelişki" tone={ok(!file.length)}>{file.length ? `${file.length} açık kontrol` : 'Yok'}</Fact>
          <Fact label="Karşı görüş" tone={ok(counter.length > 0)}>{counter.length ? `${counter.length} kayıt` : 'Dosyada kaydı yok'}</Fact>
          <Fact label="Varlık hakları" tone="warn">Sistemde kaydı yok; görüntü izinlerini siz denetleyin</Fact>
          {video ? <Fact label="AI temsili açıklaması">{drawn ? `${drawn} temsilî görüntü istendi; video açıklamasında yazmalı` : 'Çekim listesinde temsilî görüntü yok'}</Fact> : null}
          <ul className="mt-2 space-y-2">{c.checks.filter((k) => !(k.id in c.humanChecks)).map((k) => <li key={k.id} className="st-text flex items-start gap-2">{k.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--st-ok))]" aria-label="Tamam" /> : k.block ? <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--st-err))]" aria-label="Eksik" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--st-warn))]" aria-label="Uyarı" />}<span>{k.text}</span></li>)}</ul>
          <fieldset className="mt-2 space-y-3 border-t border-[rgb(var(--border-subtle))] pt-4"><legend className="sr-only">Editörün işaretlediği kontroller</legend>
            {Object.entries(c.humanChecks).map(([k, t]) => <Check key={k} disabled={!review || busy} checked={x.manual.human?.[k as 'legal'] === true} onChange={(v) => void save({ human: { [k]: v } })}>{t}</Check>)}
            <Field label="Cevap hakkı"><select className="st-input" disabled={!review || busy} value={x.manual.reply ?? 'UNSET'} onChange={(e) => void save({ reply: e.target.value })}>{Object.entries(c.replyStates).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
            {!review ? <p className="st-meta">{locked ? 'Dosya değiştirilemez.' : !s.can.approve ? 'Kontrolleri yetkili editör işaretler.' : 'Bu durumdaki metinde kontroller değiştirilmez.'}</p> : null}
          </fieldset>
        </Column>

        <Column title="Çıktılar" footer={<Button aria-expanded={preflight} onClick={() => setPreflight((v) => !v)} className="w-full">{preflight ? 'Ön kontrolü kapat' : 'Çıktı ön kontrolü'}</Button>}>
          {LINES.map((l) => { const list = of(l.id); return list.length ? list.map((k) => { const r = renders(k.project_id); return (
            <button key={k.id} type="button" aria-pressed={k.id === x.id} onClick={() => go('yayin', { icerik: k.id })} className="st-row !items-start"><l.icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden /><span className="min-w-0 flex-1"><span className="block font-semibold text-[rgb(var(--color-text))]">{l.name}</span><span className="st-meta mb-1.5 line-clamp-2">{k.title} • v{k.revision}</span><span className="flex flex-wrap gap-1.5"><StatePill state={k.state} />{l.id === 'text' ? null : <Mark tone={r[1]}>{r[0]}</Mark>}</span></span></button>
          ) }) : <div key={l.id} className="st-fact flex items-start gap-3"><l.icon className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden /><span><span className="block font-semibold">{l.name}</span><span className="st-meta">Oluşturulmadı</span></span></div> })}
          {preflight ? <ul className="mt-2 space-y-2" aria-label="Çıktı ön kontrolü">{ahead.map(([good, t]) => <li key={t} className="st-text flex items-start gap-2">{good ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--st-ok))]" aria-label="Tamam" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--st-warn))]" aria-label="Eksik" />}<span>{t}</span></li>)}</ul> : null}
          {video ? <><Files c={c} />{x.projectId ? <Link href={STUDIO(x.projectId)} className={btn('secondary')}>Stüdyoda aç</Link> : null}</> : <Button onClick={() => go('yaz', { icerik: x.id })}>Metni aç</Button>}
        </Column>

        <Column title="Yayın ve maliyet">
          <Fact label="Hedef hesap">{video ? 'Seçilmedi; stüdyonun yayın ekranında seçilir' : x.newsId ? 'Haber Masası' : 'Seçilmedi'}</Fact>
          <Fact label="Planlanan ücret">Bu ekranda ücretli işlem başlamaz</Fact>
          <Fact label="Dosyada harcanan">{usd(d.cost.usd)}, {d.cost.calls} AI çağrısı</Fact>
          <Fact label="Metin kararı" tone={approved ? (stale.length ? 'warn' : 'ok') : undefined}>{STATE_LABEL[x.state]}, v{x.revision}</Fact>
          <Fact label="Yayın kararı">{x.state === 'PUBLISHED' ? 'Yayımlandı' : 'Onay yok'}</Fact>
          <Fact label="Açık kontrol" tone={ok(!blocks.length && !file.length)}>{blocks.length || file.length ? `${blocks.length} engel, dosyada ${file.length} açık kayıt` : 'Yok'}</Fact>
          {!approved ? <Note tone="warn"><span className="font-semibold">Yayın engelli.</span> Metin onayı bekleniyor.</Note> : null}
          {locked ? null : <div className="space-y-2">
            {x.state === 'EDITORIAL_REVIEW' ? <ReasonButton variant="primary" busy={busy} reason={!s.can.approve ? 'Onay yetkisi editördedir.' : blocks.length ? `${blocks.length} kontrol eksik.` : null} onClick={() => setAsk('approve')}>Metni onayla</ReasonButton>
              : x.state === 'APPROVED' && c.canBecomeNews && !x.newsId ? <ReasonButton variant="primary" busy={busy} reason={!s.can.approve ? 'Aktarma yetkisi editördedir.' : !s.flags.MERCEK_PUBLISH_ENABLED ? 'Aktarım bu sunucuda kapalı (MERCEK_PUBLISH_ENABLED).' : null} onClick={() => setAsk('send')}>Haber Masası’na gönder</ReasonButton>
                : x.state === 'APPROVED' && video ? <ReasonButton variant="primary" busy={opening} reason={c.tooLong ? 'Metin stüdyoya sığmıyor.' : null} onClick={() => void ctx.studio(x.id)}>Stüdyoya devam</ReasonButton>
                  : primary && c.moves.includes(primary) ? <Button variant="primary" busy={busy} onClick={() => go2(primary)} className="w-full">{NEXT[primary]}</Button> : null}
            {!approved ? <Button icon={Lock} disabled className="w-full">Yayın onayı bekleniyor</Button> : null}
            <div className="flex flex-wrap gap-2 pt-1">{c.moves.filter((m) => m !== primary && !(m === 'REJECTED' && !s.can.approve) && !(x.newsId && m !== 'ARCHIVED')).map((m) => <Button key={m} size="sm" variant={m === 'REJECTED' ? 'danger' : 'ghost'} busy={busy} onClick={() => go2(m)}>{NEXT[m]}</Button>)}</div>
          </div>}
          {x.newsId ? <Link className="st-link" href={`/admin/news/${x.newsId}`}>Haber Masası’nda aç</Link> : null}
        </Column>
      </Columns>
      {move ? <Modal title={NEXT[move]!} onClose={() => setMove(null)}><Field label="Gerekçe"><textarea rows={3} maxLength={500} className="st-input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field><div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setMove(null)}>Vazgeç</Button><Button variant="primary" busy={busy} disabled={!reason.trim()} onClick={async () => { if (await run(() => api('POST', `contents/${x.id}/move`, { to: move, reason }), 'Kaydedildi')) { setMove(null); setReason('') } }}>Kaydet</Button></div></Modal> : null}
      {ask === 'approve' ? <Confirm title="Metni onayla" action="Onayla" text={`“${x.title}” ${x.revision}. sürüm olarak onaylanacak.${file.length ? ` Dosyada ${file.length} açık kontrol duruyor; onay onları kapatmaz.` : ''} Onay hiçbir yerde yayımlamaz; metin değişirse düşer.`} run={() => run(() => api('POST', `contents/${x.id}/approve`, { revision: x.revision }))} onClose={() => setAsk(null)} /> : null}
      {ask === 'send' ? <Confirm title="Haber Masası’na gönder" action="Gönder" text="Haber, onay bekleyen olarak kaydedilir. Sitede görünmez; yayımlama kararı Haber Masası’nda verilir." run={() => run(() => api('POST', `contents/${x.id}/hand-off`), 'Haber Masası’na aktarıldı')} onClose={() => setAsk(null)} /> : null}
    </div>
  )
}
