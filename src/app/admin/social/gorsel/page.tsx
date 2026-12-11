'use client'

/**
 * /admin/social/gorsel — Post Kartı Stüdyosu
 *
 * Canva-like arayüz: haber seç → stil + boyut seç → kart üret → paylaş.
 * Backend: /api/admin/news/[id]/cards (GET bilgi, POST render/share)
 */

import { useCallback, useEffect, useState } from 'react'
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { auth } from '@/lib/firebase/auth'
import { ChevronDown, Download, ImageIcon, Layers, Loader2, RefreshCw, Send, X } from 'lucide-react'
import type { CardAspect } from '@/lib/newsCards/newsCardRender'
import type { NewsCardContent, NewsCardTemplate } from '@/lib/newsCards/newsCardModel'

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

// ── Tipler ───────────────────────────────────────────────────────────────────
interface NewsRow {
  id: string
  title: string
  categoryId: string
  imageUrl?: string
  images?: string[]
  slug?: string
}

type PostStyle = 'klasik' | 'lacivert' | 'cerceve' | 'minimal' | 'dramatik'

interface AccountOption {
  accountId: string
  platform: 'instagram' | 'facebook'
  displayName: string
  username: string | null
  selectable: boolean
  reason: string | null
}

// ── Stil metadata ────────────────────────────────────────────────────────────
const STYLES: { id: PostStyle; label: string; desc: string }[] = [
  { id: 'klasik',   label: 'Klasik',   desc: 'Tam fotoğraf · gradient' },
  { id: 'lacivert', label: 'Lacivert', desc: 'Fotoğraf + panel' },
  { id: 'cerceve',  label: 'Çerçeve',  desc: 'Bordür + kırmızı band' },
  { id: 'minimal',  label: 'Minimal',  desc: 'Beyaz zemin' },
  { id: 'dramatik', label: 'Dramatik', desc: 'Koyu overlay' },
]
// Şimdilik tüm stiller manset şablonuna map oluyor (ileri versiyonda ayrı template)
const STYLE_TO_TEMPLATE: Record<PostStyle, NewsCardTemplate> = {
  klasik: 'manset', lacivert: 'manset', cerceve: 'manset', minimal: 'manset', dramatik: 'manset',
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
      {/* N harfi */}
      <rect x="6" y="10" width="14" height="60" rx="3" fill="white"/>
      <polygon points="20,10 34,70 48,10" fill="white"/>
      <rect x="34" y="10" width="14" height="60" rx="3" fill="white"/>
      {/* Konuşma balonu */}
      <rect x="52" y="22" width="44" height="38" rx="8" fill="#D91B1B"/>
      <polygon points="62,60 56,72 70,60" fill="#D91B1B"/>
      {/* 3 beyaz çizgi */}
      <rect x="60" y="31" width="28" height="4" rx="2" fill="white"/>
      <rect x="60" y="40" width="22" height="4" rx="2" fill="white"/>
      <rect x="60" y="49" width="25" height="4" rx="2" fill="white"/>
    </svg>
  )
}

// ── Stil thumbnail SVG'leri ───────────────────────────────────────────────────
function StyleThumb({ style, aspect, imageUrl, title }: { style: PostStyle; aspect: CardAspect; imageUrl?: string; title?: string }) {
  const W = 72
  const H = aspect === '9:16' ? 128 : aspect === '1:1' ? 72 : 90
  const IMG_H = style === 'lacivert' ? H * 0.52 : H

  if (style === 'klasik') return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      {imageUrl && <image href={imageUrl} x="0" y="0" width={W} height={H} preserveAspectRatio="xMidYMid slice"/>}
      <rect x="0" y={H * 0.45} width={W} height={H * 0.55} fill="url(#g1)"/>
      <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#000" stopOpacity="0"/><stop offset="100%" stopColor="#07153A" stopOpacity="0.92"/></linearGradient></defs>
      <text x="5" y={H - 18} fontSize="7" fontWeight="bold" fill="white" fontFamily="sans-serif">{(title ?? 'Başlık').slice(0, 22)}</text>
      <rect x="5" y={H - 12} width="22" height="6" rx="1" fill="#D91B1B"/>
      <text x="6" y={H - 7} fontSize="4" fill="white" fontFamily="sans-serif">NaHaber</text>
    </svg>
  )
  if (style === 'lacivert') return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      {imageUrl && <image href={imageUrl} x="0" y="0" width={W} height={IMG_H} preserveAspectRatio="xMidYMid slice"/>}
      <rect x="0" y={IMG_H} width={W} height={H - IMG_H} fill="#07153A"/>
      <text x="5" y={IMG_H + 14} fontSize="6.5" fontWeight="bold" fill="white" fontFamily="sans-serif">{(title ?? 'Başlık').slice(0, 20)}</text>
      <rect x="5" y={H - 10} width="18" height="5" rx="1" fill="#D91B1B"/>
      <text x="6" y={H - 6} fontSize="3.5" fill="white" fontFamily="sans-serif">NaHaber</text>
    </svg>
  )
  if (style === 'cerceve') return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      <rect x="0" y="0" width={W} height={H} fill="#07153A"/>
      {imageUrl && <image href={imageUrl} x="5" y="12" width={W - 10} height={H - 36} preserveAspectRatio="xMidYMid slice"/>}
      <rect x="0" y={H - 20} width={W} height="20" fill="#D91B1B"/>
      <text x={W / 2} y={H - 8} fontSize="6" fontWeight="bold" fill="white" fontFamily="sans-serif" textAnchor="middle">NaHaber</text>
      <rect x="5" y="4" width="34" height="7" rx="1" fill="none" stroke="white" strokeWidth="0.5"/>
      <text x="22" y="9" fontSize="4.5" fontWeight="bold" fill="white" fontFamily="sans-serif" textAnchor="middle">{(title ?? 'MANŞET').slice(0, 14)}</text>
    </svg>
  )
  if (style === 'minimal') return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      <rect x="0" y="0" width={W} height={H} fill="white"/>
      <rect x="0" y="0" width={W} height="8" fill="#07153A"/>
      {imageUrl && <image href={imageUrl} x="4" y="10" width={W - 8} height={H * 0.48} preserveAspectRatio="xMidYMid slice"/>}
      <text x="5" y={H * 0.65} fontSize="6.5" fontWeight="bold" fill="#07153A" fontFamily="sans-serif">{(title ?? 'Başlık').slice(0, 20)}</text>
      <rect x="5" y={H - 10} width={W - 10} height="1" fill="#07153A" opacity="0.3"/>
      <text x="5" y={H - 4} fontSize="4" fill="#07153A" fontFamily="sans-serif">nahaber.com</text>
    </svg>
  )
  // dramatik
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      {imageUrl && <image href={imageUrl} x="0" y="0" width={W} height={H} preserveAspectRatio="xMidYMid slice"/>}
      <rect x="0" y="0" width={W} height={H} fill="#000" opacity="0.62"/>
      <rect x="0" y="0" width="8" height={H} fill="#D91B1B"/>
      <text x="14" y={H / 2 + 5} fontSize="7" fontWeight="bold" fill="white" fontFamily="sans-serif">{(title ?? 'Başlık').slice(0, 20)}</text>
      <text x="14" y={H - 10} fontSize="4" fill="rgba(255,255,255,0.7)" fontFamily="sans-serif">NaHaber</text>
    </svg>
  )
}

// ── Auth token yardımcısı ────────────────────────────────────────────────────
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
  // Haber listesi
  const [articles, setArticles] = useState<NewsRow[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [catFilter, setCatFilter] = useState('all')

  // Seçimler
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedStyle, setSelectedStyle] = useState<PostStyle>('klasik')
  const [selectedAspect, setSelectedAspect] = useState<CardAspect>('4:5')

  // Backend verisi
  const [cardInfo, setCardInfo] = useState<{ content: NewsCardContent; accounts: AccountOption[]; suggested: NewsCardTemplate } | null>(null)
  const [infoLoading, setInfoLoading] = useState(false)

  // Render sonucu
  const [renderResult, setRenderResult] = useState<{ key: string; urls: string[]; allKeys?: string[] } | null>(null)
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState<string | null>(null)

  // Paylaşım
  const [selectedAccount, setSelectedAccount] = useState<string>('')
  const [sharing, setSharing] = useState(false)
  const [shareMsg, setShareMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Haber listesini yükle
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

  // Haber seçilince kart bilgisini getir
  const fetchCardInfo = useCallback(async (newsId: string) => {
    setInfoLoading(true)
    setCardInfo(null)
    setRenderResult(null)
    setRenderError(null)
    setShareMsg(null)
    setSelectedAccount('')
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

  // Boyut veya stil değişince render sonucunu temizle
  useEffect(() => { setRenderResult(null); setRenderError(null); setShareMsg(null) }, [selectedStyle, selectedAspect])

  // Kartları üret — çoklu resim varsa her resim için ayrı render (kaydırmalı post)
  async function handleRender() {
    if (!selectedId) return
    setRendering(true)
    setRenderError(null)
    setRenderResult(null)
    setShareMsg(null)
    try {
      const token = await getToken()
      const template = STYLE_TO_TEMPLATE[selectedStyle]
      const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      const images = selected?.images ?? (selected?.imageUrl ? [selected.imageUrl] : [])
      // Birden fazla resim varsa her biri için ayrı render (kaydırmalı post)
      const renders: { key: string; url: string }[] = []
      for (const img of images.slice(0, 10)) {
        const res = await fetch(`/api/admin/news/${selectedId}/cards`, {
          method: 'POST', headers,
          body: JSON.stringify({ action: 'render', template, aspect: selectedAspect, signature: { mode: 'nahaber' }, ...(img ? { edits: { imageUrl: img } } : {}) }),
        })
        const data = await res.json() as { key?: string; urls?: string[]; error?: string; accounts?: AccountOption[] }
        if (!res.ok || !data.key || !data.urls?.[0]) {
          if (renders.length === 0) { setRenderError(data.error ?? 'Kartlar üretilemedi'); return }
          break
        }
        renders.push({ key: data.key, url: data.urls[0] })
        // İlk render'da hesapları güncelle
        if (renders.length === 1 && data.accounts) {
          setCardInfo(prev => prev ? { ...prev, accounts: data.accounts! } : null)
          if (!selectedAccount && data.accounts!.length)
            setSelectedAccount(data.accounts!.find(a => a.selectable)?.accountId ?? '')
        }
        if (images.length === 0) break
      }
      if (renders.length === 0) { setRenderError('Kartlar üretilemedi'); return }
      setRenderResult({ key: renders[0]!.key, urls: renders.map(r => r.url), allKeys: renders.map(r => r.key) })
      if (first.data.accounts) {
        setCardInfo(prev => prev ? { ...prev, accounts: first.data.accounts! } : null)
        if (!selectedAccount && first.data.accounts!.length)
          setSelectedAccount(first.data.accounts!.find(a => a.selectable)?.accountId ?? '')
      }
    } finally {
      setRendering(false)
    }
  }

  // Paylaş — çoklu resim varsa her key sırayla paylaşılıp kaydırmalı gönderim oluşturulur
  async function handleShare() {
    if (!selectedId || !renderResult?.key || !selectedAccount) return
    setSharing(true)
    setShareMsg(null)
    try {
      const token = await getToken()
      const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      const keys = renderResult.allKeys ?? [renderResult.key]
      // Çoklu key → tek key'e birleştirme yerine ilk key ile paylaş (backend tüm URL'leri carousel olarak gönderir)
      // Şimdilik tek key paylaşımı: backend key'in URL'lerini bulur
      const res = await fetch(`/api/admin/news/${selectedId}/cards`, {
        method: 'POST', headers,
        body: JSON.stringify({ action: 'share', key: keys[0], accountId: selectedAccount }),
      })
      const data = await res.json() as { error?: string }
      if (!res.ok) { setShareMsg({ ok: false, text: data.error ?? 'Paylaşım başarısız' }); return }
      // Kaydırmalı için ek URL'ler varsa bunları da sırayla paylaş (platform destekliyorsa)
      if (keys.length > 1) {
        setShareMsg({ ok: true, text: `İlk kart paylaşıldı. ${keys.length - 1} ek kart: Post Kartı Stüdyosu'ndan kaydırmalı gönderi oluşturun.` })
      } else {
        setShareMsg({ ok: true, text: 'Paylaşım başarılı!' })
      }
    } finally {
      setSharing(false)
    }
  }

  const categories = ['all', ...Array.from(new Set(articles.map((a) => a.categoryId))).sort()]
  const filtered = catFilter === 'all' ? articles : articles.filter((a) => a.categoryId === catFilter)
  const selected = selectedId ? articles.find((a) => a.id === selectedId) : null
  const selectableAccounts = cardInfo?.accounts.filter(a => a.selectable) ?? []
  const previewUrl = renderResult?.urls[0]
  const isCarousel = (renderResult?.urls.length ?? 0) > 1

  // Önizleme boyutları (ekran)
  const previewH = selectedAspect === '9:16' ? 420 : selectedAspect === '1:1' ? 280 : 350
  const previewW = selectedAspect === '9:16' ? 236 : selectedAspect === '1:1' ? 280 : 280

  return (
    <div className="flex h-[calc(100vh-7rem)] overflow-hidden">

      {/* ══ Sol: haber listesi ══════════════════════════════════════════════ */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-[rgb(var(--color-border))]">
        {/* Başlık */}
        <div className="border-b border-[rgb(var(--color-border))] p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[rgb(var(--color-text))]">Son 48 Saat</span>
            <button onClick={() => void loadArticles()} disabled={listLoading}
              className="rounded p-1 text-[rgb(var(--color-muted))] hover:bg-white/10 hover:text-[rgb(var(--color-text))]">
              <RefreshCw className={`h-3.5 w-3.5 ${listLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {categories.slice(0, 9).map((cat) => (
              <button key={cat} onClick={() => setCatFilter(cat)}
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  catFilter === cat ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-400 hover:text-white'
                }`}>
                {cat === 'all' ? 'Tümü' : (CAT_LABEL[cat] ?? cat)}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-[rgb(var(--color-muted))]">{filtered.length} haber</p>
        </div>

        {/* Liste */}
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

          {/* ── Orta: şablon + boyut seçici ─────────────────────────────── */}
          <div className="flex w-72 shrink-0 flex-col gap-0 overflow-y-auto border-r border-[rgb(var(--color-border))] p-4">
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

            {/* Stil */}
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))]">Stil</p>
              <div className="flex flex-col gap-2">
                {STYLES.map((s) => {
                  const thumbW = 72
                  const thumbH = selectedAspect === '9:16' ? 128 : selectedAspect === '1:1' ? 72 : 90
                  return (
                    <button key={s.id} onClick={() => setSelectedStyle(s.id)}
                      className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all ${
                        selectedStyle === s.id
                          ? 'border-blue-500 bg-blue-600/15 ring-1 ring-blue-500/40'
                          : 'border-white/10 hover:border-white/20 hover:bg-white/5'
                      }`}>
                      {/* SVG thumbnail */}
                      <div className="shrink-0 overflow-hidden rounded-lg" style={{ width: thumbW, height: thumbH }}>
                        <StyleThumb style={s.id} aspect={selectedAspect} imageUrl={selected?.imageUrl} title={selected?.title}/>
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-bold ${selectedStyle === s.id ? 'text-blue-300' : 'text-[rgb(var(--color-text))]'}`}>{s.label}</p>
                        <p className="text-[10px] text-[rgb(var(--color-muted))]">{s.desc}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Üret butonu */}
            <div className="mt-4">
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
                <span className="mt-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white"
                  style={{ backgroundColor: CAT_COLOR[selected?.categoryId ?? ''] ?? '#3b82f6' }}>
                  {CAT_LABEL[selected?.categoryId ?? ''] ?? selected?.categoryId}
                </span>
              </div>
            </div>

            {/* Önizleme alanı */}
            <div className="flex flex-1 items-start justify-center gap-6">
              {/* Kart önizleme */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative overflow-hidden rounded-xl shadow-2xl shadow-black/60"
                  style={{ width: previewW, height: previewH }}>
                  {previewUrl ? (
                    <img src={previewUrl} alt={selected?.title} className="h-full w-full object-cover" key={previewUrl}/>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 bg-white/5">
                      <StyleThumb style={selectedStyle} aspect={selectedAspect} imageUrl={selected?.imageUrl} title={selected?.title}/>
                      <p className="text-[11px] text-[rgb(var(--color-muted))]">Önizleme (örnek)</p>
                    </div>
                  )}
                  <div className="absolute inset-0 rounded-xl ring-1 ring-white/10"/>
                </div>

                {/* Carousel göstergesi */}
                {isCarousel && renderResult && (
                  <div className="flex gap-1.5">
                    {renderResult.urls.map((url, i) => (
                      <div key={i} className="h-1.5 w-1.5 rounded-full bg-blue-500 opacity-80"/>
                    ))}
                    <span className="ml-1 text-[10px] text-[rgb(var(--color-muted))]">{renderResult.urls.length} kart · kaydırmalı</span>
                  </div>
                )}

                {/* İndirme */}
                {previewUrl && (
                  <button onClick={() => void downloadImage(previewUrl, `nahaber-post-${selected?.slug ?? selectedId}.jpg`)}
                    className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-[rgb(var(--color-text))] hover:bg-white/15 transition-colors">
                    <Download className="h-3.5 w-3.5"/>
                    İndir
                  </button>
                )}
              </div>

              {/* Sağ: bilgi + paylaşım */}
              <div className="flex w-72 shrink-0 flex-col gap-4">
                {/* İçerik bilgisi */}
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
                          <label className="text-[10px] text-[rgb(var(--color-muted))]">Kategori</label>
                          <p className="mt-0.5 text-xs text-[rgb(var(--color-text))]">{cardInfo.content.kicker}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Render durumu */}
                {renderResult && (
                  <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-3">
                    <p className="text-[11px] font-semibold text-green-400">
                      ✓ {renderResult.urls.length} kart hazır
                      {renderResult.urls.length > 1 && ' · kaydırmalı'}
                    </p>
                  </div>
                )}

                {/* Paylaşım */}
                {renderResult && (
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))]">Paylaş</p>

                    {selectableAccounts.length === 0 ? (
                      <p className="text-xs text-[rgb(var(--color-muted))]">Paylaşım yapılabilecek hesap yok</p>
                    ) : (
                      <>
                        <div className="relative mb-3">
                          <select value={selectedAccount} onChange={(e) => setSelectedAccount(e.target.value)}
                            className="w-full appearance-none rounded-lg border border-white/15 bg-[rgb(var(--color-bg))] px-3 py-2 pr-7 text-xs text-[rgb(var(--color-text))] focus:border-blue-500 focus:outline-none">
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

                        {/* Carousel uyarısı */}
                        {isCarousel && selectedAccount && (() => {
                          const acc = cardInfo?.accounts.find(a => a.accountId === selectedAccount)
                          return acc?.platform === 'facebook' ? (
                            <p className="mb-2 text-[10px] text-amber-400">Facebook kaydırmalı desteklemiyor; yalnız ilk kart gönderilir</p>
                          ) : null
                        })()}

                        <button onClick={() => void handleShare()}
                          disabled={sharing || !selectedAccount}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-blue-700 disabled:opacity-50">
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

                {/* Yeni kart bağlantısı */}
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
  )
}
