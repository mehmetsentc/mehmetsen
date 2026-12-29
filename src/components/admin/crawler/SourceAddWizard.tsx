'use client'

/**
 * KAYNAK EKLE — 3 adım: (1) site adresi (+ yerel kaynaksa il) → (2) sistem siteyi tarar ve örnek
 * haber çeker, sonuç sade dille gösterilir → (3) kazıma ayarları (görsel sayısı, video) ve
 * «Onayla ve başlat». Türkçe ve yabancı dildeki siteler eklenebilir (dil kendiliğinden bulunur).
 * Test kalıcı kayıt yazmaz; aynı site ikinci kez eklenmez.
 */
import { useState } from 'react'
import { CheckCircle2, Loader2, Search, XCircle } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { cn } from '@/lib/utils'
import { ScrapeSettingsFields, type ScrapeForm } from './ScrapeSettingsFields'
import { SourceRunNowPanel } from './SourceRunNowPanel'

type Discover = {
  discovered: { domain: string; baseUrl: string; rssUrls: string[]; sitemapUrls: string[]; language: string; countryCode: string; suggestedDiscoveryMethod: string }
  test: {
    outcome: string
    tier: string
    discovery: { discovered: number }
    samples: Array<{ ok?: boolean; httpStatus?: number; wordCount?: number; image?: boolean; date?: boolean }>
    proposed: { discoveryType: string; rssUrls: string[]; sitemapUrls: string[]; fetchMode: string; requiresJavascript: boolean; crawlInterval: number; qualityTier: string }
  } | null
}

const LANG: Record<string, string> = { tr: 'Türkçe', en: 'İngilizce', de: 'Almanca', fr: 'Fransızca', es: 'İspanyolca', ar: 'Arapça', ru: 'Rusça', it: 'İtalyanca' }
const TIER: Record<string, [string, string]> = {
  TIER_A: ['Çok iyi', 'text-emerald-700'],
  TIER_B: ['İyi', 'text-emerald-700'],
  TIER_C: ['Zayıf — sayfa tarayıcı istiyor olabilir', 'text-amber-700'],
  BLOCKED: ['Haber çekilemedi', 'text-red-600'],
}

async function call(path: string, method: 'POST', body: unknown) {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: res.ok, j }
}

export function SourceAddWizard({ onAdded }: { onAdded: () => void }) {
  const [url, setUrl] = useState('')
  const [city, setCity] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState<null | 'scan' | 'save'>(null)
  const [err, setErr] = useState<string | null>(null)
  const [res, setRes] = useState<Discover | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null)
  const [scrape, setScrape] = useState<ScrapeForm>({ images: 3, video: false })

  const scan = async () => {
    setBusy('scan')
    setErr(null)
    setRes(null)
    setDone(null)
    setAdded(null)
    const r = await call('/api/admin/crawler/discover', 'POST', { domain: url.trim(), test: true })
    setBusy(null)
    if (!r.ok) return setErr(String(r.j.error ?? 'Site taranamadı'))
    const d = r.j as unknown as Discover
    setRes(d)
    if (!name) setName(d.discovered.domain)
  }
  const approve = async () => {
    if (!res?.discovered) return
    setBusy('save')
    setErr(null)
    const d = res.discovered
    const p = res.test?.proposed
    const cityName = TURKISH_PROVINCES.find((x) => x.slug === city)?.name ?? null
    const r = await call('/api/admin/crawler/sources', 'POST', {
      approve: true,
      start: true,
      name: name.trim() || d.domain,
      domain: d.domain,
      baseUrl: d.baseUrl,
      countryCode: d.countryCode || 'TR',
      language: d.language || 'tr',
      city: cityName,
      discoveryMethod: p?.discoveryType ?? d.suggestedDiscoveryMethod,
      rssUrls: p?.rssUrls ?? d.rssUrls,
      sitemapUrls: p?.sitemapUrls ?? d.sitemapUrls,
      articleFetchMode: p?.fetchMode ?? 'HTTP',
      requiresJavascript: p?.requiresJavascript ?? false,
      crawlIntervalSeconds: p?.crawlInterval ?? 360,
      qualityTier: p?.qualityTier,
      scrape,
    })
    setBusy(null)
    if (!r.ok) return setErr(String(r.j.error ?? 'Kaydedilemedi'))
    setDone(`${name.trim() || d.domain} eklendi ve taramaya başladı. Şimdi canlı deneniyor…`)
    const src = (r.j as { source?: { id?: string } }).source
    if (src?.id) setAdded({ id: src.id, name: name.trim() || d.domain })
    setRes(null)
    setUrl('')
    setName('')
    setCity('')
    onAdded()
  }

  const t = res?.test
  const okSamples = t?.samples.filter((x) => x.ok !== false && (x.wordCount ?? 0) >= 80) ?? []
  const path = res ? (res.discovered.rssUrls.length ? 'RSS akışı' : res.discovered.sitemapUrls.length ? 'Site haritası' : 'Ana sayfadaki haber bağlantıları') : ''
  return (
    <section className="space-y-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
      <h2 className="text-base font-bold">Yeni kaynak ekle</h2>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (url.trim()) void scan()
        }}
      >
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Site adresi — ör. ornekhaber.com ya da https://www.bbc.com/news" className="min-w-[260px] flex-1 rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-3 py-2 text-sm" />
        <select value={city} onChange={(e) => setCity(e.target.value)} className="rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-2 text-sm" aria-label="Yerel kaynaksa il">
          <option value="">Ulusal / yabancı kaynak</option>
          {TURKISH_PROVINCES.map((p) => (
            <option key={p.slug} value={p.slug}>Yerel: {p.name}</option>
          ))}
        </select>
        <button type="submit" disabled={!url.trim() || !!busy} className="inline-flex items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
          {busy === 'scan' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Siteyi tara
        </button>
      </form>
      {busy === 'scan' ? <p className="text-xs text-[rgb(var(--color-muted))]">Site taranıyor, örnek haberler çekiliyor (15–40 sn)…</p> : null}
      {err ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{err}</p> : null}
      {done ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">{done}</p> : null}
      {added ? (
        <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]">
          <SourceRunNowPanel key={added.id} sourceId={added.id} sourceName={added.name} onClose={() => setAdded(null)} onDone={onAdded} />
        </div>
      ) : null}

      {res ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-[rgb(var(--color-border))] p-3 text-sm">
            <p className="font-bold">Tarama sonucu — {res.discovered.domain}</p>
            <p>Dil: <b>{LANG[res.discovered.language] ?? res.discovered.language}</b>{res.discovered.language !== 'tr' ? <span className="text-[rgb(var(--color-muted))]"> · «AI ile yaz» haberi Türkçe yazar; Ham Haberler'de «Çevir» ile okunabilir</span> : null}</p>
            <p>Haberler nereden okunacak: <b>{path}</b></p>
            <p>Bulunan haber bağlantısı: <b>{t?.discovery.discovered ?? 0}</b></p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(t?.samples ?? []).map((x, i) => {
                const good = x.ok !== false && (x.wordCount ?? 0) >= 80
                return (
                  <span key={i} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', good ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300')}>
                    {good ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                    Örnek {i + 1}: {good ? `${x.wordCount} kelime${x.image ? ' · görsel' : ''}${x.date ? ' · tarih' : ''}` : `çekilemedi${x.httpStatus ? ` (${x.httpStatus})` : ''}`}
                  </span>
                )
              })}
            </div>
            <p className={cn('pt-1 font-bold', TIER[t?.tier ?? '']?.[1] ?? '')}>Kalite: {TIER[t?.tier ?? '']?.[0] ?? (t?.tier || 'bilinmiyor')}</p>
          </div>
          <div className="space-y-2 rounded-xl border border-[rgb(var(--color-border))] p-3 text-sm">
            <label className="block text-xs font-semibold">
              Kaynak adı
              <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 text-sm font-normal" />
            </label>
            <ScrapeSettingsFields value={scrape} onChange={setScrape} />
            <button type="button" disabled={!!busy || !okSamples.length} onClick={() => void approve()} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-sm font-bold text-white disabled:opacity-40" title={!okSamples.length ? 'Örnek haber çekilemedi — bu site şu an eklenemez' : undefined}>
              {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Onayla ve başlat
            </button>
            {!okSamples.length ? <p className="text-xs text-red-600">Örnek haber çekilemedi; site korumalı ya da içerik tarayıcıda yükleniyor olabilir.</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}
