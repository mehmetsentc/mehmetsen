'use client'

/** Kayıtlı tasarımlar (şablon penceresinde) ve seçili ayarı tasarım olarak saklama (sağ panelde). */
import { LayoutTemplate, Palette, RotateCcw, Save, Trash2 } from 'lucide-react'
import { LOOK_LABEL, type CategoryLookId } from '@/lib/reels/categoryLook'
import { reelTemplate } from '@/lib/reels/reelTemplates'
import { templatePreviewUrl } from '@/lib/reels/templateGallery'
import type { TemplatePreset } from '@/lib/reels/templatePresets'
import { Button, EmptyState, Field, Note, Pill, Thumb } from '../../ui'

export interface PresetCtl {
  look: CategoryLookId
  forCat: TemplatePreset[]
  others: Array<[CategoryLookId, TemplatePreset[]]>
  activeId: string
  apply: (p: TemplatePreset) => void
  summary: (p: TemplatePreset) => string
  tplName: string | null
  /** seçili tasarım bu şablona aitse */
  active: TemplatePreset | null
  busy: 'save' | 'new' | 'del' | null
  msg: string | null
  newName: string | null
  setNewName: (v: string | null) => void
  armDelete: boolean
  setArmDelete: (v: boolean) => void
  save: (asNew: boolean) => void
  remove: () => void
}

export function PresetDesigns({ c }: { c: PresetCtl }) {
  const groups: Array<[CategoryLookId, TemplatePreset[]]> = c.forCat.length ? [[c.look, c.forCat], ...c.others] : c.others
  if (!groups.length) return <EmptyState icon={Palette} title="Kayıtlı tasarım yok" text="Bir şablonun ses, müzik ve kapanış ayarını tasarım olarak saklayabilirsiniz." />
  return (
    <div className="space-y-5">
      <p className="st-meta">Tasarım; şablonu ses, hız, müzik ve kapanış ayarıyla birlikte uygular.</p>
      {groups.map(([l, list], i) => (
        <section key={`${l}${i}`}>
          <h3 className="st-h3 mb-2">{LOOK_LABEL[l]}</h3>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" aria-pressed={p.id === c.activeId} onClick={() => c.apply(p)} className="st-tile flex h-full w-full items-center gap-3 p-2">
                  <Thumb src={templatePreviewUrl(p.base)} icon={LayoutTemplate} className="h-[72px] w-10 shrink-0 rounded-md" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2"><span className="truncate text-[14px] font-semibold">{p.name}</span>{p.edited || !p.builtin ? <Pill>{p.builtin ? 'Düzenlendi' : 'Sizin'}</Pill> : null}</span>
                    {reelTemplate(p.base).label !== p.name ? <span className="st-meta block truncate">{reelTemplate(p.base).label}</span> : null}
                    <span className="st-meta block truncate">{c.summary(p)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function PresetSave({ c }: { c: PresetCtl }) {
  if (!c.tplName) return <p className="st-meta">Ses, hız, müzik, açılış ve kapanışı saklamak için önce bir şablon seçin. AI önerisinde bu ayarlar habere göre gelir.</p>
  const a = c.active
  return (
    <div className="space-y-3">
      <p className="st-meta">Ses, hız, müzik, açılış ve kapanış saklanır; {a ? `«${a.name}»` : `«${c.tplName}»`} bir sonraki seçilişte aynı ayarlarla gelir.</p>
      {c.newName !== null ? (
        <div className="space-y-2">
          <Field label={`Tasarım adı · ${LOOK_LABEL[c.look]}`}><input autoFocus value={c.newName} maxLength={40} onChange={(e) => c.setNewName(e.target.value)} className="st-input" /></Field>
          <div className="flex gap-2"><Button busy={c.busy === 'new'} onClick={() => c.save(true)}>Ekle</Button><Button variant="ghost" onClick={() => c.setNewName(null)}>Vazgeç</Button></div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button icon={Save} busy={c.busy === 'save'} disabled={!!c.busy} onClick={() => c.save(false)}>{a ? 'Tasarımı güncelle' : 'Şablona kaydet'}</Button>
          <Button disabled={!!c.busy} onClick={() => c.setNewName('')}>Yeni tasarım</Button>
        </div>
      )}
      {a && (a.edited || !a.builtin) ? (
        c.armDelete ? (
          <Note tone="warn"><p>{a.builtin ? 'Tasarım ilk ayarlarına dönecek.' : `«${a.name}» silinecek.`}</p><div className="mt-2 flex gap-2"><Button size="sm" variant="danger" busy={c.busy === 'del'} onClick={c.remove}>{a.builtin ? 'Varsayılana dön' : 'Sil'}</Button><Button size="sm" variant="ghost" onClick={() => c.setArmDelete(false)}>Vazgeç</Button></div></Note>
        ) : (
          <Button size="sm" variant="ghost" icon={a.builtin ? RotateCcw : Trash2} busy={c.busy === 'del'} onClick={() => c.setArmDelete(true)}>{a.builtin ? 'Varsayılana dön' : 'Tasarımı sil'}</Button>
        )
      ) : null}
      {c.msg ? <p role="status" className="st-meta">{c.msg}</p> : null}
    </div>
  )
}
