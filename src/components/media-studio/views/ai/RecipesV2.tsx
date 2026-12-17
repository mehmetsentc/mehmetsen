'use client'

/** Kategori önerileri: şablon, efekt, müzik, çıkartma ve paylaşım türü. Satıra basınca çekmecede düzenlenir. */
import { useState } from 'react'
import { ChevronRight, LayoutTemplate, RotateCcw, Sparkles } from 'lucide-react'
import { REEL_TEMPLATES, isReelTemplateId, templateEffect } from '@/lib/reels/reelTemplates'
import { templatePreviewUrl } from '@/lib/reels/templateGallery'
import { categoryLook, LOOK_LABEL } from '@/lib/reels/categoryLook'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES, effectPreviewUrl } from '@/lib/edit/videoEffects'
import { STICKERS, STICKER_CATEGORIES, autoStickerFor, sticker as stickerOf } from '@/lib/edit/stickers'
import { recipeEffectId, resolveCategoryRecipe, systemRecipe, type CategoryRecipe, type CategoryRecipes } from '@/lib/reels/categoryRecipe'
import { Button, Drawer, EmptyState, Field, Note, Panel, Pill, SearchInput, Thumb, Toggle } from '../../ui'
import { Group, SaveBar, SectionHead, type Msg } from './voiceBits'

type Mode = 'post' | 'story' | 'both' | 'none'
type ShareRule = { defaultMode: Mode; autoPost?: boolean; autoStory?: boolean }
export interface RecipesCtl {
  groups: ReadonlyArray<{ label: string; categories: ReadonlyArray<{ id: string; name: string }> }>
  saved: CategoryRecipes
  draft: CategoryRecipes
  patch: (id: string, p: Partial<CategoryRecipe>) => void
  share: { categories: Record<string, ShareRule>; default: ShareRule } | null
  shareErr: string | null
  patchShare: (id: string, p: Partial<ShareRule> | null) => void
  dirty: boolean
  saving: boolean
  msg: Msg
  save: () => Promise<void>
  reset: () => void
  q: string
  setQ: (s: string) => void
  modeText: Record<Mode, string>
  musicText: Record<'auto' | 'on' | 'off', string>
  templateName: (id: string) => string
  effectName: (id: string | null) => string
}

function view(c: RecipesCtl, id: string) {
  const own = c.draft[id] ?? {}
  const res = resolveCategoryRecipe(id, c.draft)
  const sys = systemRecipe(id)
  const look = categoryLook({ categoryId: id, breaking: false })
  const card = `/reels/kartlar/${look.id}.jpg`
  const tpl = res.template === 'auto' ? sys.template : res.template
  const fx = recipeEffectId(res.template === 'auto' ? { ...res, template: sys.template } : res)
  const from = (k: 'template' | 'effect' | 'music' | 'sticker') => own[k] === undefined && res.from[k] !== 'sistem' && res.from[k] !== id
  return { own, res, sys, look, tpl, fx, from, special: Object.keys(own).length > 0, inherits: res.from.template !== 'sistem' || res.from.effect !== 'sistem' || res.from.music !== 'sistem', img: isReelTemplateId(tpl) && res.template !== 'kart' ? templatePreviewUrl(tpl) : card, music: c.musicText[res.music === 'auto' ? sys.music : res.music] }
}

export function RecipesV2(c: RecipesCtl) {
  const [openId, setOpenId] = useState<string | null>(null)
  const needle = c.q.trim().toLocaleLowerCase('tr-TR')
  const groups = c.groups.map((g) => ({ ...g, total: g.categories.length, categories: g.categories.filter((x) => !needle || x.name.toLocaleLowerCase('tr-TR').includes(needle)) })).filter((g) => g.categories.length)
  const cat = c.groups.flatMap((g) => g.categories).find((x) => x.id === openId)
  return (
    <div className="space-y-4" data-category-recipes>
      <SectionHead title="Kategori önerileri" text="Videoda «Otomatik» seçildiğinde kullanılacak görünüm ve müzik. Boş bıraktığınız alan sistem önerisiyle çalışır; buradan hiçbir şey paylaşılmaz.">
        <Pill>{Object.keys(c.saved).length} özel öneri</Pill>
      </SectionHead>
      {c.shareErr ? <Note tone="warn">Paylaşım türleri okunamadı: {c.shareErr}. Video önerileri düzenlenebilir.</Note> : null}
      <Panel bodyClassName="p-0">
        <div className="border-b border-[rgb(var(--color-border))] p-4"><SearchInput value={c.q} onChange={c.setQ} placeholder="Kategori ara" /></div>
        {groups.length ? groups.map((g, i) => (
          <Group key={g.label} title={g.label} note={`${g.total} kategori`} first={i === 0} force={!!needle}>
            {g.categories.map((x) => {
              const v = view(c, x.id)
              const dirty = JSON.stringify(c.saved[x.id] ?? {}) !== JSON.stringify(v.own)
              const mode = c.share?.categories[x.id]?.defaultMode
              return (
                <button key={x.id} type="button" onClick={() => setOpenId(x.id)} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-[rgb(var(--color-surface))]">
                  <Thumb src={v.img} icon={LayoutTemplate} className="h-16 w-9 shrink-0 rounded-md" />
                  <span className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,0.8fr)_76px_110px] lg:items-center">
                    <span className="truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{x.name}</span>
                    <span className="truncate text-[13px] text-[rgb(var(--color-body))]">{c.templateName(v.tpl)}</span>
                    <span className="st-meta truncate">{c.effectName(v.fx)}</span>
                    <span className="st-meta max-lg:hidden">{v.music}</span>
                    <span className="st-meta truncate max-lg:hidden">{mode ? c.modeText[mode] : c.share ? 'Genel kural' : ''}</span>
                  </span>
                  {dirty ? <Pill tone="warn">Değişti</Pill> : v.special ? <Pill tone="ok">Özel</Pill> : v.inherits ? <Pill className="max-sm:hidden">Üstten</Pill> : null}
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
                </button>
              )
            })}
          </Group>
        )) : <EmptyState compact icon={LayoutTemplate} title="Eşleşen kategori yok" />}
      </Panel>
      <SaveBar dirty={c.dirty} saving={c.saving} msg={c.msg} onSave={() => void c.save()} onReset={c.reset} />
      <Drawer open={!!cat} onClose={() => setOpenId(null)} title={cat?.name ?? ''} width={480} footer={cat ? <>{c.draft[cat.id] ? <Button icon={RotateCcw} onClick={() => c.patch(cat.id, { template: undefined, effect: undefined, music: undefined, sticker: undefined })}>Sistem önerisine dön</Button> : null}<Button variant="primary" onClick={() => setOpenId(null)}>Tamam</Button></> : null}>
        {cat ? <RecipeForm c={c} id={cat.id} /> : null}
      </Drawer>
    </div>
  )
}

function RecipeForm({ c, id }: { c: RecipesCtl; id: string }) {
  const v = view(c, id)
  const { own, sys } = v
  const hint = (k: 'template' | 'effect' | 'music' | 'sticker') => (v.from(k) ? 'Üst kategoriden geliyor.' : undefined)
  const rule = c.share?.categories[id] ?? null
  const eff = rule ?? c.share?.default
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <figure>
          <Thumb src={v.img} icon={LayoutTemplate} className="aspect-[9/16] max-h-72 w-full rounded-lg" />
          <figcaption className="st-meta mt-1.5 truncate">{c.templateName(v.tpl)}</figcaption>
        </figure>
        <figure>
          {v.fx ? <video key={v.fx} src={effectPreviewUrl(v.fx)} poster={effectPreviewUrl(v.fx, 'jpg')} muted loop autoPlay playsInline className="aspect-[9/16] max-h-72 w-full rounded-lg bg-[rgb(var(--st-navy))] object-cover" /> : <Thumb icon={Sparkles} className="aspect-[9/16] max-h-72 w-full rounded-lg" />}
          <figcaption className="st-meta mt-1.5 truncate">{c.effectName(v.fx)}</figcaption>
        </figure>
      </div>
      <Field label="Video şablonu" hint={hint('template')}>
        <select className="st-input" value={own.template ?? ''} onChange={(e) => c.patch(id, { template: (e.target.value || undefined) as CategoryRecipe['template'] })}>
          <option value="">{`Sistem önerisi: ${c.templateName(sys.template)}`}</option>
          <option value="auto">Otomatik, AI yönetmen seçsin</option>
          <option value="kart">{`Kategori kartı: ${LOOK_LABEL[v.look.id]}`}</option>
          {REEL_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </Field>
      <Field label="Efekt" hint={hint('effect')}>
        <select className="st-input" value={own.effect ?? ''} onChange={(e) => c.patch(id, { effect: e.target.value || undefined })}>
          <option value="">{`Şablonun efekti: ${c.effectName(isReelTemplateId(v.tpl) ? templateEffect(v.tpl as never) : null)}`}</option>
          <option value="none">Efektsiz</option>
          {VIDEO_EFFECT_CATEGORIES.map((g) => <optgroup key={g.id} label={g.label}>{VIDEO_EFFECTS.filter((x) => x.category === g.id).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>)}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Müzik" hint={hint('music')}>
          <select className="st-input" value={own.music ?? ''} onChange={(e) => c.patch(id, { music: (e.target.value || undefined) as CategoryRecipe['music'] })}>
            <option value="">{`Sistem: ${c.musicText[sys.music]}`}</option>
            <option value="on">Müzikli</option>
            <option value="off">Müziksiz</option>
          </select>
        </Field>
        <Field label="Çıkartma" hint={hint('sticker')}>
          <select className="st-input" value={own.sticker ?? ''} onChange={(e) => c.patch(id, { sticker: e.target.value || undefined })}>
            <option value="">{`Otomatik: ${stickerOf(autoStickerFor({ categoryId: id }))?.label ?? 'yok'}`}</option>
            <option value="none">Çıkartmasız</option>
            {STICKER_CATEGORIES.map((g) => <optgroup key={g.id} label={g.label}>{STICKERS.filter((x) => x.category === g.id).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>)}
          </select>
        </Field>
      </div>
      <div className="border-t border-[rgb(var(--color-border))] pt-5">
        {c.share && eff ? (
          <div className="space-y-3">
            <Field label="Sosyal medya paylaşımı">
              <select className="st-input" value={rule?.defaultMode ?? ''} onChange={(e) => c.patchShare(id, e.target.value ? { defaultMode: e.target.value as Mode } : null)}>
                <option value="">{`Genel kural: ${c.modeText[c.share.default.defaultMode]}`}</option>
                {(Object.keys(c.modeText) as Mode[]).map((m) => <option key={m} value={m}>{c.modeText[m]}</option>)}
              </select>
            </Field>
            <Toggle checked={eff.autoPost !== false} onChange={(x) => c.patchShare(id, { autoPost: x })} label="Otomatik gönderiye dahil" />
            <Toggle checked={eff.autoStory === true} onChange={(x) => c.patchShare(id, { autoStory: x })} label="Otomatik hikâyeye dahil" />
          </div>
        ) : <p className="st-meta">{c.shareErr ? 'Paylaşım türü okunamadı.' : 'Paylaşım türü yükleniyor.'}</p>}
      </div>
      <p className="st-meta">Ölüm, afet ve son dakika haberlerinde güvenlik kuralı bu seçimden önce gelir: sade görünüm, müziksiz.</p>
    </div>
  )
}
