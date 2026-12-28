'use client'

/**
 * «ŞİMDİ DENE» — kaynağı zamanını beklemeden canlı tarar ve sonucu gösterir:
 * keşifte bulunan bağlantılar, çekilen haberler (Ham Haberler'e yazıldı), atlananlar ve sebepleri.
 * Açıldığı anda çalışır; «Tekrar dene» ile yeniden çalıştırılır. AI çağrısı yok.
 */
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, ExternalLink, Image as ImageIcon, Loader2, RefreshCw, X } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'

type RunResult = {
  ok: true
  seconds: number
  fetched: number
  duplicates: number
  discovered: number
  inserted: number
  discoveryError: string | null
  pendingForSource: number
  articles: Array<{ id: string; title: string; quality: string; hasImage: boolean; url: string }>
  failures: Record<string, number>
}

const QUALITY_TEXT: Record<string, [string, string]> = {
  GOOD: ['iyi', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  PARTIAL: ['kısmi', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  LOW_CONFIDENCE: ['zayıf', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
}

function verdict(r: RunResult): { ok: boolean; text: string } {
  if (r.articles.length > 0) return { ok: true, text: `Kaynak çalışıyor — ${r.articles.length} haber çekildi ve Ham Haberler'e eklendi.` }
  if (r.discoveryError && r.discovered === 0) return { ok: false, text: `Kaynak okunamadı: ${r.discoveryError}. RSS / site haritası adresini «Ayarlar»dan kontrol edin.` }
  if (r.discovered === 0) return { ok: false, text: 'Sitede haber bağlantısı bulunamadı. RSS ya da site haritası boş olabilir.' }
  if (r.inserted === 0 && r.pendingForSource === 0) return { ok: true, text: `Kaynak okunuyor (${r.discovered} bağlantı) ama hepsi daha önce çekilmiş — yeni haber yok.` }
  return { ok: false, text: 'Bağlantılar bulundu ama haber metni çekilemedi. Aşağıdaki sebeplere bakın.' }
}

export function SourceRunNowPanel({ sourceId, sourceName, onClose, onDone }: { sourceId: string; sourceName?: string; onClose?: () => void; onDone?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<RunResult | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const started = useRef(false)

  const run = useCallback(async () => {
    setBusy(true)
    setErr(null)
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const r = await fetch('/api/admin/crawler/sources/run-now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ id: sourceId, maxFetch: 6 }),
      })
      const j = (await r.json().catch(() => ({}))) as RunResult & { error?: string }
      if (!r.ok) throw new Error(j.error || `Deneme başarısız (${r.status})`)
      setRes(j)
      onDone?.()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Deneme başarısız')
    } finally {
      setBusy(false)
    }
  }, [sourceId, onDone])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void run()
  }, [run])

  const v = res ? verdict(res) : null
  const failures = res ? Object.entries(res.failures) : []

  return (
    <div className="space-y-3 p-3 text-sm" data-source-run-now>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-bold">Canlı deneme{sourceName ? ` · ${sourceName}` : ''}</p>
        <span className="text-xs text-[rgb(var(--color-muted))]">Zamanı beklemeden tarar, en çok 6 haber çeker</span>
        <div className="ml-auto flex gap-2">
          <button type="button" disabled={busy} onClick={() => void run()} className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1 text-xs font-bold disabled:opacity-50">
            <RefreshCw className={cn('h-3.5 w-3.5', busy && 'animate-spin')} /> Tekrar dene
          </button>
          {onClose ? (
            <button type="button" aria-label="Kapat" onClick={onClose} className="rounded-lg p-1 text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-card))]"><X className="h-4 w-4" /></button>
          ) : null}
        </div>
      </div>

      {busy ? (
        <p className="flex items-center gap-2 text-[rgb(var(--color-muted))]"><Loader2 className="h-4 w-4 animate-spin" /> Kaynak taranıyor ve haberler çekiliyor (genelde 10–60 sn)…</p>
      ) : null}
      {err ? <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-red-700 dark:bg-red-950/30 dark:text-red-300"><AlertTriangle className="h-4 w-4" /> {err}</p> : null}

      {res && v && !busy ? (
        <>
          <p className={cn('flex items-start gap-2 rounded-lg px-3 py-2 font-semibold', v.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100')}>
            {v.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
            {v.text}
          </p>
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              ['Bulunan bağlantı', res.discovered],
              ['Yeni bağlantı', res.inserted],
              ['Sırada bekleyen', res.pendingForSource],
              ['Çekilen sayfa', res.fetched],
              ['Ham haber', res.articles.length],
              ['Tekrar', res.duplicates],
            ].map(([l, n]) => (
              <span key={String(l)} className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2.5 py-1">
                <b className="text-sm">{n}</b> <span className="text-[rgb(var(--color-muted))]">{l}</span>
              </span>
            ))}
            <span className="px-1 py-1 text-[rgb(var(--color-muted))]">{res.seconds} sn</span>
          </div>
          {res.articles.length ? (
            <ul className="divide-y divide-[rgb(var(--color-border))] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
              {res.articles.map((a) => {
                const q = QUALITY_TEXT[a.quality] ?? [a.quality.toLowerCase(), 'bg-slate-100 text-slate-700']
                return (
                  <li key={a.id} className="flex items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate font-medium" title={a.title}>{a.title}</span>
                    {a.hasImage ? <ImageIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label="Görsel var" /> : null}
                    <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold', q[1])}>{q[0]}</span>
                    <a href={a.url} target="_blank" rel="noreferrer" aria-label="Kaynakta aç" className="shrink-0 text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]"><ExternalLink className="h-3.5 w-3.5" /></a>
                  </li>
                )
              })}
            </ul>
          ) : null}
          {failures.length ? (
            <p className="text-xs text-[rgb(var(--color-muted))]">
              Atlananlar: {failures.map(([k, n]) => `${k} (${n})`).join(' · ')}
            </p>
          ) : null}
          {res.articles.length ? (
            <Link href="/admin/news?filter=raw" className="inline-block text-xs font-bold text-red-700 underline dark:text-red-300">Ham Haberler'de gör →</Link>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
