'use client'

/**
 * ŞABLON AYARLARI (Aralık 2026) — Reels Stüdyosu sağ paneli:
 *  • «Bu kategori için tasarımlar»: haberin kategorisine ait hazır / kayıtlı tasarımlar (Turizm, Asayiş …)
 *  • «Şablon ayarı»: seçili şablonun ses, hız, müzik, giriş ve kapanışı; «Kaydet» ile şablona yazılır,
 *    şablon bir sonraki seçilişte aynı ayarlarla gelir. «Yeni tasarım olarak kaydet» kategoriye yeni tasarım ekler.
 * Onay penceresi (confirm) yok: silme / sıfırlama iki adımlı düğmeyle.
 */
import { useMemo, useState } from 'react'
import { Check, FolderLock, Loader2, Mail, Mountain, Route, RotateCcw, Save, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { PresetDesigns, PresetSave, type PresetCtl } from '@/components/media-studio/views/reels/PresetV2'
import { cn } from '@/lib/utils'
import { reelsCall, voiceLabel, GENDER_TEXT, type VoicesResponse } from './reelsApi'
import { LOOK_LABEL, lookIdFor, type CategoryLookId } from '@/lib/reels/categoryLook'
import { reelTemplate, templateHasVoice, type ReelTemplateId } from '@/lib/reels/reelTemplates'
import { isTemplateDefaultId, presetsForCategory, templateDefaultId, type TemplatePreset } from '@/lib/reels/templatePresets'

export type PresetValues = {
  voice: string
  rate: number
  music: string
  musicTrackId: string
  intro: string
  outro: string
}

type Props = {
  presets: TemplatePreset[]
  onPresets: (p: TemplatePreset[]) => void
  categoryId: string | null
  /** seçili şablon ('auto' / 'none' iken ayar kaydedilemez) */
  template: 'auto' | 'none' | ReelTemplateId
  activeId: string
  onApply: (p: TemplatePreset) => void
  values: PresetValues
  onChange: (patch: Partial<PresetValues>) => void
  voices: VoicesResponse | null
  tracks: Array<{ id: string; name: string; active: boolean }>
  introText: Record<string, [string, string]>
  outroText: Record<string, [string, string]>
  musicText: Record<string, [string, string]>
  /** V2: yalnız bir bölüm çizilir */
  part?: 'designs' | 'save'
}

const BASE_ICON: Partial<Record<ReelTemplateId, typeof Mountain>> = { kesif: Mountain, kartpostal: Mail, rota: Route, dosya: FolderLock }
const FIELD = 'h-8 w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-xs'

function summary(p: TemplatePreset, musicText: Props['musicText']): string {
  return [p.voice ? voiceLabel(p.voice) : 'kategori sesi', p.rate && p.rate !== 1 ? `${p.rate.toFixed(2)}×` : null, p.music ? musicText[p.music]?.[0] ?? p.music : null].filter(Boolean).join(' · ')
}

export function TemplatePresetPanel(props: Props) {
  const { presets, categoryId, template, activeId, values, onChange, musicText } = props
  const { active: shell } = useStudioShell()
  const [busy, setBusy] = useState<'save' | 'new' | 'del' | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [newName, setNewName] = useState<string | null>(null)
  const [armDelete, setArmDelete] = useState(false)
  const look: CategoryLookId = lookIdFor(categoryId)
  const forCat = useMemo(() => presetsForCategory(presets, categoryId), [presets, categoryId])
  // kategoriye ait tasarım yoksa (ya da haber seçilmediyse) bütün kategori tasarımları gruplu
  const others = useMemo(() => {
    const m = new Map<CategoryLookId, TemplatePreset[]>()
    for (const p of presets) {
      if (isTemplateDefaultId(p.id) || forCat.includes(p)) continue
      for (const l of p.looks.slice(0, 1)) m.set(l, [...(m.get(l) ?? []), p])
    }
    return [...m.entries()]
  }, [presets, forCat])
  const active = presets.find((p) => p.id === activeId) ?? null
  const tplId = template !== 'auto' && template !== 'none' ? template : null
  const voiced = tplId ? templateHasVoice(reelTemplate(tplId)) : true

  const save = async (asNew: boolean) => {
    if (!tplId) return
    setBusy(asNew ? 'new' : 'save')
    setMsg(null)
    const id = asNew ? undefined : active && active.base === tplId ? active.id : templateDefaultId(tplId)
    const body = {
      id,
      name: asNew ? (newName ?? '').trim() || `${reelTemplate(tplId).label} · ${LOOK_LABEL[look]}` : active && active.base === tplId ? active.name : `${reelTemplate(tplId).label} ayarı`,
      base: tplId,
      looks: asNew ? [look] : active && active.base === tplId ? active.looks : [],
      note: asNew ? `${LOOK_LABEL[look]} için kaydedilen tasarım` : active?.note,
      voice: values.voice || null,
      rate: values.rate,
      music: values.music || null,
      musicTrackId: values.musicTrackId || null,
      intro: values.intro || null,
      outro: values.outro || null,
    }
    const r = await reelsCall<{ preset: TemplatePreset; presets: TemplatePreset[] }>('POST', '/api/admin/social/reels/presets', body)
    setBusy(null)
    if (!r.ok) return setMsg(r.error)
    props.onPresets(r.data.presets)
    props.onApply(r.data.preset)
    setNewName(null)
    setMsg(asNew ? `«${r.data.preset.name}» ${LOOK_LABEL[look]} tasarımlarına eklendi.` : 'Kaydedildi — bu şablon bir dahaki seçilişte aynı ayarlarla gelir.')
  }

  const remove = async () => {
    if (!active) return
    if (!armDelete) return setArmDelete(true)
    setArmDelete(false)
    setBusy('del')
    const r = await reelsCall<{ presets: TemplatePreset[] }>('DELETE', `/api/admin/social/reels/presets?id=${encodeURIComponent(active.id)}`)
    setBusy(null)
    if (!r.ok) return setMsg(r.error)
    props.onPresets(r.data.presets)
    const back = r.data.presets.find((p) => p.id === active.id)
    if (back) props.onApply(back)
    setMsg(active.builtin ? 'Hazır tasarım varsayılan ayarlarına döndü.' : 'Silindi.')
  }

  if (shell && props.part) {
    const c: PresetCtl = {
      look, forCat, others, activeId, apply: props.onApply, summary: (p) => summary(p, musicText), tplName: tplId ? reelTemplate(tplId).label : null,
      active: active && active.base === tplId ? active : null, busy, msg, newName, setNewName, armDelete, setArmDelete, save: (n) => void save(n), remove: () => void remove(),
    }
    return props.part === 'designs' ? <PresetDesigns c={c} /> : <PresetSave c={c} />
  }

  const card = (p: TemplatePreset) => {
    const Icon = BASE_ICON[p.base] ?? Sparkles
    const on = p.id === activeId
    return (
      <button
        key={p.id}
        type="button"
        onClick={() => props.onApply(p)}
        title={`${reelTemplate(p.base).label} · ${p.note}`}
        className={cn('flex items-start gap-2 rounded-xl border p-2 text-left transition', on ? 'border-red-500/70 bg-red-500/[0.06]' : 'border-[rgb(var(--color-border))] hover:border-slate-400/60')}
      >
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', on ? 'bg-red-600 text-white' : 'bg-slate-500/10')}>
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-xs font-semibold">
            <span className="truncate">{p.name}</span>
            {p.edited || !p.builtin ? <span className="shrink-0 rounded bg-slate-500/10 px-1 text-[9px] font-medium text-[rgb(var(--color-muted))]">{p.builtin ? 'düzenlendi' : 'sizin'}</span> : null}
          </span>
          <span className="block truncate text-[10px] text-[rgb(var(--color-muted))]">{summary(p, musicText)}</span>
        </span>
        {on ? <Check className="h-3.5 w-3.5 shrink-0 text-red-500" /> : null}
      </button>
    )
  }

  return (
    <div className="space-y-3 border-b border-[rgb(var(--color-border))] px-4 py-3">
      {forCat.length ? (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))]">{LOOK_LABEL[look]} için tasarımlar</p>
          <div className="grid grid-cols-2 gap-1.5">{forCat.map(card)}</div>
        </div>
      ) : null}
      {others.length ? (
        <details className="group" open={!forCat.length && !categoryId}>
          <summary className="cursor-pointer list-none text-[10px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))] [&::-webkit-details-marker]:hidden">
            {forCat.length ? 'Diğer kategori tasarımları' : 'Kategori tasarımları'} <span className="font-medium normal-case tracking-normal">({others.reduce((n, [, l]) => n + l.length, 0)})</span>
          </summary>
          <div className="mt-1.5 space-y-2">
            {others.map(([l, list]) => (
              <div key={l} className="space-y-1">
                <p className="text-[10px] text-[rgb(var(--color-muted))]">{LOOK_LABEL[l]}</p>
                <div className="grid grid-cols-2 gap-1.5">{list.map(card)}</div>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      {/* Şablon ayarı */}
      <div className="space-y-2 rounded-xl border border-[rgb(var(--color-border))] p-2.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />
          <p className="min-w-0 flex-1 truncate text-xs font-semibold">
            Şablon ayarı{tplId ? ` · ${active && active.base === tplId ? active.name : reelTemplate(tplId).label}` : ''}
          </p>
          {active && active.base === tplId && (active.edited || !active.builtin) ? (
            <button type="button" onClick={() => void remove()} onBlur={() => setArmDelete(false)} disabled={!!busy} className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold', armDelete ? 'bg-red-600 text-white' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
              {busy === 'del' ? <Loader2 className="h-3 w-3 animate-spin" /> : active.builtin ? <RotateCcw className="h-3 w-3" /> : <Trash2 className="h-3 w-3" />}
              {armDelete ? 'Emin misiniz? Tekrar basın' : active.builtin ? 'Varsayılana dön' : 'Sil'}
            </button>
          ) : null}
        </div>
        {!tplId ? (
          <p className="text-[11px] text-[rgb(var(--color-muted))]">Ayarı kaydetmek için bir şablon ya da tasarım seçin («Otomatik»te ayarlar haberin türüne göre gelir).</p>
        ) : (
          <>
            <div className={cn('grid grid-cols-2 gap-1.5', !voiced && 'opacity-50')}>
              <label className="col-span-2 space-y-0.5">
                <span className="text-[10px] text-[rgb(var(--color-muted))]">Ses</span>
                <select value={values.voice} disabled={!voiced} onChange={(e) => onChange({ voice: e.target.value })} className={FIELD}>
                  <option value="">Kategori sesi (otomatik)</option>
                  {(props.voices?.voices ?? []).map((v) => (
                    <option key={v.name} value={v.name}>
                      {voiceLabel(v.name)} · {GENDER_TEXT[v.gender]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-span-2 space-y-0.5">
                <span className="flex justify-between text-[10px] text-[rgb(var(--color-muted))]">
                  <span>Konuşma hızı</span>
                  <span className="tabular-nums">{values.rate.toFixed(2)}×</span>
                </span>
                <input type="range" min={0.8} max={1.25} step={0.05} value={values.rate} disabled={!voiced} onChange={(e) => onChange({ rate: Number(e.target.value) })} className="w-full accent-red-600" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-0.5">
                <span className="text-[10px] text-[rgb(var(--color-muted))]">Müzik</span>
                <select value={values.music} onChange={(e) => onChange({ music: e.target.value, musicTrackId: '' })} className={FIELD}>
                  {Object.entries(musicText).map(([k, [l]]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[rgb(var(--color-muted))]">Depodan parça</span>
                <select value={values.musicTrackId} onChange={(e) => onChange({ musicTrackId: e.target.value })} className={FIELD}>
                  <option value="">Kategori müziği</option>
                  {props.tracks.filter((t) => t.active).map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[rgb(var(--color-muted))]">Giriş</span>
                <select value={values.intro} onChange={(e) => onChange({ intro: e.target.value })} className={FIELD}>
                  {Object.entries(props.introText).filter(([k]) => k !== 'list').map(([k, [l]]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[rgb(var(--color-muted))]">Kapanış</span>
                <select value={values.outro} onChange={(e) => onChange({ outro: e.target.value })} className={FIELD}>
                  {Object.entries(props.outroText).map(([k, [l]]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </label>
            </div>
            {newName !== null ? (
              <div className="flex gap-1.5">
                <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} placeholder={`Tasarım adı (${LOOK_LABEL[look]})`} className={FIELD} />
                <button type="button" disabled={!!busy} onClick={() => void save(true)} className="h-8 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white dark:bg-white/10">
                  {busy === 'new' ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Ekle'}
                </button>
                <button type="button" onClick={() => setNewName(null)} className="h-8 shrink-0 px-1 text-xs text-[rgb(var(--color-muted))]">Vazgeç</button>
              </div>
            ) : (
              <div className="flex gap-1.5">
                <button type="button" disabled={!!busy} onClick={() => void save(false)} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white/10 dark:hover:bg-white/15">
                  {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {active && active.base === tplId ? `«${active.name}» ayarını kaydet` : 'Bu şablona kaydet'}
                </button>
                <button type="button" disabled={!!busy} onClick={() => setNewName('')} className="h-8 shrink-0 rounded-lg border border-[rgb(var(--color-border))] px-2.5 text-xs font-medium" title={`${LOOK_LABEL[look]} kategorisine yeni tasarım olarak ekle`}>
                  Yeni tasarım
                </button>
              </div>
            )}
          </>
        )}
        {msg ? <p className="text-[11px] text-[rgb(var(--color-muted))]">{msg}</p> : null}
      </div>
    </div>
  )
}
