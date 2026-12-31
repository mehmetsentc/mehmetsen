'use client'

/**
 * «Şablona gönder» — haberden kart şablonu (sağlık seti, doğru-yanlış, skor, hava, vefat, rakam, manşet…).
 * Önerilen şablon işaretli gelir; içerik elle düzeltilebilir; boyut ve imza seçilir; «Kartları üret» gerçek
 * JPEG'leri çizer; paylaşım tek hesaba, kullanıcı «Paylaş»a basınca yapılır (Instagram tek/kaydırmalı, Facebook tek).
 */
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import { Loader2, Settings2, X } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { parseApiResponse } from '@/lib/parseApiResponse'
import { cn } from '@/lib/utils'
import { cardTextWarnings } from '@/lib/newsCards/newsCardText'

type Tpl = { id: string; label: string; desc: string; set: boolean; /** şablon bu habere uygun değilse açık nedeni */ blocked?: string | null }
type Content = {
  kicker: string
  headline: string
  sub: string
  items: Array<{ title: string; text: string }>
  facts: Array<{ value: string; label: string }>
  score: { home: string; away: string; hs: number; as: number; note: string } | null
  weather: { place: string; temp: string; cond: string; alert: string } | null
  verdict: 'dogru' | 'yanlis' | null
  note: string
}
type Account = { accountId: string; platform: 'instagram' | 'facebook'; displayName: string; username: string | null; selectable: boolean; reason: string | null }
type Info = { templates: Tpl[]; template: string; suggested: string; content: Content; problem: string | null; blocked?: { template: string; reason: string } | null; sensitive: boolean; review?: boolean; published: boolean; accounts: Account[] }
type Sig = { mode: 'nahaber' | 'none' | 'custom'; name: string; handle: string }

async function call<T>(method: 'GET' | 'POST', url: string, body?: unknown): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const res = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  const data = await parseApiResponse<T & { error?: string }>(res)
  return { ok: res.ok, status: res.status, data }
}

const SIG_KEY = 'nahaber.cards.signature'
const ASPECT_KEY = 'nahaber.cards.aspect'
function readLocal<T>(k: string, fb: T): T {
  try {
    const v = window.localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : fb
  } catch {
    return fb
  }
}
function writeLocal(k: string, v: unknown) {
  try {
    window.localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* tarayıcı saklamaya izin vermiyor */
  }
}

const inp = 'w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1 text-[12px] text-[rgb(var(--color-text))]'

export function NewsCardPanel({ newsId, onClose }: { newsId: string; onClose: () => void }) {
  const [info, setInfo] = useState<Info | null>(null)
  const [tpl, setTpl] = useState<string>('')
  const [content, setContent] = useState<Content | null>(null)
  const [aspect, setAspect] = useState<'4:5' | '9:16' | '1:1'>(() => readLocal(ASPECT_KEY, '4:5'))
  const [sig, setSig] = useState<Sig>(() => ({ ...readLocal(SIG_KEY, { mode: 'nahaber', name: '', handle: '' }), mode: 'nahaber' }))
  const [showSettings, setShowSettings] = useState(false)
  const [loading, setLoading] = useState(true)
  const [rendering, setRendering] = useState(false)
  const [out, setOut] = useState<{ key: string; urls: string[] } | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [sharing, setSharing] = useState<Record<string, 'busy' | 'ok' | 'err'>>({})

  const load = useCallback(async (t?: string) => {
    setLoading(true)
    setOut(null)
    const r = await call<Info>('GET', `/api/admin/news/${encodeURIComponent(newsId)}/cards${t ? `?template=${encodeURIComponent(t)}` : ''}`)
    setLoading(false)
    if (!r.ok) return toast.error(r.data.error || 'Şablon bilgisi alınamadı')
    setInfo(r.data)
    setTpl(r.data.template)
    setContent(r.data.content)
    setAccounts(r.data.accounts)
    if (r.data.blocked) toast.error(r.data.blocked.reason)
  }, [newsId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const render = async () => {
    if (!content) return
    setRendering(true)
    writeLocal(SIG_KEY, sig)
    writeLocal(ASPECT_KEY, aspect)
    const r = await call<{ key: string; urls: string[]; accounts: Account[]; problem: string | null }>('POST', `/api/admin/news/${encodeURIComponent(newsId)}/cards`, {
      action: 'render',
      template: tpl,
      aspect,
      signature: sig,
      edits: content,
    })
    setRendering(false)
    if (!r.ok) return toast.error(r.data.error || 'Kartlar çizilemedi')
    setOut({ key: r.data.key, urls: r.data.urls })
    setAccounts(r.data.accounts)
    setSharing({})
  }

  const share = async (a: Account) => {
    if (!out) return
    setSharing((s) => ({ ...s, [a.accountId]: 'busy' }))
    const r = await call<{ job: { jobId: string } }>('POST', `/api/admin/news/${encodeURIComponent(newsId)}/cards`, { action: 'share', key: out.key, accountId: a.accountId, template: tpl })
    if (!r.ok) {
      setSharing((s) => ({ ...s, [a.accountId]: 'err' }))
      return toast.error(r.data.error || 'Paylaşım başlatılamadı')
    }
    const jobId = r.data.job.jobId
    for (let i = 0; i < 60; i++) {
      await new Promise((res) => setTimeout(res, 2500))
      const j = await call<{ job: { status: string; error?: string; result?: { result?: { success?: boolean; error?: string; message?: string } } } }>('GET', `/api/admin/news/${encodeURIComponent(newsId)}/cards?job=${encodeURIComponent(jobId)}`)
      const st = j.data.job?.status
      if (st === 'done' || st === 'failed' || st === 'error') {
        const ok = st === 'done' && j.data.job.result?.result?.success !== false
        setSharing((s) => ({ ...s, [a.accountId]: ok ? 'ok' : 'err' }))
        if (ok) toast.success(`${a.displayName}: paylaşıldı`)
        else toast.error(`${a.displayName}: ${j.data.job.result?.result?.error || j.data.job.error || 'paylaşılamadı'}`)
        return
      }
    }
    setSharing((s) => ({ ...s, [a.accountId]: 'err' }))
    toast.error('Paylaşım sonucu alınamadı; Sosyal › Geçmiş ekranından kontrol edin')
  }

  const set = (p: Partial<Content>) => {
    setContent((c) => (c ? { ...c, ...p } : c))
    setOut(null)
  }
  const textWarnings = cardTextWarnings(content)
  const problem = (() => {
    if (!content) return null
    if (tpl === 'dogru-yanlis' && !content.verdict) return 'Cevabı seçin: doğru ya da yanlış'
    if (tpl === 'skor' && !content.score) return 'Skoru girin'
    if (tpl === 'saglik-seti' && content.items.length < 2) return 'En az 2 madde yazın'
    if (tpl === 'rakam' && content.facts.length < 2) return 'En az 2 rakam yazın'
    return null
  })()

  const body = (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 md:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label="Şablona gönder" className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-[rgb(var(--color-card))] shadow-2xl md:rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[rgb(var(--color-border))] px-4 py-2.5">
          <p className="flex-1 text-[13px] font-black text-[rgb(var(--color-text))]">Şablona gönder</p>
          <button type="button" onClick={() => setShowSettings((v) => !v)} title="Boyut ve imza" className={cn('rounded-md p-1.5 hover:bg-[rgb(var(--color-surface))]', showSettings && 'bg-[rgb(var(--color-surface))]')}>
            <Settings2 className="h-4 w-4" />
          </button>
          <a href={`/admin/kart-studyosu?haber=${encodeURIComponent(newsId)}`} data-card-studio-link className="mr-1 rounded-md px-2 py-1.5 text-[12.5px] font-semibold text-[rgb(var(--color-brand))] hover:bg-[rgb(var(--color-surface))]">Kart Stüdyosunda aç</a>
          <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-md p-1.5 hover:bg-[rgb(var(--color-surface))]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {showSettings ? (
          <div className="grid gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-4 py-2.5 text-[11px] md:grid-cols-2">
            <label className="flex items-center gap-2">
              <span className="w-12 font-bold">Boyut</span>
              {(['4:5', '9:16', '1:1'] as const).map((a) => (
                <button key={a} type="button" onClick={() => { setAspect(a); setOut(null) }} className={cn('rounded-md border px-2 py-0.5 font-bold', aspect === a ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))]')}>
                  {a}
                </button>
              ))}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-12 font-bold">İmza</span>
              {([['nahaber', 'Filigransız'], ['custom', 'Özel imza']] as const).map(([m, l]) => (
                <button key={m} type="button" onClick={() => { setSig((s) => ({ ...s, mode: m })); setOut(null) }} className={cn('rounded-md border px-2 py-0.5 font-bold', sig.mode === m ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))]')}>
                  {l}
                </button>
              ))}
              {sig.mode === 'custom' ? (
                <>
                  <input className={cn(inp, 'w-32')} placeholder="Ad" value={sig.name} maxLength={40} onChange={(e) => { setSig((s) => ({ ...s, name: e.target.value })); setOut(null) }} />
                  <input className={cn(inp, 'w-28')} placeholder="@kullanici" value={sig.handle} maxLength={31} onChange={(e) => { setSig((s) => ({ ...s, handle: e.target.value })); setOut(null) }} />
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {loading || !info || !content ? (
            <div className="flex items-center gap-2 py-10 text-[12px] text-[rgb(var(--color-muted))]">
              <Loader2 className="h-4 w-4 animate-spin" /> Haber okunuyor…
            </div>
          ) : (
            <>
              {info.review || info.sensitive ? <p role="note" className="mb-2 rounded-md bg-amber-50 px-2 py-1.5 text-[12px] font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">Hassas haber: yalnız sade şablonlar açık. Paylaşmadan önce başlığı ve metni bir editör okuyup onaylamalı.</p> : null}
              <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Kart şablonu">
                {info.templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.blocked ?? t.desc}
                    aria-pressed={t.id === tpl}
                    aria-disabled={t.blocked ? true : undefined}
                    onClick={() => { if (t.blocked) toast.error(t.blocked); else if (t.id !== tpl) void load(t.id) }}
                    className={cn('rounded-lg border px-2.5 py-1 text-[11px] font-bold', t.blocked ? 'cursor-not-allowed border-dashed border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] line-through opacity-60' : t.id === tpl ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')}
                  >
                    {t.label}
                    {!t.blocked && t.id === info.suggested ? <span className={cn('ml-1 rounded px-1 text-[9px]', t.id === tpl ? 'bg-white/25' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200')}>önerilen</span> : null}
                  </button>
                ))}
              </div>
              {info.templates.some((t) => t.blocked) ? (
                <ul className="mb-3 list-disc space-y-0.5 pl-5 text-[11.5px] text-[rgb(var(--color-muted))]">
                  {[...new Set(info.templates.map((t) => t.blocked).filter((r): r is string => Boolean(r)))].map((r) => <li key={r}>Kapalı şablonlar: {r}</li>)}
                </ul>
              ) : null}

              <div className="grid gap-3 md:grid-cols-[1fr_260px]">
                <div className="space-y-2 text-[11px]">
                  <label className="block">
                    <span className="font-bold">Üst etiket</span>
                    <input className={inp} value={content.kicker} maxLength={60} onChange={(e) => set({ kicker: e.target.value })} />
                  </label>
                  <label className="block">
                    <span className="font-bold">Başlık</span>
                    <textarea className={inp} rows={2} value={content.headline} maxLength={160} onChange={(e) => set({ headline: e.target.value })} />
                  </label>
                  {tpl === 'manset' || tpl === 'vefat' || tpl === 'dogru-yanlis' ? (
                    <label className="block">
                      <span className="font-bold">Alt metin</span>
                      <textarea className={inp} rows={2} value={content.sub} maxLength={240} onChange={(e) => set({ sub: e.target.value })} />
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
                      <input className={inp} placeholder="Ev sahibi" value={content.score?.home ?? ''} onChange={(e) => set({ score: { home: e.target.value, away: content.score?.away ?? '', hs: content.score?.hs ?? 0, as: content.score?.as ?? 0, note: content.score?.note ?? '' } })} />
                      <input className={inp} type="number" min={0} max={99} value={content.score?.hs ?? 0} onChange={(e) => set({ score: { home: content.score?.home ?? '', away: content.score?.away ?? '', hs: Number(e.target.value), as: content.score?.as ?? 0, note: content.score?.note ?? '' } })} />
                      <input className={inp} type="number" min={0} max={99} value={content.score?.as ?? 0} onChange={(e) => set({ score: { home: content.score?.home ?? '', away: content.score?.away ?? '', hs: content.score?.hs ?? 0, as: Number(e.target.value), note: content.score?.note ?? '' } })} />
                      <input className={inp} placeholder="Deplasman" value={content.score?.away ?? ''} onChange={(e) => set({ score: { home: content.score?.home ?? '', away: e.target.value, hs: content.score?.hs ?? 0, as: content.score?.as ?? 0, note: content.score?.note ?? '' } })} />
                    </div>
                  ) : null}
                  {tpl === 'hava' ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      <input className={inp} placeholder="Yer" value={content.weather?.place ?? ''} onChange={(e) => set({ weather: { place: e.target.value, temp: content.weather?.temp ?? '', cond: content.weather?.cond ?? '', alert: content.weather?.alert ?? '' } })} />
                      <input className={inp} placeholder="Sıcaklık (°C)" value={content.weather?.temp ?? ''} onChange={(e) => set({ weather: { place: content.weather?.place ?? '', temp: e.target.value, cond: content.weather?.cond ?? '', alert: content.weather?.alert ?? '' } })} />
                      <input className={inp} placeholder="Durum" value={content.weather?.cond ?? ''} onChange={(e) => set({ weather: { place: content.weather?.place ?? '', temp: content.weather?.temp ?? '', cond: e.target.value, alert: content.weather?.alert ?? '' } })} />
                    </div>
                  ) : null}
                  {tpl === 'rakam' ? (
                    <label className="block">
                      <span className="font-bold">Rakamlar (her satır: değer | açıklama)</span>
                      <textarea
                        className={inp}
                        rows={3}
                        value={content.facts.map((f) => `${f.value} | ${f.label}`).join('\n')}
                        onChange={(e) => set({ facts: e.target.value.split('\n').map((l) => { const [v, ...r] = l.split('|'); return { value: (v ?? '').trim(), label: r.join('|').trim() } }).filter((f) => f.value).slice(0, 3) })}
                      />
                    </label>
                  ) : null}
                  {['saglik-seti', 'mevsim-liste', 'tarim-takvimi', 'dogru-yanlis'].includes(tpl) ? (
                    <label className="block">
                      <span className="font-bold">Maddeler (her satır: başlık | açıklama)</span>
                      <textarea
                        className={inp}
                        rows={5}
                        value={content.items.map((x) => `${x.title} | ${x.text}`).join('\n')}
                        onChange={(e) => set({ items: e.target.value.split('\n').map((l) => { const [t, ...r] = l.split('|'); return { title: (t ?? '').trim(), text: r.join('|').trim() } }).filter((x) => x.title || x.text).slice(0, 8) })}
                      />
                    </label>
                  ) : null}
                  {problem ? <p className="rounded-md bg-amber-50 px-2 py-1 font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">{problem}</p> : null}
                  {textWarnings.length ? <ul role="note" data-card-text-warnings className="list-disc rounded-md bg-amber-50 py-1 pl-6 pr-2 text-[12px] font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">{textWarnings.map((w) => <li key={w}>{w}</li>)}</ul> : null}
                  <button type="button" disabled={rendering || !!problem} onClick={() => void render()} className="flex items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-[12px] font-black text-white disabled:opacity-40">
                    {rendering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    {out ? 'Yeniden üret' : 'Kartları üret'}
                  </button>
                </div>

                <div>
                  {out ? (
                    <div className="flex snap-x gap-2 overflow-x-auto pb-1">
                      {out.urls.map((u, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={u} src={u} alt={`Kart ${i + 1}`} className="w-[220px] shrink-0 snap-start rounded-lg border border-[rgb(var(--color-border))]" />
                      ))}
                    </div>
                  ) : (
                    <div className="flex aspect-[4/5] items-center justify-center rounded-lg border border-dashed border-[rgb(var(--color-border))] p-4 text-center text-[11px] text-[rgb(var(--color-muted))]">
                      Önizleme «Kartları üret» ile gerçek görsel olarak çizilir.
                    </div>
                  )}
                </div>
              </div>

              {out ? (
                <div className="mt-3 border-t border-[rgb(var(--color-border))] pt-2">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">
                    Paylaş · {out.urls.length > 1 ? `${out.urls.length} kare kaydırmalı` : 'tek görsel'}
                  </p>
                  {!info.published ? <p className="text-[11px] text-[rgb(var(--color-muted))]">Haber yayımlanınca paylaşılabilir.</p> : null}
                  {info.published && !accounts.length ? <p className="text-[11px] text-[rgb(var(--color-muted))]">Yetkili olduğunuz bağlı Instagram / Facebook hesabı yok.</p> : null}
                  <div className="grid gap-1.5 md:grid-cols-2">
                    {info.published
                      ? accounts.map((a) => (
                          <div key={a.accountId} className="flex items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 text-[11px]">
                            <span className="w-6 font-black">{a.platform === 'instagram' ? 'IG' : 'FB'}</span>
                            <span className="min-w-0 flex-1 truncate" title={a.reason ?? ''}>
                              {a.displayName}
                              {a.reason ? <span className="block truncate text-[10px] text-[rgb(var(--color-muted))]">{a.reason}</span> : null}
                            </span>
                            <button
                              type="button"
                              disabled={!a.selectable || sharing[a.accountId] === 'busy' || sharing[a.accountId] === 'ok'}
                              onClick={() => void share(a)}
                              className="rounded-md border border-[rgb(var(--color-border))] px-2 py-0.5 font-bold disabled:opacity-40"
                            >
                              {sharing[a.accountId] === 'busy' ? <Loader2 className="h-3 w-3 animate-spin" /> : sharing[a.accountId] === 'ok' ? 'Paylaşıldı' : sharing[a.accountId] === 'err' ? 'Tekrar dene' : 'Paylaş'}
                            </button>
                          </div>
                        ))
                      : null}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  )
  return typeof document === 'undefined' ? null : createPortal(body, document.body)
}
