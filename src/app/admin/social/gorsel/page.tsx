'use client'

/**
 * /admin/social/gorsel — Post Kartı Stüdyosu
 *
 * Canva-like arayüz: haber seç → tema + boyut seç → kart üret → paylaş.
 * Backend: /api/admin/news/[id]/cards (GET bilgi, POST render/share)
 */

import { useCallback, useEffect, useState } from 'react'
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { auth } from '@/lib/firebase/auth'
import { ChevronDown, Download, ImageIcon, Layers, Loader2, RefreshCw, Send, Sparkles } from 'lucide-react'
import type { CardAspect } from '@/lib/newsCards/newsCardRender'
import type { NewsCardContent, NewsCardTemplate } from '@/lib/newsCards/newsCardModel'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { CMSHeader } from '@/components/admin/CMSHeader'

// ── Kategori renk/isim haritası ─────────────────────────────────────────────
const CAT_COLOR: Record<string, string> = {
  gundem: '#e11d48', siyaset: '#7c3aed', spor: '#16a34a', futbol: '#15803d',
  ekonomi: '#d97706', teknoloji: '#2563eb', kultur: '#7c3aed', magazin: '#be185d',
  'yerel-haber': '#059669', dunya: '#475569', saglik: '#e11d48', hava: '#0369a1',
  tarim: '#4d7c0f', anma: '#52525b', etkinlik: '#9d174d', sondakika: '#e31b23',
  asayis: '#1e3a8a',
}
const CAT_LABEL: Record<string, string> = {
  gundem: 'Gündem', siyaset: 'Siyaset', spor: 'Spor', futbol: 'Futbol',
  ekonomi: 'Ekonomi', teknoloji: 'Teknoloji', kultur: 'Kültür', magazin: 'Magazin',
  'yerel-haber': 'Yerel', dunya: 'Dünya', saglik: 'Sağlık', hava: 'Hava',
  tarim: 'Tarım', anma: 'Anma', etkinlik: 'Etkinlik', sondakika: 'Son Dakika',
  asayis: 'Asayiş',
}

// ── Tema tanımları (newsCardRender.ts CARD_THEMES ile eşleşmeli) ─────────────
type ThemeId = string
interface ThemeMeta {
  id: ThemeId
  label: string
  desc: string
  g1: string   // gradient üst (CSS)
  g2: string   // gradient alt (CSS)
  accent: string
  topBand?: string
  leftStrip?: string
  grayscale?: boolean
  tint?: string
  group: string
}

const THEMES: ThemeMeta[] = [
  // ── Haberler
  { id: 'haber',      label: 'Haber',        desc: 'Lacivert gradient',       g1: 'rgba(0,0,0,0)',     g2: 'rgba(7,21,58,0.95)',   accent: '#D91B1B',  group: 'Haberler' },
  { id: 'sondakika',  label: 'Son Dakika',   desc: 'Kırmızı üst bant',        g1: 'rgba(0,0,0,0)',     g2: 'rgba(0,0,0,0.90)',     accent: '#e31b23',  topBand: '#e31b23', group: 'Haberler' },
  { id: 'dunya',      label: 'Dünya',        desc: 'Derin mavi',               g1: 'rgba(0,0,0,0)',     g2: 'rgba(5,30,100,0.93)',  accent: '#1D4ED8',  group: 'Haberler' },
  { id: 'siyaset',    label: 'Siyaset',      desc: 'Mor zemin',                g1: 'rgba(0,0,0,0)',     g2: 'rgba(40,5,80,0.93)',   accent: '#4C1D95',  group: 'Haberler' },
  // ── Asayiş / Olay
  { id: 'asayis',     label: 'Asayiş',       desc: 'Koyu mavi + şerit',        g1: 'rgba(0,0,0,0)',     g2: 'rgba(5,10,30,0.96)',   accent: '#1E3A8A',  leftStrip: '#1E3A8A', group: 'Asayiş / Olay' },
  { id: 'kaza-olum',  label: 'Kaza / Ölüm',  desc: 'Gri tonlu fotoğraf',       g1: 'rgba(0,0,0,0)',     g2: 'rgba(0,0,0,0.95)',     accent: '#374151',  grayscale: true, group: 'Asayiş / Olay' },
  { id: 'anma',       label: 'Anma / Vefat', desc: 'Siyah + gri ton',          g1: 'rgba(10,10,10,0)',  g2: 'rgba(10,10,10,0.95)',  accent: '#52525B',  grayscale: true, group: 'Asayiş / Olay' },
  // ── Etkinlik / Kültür
  { id: 'etkinlik',   label: 'Etkinlik',     desc: 'Fuşya alt gradient',       g1: 'rgba(0,0,0,0)',     g2: 'rgba(88,10,60,0.93)',  accent: '#BE185D',  tint: 'rgba(190,24,93,0.18)', group: 'Etkinlik / Kültür' },
  { id: 'sinema',     label: 'Sinema',       desc: 'Mor sinema tonu',           g1: 'rgba(0,0,0,0)',     g2: 'rgba(60,5,80,0.93)',   accent: '#7E22CE',  tint: 'rgba(192,132,252,0.15)', group: 'Etkinlik / Kültür' },
  { id: 'kultur',     label: 'Kültür / Tiyatro', desc: 'Koyu mor',             g1: 'rgba(0,0,0,0)',     g2: 'rgba(70,10,120,0.92)', accent: '#7E22CE',  group: 'Etkinlik / Kültür' },
  { id: 'magazin',    label: 'Magazin',      desc: 'Pembe gradient',           g1: 'rgba(0,0,0,0)',     g2: 'rgba(80,5,50,0.92)',   accent: '#BE185D',  tint: 'rgba(244,114,182,0.15)', group: 'Etkinlik / Kültür' },
  // ── Sağlık / Bilim
  { id: 'saglik',     label: 'Sağlık',       desc: 'Yeşil-teal tonu',          g1: 'rgba(0,0,0,0)',     g2: 'rgba(5,80,70,0.93)',   accent: '#0F766E',  tint: 'rgba(45,212,191,0.12)', group: 'Sağlık / Bilim' },
  { id: 'bilgi',      label: 'Bilgi / Teknoloji', desc: 'İndigo zemin',        g1: 'rgba(0,0,0,0)',     g2: 'rgba(15,20,80,0.93)',  accent: '#4338CA',  group: 'Sağlık / Bilim' },
  { id: 'hava',       label: 'Hava Durumu',  desc: 'Mavi gök tonu',            g1: 'rgba(0,0,0,0)',     g2: 'rgba(2,30,65,0.92)',   accent: '#0369A1',  tint: 'rgba(56,189,248,0.12)', group: 'Sağlık / Bilim' },
  // ── Ekonomi / Yaşam
  { id: 'ekonomi',    label: 'Ekonomi',      desc: 'Altın-kahve tonu',         g1: 'rgba(0,0,0,0)',     g2: 'rgba(40,25,5,0.95)',   accent: '#B45309',  group: 'Ekonomi / Yaşam' },
  { id: 'spor',       label: 'Spor',         desc: 'Yeşil + sol şerit',        g1: 'rgba(0,0,0,0)',     g2: 'rgba(5,40,15,0.95)',   accent: '#15803D',  leftStrip: '#15803D', group: 'Ekonomi / Yaşam' },
  { id: 'tarim',      label: 'Tarım',        desc: 'Toprak yeşili',            g1: 'rgba(0,0,0,0)',     g2: 'rgba(15,45,5,0.95)',   accent: '#4D7C0F',  group: 'Ekonomi / Yaşam' },
]

// Kategori → önerilen tema
const CAT_THEME: Record<string, ThemeId> = {
  sondakika: 'sondakika', asayis: 'asayis', kaza: 'kaza-olum', anma: 'anma', vefat: 'anma',
  etkinlik: 'etkinlik', festival: 'etkinlik', konser: 'etkinlik', tiyatro: 'kultur',
  sinema: 'sinema', saglik: 'saglik', ekonomi: 'ekonomi', finans: 'ekonomi', borsa: 'ekonomi',
  spor: 'spor', futbol: 'spor', basketbol: 'spor', voleybol: 'spor',
  magazin: 'magazin', teknoloji: 'bilgi', bilim: 'bilgi', egitim: 'bilgi',
  dunya: 'dunya', siyaset: 'siyaset', tarim: 'tarim', hava: 'hava',
  kultur: 'kultur', 'kultur-sanat': 'kultur',
}

function suggestTheme(categoryId: string): ThemeId {
  const c = categoryId.toLocaleLowerCase('tr-TR').replace(/[ğ]/g, 'g').replace(/[ı]/g, 'i').replace(/[ş]/g, 's').replace(/[ü]/g, 'u').replace(/[ö]/g, 'o').replace(/[ç]/g, 'c')
  return CAT_THEME[c] ?? 'haber'
}

// ── Tipler ───────────────────────────────────────────────────────────────────
interface NewsRow {
  id: string
  title: string
  categoryId: string
  imageUrl?: string
  images?: string[]
  slug?: string
}

interface AccountOption {
  accountId: string
  platform: 'instagram' | 'facebook'
  displayName: string
  username: string | null
  selectable: boolean
  reason: string | null
}

const ASPECTS: { id: CardAspect; label: string; w: number; h: number }[] = [
  { id: '4:5',  label: '4:5',  w: 1080, h: 1350 },
  { id: '9:16', label: '9:16', w: 1080, h: 1920 },
  { id: '1:1',  label: '1:1',  w: 1080, h: 1080 },
]

// ── Küçük NaHaber logosu SVG ─────────────────────────────────────────────────
function NahaberLogoSvg({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <rect x="6" y="10" width="14" height="60" rx="3" fill="white"/>
      <polygon points="20,10 34,70 48,10" fill="white"/>
      <rect x="34" y="10" width="14" height="60" rx="3" fill="white"/>
      <rect x="52" y="22" width="44" height="38" rx="8" fill="#D91B1B"/>
      <polygon points="62,60 56,72 70,60" fill="#D91B1B"/>
      <rect x="60" y="31" width="28" height="4" rx="2" fill="white"/>
      <rect x="60" y="40" width="22" height="4" rx="2" fill="white"/>
      <rect x="60" y="49" width="25" height="4" rx="2" fill="white"/>
    </svg>
  )
}

// ── Tema thumbnail SVG ────────────────────────────────────────────────────────
function ThemeThumb({ th, aspect, imageUrl }: { th: ThemeMeta; aspect: CardAspect; imageUrl?: string }) {
  const W = 68
  const H = aspect === '9:16' ? 120 : aspect === '1:1' ? 68 : 85
  const gradId = `tg_${th.id.replace(/-/g, '_')}`
  const tintId = `tt_${th.id.replace(/-/g, '_')}`

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="30%" stopColor={th.g1}/>
          <stop offset="100%" stopColor={th.g2}/>
        </linearGradient>
        {th.tint && (
          <radialGradient id={tintId} cx="1" cy="0" r="0.7">
            <stop offset="0%" stopColor={th.tint}/>
            <stop offset="100%" stopColor="rgba(0,0,0,0)"/>
          </radialGradient>
        )}
      </defs>
      {/* fotoğraf zemin */}
      {imageUrl
        ? <image href={imageUrl} x="0" y="0" width={W} height={H} preserveAspectRatio="xMidYMid slice" style={th.grayscale ? { filter: 'grayscale(100%) brightness(0.6)' } : undefined}/>
        : <rect x="0" y="0" width={W} height={H} fill="#1a1a1a"/>
      }
      {/* tint */}
      {th.tint && <rect x="0" y="0" width={W} height={H} fill={`url(#${tintId})`}/>}
      {/* üst bant */}
      {th.topBand && <rect x="0" y="0" width={W} height="12" fill={th.topBand}/>}
      {/* gradient overlay */}
      <rect x="0" y="0" width={W} height={H} fill={`url(#${gradId})`}/>
      {/* sol şerit */}
      {th.leftStrip && <rect x="0" y="0" width="5" height={H} fill={th.leftStrip}/>}
      {/* kicker kutu */}
      <rect x={th.leftStrip ? 9 : 5} y={H * 0.56} width="28" height="10" rx="2" fill={th.accent}/>
      <text x={th.leftStrip ? 11 : 7} y={H * 0.56 + 7.5} fontSize="4.5" fontWeight="bold" fill="#fff" fontFamily="sans-serif">KIKER</text>
      {/* başlık satırı */}
      <rect x={th.leftStrip ? 9 : 5} y={H * 0.56 + 13} width={W - (th.leftStrip ? 18 : 10)} height="4" rx="1" fill="rgba(255,255,255,0.85)"/>
      <rect x={th.leftStrip ? 9 : 5} y={H * 0.56 + 20} width={W - (th.leftStrip ? 28 : 20)} height="4" rx="1" fill="rgba(255,255,255,0.65)"/>
      {/* logo alanı */}
      <circle cx={W - 7} cy={H - 7} r="4" fill="rgba(0,0,0,0.5)"/>
      <text x={W - 10} y={H - 4} fontSize="3.5" fill="white" fontFamily="sans-serif">N</text>
    </svg>
  )
}

// ── Auth token ───────────────────────────────────────────────────────────────
async function getToken(): Promise<string | null> {
  const user = auth.currentUser
  if (!user) return null
  return user.getIdToken()
}

// ── Görsel indirme ───────────────────────────────────────────────────────────
async function downloadImage(url: string, filename: string) {
  try {
    const res = await fetch(url)
    const blob = await res.blob()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
    URL.revokeObjectURL(a.href)
  } catch {
    window.open(url, '_blank')
  }
}

// ── Ana bileşen ──────────────────────────────────────────────────────────────
export default function PostKartiStudioPage() {
  const [articles, setArticles] = useState<NewsRow[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [catFilter, setCatFilter] = useState('all')

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>('haber')
  const [selectedAspect, setSelectedAspect] = useState<CardAspect>('4:5')
  const [suggestedTheme, setSuggestedTheme] = useState<ThemeId | null>(null)

  const [cardInfo, setCardInfo] = useState<{ content: NewsCardContent; accounts: AccountOption[]; suggested: NewsCardTemplate } | null>(null)
  const [infoLoading, setInfoLoading] = useState(false)

  const [renderResult, setRenderResult] = useState<{ key: string; urls: string[]; allKeys?: string[] } | null>(null)
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState<string | null>(null)
  const [previewIndex, setPreviewIndex] = useState(0)

  const [selectedAccount, setSelectedAccount] = useState<string>('')
  const [sharing, setSharing] = useState(false)
  const [shareMsg, setShareMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function loadArticles() {
    setListLoading(true)
    try {
      const cutoff = Date.now() - 48 * 60 * 60 * 1000
      const snap = await getDocs(
        query(
          collection(db, 'news'),
          where('status', '==', 'published'),
          where('createdAt', '>=', cutoff),
          orderBy('createdAt', 'desc'),
          limit(80)
        )
      )
      setArticles(snap.docs.map((d) => {
        const data = d.data()
        const imgs = Array.isArray(data.images) ? (data.images as string[]) : []
        return {
          id: d.id,
          title: data.title ?? '',
          categoryId: data.categoryId ?? 'gundem',
          imageUrl: data.imageUrl ?? '',
          images: imgs.length ? imgs : (data.imageUrl ? [data.imageUrl as string] : []),
          slug: data.slug ?? '',
        }
      }))
    } finally {
      setListLoading(false)
    }
  }

  useEffect(() => { void loadArticles() }, [])

  const fetchCardInfo = useCallback(async (newsId: string) => {
    setInfoLoading(true)
    setCardInfo(null)
    setRenderResult(null)
    setRenderError(null)
    setShareMsg(null)
    setSelectedAccount('')
    setPreviewIndex(0)
    try {
      const token = await getToken()
      const res = await fetch(`/api/admin/news/${newsId}/cards`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) return
      const data = await res.json() as { content: NewsCardContent; accounts: AccountOption[]; suggested: NewsCardTemplate }
      setCardInfo(data)
      if (data.accounts.length) setSelectedAccount(data.accounts.find(a => a.selectable)?.accountId ?? '')
    } finally {
      setInfoLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedId) void fetchCardInfo(selectedId)
  }, [selectedId, fetchCardInfo])

  // Haber seçilince kategori bazlı tema öner
  useEffect(() => {
    if (!selectedId) return
    const article = articles.find(a => a.id === selectedId)
    if (!article) return
    const suggested = suggestTheme(article.categoryId)
    setSuggestedTheme(suggested)
    setSelectedTheme(suggested)
  }, [selectedId, articles])

  useEffect(() => { setRenderResult(null); setRenderError(null); setShareMsg(null); setPreviewIndex(0) }, [selectedTheme, selectedAspect])

  async function handleRender() {
    if (!selectedId) return
    setRendering(true)
    setRenderError(null)
    setRenderResult(null)
    setShareMsg(null)
    setPreviewIndex(0)
    try {
      const token = await getToken()
      const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      const images = selected?.images ?? (selected?.imageUrl ? [selected.imageUrl] : [])
      const renders: { key: string; url: string }[] = []

      for (const img of images.slice(0, 10)) {
        const res = await fetch(`/api/admin/news/${selectedId}/cards`, {
          method: 'POST', headers,
          body: JSON.stringify({
            action: 'render',
            template: 'manset',
            aspect: selectedAspect,
            signature: { mode: 'nahaber' },
            edits: { theme: selectedTheme, ...(img ? { imageUrl: img } : {}) },
          }),
        })
        const data = await res.json() as { key?: string; urls?: string[]; error?: string; accounts?: AccountOption[] }
        if (!res.ok || !data.key || !data.urls?.[0]) {
          if (renders.length === 0) { setRenderError(data.error ?? 'Kartlar üretilemedi'); return }
          break
        }
        renders.push({ key: data.key, url: data.urls[0] })
        if (renders.length === 1 && data.accounts) {
          setCardInfo(prev => prev ? { ...prev, accounts: data.accounts! } : null)
          if (!selectedAccount && data.accounts!.length)
            setSelectedAccount(data.accounts!.find(a => a.selectable)?.accountId ?? '')
        }
      }

      if (renders.length === 0) { setRenderError('Kartlar üretilemedi'); return }
      setRenderResult({ key: renders[0]!.key, urls: renders.map(r => r.url), allKeys: renders.map(r => r.key) })
    } finally {
      setRendering(false)
    }
  }

  async function handleShare() {
    if (!selectedId || !renderResult?.key || !selectedAccount) return
    setSharing(true)
    setShareMsg(null)
    try {
      const token = await getToken()
      const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      const keys = renderResult.allKeys ?? [renderResult.key]
      const res = await fetch(`/api/admin/news/${selectedId}/cards`, {
        method: 'POST', headers,
        body: JSON.stringify({ action: 'share', key: keys[0], accountId: selectedAccount }),
      })
      const data = await res.json() as { error?: string }
      if (!res.ok) { setShareMsg({ ok: false, text: data.error ?? 'Paylaşım başarısız' }); return }
      setShareMsg({ ok: true, text: keys.length > 1 ? `İlk kart paylaşıldı. ${keys.length - 1} ek kart: kaydırmalı gönderi için elle ekleyin.` : 'Paylaşım başarılı!' })
    } finally {
      setSharing(false)
    }
  }

  const categories = ['all', ...Array.from(new Set(articles.map((a) => a.categoryId))).sort()]
  const filtered = catFilter === 'all' ? articles : articles.filter((a) => a.categoryId === catFilter)
  const selected = selectedId ? articles.find((a) => a.id === selectedId) : null
  const selectableAccounts = cardInfo?.accounts.filter(a => a.selectable) ?? []
  const previewUrl = renderResult?.urls[previewIndex]
  const isCarousel = (renderResult?.urls.length ?? 0) > 1

  const previewH = selectedAspect === '9:16' ? 420 : selectedAspect === '1:1' ? 280 : 350
  const previewW = selectedAspect === '9:16' ? 236 : selectedAspect === '1:1' ? 280 : 280

  // Temaları gruplara ayır
  const themeGroups = Array.from(new Map(THEMES.map(t => [t.group, THEMES.filter(tt => tt.group === t.group)])))

  return (
    <>
    <CMSHeader title="Kreatif Stüdyo — Post Kartı" subtitle="Son 48 saatin haberlerinden görsel kart üretimi" />
    <div className="px-4 pt-4 sm:px-6"><SocialAdminNav /></div>
    <div className="flex h-[calc(100vh-12rem)] overflow-hidden">

      {/* ══ Sol: haber listesi ══════════════════════════════════════════════ */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-[rgb(var(--color-border))]">
        <div className="border-b border-[rgb(var(--color-border))] p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[rgb(var(--color-text))]">Son 48 Saat</span>
            <button type="button" aria-label="Haber listesini yenile" title="Yenile" onClick={() => void loadArticles()} disabled={listLoading}
              className="rounded p-1 text-[rgb(var(--color-muted))] hover:bg-white/10 hover:text-[rgb(var(--color-text))]">
              <RefreshCw className={`h-3.5 w-3.5 ${listLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {categories.slice(0, 9).map((cat) => (
              <button key={cat} onClick={() => setCatFilter(cat)}
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  catFilter === cat ? 'bg-[rgb(var(--color-brand))] text-white' : 'bg-white/10 text-slate-400 hover:text-white'
                }`}>
                {cat === 'all' ? 'Tümü' : (CAT_LABEL[cat] ?? cat)}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-[rgb(var(--color-muted))]">{filtered.length} haber</p>
        </div>

        <div className="flex-1 overflow-y-auto">
          {listLoading && <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-[rgb(var(--color-muted))]"/></div>}
          {!listLoading && filtered.map((a) => (
            <button key={a.id} onClick={() => setSelectedId(a.id)}
              className={`flex w-full items-start gap-2.5 border-b border-white/5 px-3 py-2.5 text-left transition-colors ${
                selectedId === a.id ? 'bg-blue-600/20' : 'hover:bg-white/5'
              }`}>
              <div className="relative h-11 w-16 shrink-0 overflow-hidden rounded-md bg-white/10">
                {a.imageUrl
                  ? <img src={a.imageUrl} alt="" className="h-full w-full object-cover"/>
                  : <ImageIcon className="m-auto mt-3 h-5 w-5 text-slate-600"/>}
                <div className="absolute bottom-0 left-0 right-0 h-0.5"
                  style={{ backgroundColor: CAT_COLOR[a.categoryId] ?? '#3b82f6' }}/>
                {(a.images?.length ?? 0) > 1 && (
                  <div className="absolute top-0.5 right-0.5 rounded bg-black/60 px-1 text-[8px] text-white">{a.images!.length}</div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[11px] font-medium leading-tight text-[rgb(var(--color-text))]">{a.title}</p>
                <span className="mt-0.5 inline-block rounded px-1 py-0 text-[9px] font-bold uppercase tracking-wide text-white"
                  style={{ backgroundColor: CAT_COLOR[a.categoryId] ?? '#3b82f6' }}>
                  {CAT_LABEL[a.categoryId] ?? a.categoryId}
                </span>
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* ══ Orta + Sağ: stüdyo ══════════════════════════════════════════════ */}
      {!selectedId ? (
        <div className="flex flex-1 items-center justify-center">
          <div className="text-center text-[rgb(var(--color-muted))]">
            <Layers className="mx-auto mb-3 h-12 w-12 opacity-20"/>
            <p className="text-sm font-medium">Sol listeden bir haber seçin</p>
            <p className="mt-1 text-xs opacity-60">Seçilen haber için kart üretip paylaşabilirsiniz</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 overflow-hidden">

          {/* ── Orta: tema + boyut seçici ───────────────────────────────── */}
          <div className="flex w-80 shrink-0 flex-col overflow-y-auto border-r border-[rgb(var(--color-border))] p-4">

            {/* Boyut */}
            <div className="mb-4">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))]">Boyut</p>
              <div className="flex gap-2">
                {ASPECTS.map((a) => (
                  <button key={a.id} onClick={() => setSelectedAspect(a.id)}
                    className={`flex-1 rounded-lg border py-2 text-xs font-semibold transition-colors ${
                      selectedAspect === a.id
                        ? 'border-blue-500 bg-blue-600/20 text-blue-400'
                        : 'border-white/10 text-[rgb(var(--color-muted))] hover:border-white/20 hover:text-[rgb(var(--color-text))]'
                    }`}>
                    {a.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-center text-[9px] text-[rgb(var(--color-muted))]">
                {ASPECTS.find(a => a.id === selectedAspect)?.w} × {ASPECTS.find(a => a.id === selectedAspect)?.h} px
              </p>
            </div>

            {/* Tema seçici */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))]">Tema</p>
                {suggestedTheme && suggestedTheme !== selectedTheme && (
                  <button onClick={() => setSelectedTheme(suggestedTheme)}
                    className="flex items-center gap-1 rounded-full bg-blue-600/20 px-2 py-0.5 text-[9px] font-semibold text-blue-400 hover:bg-blue-600/30 transition-colors">
                    <Sparkles className="h-2.5 w-2.5"/>
                    Önerilen
                  </button>
                )}
              </div>

              {themeGroups.map(([group, themes]) => (
                <div key={group} className="mb-3">
                  <p className="mb-1.5 text-[9px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))] opacity-60">{group}</p>
                  <div className="flex flex-col gap-1.5">
                    {themes.map((th) => {
                      const isSelected = selectedTheme === th.id
                      const isSuggested = suggestedTheme === th.id
                      return (
                        <button key={th.id} onClick={() => setSelectedTheme(th.id)}
                          className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition-all ${
                            isSelected
                              ? 'border-blue-500 bg-blue-600/15 ring-1 ring-blue-500/40'
                              : 'border-white/10 hover:border-white/20 hover:bg-white/5'
                          }`}>
                          {/* SVG thumbnail */}
                          <div className="shrink-0 overflow-hidden rounded-lg" style={{ width: 68, height: selectedAspect === '9:16' ? 120 : selectedAspect === '1:1' ? 68 : 85 }}>
                            <ThemeThumb th={th} aspect={selectedAspect} imageUrl={selected?.imageUrl}/>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className={`text-xs font-bold ${isSelected ? 'text-blue-300' : 'text-[rgb(var(--color-text))]'}`}>{th.label}</p>
                              {isSuggested && <span className="rounded-full bg-blue-600/25 px-1.5 py-0 text-[8px] font-bold text-blue-400">AI</span>}
                            </div>
                            <p className="text-[9px] text-[rgb(var(--color-muted))]">{th.desc}</p>
                            {/* Renk noktalası */}
                            <div className="mt-1 flex items-center gap-1">
                              <div className="h-2.5 w-2.5 rounded-full ring-1 ring-white/20" style={{ backgroundColor: th.accent }}/>
                              {th.topBand && <div className="h-2.5 w-5 rounded ring-1 ring-white/20" style={{ backgroundColor: th.topBand }}/>}
                              {th.leftStrip && <div className="h-2.5 w-1 rounded ring-1 ring-white/20" style={{ backgroundColor: th.leftStrip }}/>}
                              {th.grayscale && <span className="text-[8px] text-slate-500">gri ton</span>}
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Üret butonu */}
            <div className="sticky bottom-0 mt-3 bg-[rgb(var(--color-bg))] pb-2 pt-2">
              <button onClick={() => void handleRender()} disabled={rendering || infoLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D91B1B] px-4 py-3 text-sm font-bold text-white shadow-lg transition-all hover:bg-red-600 disabled:opacity-50">
                {rendering ? <Loader2 className="h-4 w-4 animate-spin"/> : <NahaberLogoSvg size={20}/>}
                {rendering ? 'Üretiliyor…' : 'Kartları Üret'}
              </button>
              {renderError && <p className="mt-2 text-center text-xs text-red-400">{renderError}</p>}
            </div>
          </div>

          {/* ── Sağ: önizleme + paylaşım ────────────────────────────────── */}
          <div className="flex flex-1 flex-col overflow-y-auto p-6">
            {/* Haber başlığı */}
            <div className="mb-5 flex items-start gap-3">
              {selected?.imageUrl && (
                <img src={selected.imageUrl} alt="" className="h-12 w-16 shrink-0 rounded-lg object-cover"/>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug text-[rgb(var(--color-text))]">{selected?.title}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white"
                    style={{ backgroundColor: CAT_COLOR[selected?.categoryId ?? ''] ?? '#3b82f6' }}>
                    {CAT_LABEL[selected?.categoryId ?? ''] ?? selected?.categoryId}
                  </span>
                  <span className="text-[9px] text-[rgb(var(--color-muted))]">
                    Tema: <span className="font-semibold text-blue-400">{THEMES.find(t => t.id === selectedTheme)?.label}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Önizleme + paneller */}
            <div className="flex flex-wrap items-start gap-6">
              {/* Kart önizleme */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative overflow-hidden rounded-xl shadow-2xl shadow-black/60"
                  style={{ width: previewW, height: previewH }}>
                  {previewUrl ? (
                    <img src={previewUrl} alt={selected?.title} className="h-full w-full object-cover" key={previewUrl}/>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 bg-white/5 p-3">
                      <ThemeThumb th={THEMES.find(t => t.id === selectedTheme) ?? THEMES[0]!} aspect={selectedAspect} imageUrl={selected?.imageUrl}/>
                      <p className="text-[11px] text-[rgb(var(--color-muted))]">Önizleme (örnek)</p>
                    </div>
                  )}
                  <div className="absolute inset-0 rounded-xl ring-1 ring-white/10"/>
                </div>

                {/* Carousel navigasyonu */}
                {isCarousel && renderResult && (
                  <div className="flex items-center gap-2">
                    <button onClick={() => setPreviewIndex(i => Math.max(0, i - 1))} disabled={previewIndex === 0}
                      className="rounded-full bg-white/10 px-2 py-1 text-xs disabled:opacity-30 hover:bg-white/20">‹</button>
                    <div className="flex gap-1.5">
                      {renderResult.urls.map((_, i) => (
                        <button key={i} onClick={() => setPreviewIndex(i)}
                          className={`h-2 w-2 rounded-full transition-all ${i === previewIndex ? 'bg-blue-500 scale-110' : 'bg-white/30 hover:bg-white/60'}`}/>
                      ))}
                    </div>
                    <button onClick={() => setPreviewIndex(i => Math.min((renderResult.urls.length - 1), i + 1))} disabled={previewIndex === renderResult.urls.length - 1}
                      className="rounded-full bg-white/10 px-2 py-1 text-xs disabled:opacity-30 hover:bg-white/20">›</button>
                    <span className="ml-1 text-[10px] text-[rgb(var(--color-muted))]">{previewIndex + 1}/{renderResult.urls.length}</span>
                  </div>
                )}

                {previewUrl && (
                  <button onClick={() => void downloadImage(previewUrl, `nahaber-post-${selected?.slug ?? selectedId}.jpg`)}
                    className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-[rgb(var(--color-text))] hover:bg-white/15 transition-colors">
                    <Download className="h-3.5 w-3.5"/>
                    İndir
                  </button>
                )}
              </div>

              {/* Bilgi + paylaşım paneli */}
              <div className="flex w-72 shrink-0 flex-col gap-4">
                {infoLoading && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-[rgb(var(--color-muted))]"/></div>}

                {cardInfo && !infoLoading && (
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))]">Kart İçeriği</p>
                    <div className="space-y-2">
                      <div>
                        <label className="text-[10px] text-[rgb(var(--color-muted))]">Başlık</label>
                        <p className="mt-0.5 text-xs text-[rgb(var(--color-text))] leading-snug">{cardInfo.content.headline || selected?.title}</p>
                      </div>
                      {cardInfo.content.sub && (
                        <div>
                          <label className="text-[10px] text-[rgb(var(--color-muted))]">Alt başlık</label>
                          <p className="mt-0.5 text-xs text-[rgb(var(--color-text))] leading-snug">{cardInfo.content.sub}</p>
                        </div>
                      )}
                      {cardInfo.content.kicker && (
                        <div>
                          <label className="text-[10px] text-[rgb(var(--color-muted))]">Kicker</label>
                          <p className="mt-0.5 text-xs text-[rgb(var(--color-text))]">{cardInfo.content.kicker}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {renderResult && (
                  <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-3">
                    <p className="text-[11px] font-semibold text-green-400">
                      ✓ {renderResult.urls.length} kart hazır{renderResult.urls.length > 1 ? ' · kaydırmalı' : ''}
                    </p>
                  </div>
                )}

                {renderResult && (
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))]">Paylaş</p>

                    {selectableAccounts.length === 0 ? (
                      <p className="text-xs text-[rgb(var(--color-muted))]">Paylaşım yapılabilecek hesap yok</p>
                    ) : (
                      <>
                        <div className="relative mb-3">
                          <select value={selectedAccount} onChange={(e) => setSelectedAccount(e.target.value)}
                            className="w-full appearance-none rounded-lg border border-white/15 bg-[rgb(var(--color-bg))] px-3 py-2 pr-7 text-xs text-[rgb(var(--color-text))] focus:border-[rgb(var(--color-brand))] focus:outline-none">
                            <option value="">Hesap seçin…</option>
                            {cardInfo?.accounts.map((a) => (
                              <option key={a.accountId} value={a.accountId} disabled={!a.selectable}>
                                {a.platform === 'instagram' ? '📸' : '📘'} {a.displayName}{a.username ? ` (@${a.username})` : ''}
                                {!a.selectable ? ` — ${a.reason}` : ''}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--color-muted))]"/>
                        </div>

                        {isCarousel && selectedAccount && (() => {
                          const acc = cardInfo?.accounts.find(a => a.accountId === selectedAccount)
                          return acc?.platform === 'facebook' ? (
                            <p className="mb-2 text-[10px] text-amber-400">Facebook kaydırmalı desteklemiyor; yalnız ilk kart gönderilir</p>
                          ) : null
                        })()}

                        <button onClick={() => void handleShare()}
                          disabled={sharing || !selectedAccount}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[rgb(var(--color-brand))] px-4 py-2.5 text-sm font-bold text-white transition-all hover:brightness-110 disabled:opacity-50">
                          {sharing ? <Loader2 className="h-4 w-4 animate-spin"/> : <Send className="h-4 w-4"/>}
                          {sharing ? 'Gönderiliyor…' : 'Paylaş'}
                        </button>
                      </>
                    )}

                    {shareMsg && (
                      <div className={`mt-3 rounded-lg p-2.5 text-xs font-medium ${
                        shareMsg.ok ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'
                      }`}>
                        {shareMsg.text}
                      </div>
                    )}
                  </div>
                )}

                {renderResult && (
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))]">Kart URL'leri</p>
                    {renderResult.urls.map((url, i) => (
                      <a key={i} href={url} target="_blank" rel="noopener noreferrer"
                        className="mb-1 flex items-center gap-1.5 truncate text-[10px] text-blue-400 hover:underline">
                        <span className="shrink-0 rounded bg-white/10 px-1 text-[8px] text-white">{i + 1}</span>
                        {url.split('/').pop()}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  )
}
