'use client'

/**
 * AI STÜDYO — «Spikerli haber» ve «Çizgi skeç» formları.
 * Önce AI planı çıkarılır (cümle/replik listesi), editör düzeltir, sonra GPU'ya gönderilir.
 */
import type { EngineStatus } from '@/lib/apiCenter/media'
import { usePaidChoice } from './paidChoice'

import { freeEstimate, type FreeCapacity } from '@/lib/aiStudio/freeCapacity'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2, Plus, Search, Trash2, Wand2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { SkecFormV2, SunumFormV2 } from '@/components/media-studio/views/ai/PresentationV2'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { estimateSeconds, formatDuration } from '@/lib/aiStudio/model'
import {
  PRESENTATION_LIMITS,
  SKEC_EXPRESSIONS,
  SKEC_EXPRESSION_LABEL,
  SKEC_TONES,
  SKEC_TONE_LABEL,
  SUNUM_LAYOUTS,
  SUNUM_LAYOUT_LABEL,
  type SkecCast,
  type SkecPlan,
  type SunumPlan,
} from '@/lib/aiStudio/presentation'

const field = 'w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-3 py-2 text-sm text-[rgb(var(--color-text))]'
const btn = 'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-50'
const muted = 'text-[rgb(var(--color-muted))]'

type Post = (body: Record<string, unknown>, label: string) => Promise<Record<string, unknown> | null>
type Voice = { id: string; name: string; gender: 'kadin' | 'erkek' }
export type NewsHit = { newsId: string; title: string; category: string; city: string | null; imageUrl: string | null; hasVideo: boolean }

function jobToast(d: Record<string, unknown>) {
  if (d.gpuError) toast.error(`İş sıraya alındı ama GPU açılamadı: ${String(d.gpuError)}`)
  else toast.success(`Sıraya alındı · tahmini ${formatDuration(Number(d.estimateSec) || 60)} (GPU kapalıysa +açılış) · Görev Merkezi’nden izleyebilirsiniz`)
}

// ═════════ SPİKERLİ HABER ═════════

export function SunumForm(props: {
  busy: string | null
  /** Yeni ekran: seçilen üretim yeri üretemiyorsa nedeni */
  block?: string | null
  configured: boolean
  engine?: EngineStatus | null
  /** Ücretsiz motorun bu araçtaki durumu; motor kapalıysa null */
  free: FreeCapacity | null
  post: Post
  voices: Voice[]
  avatars: Array<{ id: string; name: string; look: string; url: string }>
  characters: Array<{ id: string; name: string; role: string; path: string; url: string }>
}) {
  const { active: shell } = useStudioShell()
  const { busy, configured, free, post, voices, avatars, characters } = props
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<NewsHit[] | null>(null)
  const [news, setNews] = useState<NewsHit | null>(null)
  const [text, setText] = useState('')
  const [presetId, setPresetId] = useState(avatars[0]?.id ?? 'selin')
  const [charId, setCharId] = useState<string | null>(null)
  const [voiceId, setVoiceId] = useState('')
  const [plan, setPlan] = useState<SunumPlan | null>(null)
  const [photoCount, setPhotoCount] = useState(0)

  const ch = charId ? characters.find((c) => c.id === charId) ?? null : null
  const presenter = ch ? { imagePath: ch.path, presetId: null, presenterName: ch.name } : { presetId, imagePath: null }
  const base = { type: 'sunum', text: news ? news.title : text, ...(news ? { newsId: news.newsId } : {}), ...presenter, voiceId: voiceId || undefined }

  const search = async () => {
    const r = await reelsCall<{ items: NewsHit[] }>('GET', `/api/admin/social/reels/news?q=${encodeURIComponent(q)}`)
    if (!r.ok) return toast.error(r.error)
    setHits(r.data.items.slice(0, 12))
  }
  const makePlan = async () => {
    const d = await post({ action: 'sunum-plan', ...base }, 'plan')
    if (!d?.plan) return
    setPlan(d.plan as SunumPlan)
    setPhotoCount(Number(d.photoCount) || 0)
    if (news && !Number(d.photoCount)) toast('Haberde kullanılabilir fotoğraf yok: görseller AI ile (temsili) üretilecek')
  }
  const choice = usePaidChoice(props.engine, { ...base, type: 'sunum', sunumPlan: plan ?? undefined, photoCount })
  const submit = async () => {
    if (choice.on && !choice.paid) return
    const d = await post({ action: 'job', ...base, sunumPlan: plan ?? undefined, photoCount, ...(choice.paid ? { paid: choice.paid } : {}) }, 'job')
    if (!d) return
    jobToast(d)
    setPlan(null)
  }
  const patch = (i: number, p: Partial<SunumPlan['beats'][number]>) => setPlan((pl) => (pl ? { ...pl, beats: pl.beats.map((b, k) => (k === i ? { ...b, ...p } : b)) } : pl))
  const remove = (i: number) => setPlan((pl) => (pl && pl.beats.length > 3 ? { ...pl, beats: pl.beats.filter((_, k) => k !== i) } : pl))
  const ready = news ? true : text.trim().length >= 10
  const est = (free ? freeEstimate : estimateSeconds)('sunum', { text: base.text, sunumPlan: plan ?? undefined })
  const chars = plan ? plan.beats.reduce((n, b) => n + b.text.length, 0) : 0

  if (shell) return <SunumFormV2 {...{ block: props.block, choice, busy, configured, free, voices, avatars, characters, q, setQ, hits, setHits, news, setNews, text, setText, presetId, setPresetId, charId, setCharId, voiceId, setVoiceId, plan, setPlan, photoCount, search, makePlan, submit, patch, remove, ready, est, chars }} />

  return (
    <div className="space-y-4">
      <p className={cn('text-xs', muted)}>
        AI spiker haberi anlatır: spiker tam ekran (isim bandıyla), üstte spiker altta görsel (ortada manşet bandı), tam ekran görsel ve iki satır altyazı;
        logo, kategori etiketi, «yapay zekâ ile üretilmiştir» notu ve sonda «takip edin» kartı. Haberin kendi fotoğrafları kullanılır (medya hakkı uygunsa); yoksa temsili AI görsel.
      </p>

      {/* Haber */}
      <div className="space-y-2">
        <div className="text-sm font-medium">Haber</div>
        {news ? (
          <div className="flex items-center gap-3 rounded-lg border border-[rgb(var(--color-border))] p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {news.imageUrl ? <img src={news.imageUrl} alt="" className="h-12 w-12 rounded object-cover" /> : null}
            <div className="min-w-0 flex-1 text-sm">
              <div className="truncate font-medium">{news.title}</div>
              <div className={cn('text-xs', muted)}>{news.category}{news.city ? ` · ${news.city}` : ''}</div>
            </div>
            <button type="button" aria-label="Haberi kaldır" className={cn(btn, 'border border-[rgb(var(--color-border))] px-2')} onClick={() => { setNews(null); setPlan(null) }}>
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <input className={field} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void search()} placeholder="Haber ara (başlık)…" aria-label="Haber ara" />
              <button type="button" className={cn(btn, 'border border-[rgb(var(--color-border))]')} onClick={() => void search()}>
                <Search className="h-4 w-4" /> Ara
              </button>
            </div>
            {hits ? (
              <ul className="max-h-56 space-y-1 overflow-auto">
                {hits.length === 0 ? <li className={cn('text-xs', muted)}>Sonuç yok</li> : null}
                {hits.map((h) => (
                  <li key={h.newsId}>
                    <button type="button" className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[rgb(var(--color-bg))]" onClick={() => { setNews(h); setHits(null); setPlan(null) }}>
                      {h.title} <span className={cn('text-xs', muted)}>· {h.category}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <textarea className={field} rows={4} maxLength={PRESENTATION_LIMITS.sunumTopic} value={text} onChange={(e) => setText(e.target.value)} placeholder="…ya da sunulacak haberi buraya yazın / yapıştırın" aria-label="Haber metni" />
          </>
        )}
      </div>

      {/* Spiker + ses */}
      <div className="space-y-2">
        <div className="text-sm font-medium">Spiker</div>
        <div className="flex flex-wrap gap-2">
          {avatars.map((a) => (
            <button key={a.id} type="button" onClick={() => { setPresetId(a.id); setCharId(null) }} className={cn('w-16 overflow-hidden rounded-lg border-2 text-[11px]', !charId && presetId === a.id ? 'border-red-600' : 'border-transparent')} title={`${a.name} · ${a.look}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt={a.name} className="aspect-[9/16] w-full object-cover" />
              <div className="truncate px-1">{a.name}</div>
            </button>
          ))}
          {characters.map((c) => (
            <button key={c.id} type="button" onClick={() => setCharId(c.id)} className={cn('w-16 overflow-hidden rounded-lg border-2 text-[11px]', charId === c.id ? 'border-red-600' : 'border-transparent')} title={`${c.name} · ${c.role}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.url} alt={c.name} className="aspect-[9/16] w-full object-cover" />
              <div className="truncate px-1">{c.name}</div>
            </button>
          ))}
        </div>
        <select className={field} value={voiceId} onChange={(e) => setVoiceId(e.target.value)} aria-label="Ses">
          <option value="">Hazır Türkçe ses (Trendyol-TTS)</option>
          {voices.map((v) => <option key={v.id} value={v.id}>{v.name} (klon)</option>)}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!!busy || !ready} onClick={() => void makePlan()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
          {busy === 'plan' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} {plan ? 'Planı yeniden yaz' : 'Sunum planını çıkar'}
        </button>
      </div>

      {plan ? (
        <div className="space-y-2">
          <label className="block text-sm font-medium">
            Manşet bandı
            <input className={cn(field, 'mt-1')} maxLength={90} value={plan.headline} onChange={(e) => setPlan({ ...plan, headline: e.target.value })} />
          </label>
          <ol className="space-y-2">
            {plan.beats.map((b, i) => (
              <li key={i} className="rounded-lg border border-[rgb(var(--color-border))] p-2">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold">{i + 1}.</span>
                  <select className="rounded border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-1 py-0.5" value={b.layout} disabled={i === 0 || i === plan.beats.length - 1}
                    onChange={(e) => patch(i, { layout: e.target.value as SunumPlan['beats'][number]['layout'] })} aria-label={`${i + 1}. cümlenin düzeni`}>
                    {SUNUM_LAYOUTS.map((l) => <option key={l} value={l}>{SUNUM_LAYOUT_LABEL[l]}</option>)}
                  </select>
                  {b.layout !== 'spiker' ? (
                    <select className="rounded border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-1 py-0.5" value={b.image == null ? '' : String(b.image)}
                      onChange={(e) => patch(i, { image: e.target.value === '' ? null : Number(e.target.value) })} aria-label={`${i + 1}. cümlenin görseli`}>
                      <option value="">AI görsel (temsili)</option>
                      {Array.from({ length: photoCount }, (_, k) => <option key={k} value={k}>Haber fotoğrafı {k + 1}</option>)}
                    </select>
                  ) : null}
                  {i === 0 || i === plan.beats.length - 1 ? <span className={muted}>ilk ve son cümle spiker</span> : null}
                  {plan.beats.length > 3 ? (
                    <button type="button" className="ml-auto" aria-label={`${i + 1}. cümleyi sil`} onClick={() => remove(i)}><Trash2 className="h-4 w-4" /></button>
                  ) : null}
                </div>
                <textarea className={field} rows={2} maxLength={PRESENTATION_LIMITS.sunumBeatChars} value={b.text} onChange={(e) => patch(i, { text: e.target.value })} aria-label={`${i + 1}. cümle`} />
                {b.layout !== 'spiker' && b.image == null ? (
                  <input className={cn(field, 'mt-1 text-xs')} value={b.prompt} onChange={(e) => patch(i, { prompt: e.target.value })} placeholder="AI görsel tarifi (İngilizce)" aria-label={`${i + 1}. görsel tarifi`} />
                ) : null}
              </li>
            ))}
          </ol>
          <p className={cn('text-xs', chars > PRESENTATION_LIMITS.sunumChars ? 'text-red-600' : muted)}>
            {chars}/{PRESENTATION_LIMITS.sunumChars} karakter (~{Math.round(chars / 14)} sn konuşma). Spikerin göründüğü cümleler avatarla üretilir (en pahalı kısım: 1 sn konuşma ≈ 70 sn GPU).
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!!busy || !configured || !ready} onClick={() => void submit()} className={cn(btn, 'bg-red-600 text-white')}>
          {busy === 'job' ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Spikerli haber videosunu üret{plan ? ` (${plan.beats.length} cümle)` : ''}
        </button>
        {ready ? <span className={cn('text-xs', muted)}>Tahmini {free ? '' : 'GPU '}süresi ~{formatDuration(est)}{plan ? '' : ' (plan yoksa AI yazar)'}</span> : null}
      </div>
    </div>
  )
}

// ═════════ ÇİZGİ SKEÇ ═════════

export type CastRow = SkecCast & { preset: boolean }

export function SkecForm(props: { block?: string | null; engine?: EngineStatus | null; busy: string | null; configured: boolean; free: FreeCapacity | null; post: Post; voices: Voice[]; cast: CastRow[]; reload: () => void }) {
  const { active: shell } = useStudioShell()
  const { busy, configured, free, post, voices, cast, reload } = props
  const [idea, setIdea] = useState('')
  const [picked, setPicked] = useState<SkecCast[]>([])
  const [showTitle, setShowTitle] = useState(true)
  const [plan, setPlan] = useState<SkecPlan | null>(null)
  const [draft, setDraft] = useState<{ name: string; look: string; tone: SkecCast['tone'] } | null>(null)

  const toggle = (c: CastRow) => {
    setPlan(null)
    setPicked((p) => (p.some((x) => x.id === c.id) ? p.filter((x) => x.id !== c.id) : p.length >= PRESENTATION_LIMITS.skecCast ? p : [...p, { id: c.id, name: c.name, look: c.look, seed: c.seed, voiceId: c.voiceId, tone: c.tone }]))
  }
  const patchCast = (id: string, p: Partial<SkecCast>) => setPicked((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const makePlan = async () => {
    const d = await post({ action: 'skec-plan', text: idea, cast: picked }, 'plan')
    if (d?.plan) setPlan(d.plan as SkecPlan)
  }
  const choice = usePaidChoice(props.engine, { type: 'skec', text: idea, cast: picked, skecPlan: plan ?? undefined, showTitle })
  const submit = async () => {
    if (choice.on && !choice.paid) return
    const d = await post({ action: 'job', type: 'skec', text: idea, cast: picked, skecPlan: plan ?? undefined, showTitle, ...(choice.paid ? { paid: choice.paid } : {}) }, 'job')
    if (!d) return
    jobToast(d)
    setPlan(null)
  }
  const saveDraft = async () => {
    if (!draft) return
    const d = await post({ action: 'cast-save', cast: { ...draft, voiceId: null } }, 'cast')
    if (d?.cast) {
      toast.success('Karakter kütüphaneye eklendi')
      setDraft(null)
      reload()
    }
  }
  const del = async (c: CastRow) => {
    const d = await post({ action: 'cast-delete', id: c.id }, 'cast')
    if (d) {
      setPicked((p) => p.filter((x) => x.id !== c.id))
      reload()
    }
  }
  const patchLine = (i: number, p: Partial<SkecPlan['lines'][number]>) => setPlan((pl) => (pl ? { ...pl, lines: pl.lines.map((l, k) => (k === i ? { ...l, ...p } : l)) } : pl))
  const ready = idea.trim().length >= 10 && picked.length >= 2
  const est = (free ? freeEstimate : estimateSeconds)('skec', { text: idea, cast: picked, skecPlan: plan ?? undefined })

  if (shell) return <SkecFormV2 {...{ block: props.block, choice, busy, configured, free, voices, cast, idea, setIdea, picked, showTitle, setShowTitle, plan, setPlan, draft, setDraft, toggle, patchCast, makePlan, submit, saveDraft, del, patchLine, ready, est }} />

  return (
    <div className="space-y-4">
      <p className={cn('text-xs', muted)}>
        Özgün çizgi karakterlerle kısa skeç: her karakterin kendi sesi (klon ses ya da ses tonu), repliğe göre yüz ifadesi, konuşurken ağız ve hafif hareket,
        ortada tek satır altyazı, isteğe bağlı başlık kutusu. Karakterler sabit tohumla çizilir: her skeçte aynı görünürler.
      </p>
      <label className="block text-sm font-medium">
        Skeç fikri
        <textarea className={cn(field, 'mt-1')} rows={3} maxLength={PRESENTATION_LIMITS.skecIdea} value={idea} onChange={(e) => { setIdea(e.target.value); setPlan(null) }}
          placeholder="Ör: Otobüs durağında beklerken biri her gün geç kalan otobüse sinirlenir, diğeri her şeyde bir iyi yan bulur." />
      </label>

      <div className="space-y-2">
        <div className="text-sm font-medium">Karakterler (2–3 seçin) · {picked.length}/{PRESENTATION_LIMITS.skecCast}</div>
        <div className="flex flex-wrap gap-2">
          {cast.map((c) => {
            const on = picked.some((x) => x.id === c.id)
            return (
              <span key={c.id} className={cn('inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm', on ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))]')}>
                <button type="button" onClick={() => toggle(c)} title={c.look} aria-pressed={on}>{c.name}</button>
                {!c.preset ? (
                  <button type="button" aria-label={`${c.name} karakterini sil`} onClick={() => void del(c)} className="opacity-70 hover:opacity-100"><X className="h-3 w-3" /></button>
                ) : null}
              </span>
            )
          })}
          <button type="button" onClick={() => setDraft({ name: '', look: '', tone: 'normal' })} className="inline-flex items-center gap-1 rounded-full border border-dashed border-[rgb(var(--color-border))] px-3 py-1 text-sm">
            <Plus className="h-3 w-3" /> Yeni karakter
          </button>
        </div>
        {draft ? (
          <div className="space-y-2 rounded-lg border border-[rgb(var(--color-border))] p-2">
            <input className={field} maxLength={30} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Adı (ör: Kemal Usta)" aria-label="Karakter adı" />
            <input className={field} maxLength={300} value={draft.look} onChange={(e) => setDraft({ ...draft, look: e.target.value })} placeholder="Görünüşü (İngilizce): a short grumpy mechanic with a thick mustache and blue overalls" aria-label="Karakter görünüşü" />
            <div className="flex flex-wrap gap-2">
              <select className={cn(field, 'w-auto')} value={draft.tone} onChange={(e) => setDraft({ ...draft, tone: e.target.value as SkecCast['tone'] })} aria-label="Ses tonu">
                {SKEC_TONES.map((t) => <option key={t} value={t}>{SKEC_TONE_LABEL[t]}</option>)}
              </select>
              <button type="button" disabled={!!busy} onClick={() => void saveDraft()} className={cn(btn, 'bg-red-600 text-white')}>Kütüphaneye ekle</button>
              <button type="button" onClick={() => setDraft(null)} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>Vazgeç</button>
            </div>
            <p className={cn('text-xs', muted)}>Özgün karakter olmalı: gerçek kişi, bilinen çizgi film / çizgi roman karakteri olmaz.</p>
          </div>
        ) : null}
        {picked.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-28 truncate font-medium">{c.name}</span>
            <select className={cn(field, 'w-auto')} value={c.voiceId ?? ''} onChange={(e) => patchCast(c.id, { voiceId: e.target.value || null })} aria-label={`${c.name} sesi`}>
              <option value="">Hazır ses</option>
              {voices.map((v) => <option key={v.id} value={v.id}>{v.name} (klon)</option>)}
            </select>
            {!c.voiceId ? (
              <select className={cn(field, 'w-auto')} value={c.tone} onChange={(e) => patchCast(c.id, { tone: e.target.value as SkecCast['tone'] })} aria-label={`${c.name} ses tonu`}>
                {SKEC_TONES.map((t) => <option key={t} value={t}>{SKEC_TONE_LABEL[t]}</option>)}
              </select>
            ) : null}
          </div>
        ))}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showTitle} onChange={(e) => setShowTitle(e.target.checked)} /> Üstte başlık kutusu
      </label>

      <button type="button" disabled={!!busy || !ready} onClick={() => void makePlan()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
        {busy === 'plan' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} {plan ? 'Replikleri yeniden yaz' : 'Replikleri yaz'}
      </button>

      {plan ? (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm font-medium">Başlık<input className={cn(field, 'mt-1')} maxLength={60} value={plan.title} onChange={(e) => setPlan({ ...plan, title: e.target.value })} /></label>
            <label className="text-sm font-medium">Zemin (İngilizce)<input className={cn(field, 'mt-1')} maxLength={300} value={plan.scene} onChange={(e) => setPlan({ ...plan, scene: e.target.value })} /></label>
          </div>
          <ol className="space-y-2">
            {plan.lines.map((l, i) => (
              <li key={i} className="flex flex-wrap items-start gap-2">
                <select className="rounded border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-1 py-1 text-xs" value={l.speaker} onChange={(e) => patchLine(i, { speaker: Number(e.target.value) })} aria-label={`${i + 1}. replik kimin`}>
                  {picked.map((c, k) => <option key={c.id} value={k}>{c.name}</option>)}
                </select>
                <select className="rounded border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-1 py-1 text-xs" value={l.expression} onChange={(e) => patchLine(i, { expression: e.target.value as SkecPlan['lines'][number]['expression'] })} aria-label={`${i + 1}. replik ifadesi`}>
                  {SKEC_EXPRESSIONS.map((x) => <option key={x} value={x}>{SKEC_EXPRESSION_LABEL[x]}</option>)}
                </select>
                <input className={cn(field, 'min-w-[200px] flex-1')} maxLength={PRESENTATION_LIMITS.skecLineChars} value={l.text} onChange={(e) => patchLine(i, { text: e.target.value })} aria-label={`${i + 1}. replik`} />
                {plan.lines.length > 2 ? (
                  <button type="button" aria-label={`${i + 1}. repliği sil`} onClick={() => setPlan({ ...plan, lines: plan.lines.filter((_, k) => k !== i) })}><Trash2 className="h-4 w-4" /></button>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!!busy || !configured || !ready} onClick={() => void submit()} className={cn(btn, 'bg-red-600 text-white')}>
          {busy === 'job' ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Skeçi üret{plan ? ` (${plan.lines.length} replik)` : ''}
        </button>
        {ready ? <span className={cn('text-xs', muted)}>Tahmini {free ? '' : 'GPU '}süresi ~{formatDuration(est)}</span> : null}
      </div>
    </div>
  )
}
