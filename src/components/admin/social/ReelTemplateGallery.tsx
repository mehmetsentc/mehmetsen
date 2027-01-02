'use client'

/**
 * ŞABLON GALERİSİ (Aralık 2026) — Haberler listesinde «Reels»e basınca açılan tam ekran şablon sayfası.
 * Canva'daki gibi: arama + filtre çipleri + 9:16 küçük resimler. Küçük resimler TEMSİLİDİR (haberin
 * kendi fotoğrafı ve başlığıyla şablonun yazı düzenini gösterir; gerçek video değildir).
 * Şablon seçilince aynı pencerede paylaşım adımı açılır: video o şablonla üretilir, hesaplar seçilir,
 * onaydan sonra gönderilir (ManualShareFlow — tek tuşla gönderimde de onay kuralları aynıdır).
 */
import { HoverClip } from '@/components/admin/video/HoverClip'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Bookmark, Heart, MessageCircle, Mic, Music2, Search, Send, Sparkles, Volume2, X } from 'lucide-react'
import { FavoriteButton } from '@/components/admin/mobile/FavoriteButton'
import { useFavorites } from '@/components/admin/mobile/favorites'
import { M_PRIMARY, M_SECONDARY, MInfo, MSteps } from '@/components/admin/mobile/mobileUi'
import { cn } from '@/lib/utils'
import { VOICE_TEXT_TITLE, voiceTextKind } from '@/lib/reels/voiceTextRules'
import { isReelTemplateId } from '@/lib/reels/reelTemplates'
import { avoidIncidentFootage } from '@/lib/social/sensitiveNews'
import { GALLERY_FILTERS, GALLERY_ITEMS, PHONE_GALLERY_TABS, filterGallery, groupGallery, newsGalleryGroups, phoneGallery, type PhoneGalleryTab, templateClipUrl, templatePreviewUrl, videoTemplateProblem, type GalleryFilter, type GalleryId, type GalleryItem } from '@/lib/reels/templateGallery'
import { suggestTemplates, type TemplatePrefs } from '@/lib/reels/templatePrefs'
import { reelsCall } from './reelsApi'
import { newsFrame } from './newsReelFrame'
import { ManualShareFlow } from './ManualShareFlow'
import { ComposerTargetPicker, EMPTY_TARGETS, type TargetOption, type TargetSelection } from './ComposerTargetPicker'
import { TikTokPostDialog } from './TikTokPostDialog'

export type GalleryNews = {
  id: string
  title: string
  imageUrl?: string | null
  category?: string | null
  videos?: number
  photos?: number
  /** önerilen şablon için (sunucudaki kategori kuralı) */
  categoryId?: string | null
  breaking?: boolean
  summary?: string | null
  /** haberin ili / ilçesi — öneri motoru ilde seçilen şablonları da hesaba katar */
  city?: string | null
}

export function ReelTemplateGallery({ news, initialFormat = 'reel', templateFirst = false, onClose }: {
  news: GalleryNews
  initialFormat?: 'reel' | 'video_story' | 'tiktok'
  /** Telefon: önce şablon, sonra metin ve gerçek video, en son hesaplar. Masaüstünde hesaplar önce onaylanır. */
  templateFirst?: boolean
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<GalleryFilter>('tumu')
  const [picked, setPicked] = useState<GalleryItem | null>(null)
  // Telefon: karta dokunmak seçer, alttaki düğme ilerletir
  const [marked, setMarked] = useState<GalleryItem | null>(null)
  const [tab, setTab] = useState<PhoneGalleryTab>('onerilen')
  const fav = useFavorites(initialFormat)
  const [fmt, setFmt] = useState<'reel' | 'video_story' | 'tiktok'>(initialFormat)
  // REELS-AKIŞ (Ara 2026): 1) paylaşılacak hesaplar onaylanır  2) şablon  3) oluştur ve paylaş
  const [accountsOk, setAccountsOk] = useState(templateFirst)
  const [targets, setTargets] = useState<TargetSelection>(EMPTY_TARGETS)
  const [targetOptions, setTargetOptions] = useState<TargetOption[]>([])
  const targetTotal = Object.values(targets).reduce((n, a) => n + a.length, 0)
  const fmtLabel = fmt === 'reel' ? 'Reels' : fmt === 'video_story' ? 'Video hikâye' : 'TikTok'
  const searchRef = useRef<HTMLInputElement>(null)
  const videos = news.videos ?? 0
  const photos = news.photos ?? 0
  // ÖNERİ MOTORU (9 Ara): kategori kuralı + editörün bu kategoride / ilde geçmiş seçimleri + malzeme uyumu
  const [prefs, setPrefs] = useState<TemplatePrefs | null>(null)
  useEffect(() => {
    let off = false
    void reelsCall<{ prefs: TemplatePrefs }>('GET', '/api/admin/social/reels/template-prefs').then((r) => {
      if (!off && r.ok) setPrefs(r.data.prefs)
    })
    return () => {
      off = true
    }
  }, [])
  const sensitive = avoidIncidentFootage({ title: news.title, summary: news.summary ?? '' })
  const suggestions = useMemo(
    () => suggestTemplates({ videos, photos, categoryId: news.categoryId, city: news.city, breaking: news.breaking, sensitive, headline: news.title, summary: news.summary ?? null }, prefs),
    [videos, photos, news.categoryId, news.city, news.breaking, sensitive, prefs, news.title, news.summary],
  )
  const suggestedIds = useMemo(() => suggestions.map((s) => s.id), [suggestions])
  const reasonOf = useMemo(() => new Map<GalleryId, string>(suggestions.map((s) => [s.id, s.reasons.join(' · ')])), [suggestions])
  const isSuggested = (id: GalleryId) => reasonOf.has(id)
  const items = useMemo(() => filterGallery(GALLERY_ITEMS, query, filter, suggestedIds), [query, filter, suggestedIds])
  const phoneItems = useMemo(() => (templateFirst ? phoneGallery(GALLERY_ITEMS.filter((it) => !videoTemplateProblem(fmt, it, videos)), tab, { query, suggested: suggestedIds, favorites: fav.favorites }) : []), [templateFirst, tab, query, suggestedIds, fav.favorites, fmt, videos])
  const chosen = marked ?? (templateFirst ? phoneItems[0] ?? null : null)
  // bölümlü görünüm yalnız arama / filtre yokken; aksi halde düz sonuç ızgarası
  const grouped = !query.trim() && filter === 'tumu'
  // KALIP (10 Ara): haberin kategorisinin şablon bölümleri en üstte
  const catGroups = useMemo(
    () => newsGalleryGroups({ categoryId: news.categoryId, headline: news.title, summary: news.summary ?? null, breaking: news.breaking }),
    [news.categoryId, news.title, news.summary, news.breaking],
  )
  const sections = useMemo(
    () => groupGallery(GALLERY_ITEMS, catGroups),
    [catGroups],
  )
  // haberin kategorisinin bölümleri «Bu haber için»den de önce; bölüm içinde önerilenler başta
  const catSet = useMemo(() => new Set<string>(catGroups), [catGroups])
  // KATEGORİ MENÜSÜ (onaylı tasarım): solda açılır başlıklar; varsayılan açık: «Bu haber için» + haberin kategorisi
  const defaultOpen = useMemo(() => new Set<string>(['bu-haber', ...catGroups]), [catGroups])
  const [openGroups, setOpenGroups] = useState<Set<string> | null>(null)
  const openSet = openGroups ?? defaultOpen
  const toggleGroup = (key: string) =>
    setOpenGroups((cur) => {
      const next = new Set(cur ?? defaultOpen)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const sortSuggested = (list: GalleryItem[]) => [...list].sort((a, b) => Number(isSuggested(b.id)) - Number(isSuggested(a.id)))
  const topPicks = useMemo(() => {
    const byId = new Map(GALLERY_ITEMS.map((it) => [it.id, it]))
    return [byId.get('auto')!, ...suggestedIds.map((id) => byId.get(id)).filter((x): x is GalleryItem => !!x)]
  }, [suggestedIds])
  // 1. adımda soldaki önizleme: ilk önerilen şablon, öneri yoksa «AI seçsin»
  const startPreview = topPicks[1] ?? topPicks[0]
  const gridRef = useRef<HTMLDivElement>(null)
  // önizlemede görünen hesap: seçilen ilk Instagram hesabı (yoksa ilk seçilen)
  const previewHandle = useMemo(() => {
    const ids = [...targets.instagram, ...targets.facebook, ...targets.threads, ...targets.youtube]
    const o = ids.length ? targetOptions.find((x) => x.accountId === ids[0]) : null
    return o ? (o.username ?? o.displayName) : 'nahaber'
  }, [targets, targetOptions])

  useEffect(() => {
    // Telefonda klavye kendiliğinden açılıp şablonları örtmesin
    if (accountsOk && !templateFirst) searchRef.current?.focus()
  }, [accountsOk, templateFirst])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-black/60 p-0 md:items-center md:p-4" role="dialog" aria-modal="true" aria-label="Reels şablonu seç">
      <style>{GALLERY_CSS}</style>
      <div className="flex h-full w-full max-w-7xl flex-col overflow-hidden bg-[rgb(var(--color-bg))] text-[rgb(var(--color-text))] shadow-2xl md:h-[92vh] md:rounded-2xl">
        {/* başlık */}
        <div className="flex items-center gap-3 border-b border-[rgb(var(--color-border))] px-4 py-3">
          {picked || (accountsOk && !templateFirst) ? (
            <button type="button" onClick={() => (picked ? setPicked(null) : setAccountsOk(false))} className="rounded-lg p-1.5 hover:bg-[rgb(var(--color-surface))] max-lg:p-3" aria-label={picked ? 'Şablonlara dön' : 'Hesaplara dön'}>
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className={templateFirst ? 'text-[19px] font-semibold leading-tight' : 'text-base font-extrabold'}>
              {templateFirst ? (picked ? (fmt === 'reel' && voiceTextKind(picked.id) !== 'none' ? 'Reels seslendirme ve metin' : fmtLabel) : fmt === 'reel' ? 'Reels şablonları' : `${fmtLabel} şablonları`) : !accountsOk ? '1 · Paylaşılacak hesapları onaylayın' : picked ? fmt === 'tiktok' || voiceTextKind(picked.id) === 'none' ? `3 · ${picked.label} — oluştur ve paylaş` : `3 · ${VOICE_TEXT_TITLE[voiceTextKind(picked.id)]} ve paylaşım — ${picked.label}` : '2 · Şablon seçin'}
            </p>
            <p className={cn('truncate text-xs text-[rgb(var(--color-muted))]', templateFirst && 'hidden')}>{news.title}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-[rgb(var(--color-surface))] max-lg:p-3" aria-label="Kapat">
            <X className="h-5 w-5" />
          </button>
        </div>

        {templateFirst ? <div className="px-4 pt-3"><MSteps at={picked ? 3 : 2} label={picked ? `${fmtLabel} hazırlığı` : `${fmtLabel} şablonu`} /></div> : null}
        {!accountsOk ? (
          <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4 md:flex-row md:items-start md:justify-center md:p-6">
            {/* sol: haberin önerilen şablonla önizlemesi — hesap seçilirken de haber gözden kaybolmaz */}
            <aside className="hidden w-[240px] shrink-0 space-y-2 md:block" aria-label="Haber önizlemesi">
              <PhonePreview item={startPreview} news={news} handle={previewHandle} place={fmt === 'tiktok' ? 'TikTok' : fmt === 'video_story' ? 'Hikâye' : 'Reels'} />
              <p className="text-center text-[11px] text-[rgb(var(--color-muted))] max-lg:text-[12px]">
                {startPreview.id === 'auto' ? 'Şablon' : 'Önerilen şablon'}: <b className="text-[rgb(var(--color-text))]">{startPreview.label}</b>
                <br />Şablonu sonraki adımda değiştirebilirsiniz.
              </p>
            </aside>
            <div className="mobile-share-flow w-full max-w-2xl space-y-3 text-xs">
              <div className="flex gap-1">
                {([['reel', 'Reels'], ['video_story', 'Video hikâye'], ['tiktok', 'TikTok']] as const).map(([f, l]) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setFmt(f)
                      setTargets(EMPTY_TARGETS)
                    }}
                    className={cn(
                      'rounded-full border px-3 py-1 font-bold',
                      fmt === f ? (f === 'tiktok' ? 'border-black bg-black text-white' : 'border-red-600 bg-red-600 text-white') : 'border-[rgb(var(--color-border))]'
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {fmt === 'tiktok' ? (
                <p className="text-[rgb(var(--color-muted))]">TikTok hesabı ve gizlilik son adımda, gönderiden hemen önce seçilir.</p>
              ) : (
                <>
                  <p className="text-[rgb(var(--color-muted))]">
                    Bu haberin {fmtLabel.toLowerCase()} olarak paylaşılabileceği hesaplar. Daha önce paylaşılan hesaplar «zaten yayımlandı» olarak gösterilir ve seçilemez.
                  </p>
                  <ComposerTargetPicker newsId={news.id} mode={fmt} value={targets} onChange={setTargets} onOptions={setTargetOptions} />
                </>
              )}
              <div className="flex justify-end gap-1.5 pt-1">
                <button type="button" onClick={onClose} className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={fmt !== 'tiktok' && targetTotal === 0}
                  onClick={() => setAccountsOk(true)}
                  className="rounded-lg bg-red-600 px-4 py-1.5 font-bold text-white hover:bg-red-500 disabled:opacity-40"
                >
                  {fmt === 'tiktok' ? 'Devam — şablon seç' : targetTotal === 0 ? 'Hesap seçin' : `Onayla — şablon seç (${targetTotal} hesap)`}
                </button>
              </div>
            </div>
          </div>
        ) : !picked ? (
          <>
            {/* arama + filtreler */}
            <div className="space-y-2 border-b border-[rgb(var(--color-border))] px-4 py-3">
              <label className="flex items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2">
                <Search className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Şablon ara: son dakika, altyazılı, müzik, spiker, orijinal ses…"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none max-lg:min-h-11 max-lg:text-[16px]"
                  aria-label="Şablon ara"
                />
                {query ? (
                  <button type="button" onClick={() => setQuery('')} className="text-xs font-semibold text-[rgb(var(--color-muted))]">
                    Temizle
                  </button>
                ) : null}
              </label>
              <div className={cn('flex gap-1.5', templateFirst ? 'overflow-x-auto' : 'flex-wrap')} role="radiogroup" aria-label="Şablon filtresi">
                {templateFirst ? PHONE_GALLERY_TABS.map((f) => (
                  <button key={f.id} type="button" role="radio" aria-checked={tab === f.id && !query.trim()} onClick={() => { setTab(f.id); setQuery(''); setMarked(null) }} className={cn('min-h-11 shrink-0 whitespace-nowrap rounded-xl px-4 text-[14px]', tab === f.id && !query.trim() ? 'bg-[rgb(var(--color-brand))] font-semibold text-white' : 'bg-[rgb(var(--color-surface))]')}>{f.label}</button>
                )) : GALLERY_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={filter === f.id}
                    onClick={() => setFilter(f.id)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-bold max-lg:min-h-11 max-lg:shrink-0 max-lg:whitespace-nowrap max-lg:rounded-xl max-lg:px-4 max-lg:text-[14px] max-lg:font-medium',
                      filter === f.id ? 'border-red-600 bg-red-600 text-white max-lg:border-transparent max-lg:bg-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-surface))]'
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {templateFirst ? <p className="text-[13px] text-[rgb(var(--color-muted))]">{fmt === 'video_story' ? 'Video hikâye: dikey 1080×1920, en çok 90 saniye, yalnız hikâye hesapları.' : 'Reels: dikey 1080×1920.'} Bu habere uymayan {GALLERY_ITEMS.filter((it) => videoTemplateProblem(fmt, it, videos)).length} şablon gösterilmiyor.</p> : null}
              <p className={cn('text-[11px] text-[rgb(var(--color-muted))]', templateFirst && 'hidden')}>
                Küçük resimler temsilidir: haberin fotoğrafı ve başlığıyla şablonun düzenini gösterir. Bu haberde {videos} video, {photos} fotoğraf var.
              </p>
            </div>

            {/* ızgara */}
            <div ref={gridRef} className="flex-1 overflow-y-auto p-4">
              {templateFirst ? (
                <div className="space-y-4">
                  {phoneItems.length ? (
                    <div role="radiogroup" aria-label="Şablonlar" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {phoneItems.map((it) => (
                        <div key={it.id} className="relative min-w-0">
                          <TemplateCard item={it} news={news} phone checked={chosen?.id === it.id} suggested={isSuggested(it.id)} noVideo={videos === 0} onPick={() => setMarked(it)} />
                          <FavoriteButton on={fav.favorites.includes(it.id)} name={it.label} onToggle={() => fav.toggle(it.id)} className="absolute right-0 top-0" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="py-10 text-center text-[14px] text-[rgb(var(--color-muted))]">{query.trim() ? `«${query}» için şablon bulunamadı.` : 'Henüz favorin yok. Şablonun yıldızına dokununca burada, bu telefonda saklanır.'}</p>
                  )}
                  <MInfo title="Anlatım ve kurgu">Sonraki adımda metni ve sesi seçer, gerçek videoyu izlersin. «Örnek» yazan küçük resim başka bir haberdendir; diğerleri bu haberin görseli ve başlığıdır.</MInfo>
                </div>
              ) : grouped ? (
                <div className="flex flex-col gap-4 md:flex-row md:items-start">
                  <nav aria-label="Şablon kategorileri" className="sticky -top-4 z-10 -mx-4 flex gap-1 overflow-x-auto bg-[rgb(var(--color-bg))] px-4 py-2 [&>button]:min-h-11 [&>button]:w-auto [&>button]:shrink-0 md:top-0 md:mx-0 md:block md:w-56 md:shrink-0 md:space-y-0.5 md:overflow-visible md:bg-transparent md:p-0 md:[&>button]:min-h-0 md:[&>button]:w-full">
                    <CategoryButton label="Bu haber için" count={topPicks.length} open={openSet.has('bu-haber')} onClick={() => toggleGroup('bu-haber')} />
                    {[...sections.filter((x) => catSet.has(x.group.id)), ...sections.filter((x) => !catSet.has(x.group.id))].map(({ group, items: gi }) => (
                      <CategoryButton
                        key={group.id}
                        label={catSet.has(group.id) ? `${group.label} · haber kategorisi` : group.label}
                        count={gi.length}
                        open={openSet.has(group.id)}
                        onClick={() => toggleGroup(group.id)}
                      />
                    ))}
                  </nav>
                  <div className="min-w-0 flex-1 space-y-7">
                    {openSet.has('bu-haber') ? (
                      <section key="bu-haber">
                        <SectionHead title="Bu haber için" hint="Kategori kuralı, bu kategoride ve ilde daha önce seçtikleriniz ve haberin malzemesine göre" />
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                          {topPicks.map((it) => (
                            <TemplateCard key={it.id} item={it} news={news} suggested={isSuggested(it.id)} reason={reasonOf.get(it.id)} noVideo={videos === 0} onPick={() => setPicked(it)} />
                          ))}
                        </div>
                      </section>
                    ) : null}
                    {[...sections.filter((x) => catSet.has(x.group.id)), ...sections.filter((x) => !catSet.has(x.group.id))]
                      .filter((sec) => openSet.has(sec.group.id))
                      .map((sec) => (
                        <section key={sec.group.id} id={`rtg-${sec.group.id}`} className="scroll-mt-2">
                          <SectionHead
                            title={catSet.has(sec.group.id) ? `Bu haberin kategorisi · ${sec.group.label}` : sec.group.label}
                            hint={sec.group.hint}
                            count={sec.items.length}
                          />
                          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                            {(catSet.has(sec.group.id) ? sortSuggested(sec.items) : sec.items).map((it) => (
                              <TemplateCard key={it.id} item={it} news={news} suggested={isSuggested(it.id)} reason={catSet.has(sec.group.id) ? reasonOf.get(it.id) : undefined} noVideo={videos === 0} onPick={() => setPicked(it)} />
                            ))}
                          </div>
                        </section>
                      ))}
                  </div>
                </div>
              ) : items.length ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {items.map((it) => (
                    <TemplateCard key={it.id} item={it} news={news} suggested={isSuggested(it.id)} noVideo={videos === 0} onPick={() => setPicked(it)} />
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center text-sm text-[rgb(var(--color-muted))]">
                  «{query}» için şablon bulunamadı.{' '}
                  <button type="button" onClick={() => { setQuery(''); setFilter('tumu') }} className="font-bold text-red-600 underline">
                    Bütün şablonları göster
                  </button>
                </div>
              )}
            </div>
            {templateFirst ? (
              <div className="border-t border-[rgb(var(--color-border))] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <button type="button" disabled={!chosen} onClick={() => { if (chosen) { fav.markUsed(chosen.id); setPicked(chosen) } }} className={cn(M_PRIMARY, 'w-full')}>{fmt === 'video_story' ? 'Video hikâye şablonunu kullan' : 'Seçili Reels şablonuyla devam'}</button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4 md:flex-row md:p-6">
            {/* sol: Reels önizlemesi (telefon) */}
            {templateFirst ? null : (
              <div className="mx-auto w-[260px] shrink-0 space-y-3 md:mx-0">
                <PhonePreview item={picked} news={news} handle={previewHandle} place={fmt === 'tiktok' ? 'TikTok' : fmt === 'video_story' ? 'Hikâye' : 'Reels'} />
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-semibold">
                  <button type="button" onClick={() => setPicked(null)} className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 hover:bg-[rgb(var(--color-surface))]">
                    Şablonu değiştir
                  </button>
                  <Link
                    href={`/admin/media-studio/reels?newsId=${encodeURIComponent(news.id)}${picked.id !== 'kart' ? `&template=${picked.id}` : ''}`}
                    className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 text-center hover:bg-[rgb(var(--color-surface))]"
                  >
                    Stüdyoda düzenle
                  </Link>
                  <Link href="/admin/media-studio/reels/ayarlar?bolum=sesler" className="col-span-2 rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 text-center hover:bg-[rgb(var(--color-surface))]">
                    Sesi değiştir — Seslendirme stüdyosu
                  </Link>
                </div>
              </div>
            )}

            {/* sağ: şablon özeti + paylaşım */}
            <div className="mobile-share-flow min-w-0 flex-1 space-y-4">
              <section className="rounded-xl border border-[rgb(var(--color-border))] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold">{picked.label}</p>
                  <span className="rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[10px] font-bold text-[rgb(var(--color-muted))]">{fmtLabel}</span>
                  {picked.voice ? <Badge icon={<Mic className="h-3 w-3" />} text="Seslendirme" /> : null}
                  {!picked.voice && !picked.original ? <Badge icon={<Music2 className="h-3 w-3" />} text="Müzik" /> : null}
                  {picked.original ? <Badge icon={<Volume2 className="h-3 w-3" />} text="Orijinal ses" /> : null}
                </div>
                <p className="mt-1.5 text-xs text-[rgb(var(--color-muted))]">{picked.description}</p>
                {picked.needsVideo && videos === 0 ? (
                  <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    Bu şablon haberin videosunu ister; bu haberde video yok, sunucu uygun yedek şablona geçer.
                  </p>
                ) : null}
                {templateFirst ? (
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[14px]">
                    <button type="button" onClick={() => setPicked(null)} className={M_SECONDARY}>Şablonu değiştir</button>
                    <Link href="/admin/media-studio/reels/ayarlar?bolum=sesler" className={M_SECONDARY}>Sesi değiştir</Link>
                  </div>
                ) : null}
              </section>
              {fmt === 'tiktok' ? (
                <div className="space-y-1">
                  <p className="text-[11px] text-[rgb(var(--color-muted))]">TikTok gönderisi kendi kurallarıyla hazırlanır (gizlilik her gönderide elle seçilir).</p>
                  <TikTokPostDialog key={news.id} newsId={news.id} onClose={onClose} />
                </div>
              ) : (
                <ManualShareFlow key={`${fmt}-${picked.id}`} newsId={news.id} newsTitle={news.title} mode={fmt} onClose={onClose} initialStyle={picked.id} hideStyle {...(templateFirst ? { requireConfirm: true, previewFirst: true } : { initialTargets: targets, targetsLocked: true, closeOnSend: true })} />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function CategoryButton({ label, count, open, onClick }: { label: string; count: number; open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold',
        open ? 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]'
      )}
    >
      <span className="truncate">{label}</span>
      <span className="shrink-0 text-[10px] tabular-nums">{count}</span>
    </button>
  )
}

function SectionHead({ title, hint, count }: { title: string; hint?: string; count?: number }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-2 border-b border-[rgb(var(--color-border))] pb-1.5">
      <h3 className="text-sm font-extrabold">{title}</h3>
      {count ? <span className="text-[11px] font-semibold text-[rgb(var(--color-muted))]">{count}</span> : null}
      {hint ? <span className="truncate text-[11px] text-[rgb(var(--color-muted))]">· {hint}</span> : null}
    </div>
  )
}

function Badge({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[10px] font-semibold text-[rgb(var(--color-muted))]">
      {icon}
      {text}
    </span>
  )
}

/** Reels paylaşır gibi: telefon çerçevesinde şablon + Instagram Reels arayüzü (temsilî). */
function PhonePreview({ item, news, handle, place }: { item: GalleryItem; news: GalleryNews; handle: string; place: string }) {
  return (
    <div className="relative rounded-[2rem] border-[7px] border-zinc-900 bg-black shadow-2xl dark:border-zinc-700">
      <div className="absolute left-1/2 top-1.5 z-20 h-4 w-20 -translate-x-1/2 rounded-full bg-black" aria-hidden />
      <div className="relative overflow-hidden rounded-[1.55rem]">
        <Thumb item={item} news={news} big />
        <div className="pointer-events-none absolute inset-0 text-white">
          <p className="absolute left-3 top-7 text-[13px] font-extrabold drop-shadow">{place}</p>
          <div className="absolute bottom-24 right-2 flex flex-col items-center gap-3 drop-shadow">
            <Heart className="h-5 w-5" />
            <MessageCircle className="h-5 w-5" />
            <Send className="h-5 w-5" />
            <Bookmark className="h-5 w-5" />
          </div>
          <div className="absolute inset-x-3 bottom-3 space-y-1 drop-shadow">
            <div className="flex items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-[10px] font-black ring-2 ring-white">N</span>
              <span className="truncate text-[11px] font-bold">{handle}</span>
              <span className="rounded-md border border-white/70 px-1.5 text-[9px] font-bold">Takip et</span>
            </div>
            <p className="line-clamp-2 text-[10px] leading-snug">{news.title}</p>
            <p className="flex items-center gap-1 text-[9px] opacity-90">
              <Music2 className="h-3 w-3" /> {item.voice ? 'NaHaber · seslendirme' : item.original ? 'Orijinal ses' : 'NaHaber · haber müziği'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function TemplateCard({ item, news, suggested, reason, noVideo, phone = false, checked = false, onPick }: { item: GalleryItem; news: GalleryNews; /** Telefon: kart yalnız seçer */ phone?: boolean; checked?: boolean; suggested: boolean; reason?: string; noVideo: boolean; onPick: () => void }) {
  return (
    <button type="button" {...(phone ? { role: 'radio', 'aria-checked': checked } : {})} onClick={onPick} className={cn('group text-left', phone && 'block w-full rounded-xl border-2 p-1', phone && (checked ? 'border-[rgb(var(--color-brand))]' : 'border-transparent'))} title={reason ? `${item.description}\n\nNeden önerildi: ${reason}` : item.description}>
      <div className="relative">
        {phone ? <NewsThumb item={item} news={news} /> : <Thumb item={item} news={news} />}
        {suggested ? <span className={cn('absolute left-2 top-2 rounded-full px-2 py-0.5 text-white shadow', phone ? 'bg-[#B91D39] text-[12px] font-semibold' : 'bg-red-600 text-[10px] font-extrabold')}>Önerilen</span> : null}
        {item.needsVideo && noVideo ? <span className={cn('absolute rounded-full px-2 py-0.5 shadow', phone ? 'bottom-2 left-2 bg-black/75 text-[12px] font-semibold text-[#EDB64F]' : 'right-2 top-2 bg-amber-500 text-[10px] font-bold text-white')}>Video ister</span> : null}
        {phone ? null : <span className="absolute inset-x-2 bottom-2 hidden rounded-lg bg-white/95 py-1.5 text-center text-xs font-extrabold text-[#0f172a] shadow group-hover:block">Bu şablonu kullan</span>}
      </div>
      <p className="mt-1.5 truncate text-sm font-bold">{item.label}</p>
      <div className={cn('mt-0.5 flex flex-wrap gap-1 text-[rgb(var(--color-muted))]', phone ? 'text-[12px]' : 'text-[10px] font-semibold')}>
        {item.voice ? (
          <span className="inline-flex items-center gap-0.5"><Mic className="h-3 w-3" /> Seslendirme</span>
        ) : !item.original ? (
          <span className="inline-flex items-center gap-0.5"><Music2 className="h-3 w-3" /> Müzik</span>
        ) : null}
        {item.original ? <span className="inline-flex items-center gap-0.5"><Volume2 className="h-3 w-3" /> Orijinal ses</span> : null}
      </div>
      {reason ? <p className="mt-0.5 line-clamp-2 text-[10px] font-semibold text-red-600 dark:text-red-400">{reason}</p> : null}
    </button>
  )
}

/** Telefon: kategori tasarımı bu haberin görseli ve başlığıyla çizilir; çizilemeyende örnek kare «Örnek» diye gösterilir. */
function NewsThumb({ item, news }: { item: GalleryItem; news: GalleryNews }) {
  const box = useRef<HTMLDivElement>(null)
  const design = item.id.startsWith('d_')
  const [img, setImg] = useState<string | null | undefined>(design ? undefined : null)
  useEffect(() => {
    const el = box.current
    if (!design || !el) return
    let alive = true
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return
      io.disconnect()
      void newsFrame(news.id, item.id).then((v) => alive && setImg(v))
    }, { rootMargin: '120px' })
    io.observe(el)
    return () => {
      alive = false
      io.disconnect()
    }
  }, [design, item.id, news.id])
  return (
    <div ref={box} className="relative">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt={`${item.label}: bu haberle önizleme`} className="aspect-[9/16] w-full rounded-xl object-cover" />
      ) : img === undefined ? <div className="aspect-[9/16] w-full animate-pulse rounded-xl bg-[rgb(var(--color-surface))] motion-reduce:animate-none" role="status" aria-label="Önizleme çiziliyor" /> : <Thumb item={item} news={news} />}
      {img === null && isReelTemplateId(item.id) ? <span className="absolute bottom-2 right-2 rounded-full bg-black/75 px-2 py-0.5 text-[12px] font-semibold text-white">Örnek</span> : null}
    </div>
  )
}

/** 9:16 temsili küçük resim: haberin fotoğrafı + şablonun yazı düzeni. */
function Thumb({ item, news, big = false }: { item: GalleryItem; news: GalleryNews; big?: boolean }) {
  const title = news.title || 'Haber başlığı'
  const short = title.length > 70 ? `${title.slice(0, 68)}…` : title
  const t = big ? 'text-[13px]' : 'text-[10px]'
  // Küçük kartlarda şablonun gerçek render karesi (public/reels/sablonlar); kategori tasarımlarında büyük önizleme de gerçek karedir.
  if ((!big || item.look === 'tasarim' || item.look === 'scenes') && isReelTemplateId(item.id)) {
    return (
      <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-[#1e293b] shadow ring-1 ring-black/10 transition group-hover:ring-2 group-hover:ring-red-500">
        <HoverClip poster={templatePreviewUrl(item.id)} clip={templateClipUrl(item.id)} alt={`${item.label} şablonu örnek görüntüsü`} className="absolute inset-0" />
      </div>
    )
  }
  return (
    <div className={cn('relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-[#1e293b] shadow ring-1 ring-black/10 transition group-hover:ring-2 group-hover:ring-red-500', item.look === 'kart' && 'bg-[#0b1f44]')}>
      {news.imageUrl && item.look !== 'kart' && item.look !== 'auto' && item.look !== 'cerceve' && item.look !== 'kartpostal' && item.look !== 'dosya' && item.look !== 'mac_sonucu' && item.look !== 'futbol_analiz' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={news.imageUrl} alt="" loading="lazy" className={cn('absolute inset-0 h-full w-full object-cover', item.look !== 'clean' && 'rtg-kb')} />
      ) : null}
      {item.look !== 'clean' && item.look !== 'kart' && item.look !== 'auto' ? <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/70" /> : null}
      <span aria-hidden className={cn('absolute right-2 top-2 rounded bg-white/90 px-1 font-black text-red-600 max-lg:text-[12px]', big ? 'text-[10px]' : 'text-[8px]', item.look === 'clean' && 'bg-white/30 text-white/70')}>NaHaber</span>

      {item.look === 'auto' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0f172a] via-violet-900 to-red-700 p-3 text-center text-white">
          <Sparkles className={big ? 'h-10 w-10' : 'h-8 w-8'} />
          <b className={big ? 'text-base' : 'text-sm'}>AI seçsin</b>
          <span className={cn('opacity-80', t)}>Malzemeye göre en uygun şablon</span>
        </div>
      ) : null}

      {item.look === 'kart' ? (
        <div className="absolute inset-0 flex flex-col justify-center gap-2 p-3">
          <span className={cn('w-fit rounded bg-red-600 px-1.5 font-black uppercase text-white', t)}>{news.category || 'Gündem'}</span>
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-[#475569]">
            {news.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={news.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : null}
          </div>
          <b className={cn('line-clamp-4 leading-tight text-white', big ? 'text-sm' : 'text-[11px]')}>{short}</b>
        </div>
      ) : null}

      {item.look === 'scenes' ? (
        <div className="absolute inset-x-2 bottom-3 flex gap-1.5">
          <span className="w-1 shrink-0 rounded bg-red-600" />
          <b className={cn('line-clamp-3 leading-snug text-white drop-shadow', t)}>{short}</b>
        </div>
      ) : null}

      {item.look === 'captions' ? (
        <div className="absolute inset-x-2 bottom-6 text-center">
          <span className={cn('box-decoration-clone rounded bg-black/75 px-1 py-0.5 font-bold leading-relaxed text-white', t)}>{short}</span>
        </div>
      ) : null}

      {item.look === 'typewriter' ? (
        <div className="absolute inset-x-2 top-1/3 rounded bg-black/60 p-1.5">
          <span className={cn('font-mono leading-snug text-white', t)}>
            {short.slice(0, 40)}
            <span className="rtg-caret">▍</span>
          </span>
        </div>
      ) : null}

      {item.look === 'ticker' ? (
        <>
          <div className={cn('absolute left-2 top-3 rounded bg-red-600 px-1.5 py-0.5 font-black text-white', t)}>SON DAKİKA</div>
          <div className="absolute inset-x-0 bottom-4 flex items-center overflow-hidden bg-red-600 py-1">
            <span className={cn('rtg-marquee whitespace-nowrap font-bold text-white', t)}>{short} • {short}</span>
          </div>
        </>
      ) : null}

      {item.look === 'intro' ? (
        <div className="absolute inset-x-2 top-8">
          <b className={cn('line-clamp-4 leading-tight text-white drop-shadow', big ? 'text-base' : 'text-xs')}>{short}</b>
          <span className={cn('mt-1 block text-white/80', t)}>ilk 3 sn başlık, sonra orijinal video</span>
        </div>
      ) : null}

      {item.look === 'akis' ? (
        <div className="absolute inset-x-2 bottom-3 space-y-1">
          {short.split(' ').reduce<string[]>((acc, w) => {
            const last = acc[acc.length - 1]
            if (last && (last + ' ' + w).length <= 22) acc[acc.length - 1] = `${last} ${w}`
            else acc.push(w)
            return acc
          }, []).slice(0, 3).map((l, i) => (
            <span key={i} className={cn('block w-fit rounded bg-white px-1 font-extrabold text-[#0f172a]', t)}>{l}</span>
          ))}
        </div>
      ) : null}

      {item.look === 'vurgu' ? (
        <div className="absolute inset-x-2 top-1/3 text-center">
          <b className={cn('leading-tight text-white drop-shadow', big ? 'text-lg' : 'text-sm')}>
            {short.split(' ').slice(0, 2).join(' ')} <span className="rounded bg-yellow-300 px-1 text-[#0f172a]">{short.split(' ').slice(2, 4).join(' ')}</span>
          </b>
        </div>
      ) : null}

      {item.look === 'kutulu' ? (
        <>
          <span className={cn('absolute left-2 top-6 bg-red-600 px-1 font-bold text-white', t)}>{news.category || 'Dünya'}</span>
          <div className="absolute inset-x-2 top-[45%] space-y-0.5">
            {wordLines(short, 22, 3).map((l, i) => (
              <span key={i} className={cn('block w-fit bg-red-600 px-1 font-extrabold text-white', t)}>{l}</span>
            ))}
          </div>
        </>
      ) : null}

      {item.look === 'ajans' ? (
        <div className="absolute inset-x-2 top-1/3">
          <span className={cn('mb-1 block w-fit rounded bg-red-600 px-1 font-black text-white', big ? 'text-[10px]' : 'text-[7px]')}>N</span>
          <b className={cn('line-clamp-3 leading-tight text-white drop-shadow', big ? 'text-sm' : 'text-[11px]')}>{short}</b>
          <div className="mt-1.5 border-l-2 border-red-600 pl-1">
            <span className={cn('block font-bold uppercase text-white', big ? 'text-[10px]' : 'text-[7px]')}>{news.category || 'Gündem'}</span>
            <span className={cn('block text-white/80', big ? 'text-[9px]' : 'text-[6px]')}>yer · tarih</span>
          </div>
        </div>
      ) : null}

      {item.look === 'cerceve' ? (
        <div className="absolute inset-0 flex flex-col bg-gradient-to-br from-black via-red-900 to-black p-1.5">
          <b className={cn('line-clamp-2 text-center font-black uppercase leading-tight text-white', t)}>{short}</b>
          <div className="mt-1.5 flex-1 overflow-hidden rounded-lg border-2 border-red-600 bg-[#334155]">
            {news.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={news.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : null}
          </div>
        </div>
      ) : null}

      {item.look === 'bant' ? (
        <>
          <div className={cn('absolute inset-x-0 top-0 bg-gradient-to-b from-[#5c0a12] to-[#8e1020] py-1.5 text-center font-black text-white', big ? 'text-sm' : 'text-[11px]')}>NaHaber</div>
          <b className={cn('absolute inset-x-2 bottom-3 line-clamp-4 font-black uppercase leading-tight text-white drop-shadow', t)}>{short}</b>
        </>
      ) : null}

      {item.look === 'skor' ? (
        <>
          <div className={cn('absolute inset-x-2 top-6 flex items-center justify-between rounded border border-red-500 bg-[#020617]/90 px-1 py-1 font-black text-white', t)}>
            <span>EV</span>
            <span className="rounded bg-yellow-400 px-1 text-[#0f172a]">2-1</span>
            <span>KONUK</span>
          </div>
          <b className={cn('absolute inset-x-0 top-[58%] text-center font-black text-white drop-shadow', big ? 'text-2xl' : 'text-lg')}>{short.split(' ')[0]}</b>
        </>
      ) : null}

      {item.look === 'mac_sonucu' ? (
        <div className="absolute inset-0 bg-gradient-to-b from-[#0f5a2a] to-[#0b3d1d] p-2 pt-5">
          <span className={cn('rounded bg-yellow-400 px-1 font-black text-[#0f172a]', big ? 'text-[10px]' : 'text-[7px]')}>MAÇ SONUCU</span>
          <div className="mt-1 overflow-hidden border-2 border-white bg-[#0f172a]">
            <div className="aspect-[4/3] w-full bg-cover bg-center" style={news.imageUrl ? { backgroundImage: `url(${news.imageUrl})` } : undefined} />
            <div className={cn('flex items-center justify-center gap-1 bg-[#020617] py-0.5 font-black text-white', t)}>
              <span>EV</span><span className="rounded bg-yellow-400 px-1 text-[#0f172a]">2-1</span><span>KONUK</span>
            </div>
          </div>
          <b className={cn('mt-1 line-clamp-3 block font-black leading-tight text-white', big ? 'text-sm' : 'text-[10px]')}>{short}</b>
        </div>
      ) : null}

      {item.look === 'futbol_analiz' ? (
        <div className="absolute inset-0 bg-[#123524] p-2 pt-5">
          <b className={cn('line-clamp-2 block font-black leading-tight text-white', big ? 'text-sm' : 'text-[10px]')}>{short}</b>
          <div className="relative mt-1 overflow-hidden rounded-md border border-white/70">
            <div className="aspect-[4/3] w-full bg-cover bg-center opacity-80" style={news.imageUrl ? { backgroundImage: `url(${news.imageUrl})` } : { background: '#1d5a3a' }} />
            <span className={cn('absolute left-1 top-1 rounded bg-white px-1 font-black text-[#123524]', big ? 'text-[10px]' : 'text-[7px]')}>ANALİZ</span>
            <span className="absolute bottom-2 right-3 font-black text-white">✕ → ◯</span>
          </div>
          <span className={cn('mt-1 block text-white/90', big ? 'text-[11px]' : 'text-[8px]')}>① Taktik · ② Oyuncu</span>
        </div>
      ) : null}

      {item.look === 'spor_flas' ? (
        <>
          <span className="absolute -left-4 top-[30%] h-3 w-[140%] -rotate-12 bg-emerald-500/90" />
          <span className="absolute -left-4 top-[36%] h-2 w-[140%] -rotate-12 bg-yellow-400/90" />
          <span className={cn('absolute left-2 top-5 rounded bg-emerald-500 px-1 font-black text-white', big ? 'text-[10px]' : 'text-[7px]')}>SPOR</span>
          <b className={cn('absolute inset-x-2 bottom-6 line-clamp-3 -skew-x-6 font-black uppercase leading-[0.95] text-white [text-shadow:0_2px_0_#000]', big ? 'text-lg' : 'text-[12px]')}>{short}</b>
        </>
      ) : null}

      {item.look === 'magazin' ? (
        <>
          <div className="absolute left-2 top-5 flex items-center gap-1">
            <span className="h-5 w-5 rounded-full border-2 border-yellow-400 bg-white" />
            <span className={cn('bg-red-600 px-1 font-bold text-white', big ? 'text-[10px]' : 'text-[7px]')}>NaHaber</span>
          </div>
          <b className={cn('absolute inset-x-2 top-[55%] -skew-x-12 text-center font-black leading-tight text-white drop-shadow', big ? 'text-sm' : 'text-[11px]')}>
            {short.split(' ').slice(0, 2).join(' ')} <span className="text-yellow-300">{short.split(' ').slice(2, 3).join(' ')}</span>
          </b>
        </>
      ) : null}

      {item.look === 'manset' ? (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-2 pt-8">
          <b className={cn('line-clamp-4 font-serif leading-[1.05] text-white', big ? 'text-base' : 'text-[13px]')}>{short}</b>
        </div>
      ) : null}

      {item.look === 'teknoloji' ? (
        <div className="absolute inset-0 flex flex-col gap-2 bg-gradient-to-b from-[#1b1038] to-[#2b0f3a] p-2">
          <div className="overflow-hidden rounded-lg border border-red-400/60">
            <div className={cn('truncate bg-[#e5484d] px-1 py-0.5 font-black uppercase text-white', big ? 'text-[10px]' : 'text-[7px]')}>{short}</div>
            <div className={cn('py-3 text-center font-black text-[#ff5a5a] [text-shadow:0_0_10px_#ff3b3b]', big ? 'text-xl' : 'text-sm')}>{(short.split(' ').sort((a, b) => b.length - a.length)[0] ?? '').toLocaleUpperCase('tr-TR')}</div>
          </div>
          <span className={cn('mx-auto mt-auto mb-6 rounded bg-[#6b3df5] px-2 font-black text-white', big ? 'text-base' : 'text-xs')}>{short.split(' ')[1] ?? 'haber'}</span>
        </div>
      ) : null}

      {item.look === 'kesif' ? (
        <>
          <span className={cn('absolute left-2 top-6 font-black text-white drop-shadow', t)}>📍 {(news.category || 'Gezi').toLocaleUpperCase('tr-TR')}</span>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2 pt-10">
            <b className={cn('line-clamp-3 font-black uppercase leading-[0.95] text-white', big ? 'text-lg' : 'text-[13px]')}>{short}</b>
            <span className="mt-1 block h-1 w-8 bg-amber-300" />
          </div>
        </>
      ) : null}

      {item.look === 'kartpostal' ? (
        <div className="absolute inset-0 bg-[#F3EADB] p-2 pt-5">
          <div className="relative overflow-hidden bg-white p-1 shadow">
            <div className="aspect-square w-full bg-cover bg-center" style={news.imageUrl ? { backgroundImage: `url(${news.imageUrl})` } : { background: '#0F7C8A' }} />
            <span className="absolute right-1.5 top-1.5 h-5 w-4 border border-dashed border-white bg-[#0F7C8A]" />
          </div>
          <b className={cn('mt-1.5 line-clamp-3 block font-serif italic leading-tight text-[#2A2622]', big ? 'text-sm' : 'text-[11px]')}>{short}</b>
        </div>
      ) : null}

      {item.look === 'rota' ? (
        <>
          <div className="absolute inset-x-2 top-6 flex items-center gap-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
            <span className="h-0.5 w-1/3 bg-amber-300" />
            <span className="text-[10px]">📍</span>
            <span className="flex-1 border-t-2 border-dotted border-white/70" />
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
          </div>
          <div className="absolute inset-x-2 top-[52%] rounded-md border-l-4 border-[#0F7C8A] bg-white p-1">
            <b className={cn('line-clamp-3 font-extrabold leading-tight text-[#0f172a]', t)}>{short}</b>
          </div>
        </>
      ) : null}

      {item.look === 'dosya' ? (
        <div className="absolute inset-0 bg-gradient-to-b from-[#0d1a3d] to-[#070d1f] p-2 pt-6">
          <div className="relative aspect-[4/3] w-full border-2 border-white/80 bg-cover bg-center" style={news.imageUrl ? { backgroundImage: `url(${news.imageUrl})` } : undefined}>
            <span className={cn('absolute right-1 top-1 -rotate-6 border-2 border-red-600 px-1 font-black text-red-600', big ? 'text-xs' : 'text-[8px]')}>DOSYA</span>
          </div>
          <b className={cn('mt-2 line-clamp-4 block font-serif leading-tight text-white', t)}>{short}<span className="ml-0.5 inline-block h-3 w-0.5 bg-sky-300 align-middle" /></b>
        </div>
      ) : null}

      {item.look === 'gazete' ? (
        <div className="absolute inset-x-2 bottom-3 rounded bg-[#f6f1e7] p-1.5 text-[#0f172a] shadow">
          <span className={cn('block border-b border-[#94a3b8] pb-0.5 font-serif font-bold uppercase tracking-wider', big ? 'text-[10px]' : 'text-[7px]')}>NaHaber Gazetesi</span>
          <b className={cn('mt-0.5 line-clamp-3 font-serif leading-tight', t)}>{short}</b>
        </div>
      ) : null}
    </div>
  )
}

function wordLines(text: string, max: number, n: number): string[] {
  return text.split(' ').reduce<string[]>((acc, w) => {
    const last = acc[acc.length - 1]
    if (last && (last + ' ' + w).length <= max) acc[acc.length - 1] = `${last} ${w}`
    else acc.push(w)
    return acc
  }, []).slice(0, n)
}

const GALLERY_CSS = `
@keyframes rtg-kb { from { transform: scale(1) } to { transform: scale(1.12) } }
@keyframes rtg-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }
@keyframes rtg-blink { 50% { opacity: 0 } }
.group:hover .rtg-kb { animation: rtg-kb 4s ease-out forwards }
.rtg-marquee { display: inline-block; animation: rtg-marquee 8s linear infinite }
.rtg-caret { animation: rtg-blink 1s step-end infinite }
@media (prefers-reduced-motion: reduce) { .rtg-kb, .rtg-marquee, .rtg-caret { animation: none !important } }
`
