'use client'

/**
 * İçerik Oluştur — haberden çok hesaplı paylaşım. Yayın motoru değişmedi: gönderim ve planlama
 * mevcut onaylı akışla (ManualShareFlow → /api/social/share, /api/admin/social/scheduled-shares)
 * yapılır; hesap başına sunucu denetimi, defter kilidi ve belirsiz sonuçta yeniden göndermeme
 * kuralları aynen geçerlidir. Bu ekran seçim, önizleme ve yayın öncesi denetimi toplar.
 * Taslaklar yalnız bu cihazda tutulur (sunucuya yazılmaz).
 */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, CheckCircle2, FileText, Film, ImageIcon, Info, Save, Smartphone, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { ManualShareFlow, type ShareMode } from '@/components/admin/social/ManualShareFlow'
import { EMPTY_TARGETS, type TargetSelection } from '@/components/admin/social/ComposerTargetPicker'
import { handle, useStudioData, useStudioQuery, type Platform } from '../data'
import { AccountAvatar, Empty, ErrorBox, PLATFORM, PlatformBadge, SearchBox, Skeleton, btnPrimary, btnSecondary, card, focus, fmtAgo, muted } from '../ui'
import { PostThumb } from './CommentsView'

type NewsItem = { newsId: string; title: string; publishedAt: number | null; citySlug: string | null; imageUrl: string | null; url: string; eligible: boolean; code: string | null; reason: string | null; action: string | null }
type Draft = { id: string; newsId: string; title: string; imageUrl: string | null; mode: ShareMode; accountIds: string[]; at: number }
const MODES: Array<{ id: ShareMode; label: string; Icon: typeof ImageIcon; fmt: string }> = [
  { id: 'post', label: 'Görselli gönderi', Icon: ImageIcon, fmt: 'post' },
  { id: 'story', label: 'Hikâye', Icon: Smartphone, fmt: 'story' },
  { id: 'reel', label: 'Reels / video', Icon: Film, fmt: 'reel' },
  { id: 'video_story', label: 'Video hikâye', Icon: Film, fmt: 'video_story' },
]
const DRAFT_KEY = 'nh_sosyal_drafts_v1'
const readDrafts = (): Draft[] => {
  try {
    const v = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '[]')
    return Array.isArray(v) ? (v as Draft[]).slice(0, 30) : []
  } catch {
    return []
  }
}
const writeDrafts = (d: Draft[]) => {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d.slice(0, 30)))
  } catch {
    /* saklama kapalı */
  }
}

export function ComposeScreen() {
  const sp = useSearchParams()
  const { accounts, byId } = useStudioData()
  const news = useStudioQuery<{ items: NewsItem[] }>('/api/social/news')
  const [q, setQ] = useState('')
  const [pick, setPick] = useState<NewsItem | null>(null)
  const [mode, setMode] = useState<ShareMode>('post')
  const [targets, setTargets] = useState<string[]>(() => {
    const h = sp?.get('hesap')
    return h ? [h] : []
  })
  const [flow, setFlow] = useState(false)
  const [drafts, setDrafts] = useState<Draft[]>([])
  useEffect(() => setDrafts(readDrafts()), [])

  const list = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR')
    return (news.data?.items ?? []).filter((n) => !f || n.title.toLocaleLowerCase('tr-TR').includes(f))
  }, [news.data, q])
  const pickable = useMemo(() => accounts.filter((a) => a.canPublish && a.platform !== 'tiktok'), [accounts])
  // Stüdyodan / haber masasından gelen haber (`?haber=`): liste okununca seçilir. Yeni okuma yapılmaz; uygunluk uydurulmaz.
  const want = sp?.get('haber') ?? ''
  const items = news.data?.items
  useEffect(() => {
    if (!items || !/^[A-Za-z0-9_-]{6,128}$/.test(want)) return
    setPick((cur) => cur ?? items.find((n) => n.newsId === want) ?? { newsId: want, title: 'Seçilen haber', imageUrl: null, publishedAt: null, citySlug: null, url: '', eligible: false, code: 'not_in_list', reason: 'Haber son 40 yayınlanmış haber arasında değil; uygunluğu burada denetlenemedi. Paylaşımı Haberler listesindeki satırından yapın.', action: null })
  }, [items, want])

  const chosen = targets.map((id) => byId.get(id)).filter((a): a is NonNullable<typeof a> => !!a)

  const checks = useMemo(() => {
    const out: Array<{ ok: boolean; text: string }> = []
    if (!pick) return out
    out.push(pick.eligible ? { ok: true, text: 'Haber paylaşıma uygun' } : { ok: false, text: pick.reason ?? 'Haber paylaşıma uygun değil' })
    out.push(pick.imageUrl ? { ok: true, text: 'Haberin görseli var' } : { ok: mode !== 'post' && mode !== 'story', text: 'Haberin görseli yok' })
    for (const a of chosen) {
      if (a.publishBlocker) out.push({ ok: false, text: `${handle(a)}: şu an paylaşım yapılamıyor` })
      else {
        // Tek kaynak: gönderi / hikâye `formats`, Reels / video hikâye `videoFormats` (sunucuda supportsReel).
        // Video listesi eski yanıtta yoksa (bilinmiyor) engel üretilmez; son denetimi yayın akışı sunucuda yapar.
        const m = MODES.find((x) => x.id === mode)!
        const isVideo = m.fmt === 'reel' || m.fmt === 'video_story'
        // `formats` her yanıtta gelir: boş liste «bilinmiyor» değil «bu hesap görselli gönderi / hikâye almaz» demektir (YouTube, TikTok).
        const list = isVideo ? a.videoFormats : a.formats
        if (a.platform === 'tiktok') out.push({ ok: false, text: `${handle(a)}: TikTok yalnız kendi paylaşım penceresinden, her gönderide onayla paylaşılır` })
        else if (list && !list.includes(m.fmt)) out.push({ ok: false, text: `${handle(a)}: ${m.label} desteklenmiyor` })
        else out.push({ ok: true, text: `${handle(a)}: hazır` })
      }
    }
    if (!chosen.length) out.push({ ok: false, text: 'En az bir hesap seçin' })
    return out
  }, [pick, chosen, mode])
  const ready = !!pick && checks.every((c) => c.ok)

  const initialTargets = useMemo<TargetSelection>(() => {
    const t: TargetSelection = { ...EMPTY_TARGETS, facebook: [], instagram: [], threads: [], youtube: [] }
    for (const a of chosen) if (a.platform !== 'tiktok') t[a.platform].push(a.id)
    return t
  }, [chosen])

  const saveDraft = () => {
    if (!pick) return
    const d: Draft = { id: `${Date.now()}`, newsId: pick.newsId, title: pick.title, imageUrl: pick.imageUrl, mode, accountIds: targets, at: Date.now() }
    const next = [d, ...drafts.filter((x) => !(x.newsId === d.newsId && x.mode === d.mode))]
    setDrafts(next)
    writeDrafts(next)
    toast.success('Taslak bu cihaza kaydedildi.')
  }
  const openDraft = (d: Draft) => {
    const n = news.data?.items.find((x) => x.newsId === d.newsId)
    setPick(n ?? { newsId: d.newsId, title: d.title, imageUrl: d.imageUrl, publishedAt: null, citySlug: null, url: '', eligible: false, code: 'not_in_list', reason: 'Haber son 40 haber arasında değil; uygunluğu yeniden denetlenemedi', action: null })
    setMode(d.mode)
    setTargets(d.accountIds.filter((id) => byId.has(id)))
  }
  const dropDraft = (id: string) => {
    const next = drafts.filter((x) => x.id !== id)
    setDrafts(next)
    writeDrafts(next)
  }

  return (
    <div className="mx-auto grid w-full max-w-[1600px] gap-4 px-3 py-4 sm:px-5 xl:grid-cols-[minmax(300px,380px)_1fr_minmax(280px,340px)]">
      {/* 1 — içerik */}
      <section className={cn(card, 'flex min-h-0 flex-col xl:max-h-[calc(100dvh-120px)]')} aria-label="Haber seç">
        <header className="space-y-2 border-b border-[rgb(var(--color-border))] p-3">
          <h2 className="text-[14px] font-bold">1 · Haber</h2>
          <SearchBox value={q} onChange={setQ} placeholder="Son haberlerde ara" />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {news.loading && !news.data ? (
            <Skeleton rows={6} />
          ) : news.error ? (
            <ErrorBox error={news.error} status={news.status} onRetry={() => void news.reload()} />
          ) : list.length === 0 ? (
            <Empty title="Haber bulunamadı" />
          ) : (
            <ul>
              {list.map((n) => (
                <li key={n.newsId}>
                  <button type="button" onClick={() => setPick(n)} aria-pressed={pick?.newsId === n.newsId} className={cn('flex w-full gap-2.5 border-b border-[rgb(var(--color-border)/0.6)] p-2.5 text-left hover:bg-[rgb(var(--color-surface))]', pick?.newsId === n.newsId && 'bg-[rgb(var(--color-brand)/0.07)] shadow-[inset_3px_0_0_rgb(var(--color-brand))]', focus)}>
                    <PostThumb src={n.imageUrl} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[13px] font-semibold leading-[18px]">{n.title}</span>
                      <span className={cn('mt-0.5 flex items-center gap-1.5 text-[11.5px]', muted)}>
                        {fmtAgo(n.publishedAt)}
                        {!n.eligible ? <span className="font-semibold text-amber-700 dark:text-amber-300">· {n.reason ?? 'Uygun değil'}</span> : null}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {drafts.length ? (
          <div className="max-h-48 overflow-y-auto border-t border-[rgb(var(--color-border))]">
            <p className={cn('px-3 pt-2 text-[11.5px] font-bold uppercase', muted)}>Taslaklar (bu cihaz)</p>
            <ul>
              {drafts.map((d) => (
                <li key={d.id} className="flex items-center gap-2 px-3 py-1.5">
                  <button type="button" onClick={() => openDraft(d)} className="min-w-0 flex-1 truncate text-left text-[12.5px] hover:underline">
                    <FileText className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                    {d.title}
                  </button>
                  <button type="button" onClick={() => dropDraft(d.id)} aria-label="Taslağı sil" className={muted}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {/* 2 — biçim, hesaplar, önizleme */}
      <section className="min-w-0 space-y-4" aria-label="Biçim ve hesaplar">
        <div className={cn(card, 'p-3')}>
          <h2 className="mb-2 text-[14px] font-bold">2 · Biçim</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MODES.map((m) => (
              <button key={m.id} type="button" onClick={() => setMode(m.id)} aria-pressed={mode === m.id} className={cn('flex h-16 flex-col items-center justify-center gap-1 rounded-lg border text-[12.5px] font-semibold', mode === m.id ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand)/0.07)] text-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-surface))]', focus)}>
                <m.Icon className="h-5 w-5" aria-hidden /> {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className={cn(card, 'p-3')}>
          <div className="mb-2 flex items-center gap-2">
            <h2 className="flex-1 text-[14px] font-bold">3 · Hesaplar ({targets.length})</h2>
            {targets.length ? <button type="button" onClick={() => setTargets([])} className={cn('text-[12px] font-semibold hover:underline', muted)}>Temizle</button> : null}
          </div>
          {pickable.length === 0 ? (
            <p className={cn('text-[13px]', muted)}>Paylaşım yapabileceğiniz bağlı hesap yok.</p>
          ) : (
            <ul className="grid max-h-72 gap-1.5 overflow-y-auto [grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr))]">
              {pickable.map((a) => {
                const on = targets.includes(a.id)
                return (
                  <li key={a.id}>
                    <label className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand)/0.06)]' : 'border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-surface))]')}>
                      <input type="checkbox" checked={on} onChange={() => setTargets((t) => (on ? t.filter((x) => x !== a.id) : [...t, a.id]))} className="h-4 w-4 accent-[rgb(var(--color-brand))]" />
                      <AccountAvatar account={a} size={26} />
                      <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold">{handle(a)}</span>
                      {a.publishBlocker ? <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label="Paylaşım engeli" /> : null}
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className={cn(card, 'p-3')}>
          <h2 className="mb-2 flex items-center gap-2 text-[14px] font-bold">
            Önizleme <span className={cn('text-[11.5px] font-normal', muted)}>yaklaşık görünüm; kart ve video gönderimde üretilir</span>
          </h2>
          {!pick ? (
            <Empty icon={<ImageIcon />} title="Önizleme için haber seçin" />
          ) : (
            <div className="flex flex-wrap gap-4">
              {(chosen.length ? [...new Set(chosen.map((a) => a.platform))] : (['instagram'] as Platform[])).map((p) => (
                <Preview key={p} platform={p} mode={mode} item={pick} name={chosen.find((a) => a.platform === p)?.username ?? 'nahaber'} />
              ))}
            </div>
          )}
          <p className={cn('mt-3 flex gap-1.5 text-[12px]', muted)}>
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Gönderi açıklaması her platform için haberden sunucuda hazırlanır; serbest metinli, platforma özel açıklama yazma yayın motorunda henüz yok.
          </p>
        </div>
      </section>

      {/* 3 — denetim ve gönderim */}
      <aside className={cn(card, 'h-fit space-y-3 p-3 xl:sticky xl:top-4')} aria-label="Yayın öncesi denetim">
        <h2 className="text-[14px] font-bold">4 · Denetim ve gönderim</h2>
        {checks.length === 0 ? <p className={cn('text-[13px]', muted)}>Haber ve hesap seçince denetim burada görünür.</p> : null}
        <ul className="space-y-1.5">
          {checks.map((c, i) => (
            <li key={i} className="flex gap-2 text-[12.5px]">
              {c.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />}
              <span>{c.text}</span>
            </li>
          ))}
        </ul>
        <button type="button" disabled={!ready} onClick={() => setFlow(true)} className={cn(btnPrimary, 'w-full')}>
          Paylaş veya planla…
        </button>
        <button type="button" disabled={!pick} onClick={saveDraft} className={cn(btnSecondary, 'w-full')}>
          <Save className="h-4 w-4" aria-hidden /> Taslak kaydet
        </button>
        <p className={cn('text-[11.5px]', muted)}>Son adımda hesaplar ve saat bir kez daha gösterilir; onayınız olmadan hiçbir şey gönderilmez. Sonucu belirsiz kalan paylaşım kendiliğinden yeniden gönderilmez.</p>
      </aside>

      {flow && pick ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Paylaşım">
          <div className="absolute inset-0 bg-[rgb(9_16_28/0.55)]" onClick={() => setFlow(false)} aria-hidden />
          <div className="relative max-h-[92dvh] w-full max-w-[640px] overflow-y-auto rounded-t-2xl bg-[rgb(var(--color-card))] p-4 shadow-2xl sm:rounded-2xl">
            <button type="button" onClick={() => setFlow(false)} className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[rgb(var(--color-surface))]" aria-label="Kapat">
              <X className="h-4 w-4" />
            </button>
            <ManualShareFlow newsId={pick.newsId} newsTitle={pick.title} mode={mode} onClose={() => setFlow(false)} initialTargets={initialTargets} />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Preview({ platform, mode, item, name }: { platform: Platform; mode: ShareMode; item: NewsItem; name: string }) {
  const vertical = mode !== 'post'
  return (
    <figure className="w-[220px] shrink-0">
      <figcaption className={cn('mb-1 flex items-center gap-1.5 text-[12px] font-semibold', muted)}>
        <PlatformBadge p={platform} className="h-4 w-4 ring-0" /> {PLATFORM[platform].label}
      </figcaption>
      <div className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))]">
        {!vertical ? (
          <div className="flex items-center gap-2 px-2 py-1.5 text-[11.5px] font-semibold">
            <span className="h-5 w-5 rounded-full bg-[rgb(var(--color-brand))]" aria-hidden /> {name}
          </div>
        ) : null}
        <div className={cn('relative bg-[rgb(var(--admin-sidebar))]', vertical ? 'aspect-[9/16]' : 'aspect-square')}>
          {item.imageUrl ? <PostThumb src={item.imageUrl} size={220} className="!h-full !w-full rounded-none opacity-90 ring-0" /> : null}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2.5 pt-8">
            <span className="mb-1 inline-block rounded bg-[rgb(var(--color-brand))] px-1.5 text-[9px] font-black uppercase text-white">NaHaber</span>
            <p className="line-clamp-4 text-[12px] font-bold leading-4 text-white">{item.title}</p>
          </div>
          {mode === 'reel' || mode === 'video_story' ? <Film className="absolute right-2 top-2 h-4 w-4 text-white" aria-hidden /> : null}
        </div>
      </div>
    </figure>
  )
}
