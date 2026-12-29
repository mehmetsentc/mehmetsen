'use client'

import Link from 'next/link'
import { useState } from 'react'
import { date, L, num } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Card, Confirm, F, FIELD, Load, Modal, Table, useAction } from '@/components/admin/apiMerkezi/ui'
import { MODELS } from '@/lib/mercek/config'
import { api, researchHref, usd, useMercek, usePoll, type Status } from './client'
import { Allowance } from './Merkez'

type Key = { id: string; label: string; hint: string; state: string; allowanceUsd: number; spentUsd: number; remainingUsd: number; resetDay: number; lastTestAt: string | null; lastTest: string | null; syncedAt: string | null }
type Row = { k: string; name?: string; usd: number; calls: number }
type Usage = { byUser: Row[]; byOperation: Row[]; byModel: Row[]; byResearch: Array<{ id: string; title: string; usd: number; calls: number }>; days: Array<{ d: string; usd: number }>; recent: Array<{ id: string; operation: string; model: string; status: string; usd: number; input: number; output: number; searches: number; error: string | null; ms: number | null; at: string; research: string | null; researchId: string | null }> }
const OP: Record<string, string> = { PLAN: 'Plan', SEARCH: 'Kaynak arama', DOCUMENT: 'Belge inceleme', ANALYSIS: 'Analiz', ANALYZE: 'Analiz', VERIFY: 'Karşı doğrulama', CHAT: 'Soru-cevap', CONTENT: 'İçerik', ARTICLE: 'Yazı', SCRIPT: 'Senaryo', REVISE: 'Düzeltme' }
const ERRORS: Record<string, string> = { OK: 'çalışıyor', KEY_INVALID: 'anahtar geçersiz', KEY_EXHAUSTED: 'hesabın hakkı bitti', RATE_LIMITED: 'hız sınırı', MODEL_NOT_FOUND: 'seçili model bu hesapta yok', PROVIDER_ERROR: 'Claude yanıt veremedi', SEARCH_DISABLED: 'web araması bu hesapta kapalı', STREAM_ERROR: 'yanıt yarıda kesildi', ABORTED: 'durduruldu', CONNECTION: 'bağlantı koptu', UNKNOWN: 'beklenmeyen hata' }
const ERR = (c: string | null | undefined) => (c ? (ERRORS[c] ?? L(c)) : '—')
const STATE: Record<string, [string, 'ok' | 'bad' | 'warn' | 'mute']> = { ACTIVE: ['Kullanımda', 'ok'], STANDBY: ['Yedek', 'mute'], EXHAUSTED: ['Hakkı bitti', 'bad'], INVALID: ['Geçersiz', 'bad'], REVOKED: ['İptal edildi', 'bad'] }

export function Butce() {
  const s = useMercek<Status>('status')
  const u = useMercek<Usage>('usage')
  usePoll(true, s.reload, 15_000)
  const { busy, act } = useAction()
  const run = async (f: () => Promise<unknown>, done?: string) => { const ok = await act(f, done); void s.reload(); void u.reload(); return ok }
  return (
    <Load q={s}>{() => {
      const x = s.data!
      return (
        <div className="space-y-4">
          <Allowance s={x} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Çalıştırma" hint={x.activated ? 'MERCEK AI etkin. Her çağrı bütçe denetiminden geçer.' : 'Etkinleştirene kadar hiçbir ücretli çağrı yapılmaz.'}>
              <div className="flex flex-wrap gap-2">
                {x.can.configure ? <Btn kind={x.activated ? 'ghost' : 'primary'} busy={busy} onClick={() => void run(() => api('POST', 'activate', { on: !x.activated }), x.activated ? 'MERCEK AI kapatıldı' : 'MERCEK AI etkin')}>{x.activated ? 'AI’yı kapat' : 'AI’yı etkinleştir'}</Btn> : null}
                {x.can.research && (!x.emergencyStop || x.can.configure) ? <Btn kind={x.emergencyStop ? 'ghost' : 'danger'} busy={busy} onClick={() => void run(() => api('POST', 'emergency-stop', { on: !x.emergencyStop }), x.emergencyStop ? 'Acil durdurma kaldırıldı' : 'Bütün AI çağrıları durduruldu')}>{x.emergencyStop ? 'Acil durdurmayı kaldır' : 'Acil durdur'}</Btn> : null}
              </div>
              <ul className="mt-3 space-y-1.5 text-sm">{([['MERCEK_AI_ENABLED', 'Claude çağrıları'], ['MERCEK_AUTO_RESEARCH_ENABLED', 'Zamanlanmış sayfa takibi'], ['MERCEK_TTS_ENABLED', 'Seslendirme'], ['MERCEK_PUBLISH_ENABLED', 'Haber Masası’na aktarım']] as const).map(([k, t]) => <li key={k} className="flex items-center justify-between gap-2"><span>{t}</span><Badge tone={x.flags[k] ? 'ok' : 'mute'}>{x.flags[k] ? 'Sunucuda açık' : 'Sunucuda kapalı'}</Badge></li>)}</ul>
            </Card>
            <Limits x={x} run={run} busy={busy} key={JSON.stringify(x.limits)} />
          </div>
          {x.can.configure ? <Keys run={run} busy={busy} /> : null}
          <Load q={u}>{() => <UsageView u={u.data!} />}</Load>
        </div>
      )
    }}</Load>
  )
}
type Run = (f: () => Promise<unknown>, done?: string) => Promise<boolean>
const val = (s: string) => Number(s.replace(',', '.'))

function Limits({ x, run, busy }: { x: Status; run: Run; busy: boolean }) {
  const [f, setF] = useState({ dailyLimitUsd: String(x.limits.dailyUsd || ''), monthlyLimitUsd: String(x.limits.monthlyUsd || ''), perResearchLimitUsd: String(x.limits.perResearchUsd || '') })
  return (
    <Card title="Harcama sınırları" hint="Sınır, çağrı yapılmadan önce denetlenir.">
      <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void run(() => api('PATCH', 'settings', Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]))), 'Sınırlar kaydedildi') }}>
        {([['dailyLimitUsd', 'Günlük ($)'], ['monthlyLimitUsd', 'Aylık ($)'], ['perResearchLimitUsd', 'Araştırma başına ($)']] as const).map(([k, l]) => <F key={k} label={l}><input required inputMode="decimal" pattern="[0-9]+([.,][0-9]+)?" className={FIELD} disabled={!x.can.configure} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></F>)}
        {x.can.configure ? <div className="sm:col-span-3"><Btn type="submit" busy={busy}>Sınırları kaydet</Btn></div> : null}
      </form>
    </Card>
  )
}

function Keys({ run, busy }: { run: Run; busy: boolean }) {
  const q = useMercek<{ keys: Key[]; vault: string }>('keys')
  const [form, setForm] = useState<{ mode: 'add' | 'replace' | 'edit'; k?: Key } | null>(null)
  const [ask, setAsk] = useState<Key | null>(null)
  const go: Run = async (f, d) => { const ok = await run(f, d); void q.reload(); return ok }
  return (
    <Card title="Claude anahtarları" hint="Yalnız MERCEK kullanır. Crawler ve haber editörleri bu anahtarlara erişemez. Kaydedilen anahtar bir daha gösterilmez." right={<Btn kind="primary" onClick={() => setForm({ mode: 'add' })}>Anahtar ekle</Btn>}>
      <Load q={q}>{() => <>
        {q.data!.vault !== 'READY' ? <p role="alert" className="mb-3 text-sm text-red-600">Anahtar kasası bu sunucuda hazır değil (API_CENTER_KEK). Anahtar eklenemez.</p> : null}
        {q.data!.keys.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{q.data!.keys.map((k) => (
          <li key={k.id} className="space-y-2 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{k.label} <span className="font-mono text-xs text-[rgb(var(--color-muted))]">{k.hint}</span></span><Badge tone={STATE[k.state]?.[1]}>{STATE[k.state]?.[0] ?? k.state}</Badge></div>
            <p className="text-sm text-[rgb(var(--color-muted))]">Kalan {usd(k.remainingUsd)} / {usd(k.allowanceUsd)} · her ayın {k.resetDay}. günü sıfırlanır{k.lastTestAt ? ` · son test ${date(k.lastTestAt)}: ${ERR(k.lastTest)}` : ''}</p>
            {k.state !== 'REVOKED' ? <div className="flex flex-wrap gap-2"><Btn busy={busy} onClick={() => void go(async () => { const r = await api<{ ok: boolean; result: string }>('POST', `keys/${k.id}/test`); if (!r.ok) throw new Error(`Bağlantı kurulamadı: ${ERR(r.result)}`) }, 'Bağlantı çalışıyor')}>Bağlantıyı test et</Btn>{!['ACTIVE', 'INVALID'].includes(k.state) ? <Btn busy={busy} onClick={() => void go(() => api('POST', `keys/${k.id}/activate`), 'Anahtar kullanımda')}>Bunu kullan</Btn> : null}<Btn onClick={() => setForm({ mode: 'edit', k })}>Hakkı düzelt</Btn><Btn onClick={() => setForm({ mode: 'replace', k })}>Yenile</Btn><Btn kind="danger" onClick={() => setAsk(k)}>İptal et</Btn></div> : null}
          </li>
        ))}</ul> : <p className="py-4 text-sm text-[rgb(var(--color-muted))]">Henüz anahtar yok. Hakkınız bittiğinde ikinci bir anahtar da ekleyebilirsiniz.</p>}
      </>}</Load>
      {form ? <KeyForm {...form} go={go} busy={busy} onClose={() => setForm(null)} /> : null}
      {ask ? <Confirm title="Anahtarı iptal et" action="İptal et" text={`“${ask.label}” kasadan silinir ve geri getirilemez. Anthropic hesabındaki anahtarı ayrıca oradan kapatmanız gerekir.`} run={() => go(() => api('POST', `keys/${ask.id}/revoke`))} onClose={() => setAsk(null)} /> : null}
    </Card>
  )
}
function KeyForm({ mode, k, go, busy, onClose }: { mode: 'add' | 'replace' | 'edit'; k?: Key; go: Run; busy: boolean; onClose: () => void }) {
  const [f, setF] = useState({ label: k?.label ?? '', key: '', allowance: String(k?.allowanceUsd ?? 100), day: String(k?.resetDay ?? 1), spent: k ? k.spentUsd.toFixed(2) : '' })
  const submit = async () => {
    const meta = { label: f.label.trim(), allowanceUsd: val(f.allowance), resetDay: Number(f.day) }
    const ok = await go(() => (mode === 'add' ? api('POST', 'keys', { ...meta, key: f.key.trim() }) : mode === 'replace' ? api('POST', `keys/${k!.id}/replace`, { key: f.key.trim() }) : api('PATCH', `keys/${k!.id}`, { ...meta, ...(f.spent !== k!.spentUsd.toFixed(2) ? { spentUsd: val(f.spent) } : {}) })), 'Kaydedildi')
    setF((x) => ({ ...x, key: '' }))
    if (ok) onClose()
  }
  return (
    <Modal title={mode === 'add' ? 'Claude anahtarı ekle' : mode === 'replace' ? 'Anahtarı yenile' : 'Hakkı düzelt'} onClose={onClose}>
      <form className="space-y-4" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        {mode !== 'replace' ? <F label="Ad"><input required maxLength={80} className={FIELD} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></F> : null}
        {mode !== 'edit' ? <F label="API anahtarı" hint="Şifrelenerek saklanır; tarayıcıya geri gönderilmez."><input required type="password" autoComplete="new-password" spellCheck={false} placeholder="sk-ant-" className={FIELD} value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></F> : null}
        {mode !== 'replace' ? <div className="grid grid-cols-2 gap-3"><F label="Aylık hak ($)"><input required inputMode="decimal" className={FIELD} value={f.allowance} onChange={(e) => setF({ ...f, allowance: e.target.value })} /></F><F label="Sıfırlama günü"><input required type="number" min={1} max={28} className={FIELD} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} /></F></div> : null}
        {mode === 'edit' ? <F label="Bu dönem harcanan ($)" hint="Anthropic kalan hakkı API’den vermiyor. Anahtar başka yerde de kullanılıyorsa Console’daki tutarı buraya yazın; sayaç oradan devam eder."><input inputMode="decimal" className={FIELD} value={f.spent} onChange={(e) => setF({ ...f, spent: e.target.value })} /></F> : null}
        <div className="flex justify-end gap-2"><Btn onClick={onClose}>Vazgeç</Btn><Btn type="submit" kind="primary" busy={busy}>Kaydet</Btn></div>
      </form>
    </Modal>
  )
}
function UsageView({ u }: { u: Usage }) {
  const max = Math.max(...u.days.map((d) => d.usd), 0.0001)
  const group = (t: string, l: Row[], name: (r: Row) => string) => <Card title={t}><Table head={['', 'Çağrı', 'Tutar']} empty="Bu ay kullanım yok.">{l.map((r) => <tr key={r.k}><td>{name(r)}</td><td className="tabular-nums">{r.calls}</td><td className="tabular-nums">{usd(r.usd)}</td></tr>)}</Table></Card>
  return (
    <div className="space-y-4">
      <Card title="Son 30 gün" hint="Faturalanan token sayısından hesaplanır; belirsiz kalan çağrılar üst tahminle sayılır.">{u.days.length ? <ol className="space-y-1.5">{u.days.map((d) => <li key={d.d} className="grid grid-cols-[5rem_1fr_4.5rem] items-center gap-2 text-xs"><span>{d.d.slice(8)}.{d.d.slice(5, 7)}</span><span className="h-3 rounded bg-[rgb(var(--color-brand))]" style={{ width: `${Math.max(1, (d.usd / max) * 100)}%` }} /><span className="text-right tabular-nums">{usd(d.usd)}</span></li>)}</ol> : <p className="text-sm text-[rgb(var(--color-muted))]">Henüz kullanım yok.</p>}</Card>
      <div className="grid gap-4 lg:grid-cols-3">{group('Kullanıcıya göre', u.byUser, (r) => r.name ?? r.k)}{group('İşleme göre', u.byOperation, (r) => OP[r.k] ?? r.k)}{group('Modele göre', u.byModel, (r) => MODELS[r.k as keyof typeof MODELS]?.name ?? r.k)}</div>
      <Card title="Araştırmaya göre"><Table head={['Araştırma', 'Çağrı', 'Tutar']} empty="Bu ay kullanım yok.">{u.byResearch.map((r) => <tr key={r.id}><td><Link className="hover:underline" href={researchHref(r.id)}>{r.title}</Link></td><td className="tabular-nums">{r.calls}</td><td className="tabular-nums">{usd(r.usd)}</td></tr>)}</Table></Card>
      <Card title="Son çağrılar"><Table head={['Zaman', 'İşlem', 'Durum', 'Girdi / çıktı', 'Arama', 'Tutar']} empty="Henüz çağrı yok.">{u.recent.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{date(r.at)}</td><td>{OP[r.operation] ?? r.operation}{r.research ? <span className="block text-xs text-[rgb(var(--color-muted))]">{r.research}</span> : null}</td><td><Badge s={r.status} />{r.error ? <span className="block text-xs text-red-600">{ERR(r.error)}</span> : null}</td><td className="whitespace-nowrap tabular-nums">{num(r.input, 0)} / {num(r.output, 0)}</td><td className="tabular-nums">{r.searches}</td><td className="tabular-nums">{usd(r.usd)}</td></tr>)}</Table></Card>
    </div>
  )
}
