'use client'

/**
 * KATEGORİ ÖNERİLERİ (8 Ara 2026) — her haber kategorisi için «önerilen seçim»:
 *   video şablonu · video efekti · müzik  → Reels Stüdyosu «Otomatik» ve otomatik haber videoları
 *   paylaşım türü (gönderi / hikâye) ve otomatik paylaşıma katılım → sosyal medya kategori kuralları
 *
 * Boş bırakılan alan sistemin önerisiyle çalışır (gri yazıyla gösterilir); alt kategori, üst
 * kategorisinin önerisini devralır (Futbol → Spor). Hassas ve son dakika haberlerde güvenlik kuralı
 * (kategori kartı / son dakika şablonu, müziksiz) öneriden önce gelir.
 * Kaydet: öneriler Stüdyo ayarlarına, paylaşım türleri sosyal medya kurallarına yazılır.
 */
import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, RotateCcw, Save } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import { REEL_TEMPLATES, isReelTemplateId, reelTemplate, templateEffect } from '@/lib/reels/reelTemplates'
import { templatePreviewUrl } from '@/lib/reels/templateGallery'
import { categoryLook, LOOK_LABEL } from '@/lib/reels/categoryLook'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES, effectPreviewUrl, videoEffect } from '@/lib/edit/videoEffects'
import { STICKERS, STICKER_CATEGORIES, autoStickerFor, sticker as stickerOf } from '@/lib/edit/stickers'
import { parseCategoryRecipes, recipeEffectId, recipeGroups, resolveCategoryRecipe, systemRecipe, type CategoryRecipe, type CategoryRecipes } from '@/lib/reels/categoryRecipe'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { RecipesV2 } from '@/components/media-studio/views/ai/RecipesV2'
import { reelsCall, type VoiceSettings, type VoicesResponse } from './reelsApi'

type Mode = 'post' | 'story' | 'both' | 'none'
type ShareRule = { defaultMode: Mode; autoPost?: boolean; autoStory?: boolean; platforms?: Record<string, boolean | undefined> }
type ShareDoc = { categories: Record<string, ShareRule>; default: ShareRule }

const MODE_TEXT: Record<Mode, string> = { post: 'Gönderi', story: 'Hikâye', both: 'Gönderi + hikâye', none: 'Paylaşma' }
const MUSIC_TEXT = { auto: 'Otomatik', on: 'Müzikli', off: 'Müziksiz' } as const

const templateName = (id: string) => (id === 'auto' ? 'Otomatik (AI)' : id === 'kart' ? 'Kategori kartı' : isReelTemplateId(id) ? reelTemplate(id).label : id)
const effectName = (id: string | null) => (id ? videoEffect(id)?.label ?? id : 'Efektsiz')

async function shareCall(method: 'GET' | 'PUT', body?: unknown): Promise<{ ok: true; data: ShareDoc } | { ok: false; error: string }> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  try {
    const res = await fetch('/api/admin/social/category-rules', {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    const j = (await res.json().catch(() => null)) as (ShareDoc & { error?: string }) | null
    if (!res.ok || !j) return { ok: false, error: j?.error ?? `HTTP ${res.status}` }
    return { ok: true, data: { categories: j.categories ?? {}, default: j.default ?? { defaultMode: 'post', autoPost: true, autoStory: false } } }
  } catch {
    return { ok: false, error: 'Bağlantı hatası' }
  }
}

function Thumb({ src, alt, wide }: { src: string | null; alt: string; wide?: boolean }) {
  const [bad, setBad] = useState(false)
  return (
    <span className={cn('relative block shrink-0 overflow-hidden rounded-md bg-slate-800', wide ? 'h-12 w-16' : 'h-[4.5rem] w-10')}>
      {src && !bad ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center px-0.5 text-center text-[8px] font-bold leading-tight text-white/80">{alt}</span>
      )}
    </span>
  )
}

export function CategoryRecipesPanel({ data, onSaved }: { data: VoicesResponse; onSaved: (s: VoiceSettings) => void }) {
  const { active: shell } = useStudioShell()
  const initial = useMemo(() => parseCategoryRecipes(data.settings.categoryRecipes), [data.settings.categoryRecipes])
  const [saved, setSaved] = useState<CategoryRecipes>(initial)
  const [draft, setDraft] = useState<CategoryRecipes>(initial)
  const [share, setShare] = useState<ShareDoc | null>(null)
  const [shareSaved, setShareSaved] = useState<string>('')
  const [shareErr, setShareErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    void shareCall('GET').then((r) => {
      if (r.ok) {
        setShare(r.data)
        setShareSaved(JSON.stringify(r.data))
      } else setShareErr(r.error)
    })
  }, [])

  const groups = useMemo(() => recipeGroups(), [])
  const recipeChanged = JSON.stringify(saved) !== JSON.stringify(draft)
  const shareChanged = !!share && JSON.stringify(share) !== shareSaved
  const setCount = Object.keys(saved).length

  const patch = (id: string, p: Partial<CategoryRecipe>) => {
    const cur = { ...(draft[id] ?? {}), ...p }
    for (const k of Object.keys(cur) as Array<keyof CategoryRecipe>) if (cur[k] === undefined) delete cur[k]
    const next = { ...draft }
    if (Object.keys(cur).length) next[id] = cur
    else delete next[id]
    setDraft(next)
  }
  const shareRule = (id: string): ShareRule | null => (share ? share.categories[id] ?? null : null)
  const patchShare = (id: string, p: Partial<ShareRule> | null) => {
    if (!share) return
    const cats = { ...share.categories }
    if (p === null) delete cats[id]
    else cats[id] = { ...(cats[id] ?? share.default), ...p }
    setShare({ ...share, categories: cats })
  }

  const save = async () => {
    setSaving(true)
    setMsg(null)
    const parts: string[] = []
    if (recipeChanged) {
      const r = await reelsCall<{ settings: VoiceSettings }>('POST', '/api/admin/social/reels/voices', { categoryRecipes: draft })
      if (!r.ok) {
        setSaving(false)
        return setMsg({ ok: false, text: r.error })
      }
      const next = parseCategoryRecipes(r.data.settings.categoryRecipes)
      setSaved(next)
      setDraft(next)
      onSaved(r.data.settings)
      parts.push(`${Object.keys(next).length} kategoride video önerisi`)
    }
    if (shareChanged && share) {
      const r = await shareCall('PUT', share)
      if (!r.ok) {
        setSaving(false)
        return setMsg({ ok: false, text: `Paylaşım türleri kaydedilemedi: ${r.error}` })
      }
      const merged = { categories: { ...share.categories, ...r.data.categories }, default: r.data.default }
      setShare(merged)
      setShareSaved(JSON.stringify(merged))
      parts.push('paylaşım türleri')
    }
    setSaving(false)
    setMsg({ ok: true, text: `Kaydedildi · ${parts.join(' · ') || 'değişiklik yok'}` })
  }

  const needle = q.trim().toLocaleLowerCase('tr-TR')

  if (shell)
    return (
      <RecipesV2
        {...{ groups, saved, draft, share, shareErr, saving, msg, save, q, setQ, templateName, effectName }}
        patch={(id, p) => (patch(id, p), setMsg(null))}
        patchShare={(id, p) => (patchShare(id, p), setMsg(null))}
        dirty={recipeChanged || shareChanged}
        modeText={MODE_TEXT}
        musicText={MUSIC_TEXT}
        reset={() => {
          setDraft(saved)
          setMsg(null)
          if (shareSaved) setShare(JSON.parse(shareSaved) as ShareDoc)
        }}
      />
    )

  return (
    <section className="flex flex-col text-sm" data-category-recipes>
      <div className="space-y-2 border-b border-[rgb(var(--color-border))] p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold">Kategori önerileri</p>
          <span className="rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[11px] font-bold">{setCount} kategoride özel öneri</span>
        </div>
        <p className="text-[11px] leading-snug text-[rgb(var(--color-muted))]">
          Her kategori için «Otomatik» seçildiğinde kullanılacak video şablonunu, efekti ve müziği; sosyal medyada gönderi mi hikâye mi
          paylaşılacağını seçin. Boş alan <b>sistem önerisiyle</b> çalışır (gri yazı). Alt kategoriler üst kategorinin önerisini devralır
          (Futbol → Spor). Hassas haber (ölüm, ağır asayiş, afet) ve son dakika haberinde güvenlik kuralı önce gelir: kategori kartı ya da son dakika
          şablonu, müziksiz. Stüdyoda tek bir video için elle yapılan seçim her zaman geçerlidir. Hiçbir şey otomatik paylaşılmaz; paylaşım türü yalnız varsayılanı belirler.
        </p>
        {shareErr ? <p className="text-[11px] text-amber-600">Paylaşım türleri okunamadı ({shareErr}); yalnız video önerileri düzenlenebilir.</p> : null}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kategori ara…" className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 text-xs" />
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {groups.map((g) => {
          const cats = g.categories.filter((c) => !needle || c.name.toLocaleLowerCase('tr-TR').includes(needle))
          if (!cats.length) return null
          return (
            <div key={g.label} className="space-y-1.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[rgb(var(--color-muted))]">{g.label}</p>
              {cats.map((c) => {
                const own = draft[c.id] ?? {}
                const res = resolveCategoryRecipe(c.id, draft)
                const sys = systemRecipe(c.id)
                const tplId = res.template
                const look = categoryLook({ categoryId: c.id, breaking: false })
                const tplThumb = tplId === 'kart' ? `/reels/kartlar/${look.id}.jpg` : isReelTemplateId(tplId) ? templatePreviewUrl(tplId) : isReelTemplateId(sys.template) ? templatePreviewUrl(sys.template) : `/reels/kartlar/${look.id}.jpg`
                const fx = recipeEffectId(res.template === 'auto' ? { ...res, template: sys.template } : res)
                const inherited = (k: 'template' | 'effect' | 'music' | 'sticker') => own[k] === undefined && res.from[k] !== 'sistem' && res.from[k] !== c.id
                const sr = shareRule(c.id)
                const isOpen = open === c.id
                const dirty = JSON.stringify(saved[c.id] ?? {}) !== JSON.stringify(own)
                return (
                  <div key={c.id} className={cn('rounded-xl border p-2', dirty ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-500/10' : 'border-[rgb(var(--color-border))]')}>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setOpen(isOpen ? null : c.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={isOpen}>
                        <Thumb src={tplThumb} alt={templateName(tplId === 'auto' ? sys.template : tplId)} />
                        <Thumb src={fx ? effectPreviewUrl(fx, 'jpg') : null} alt={effectName(fx)} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-extrabold">{c.name}</span>
                          <span className="block truncate text-[11px] text-[rgb(var(--color-muted))]">
                            {templateName(tplId === 'auto' ? sys.template : tplId)} · {effectName(fx)} · {MUSIC_TEXT[res.music === 'auto' ? sys.music : res.music]}
                            {sr ? ` · ${MODE_TEXT[sr.defaultMode]}` : ''}
                          </span>
                          <span className="block text-[10px] text-[rgb(var(--color-muted))]">
                            {Object.keys(own).length ? 'Özel öneri' : res.from.template !== 'sistem' || res.from.effect !== 'sistem' || res.from.music !== 'sistem' ? 'Üst kategoriden devralıyor' : 'Sistem önerisi'}
                          </span>
                        </span>
                      </button>
                      {Object.keys(own).length ? (
                        <button type="button" onClick={() => patch(c.id, { template: undefined, effect: undefined, music: undefined, sticker: undefined })} title="Sistem önerisine döndür" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[rgb(var(--color-border))]">
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      ) : null}
                    </div>

                    {isOpen ? (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <label className="space-y-0.5 text-[11px] font-bold">
                          Video şablonu {inherited('template') ? <span className="font-normal text-[rgb(var(--color-muted))]">(üstten: {templateName(res.template)})</span> : null}
                          <select value={own.template ?? ''} onChange={(e) => patch(c.id, { template: (e.target.value || undefined) as CategoryRecipe['template'] })} className="w-full rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-xs font-normal">
                            <option value="">{`Sistem önerisi · ${templateName(sys.template)}`}</option>
                            <option value="auto">Otomatik (AI yönetmen seçsin)</option>
                            <option value="kart">{`Kategori kartı · ${LOOK_LABEL[look.id]}`}</option>
                            {REEL_TEMPLATES.map((t) => (
                              <option key={t.id} value={t.id}>{t.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-0.5 text-[11px] font-bold">
                          Efekt {inherited('effect') ? <span className="font-normal text-[rgb(var(--color-muted))]">(üstten)</span> : null}
                          <select value={own.effect ?? ''} onChange={(e) => patch(c.id, { effect: e.target.value || undefined })} className="w-full rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-xs font-normal">
                            <option value="">{`Şablonun efekti · ${effectName(isReelTemplateId(tplId === 'auto' ? sys.template : tplId) ? templateEffect((tplId === 'auto' ? sys.template : tplId) as never) : null)}`}</option>
                            <option value="none">Efektsiz</option>
                            {VIDEO_EFFECT_CATEGORIES.map((cat) => (
                              <optgroup key={cat.id} label={cat.label}>
                                {VIDEO_EFFECTS.filter((x) => x.category === cat.id).map((x) => (
                                  <option key={x.id} value={x.id}>{x.label}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-0.5 text-[11px] font-bold">
                          Müzik {inherited('music') ? <span className="font-normal text-[rgb(var(--color-muted))]">(üstten)</span> : null}
                          <select value={own.music ?? ''} onChange={(e) => patch(c.id, { music: (e.target.value || undefined) as CategoryRecipe['music'] })} className="w-full rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-xs font-normal">
                            <option value="">{`Sistem önerisi · ${MUSIC_TEXT[sys.music]}`}</option>
                            <option value="on">Müzikli</option>
                            <option value="off">Müziksiz</option>
                          </select>
                        </label>
                        <label className="space-y-0.5 text-[11px] font-bold">
                          Çıkartma {own.sticker === undefined && res.from.sticker !== 'sistem' ? <span className="font-normal text-[rgb(var(--color-muted))]">(üstten)</span> : null}
                          <select value={own.sticker ?? ''} onChange={(e) => patch(c.id, { sticker: e.target.value || undefined })} className="w-full rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-xs font-normal">
                            <option value="">{`Konuya göre otomatik · ${stickerOf(autoStickerFor({ categoryId: c.id }))?.label ?? 'yok'}`}</option>
                            <option value="none">Çıkartmasız</option>
                            {STICKER_CATEGORIES.map((sc) => (
                              <optgroup key={sc.id} label={sc.label}>
                                {STICKERS.filter((x) => x.category === sc.id).map((x) => (
                                  <option key={x.id} value={x.id}>{x.label}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </label>
                        <div className="space-y-0.5 text-[11px] font-bold">
                          Sosyal medya paylaşımı
                          {share ? (
                            <div className="space-y-1 font-normal">
                              <select
                                value={sr?.defaultMode ?? ''}
                                onChange={(e) => patchShare(c.id, e.target.value ? { defaultMode: e.target.value as Mode } : null)}
                                className="w-full rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-xs"
                              >
                                <option value="">{`Genel kural · ${MODE_TEXT[share.default.defaultMode]}`}</option>
                                {(Object.keys(MODE_TEXT) as Mode[]).map((m) => (
                                  <option key={m} value={m}>{MODE_TEXT[m]}</option>
                                ))}
                              </select>
                              <div className="flex flex-wrap gap-3 text-[11px]">
                                <label className="flex items-center gap-1">
                                  <input type="checkbox" checked={(sr ?? share.default).autoPost !== false} onChange={(e) => patchShare(c.id, { autoPost: e.target.checked })} />
                                  Otomatik gönderiye dahil
                                </label>
                                <label className="flex items-center gap-1">
                                  <input type="checkbox" checked={(sr ?? share.default).autoStory === true} onChange={(e) => patchShare(c.id, { autoStory: e.target.checked })} />
                                  Otomatik hikâyeye dahil
                                </label>
                              </div>
                            </div>
                          ) : (
                            <p className="font-normal text-[rgb(var(--color-muted))]">{shareErr ? 'Okunamadı' : 'Yükleniyor…'}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 sm:col-span-2">
                          {isReelTemplateId(tplId === 'auto' ? sys.template : tplId) || tplId === 'kart' ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={tplThumb} alt="" className="h-40 w-[5.6rem] rounded-lg object-cover" />
                          ) : null}
                          {fx ? <video src={effectPreviewUrl(fx)} poster={effectPreviewUrl(fx, 'jpg')} muted loop autoPlay playsInline className="h-40 w-[5.6rem] rounded-lg object-cover" /> : null}
                          <p className="min-w-0 flex-1 text-[10px] leading-snug text-[rgb(var(--color-muted))]">
                            Solda şablonun gerçek render karesi, yanında efektin örnek videosu. Kategori kartı görünümü: {LOOK_LABEL[look.id]}.
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      <div className="space-y-1 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
        {msg ? <p className={cn('text-xs', msg.ok ? 'text-emerald-600' : 'text-red-500')}>{msg.ok ? <Check className="mr-1 inline h-3 w-3" /> : null}{msg.text}</p> : null}
        <div className="flex gap-2">
          <button type="button" disabled={(!recipeChanged && !shareChanged) || saving} onClick={() => void save()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-2 text-sm font-extrabold text-white disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {recipeChanged || shareChanged ? 'Kaydet' : 'Kaydedildi'}
          </button>
          {recipeChanged || shareChanged ? (
            <button
              type="button"
              onClick={() => {
                setDraft(saved)
                if (shareSaved) setShare(JSON.parse(shareSaved) as ShareDoc)
              }}
              className="rounded-xl border border-[rgb(var(--color-border))] px-3 text-xs font-bold"
            >
              Vazgeç
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
