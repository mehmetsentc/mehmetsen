'use client'

/** Ses klonlama: ses kartları, ekleme ve örnek değiştirme çekmeceleri. İşlemler ve kayıt ölçümü VoiceClonePanel'de. */
import { useState, type ReactNode } from 'react'
import { AudioLines, Check, Play, Plus, RefreshCw, Replace, Trash2, Undo2, X } from 'lucide-react'
import { AI_VOICE_STATUS_LABEL, DEFAULT_VOICE_TEST_TEXT, VOICE_LIMITS, type AiVoice, type VoiceErrorInfo } from '@/lib/aiStudio/voices'
import { fmtNum, fmtSec, type VoiceQuality, type VoiceQualitySummary } from '@/lib/aiStudio/voiceQuality'
import { Button, Drawer, EmptyState, ErrorState, Field, IconButton, Note, OverflowMenu, Panel, Pill, Progress, Segmented, Skeleton, type Tone } from '../../ui'
import { ErrNote, SectionHead } from './voiceBits'

type Gender = 'kadin' | 'erkek' | ''
type Test = { status: string; progress: number; message: string | null; error: string | null; errorInfo?: VoiceErrorInfo | null; url: string | null }
type Row = AiVoice & { sampleUrl: string | null; prevSampleUrl?: string | null; test: Test | null }
type Sample = { path: string; url: string; quality: VoiceQuality | null; summary: VoiceQualitySummary | null; changed: boolean }
export interface CloneCtl {
  voices: Row[] | null
  gpu: string
  err: string | null
  load: () => Promise<void>
  busy: string | null
  testTexts: Record<string, string>
  setTestText: (id: string, s: string) => void
  act: (a: 'test' | 'approve' | 'reject' | 'delete' | 'revert', id: string) => Promise<void>
  form: {
    name: string; setName: (s: string) => void
    gender: Gender; setGender: (g: 'kadin' | 'erkek') => void
    owner: string; setOwner: (s: string) => void
    sampleText: string; setSampleText: (s: string) => void
    consent: boolean; setConsent: (v: boolean) => void
    autoTest: boolean; setAutoTest: (v: boolean) => void
    forceWeak: boolean; setForceWeak: (v: boolean) => void
    sample: Sample | null
    weak: boolean
    locked: boolean
    can: boolean
    create: () => Promise<boolean>
    picker: ReactNode
  }
  rep: {
    id: string | null
    open: (id: string) => void
    close: () => void
    sample: Sample | null
    text: string; setText: (s: string) => void
    sameOwner: boolean; setSameOwner: (v: boolean) => void
    save: (id: string) => Promise<void>
    picker: ReactNode
  }
}
const TONE: Record<VoiceQuality['score'], Tone> = { iyi: 'ok', orta: 'warn', zayif: 'err' }
const WORD: Record<VoiceQuality['score'], string> = { iyi: 'Kayıt iyi', orta: 'Kayıt orta', zayif: 'Kayıt zayıf' }

function Player({ label, src }: { label: string; src: string }) {
  return (
    <div className="min-w-0">
      <p className="st-meta mb-1">{label}</p>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio controls src={src} aria-label={label} className="h-10 w-full" />
    </div>
  )
}
function Check1({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-5 text-[rgb(var(--color-body))]"><input type="checkbox" className="st-check mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>
}

function Report({ s }: { s: Sample }) {
  const q = s.quality
  const m = s.summary
  return (
    <div className="space-y-3">
      <Player label="Kullanılacak kayıt" src={s.url} />
      {q && m ? (
        <>
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-[rgb(var(--color-body))]"><Pill tone={TONE[m.score]}>{WORD[m.score]}</Pill>{fmtSec(m.speechSec)} konuşma, gürültü oranı {m.snrDb} dB, ses düzeyi {q.speechDb} dBFS</p>
          {m.trimmed ? <p className="st-meta">{m.files > 1 ? `${m.files} kayıt birleştirildi. ` : ''}{fmtSec(m.trimmed.ofSec)} içinden en temiz bölüm seçildi: {fmtSec(m.trimmed.startSec)} – {fmtSec(m.trimmed.endSec)}.</p> : m.files > 1 ? <p className="st-meta">{m.files} kayıt birleştirildi.</p> : null}
          {q.issues.map((i) => <Note key={i.code} tone={i.level === 'hata' ? 'err' : 'warn'}>{i.text}</Note>)}
        </>
      ) : <Note>Kayıt bu tarayıcıda ölçülemedi; dosyanın ilk 30 saniyesi kullanılacak.</Note>}
    </div>
  )
}

export function VoiceCloneV2(c: CloneCtl) {
  const [adding, setAdding] = useState(false)
  const rep = c.voices?.find((v) => v.id === c.rep.id) ?? null
  const f = c.form
  return (
    <div className="space-y-4">
      <SectionHead title="Ses klonlama" text="15–30 saniyelik temiz bir kayıttan ses üretilir. Onayladığınız sesler AI Stüdyo'da ve Kurgu'da seçilebilir.">
        <IconButton icon={RefreshCw} label="Yenile" onClick={() => void c.load()} />
        <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Ses ekle</Button>
      </SectionHead>
      {c.voices && !adding && !rep ? <ErrNote text={c.err} /> : null}
      {!c.voices ? (c.err ? <Panel><ErrorState text={c.err} onRetry={() => void c.load()} /></Panel> : <Skeleton className="h-64" />) : c.voices.length ? (
        <>
          <ul className="grid gap-4 xl:grid-cols-2">{c.voices.map((v) => <li key={v.id} className="min-w-0"><VoiceCard c={c} v={v} /></li>)}</ul>
          <p className="st-meta">{c.gpu}. Test etmek sunucuyu açar ve ücretlidir.</p>
        </>
      ) : <Panel><EmptyState icon={AudioLines} title="Henüz klon ses yok" text="Sessiz bir ortamda, müziksiz kaydedilmiş bir konuşma yeterli." /></Panel>}

      <Drawer open={adding} onClose={() => setAdding(false)} title="Yeni ses" width={500} footer={<Button variant="primary" icon={Check} busy={c.busy === 'create'} disabled={!f.can} onClick={() => void f.create().then((ok) => ok && setAdding(false))}>{f.autoTest ? 'Ekle ve test et' : 'Sesi ekle'}</Button>}>
        <div className="space-y-5">
          {f.picker}
          {f.sample ? <Report s={f.sample} /> : null}
          {f.weak ? <Check1 checked={f.forceWeak} onChange={f.setForceWeak}>Kayıt zayıf görünüyor; yine de bu kayıtla eklemek istiyorum.</Check1> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Sesin adı"><input className="st-input" maxLength={VOICE_LIMITS.name} value={f.name} onChange={(e) => f.setName(e.target.value)} placeholder="Ana haber spikeri" /></Field>
            <Field label="Sesin sahibi"><input className="st-input" maxLength={VOICE_LIMITS.owner} value={f.owner} onChange={(e) => f.setOwner(e.target.value)} placeholder="Ad soyad" /></Field>
          </div>
          <div><span className="st-label">Ses türü</span><Segmented label="Ses türü" value={f.gender} onChange={(g) => g && f.setGender(g)} options={[{ id: 'kadin' as Gender, label: 'Kadın' }, { id: 'erkek' as Gender, label: 'Erkek' }]} /></div>
          <Field label="Kayıtta okunan metin" hint={f.locked ? 'Kayıttan bölüm kesildiği için metin kullanılmaz.' : 'İsteğe bağlı; yazılırsa ses daha çok benzer.'}>
            <textarea className="st-input disabled:opacity-60" rows={2} maxLength={VOICE_LIMITS.sampleText} value={f.locked ? '' : f.sampleText} disabled={f.locked} onChange={(e) => f.setSampleText(e.target.value)} />
          </Field>
          <div className="space-y-4 border-t border-[rgb(var(--color-border))] pt-5">
            <Check1 checked={f.consent} onChange={f.setConsent}>Bu ses bana ait ya da sahibinden açık izin aldım. Ünlülerin ya da başkalarının seslerini izinsiz klonlamıyorum; izin kaydı (kim, ne zaman) saklanır.</Check1>
            <Check1 checked={f.autoTest} onChange={f.setAutoTest}>Eklenince hemen test et. GPU sunucusu kapalıysa açılır (yaklaşık 5 dakika) ve <b>ücretlidir</b>.</Check1>
          </div>
          <ErrNote text={c.err} />
        </div>
      </Drawer>

      <Drawer open={!!rep} onClose={c.rep.close} title="Örnek kaydı değiştir" width={500} footer={rep ? <Button variant="primary" icon={Check} busy={c.busy === `replace:${rep.id}`} disabled={!c.rep.sample || !c.rep.sameOwner || !!c.busy} onClick={() => void c.rep.save(rep.id)}>Kaydı değiştir</Button> : null}>
        {rep ? (
          <div className="space-y-5">
            <Note>«{rep.name}» yeniden test bekler; onaylayana kadar seçilemez. İsterseniz önceki kayda dönebilirsiniz.</Note>
            {c.rep.picker}
            {c.rep.sample ? <Report s={c.rep.sample} /> : null}
            <Field label="Kayıtta okunan metin" hint={c.rep.sample?.summary?.trimmed ? 'Kesilen kayıtta metin kullanılmaz.' : 'İsteğe bağlı'}>
              <textarea className="st-input disabled:opacity-60" rows={2} maxLength={VOICE_LIMITS.sampleText} value={c.rep.sample?.summary?.trimmed ? '' : c.rep.text} disabled={!!c.rep.sample?.summary?.trimmed} onChange={(e) => c.rep.setText(e.target.value)} />
            </Field>
            <Check1 checked={c.rep.sameOwner} onChange={c.rep.setSameOwner}>Yeni kayıt da {rep.consent.owner} adlı kişiye ait; izin beyanı geçerli.</Check1>
            <ErrNote text={c.err} />
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}

function VoiceCard({ c, v }: { c: CloneCtl; v: Row }) {
  const [sure, setSure] = useState(false)
  const t = v.test
  const running = !!t && (t.status === 'sirada' || t.status === 'calisiyor')
  const off = !!c.busy
  const ready = t?.status === 'hazir' && t.url
  return (
    <article className="st-panel flex h-full flex-col gap-4 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="st-h3 truncate">{v.name}</h3>
          <p className="st-meta truncate">{v.gender === 'kadin' ? 'Kadın' : 'Erkek'}, sahibi {v.consent.owner}</p>
        </div>
        <Pill tone={v.status === 'onayli' ? 'ok' : v.status === 'reddedildi' ? 'err' : 'warn'}>{AI_VOICE_STATUS_LABEL[v.status]}</Pill>
        <OverflowMenu label={`${v.name} işlemleri`} items={[
          { label: 'Örneği değiştir', icon: Replace, disabled: off || running, onSelect: () => c.rep.open(v.id) },
          v.prev ? { label: 'Önceki kayda dön', icon: Undo2, disabled: off || running, onSelect: () => void c.act('revert', v.id) } : null,
          v.status !== 'reddedildi' ? { label: v.status === 'onayli' ? 'Onayı kaldır' : 'Reddet', icon: X, disabled: off, onSelect: () => void c.act('reject', v.id) } : null,
          { label: 'Sil', icon: Trash2, danger: true, disabled: off, onSelect: () => setSure(true) },
        ]} />
      </div>
      <div className="grid gap-3 2xl:grid-cols-2">
        {v.sampleUrl ? <Player label="Örnek kayıt" src={v.sampleUrl} /> : null}
        {ready ? <Player label="Klon ses" src={t.url!} /> : null}
      </div>
      {v.quality ? <p className="st-meta"><Pill tone={TONE[v.quality.score]} className="mr-2">{WORD[v.quality.score]}</Pill>{fmtNum(v.quality.speechSec)} sn konuşma{v.quality.files > 1 ? `, ${v.quality.files} dosya` : ''}</p> : null}
      {running ? <div><p className="mb-2 text-[13px] text-[rgb(var(--color-body))]" role="status">{t!.status === 'sirada' ? 'Sırada; sunucu açılıyor olabilir' : t!.message ?? 'Üretiliyor'}</p>{t!.status === 'calisiyor' ? <Progress value={t!.progress * 100} label="Test ilerlemesi" /> : null}</div> : null}
      {t?.status === 'hata' ? <Note tone="err"><b>{t.errorInfo?.title ?? 'Test başarısız'}.</b> {t.errorInfo?.fix ?? 'Yeniden test edin.'}{t.error ? <details className="mt-1"><summary className="cursor-pointer">Ayrıntı</summary><code className="break-all text-[12px]">{t.error}</code></details> : null}</Note> : null}
      {v.prev && v.prevSampleUrl ? <details><summary className="st-meta cursor-pointer">Önceki kayıt, {AI_VOICE_STATUS_LABEL[v.prev.status].toLocaleLowerCase('tr')}</summary><div className="mt-2"><Player label="Önceki kayıt" src={v.prevSampleUrl} /></div></details> : null}
      {sure ? (
        <Note tone="err"><p>Ses ve kaydı kalıcı olarak silinir.</p><div className="mt-3 flex gap-2"><Button size="sm" variant="danger" busy={c.busy === `delete:${v.id}`} disabled={off} onClick={() => void c.act('delete', v.id)}>Kalıcı sil</Button><Button size="sm" onClick={() => setSure(false)}>Vazgeç</Button></div></Note>
      ) : v.status !== 'reddedildi' ? (
        <div className="mt-auto space-y-3 border-t border-[rgb(var(--border-subtle))] pt-4">
          <Field label="Test metni"><input className="st-input" maxLength={VOICE_LIMITS.testText} value={c.testTexts[v.id] ?? v.testText ?? DEFAULT_VOICE_TEST_TEXT} onChange={(e) => c.setTestText(v.id, e.target.value)} /></Field>
          <div className="flex flex-wrap gap-2">
            <Button icon={Play} busy={c.busy === `test:${v.id}`} disabled={off || running} onClick={() => void c.act('test', v.id)}>{ready ? 'Yeniden test et' : 'Test et'}</Button>
            {v.status !== 'onayli' && t?.status === 'hazir' ? <Button variant="primary" icon={Check} busy={c.busy === `approve:${v.id}`} disabled={off} onClick={() => void c.act('approve', v.id)}>Onayla</Button> : null}
          </div>
        </div>
      ) : null}
    </article>
  )
}
