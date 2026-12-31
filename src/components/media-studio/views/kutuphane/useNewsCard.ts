'use client'

/**
 * Haberden kart: içerik, boyut, imza, çizim ve tek hesaba paylaşım.
 * NewsCardPanel (Haberler ekranı) ile aynı uç, aynı gövde ve aynı saklama anahtarları; o bileşen kendi
 * penceresini çizdiği için mantık burada kancaya alındı. Paylaşım yalnız kullanıcı düğmeye basınca başlar.
 */
import { cardTextWarnings } from '@/lib/newsCards/newsCardText'
import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { reelsCall } from '@/components/admin/social/reelsApi'
import type { NewsCardContent, NewsCardTemplate } from '@/lib/newsCards/newsCardModel'

export type CardAspect = '4:5' | '9:16' | '1:1'
export type Signature = { mode: 'nahaber' | 'none' | 'custom'; name: string; handle: string }
export type CardContent = Pick<NewsCardContent, 'kicker' | 'headline' | 'sub' | 'items' | 'facts' | 'score' | 'weather' | 'verdict' | 'note'>
export type CardAccount = { accountId: string; platform: 'instagram' | 'facebook'; displayName: string; username: string | null; selectable: boolean; reason: string | null }
type Info = {
  /** blocked: şablon bu habere uygun değilse sunucunun verdiği açık neden (uygunsa null) */
  templates?: Array<{ id: NewsCardTemplate; blocked: string | null }>
  template: NewsCardTemplate
  suggested: NewsCardTemplate
  content: CardContent
  /** istenen şablon uygun değildi; içerik güvenli varsayılanla hazırlandı */
  blocked?: { template: NewsCardTemplate; reason: string } | null
  sensitive: boolean
  /** hassas haber: kart paylaşılmadan önce editör gözden geçirmeli */
  review?: boolean
  published: boolean
  accounts: CardAccount[]
}
type Job = { job: { status: string; error?: string; result?: { result?: { success?: boolean; error?: string } } } }

const SIG_KEY = 'nahaber.cards.signature'
const ASPECT_KEY = 'nahaber.cards.aspect'
const read = <T,>(k: string): T | null => {
  try {
    return JSON.parse(window.localStorage.getItem(k) ?? 'null') as T | null
  } catch {
    return null
  }
}
const write = (k: string, v: unknown) => {
  try {
    window.localStorage.setItem(k, JSON.stringify(v))
  } catch { /* saklama kapalı */ }
}
const trimmed = (c: CardContent): CardContent => ({ ...c, items: c.items.filter((x) => x.title.trim() || x.text.trim()), facts: c.facts.filter((f) => f.value.trim()) })

export function useNewsCard(newsId: string | null) {
  const [info, setInfo] = useState<Info | null>(null)
  const [tpl, setTpl] = useState<NewsCardTemplate | null>(null)
  const [content, setContent] = useState<CardContent | null>(null)
  const [aspect, setAspectState] = useState<CardAspect>('4:5')
  const [sig, setSigState] = useState<Signature>({ mode: 'nahaber', name: '', handle: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rendering, setRendering] = useState(false)
  const [out, setOut] = useState<{ key: string; urls: string[] } | null>(null)
  const [sharing, setSharing] = useState<Record<string, 'busy' | 'ok' | 'err'>>({})
  const seq = useRef(0)
  const edits = useRef(0)
  useEffect(() => {
    const a = read<CardAspect>(ASPECT_KEY)
    if (a === '4:5' || a === '9:16' || a === '1:1') setAspectState(a)
    const s = read<Signature>(SIG_KEY)
    // paylaşımlar filigransızdır: eski kayıtlı özel imza kendiliğinden açılmaz, yalnız adı hatırlanır
    if (s) setSigState({ mode: 'nahaber', name: s.name ?? '', handle: s.handle ?? '' })
  }, [])

  const url = newsId ? `/api/admin/news/${encodeURIComponent(newsId)}/cards` : ''
  const load = useCallback(async (t?: string) => {
    if (!url) return
    const my = ++seq.current
    edits.current++
    setLoading(true)
    setError(null)
    setOut(null)
    setSharing({})
    const r = await reelsCall<Info>('GET', `${url}${t ? `?template=${encodeURIComponent(t)}` : ''}`)
    if (my !== seq.current) return
    setLoading(false)
    if (!r.ok) return setError(r.error || 'Şablon bilgisi alınamadı')
    setInfo(r.data)
    setTpl(r.data.template)
    setContent(r.data.content)
    if (r.data.blocked) toast.error(r.data.blocked.reason)
  }, [url])
  useEffect(() => {
    setInfo(null)
    setContent(null)
    setTpl(null)
    void load()
  }, [load])

  const c = content ? trimmed(content) : null
  // Yarım / kesik metin: üretimi engellemez, editöre hangi alanın düzeltilmesi gerektiğini söyler.
  const textWarnings = cardTextWarnings(c)
  const problem = !c ? null
    : tpl === 'dogru-yanlis' && !c.verdict ? 'Cevabı seçin: doğru ya da yanlış'
      : tpl === 'skor' && !c.score ? 'Skoru girin'
        : tpl === 'saglik-seti' && c.items.length < 2 ? 'En az 2 madde yazın'
          : tpl === 'rakam' && c.facts.length < 2 ? 'En az 2 rakam yazın' : null

  const render = async (): Promise<boolean> => {
    if (!c || !tpl || rendering) return false
    const my = edits.current
    setRendering(true)
    write(SIG_KEY, sig)
    write(ASPECT_KEY, aspect)
    const r = await reelsCall<{ key: string; urls: string[]; accounts: CardAccount[] }>('POST', url, { action: 'render', template: tpl, aspect, signature: sig, edits: c })
    setRendering(false)
    if (!r.ok) return toast.error(r.error || 'Kartlar çizilemedi'), false
    // çizim sürerken içerik, şablon ya da haber değiştiyse eski kart gösterilmez
    if (my !== edits.current) return toast('İçerik değişti; kartları yeniden üretin'), false
    setOut({ key: r.data.key, urls: r.data.urls })
    setInfo((i) => (i ? { ...i, accounts: r.data.accounts } : i))
    setSharing({})
    return true
  }

  const share = async (a: CardAccount) => {
    if (!out) return
    const mark = (v: 'busy' | 'ok' | 'err') => setSharing((s) => ({ ...s, [a.accountId]: v }))
    mark('busy')
    const r = await reelsCall<{ job: { jobId: string } }>('POST', url, { action: 'share', key: out.key, accountId: a.accountId, template: tpl })
    if (!r.ok) return mark('err'), void toast.error(r.error || 'Paylaşım başlatılamadı')
    for (let i = 0; i < 60; i++) {
      await new Promise((res) => setTimeout(res, 2500))
      const j = await reelsCall<Job>('GET', `${url}?job=${encodeURIComponent(r.data.job.jobId)}`)
      if (!j.ok) continue
      const { status, result, error: fail } = j.data.job
      if (status !== 'done' && status !== 'failed' && status !== 'error') continue
      const ok = status === 'done' && result?.result?.success !== false
      mark(ok ? 'ok' : 'err')
      if (ok) toast.success(`${a.displayName}: paylaşıldı`)
      else toast.error(`${a.displayName}: ${result?.result?.error || fail || 'paylaşılamadı'}`)
      return
    }
    mark('err')
    toast.error('Paylaşım sonucu alınamadı; Sosyal › Geçmiş ekranından kontrol edin')
  }

  /** Her içerik ya da ayar değişikliği üretilmiş kartı geçersiz kılar. */
  const stale = () => {
    edits.current++
    setOut(null)
  }
  return {
    info, tpl, content, aspect, sig, loading, error, rendering, out, sharing, problem, textWarnings, load, render, share,
    /** Şablon bu habere uygun değilse nedeni (uygunsa null). */
    blockedReason: (t: NewsCardTemplate) => info?.templates?.find((x) => x.id === t)?.blocked ?? null,
    set: (p: Partial<CardContent>) => (stale(), setContent((x) => (x ? { ...x, ...p } : x))),
    setAspect: (a: CardAspect) => (stale(), setAspectState(a)),
    setSig: (p: Partial<Signature>) => (stale(), setSigState((s) => ({ ...s, ...p }))),
  }
}
export type NewsCardCtl = ReturnType<typeof useNewsCard>
