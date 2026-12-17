'use client'

/** MEDYA DOSYASI — solda büyük görüntüleyici ve dosyalar, sağda bilgiler ve işlemler. Komutlar WorkspaceScreen'den gelir. */
import { useState } from 'react'
import { Check, Download, ExternalLink, FileArchive, FileText, Film, Image as ImageIcon, Images, Pencil, Pin, Play, Send, Star, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { statusLabel } from '@/media-studio/format'
import type { StudioFileNode, StudioImage, Workspace, WorkspaceTab, WorkspaceText } from '@/media-studio/types'
import { useStudio } from '@/media-studio/useStudio'
import { MetadataEditor } from '../../MetadataEditor'
import { StudioActions } from '../../shell/StudioActions'
import { useStudioActions } from '../../studioActions'
import { Button, Drawer, EmptyState, Field, Note, OverflowMenu, Pill, Tabs, Thumb } from '../../ui'
import { STATUS_TONE } from './JobsV2'
import { Facts, openUrl, useAction } from './parts'

type Rename = { kind: 'video' | 'image' | 'file'; id: string; name: string }
type Remove = { label: string; warn: string; run: () => Promise<unknown> }

export function WorkspaceV2({ workspace: w, tab, requestTab, pendingTab, dirty, onSaveAndGo, onGoAnyway }: { workspace: Workspace; tab: WorkspaceTab; requestTab: (t: WorkspaceTab) => void; pendingTab: WorkspaceTab | null; dirty: boolean; onSaveAndGo: () => void; onGoAnyway: () => void }) {
  const s = useStudio()
  const actions = useStudioActions()
  const { busy, run } = useAction()
  const [view, setView] = useState<string | null>(null)
  const [rename, setRename] = useState<Rename | null>(null)
  const [remove, setRemove] = useState<Remove | null>(null)
  const sel = s.imageSelection[w.id] ?? []
  const cover = w.images.find((i) => i.cover) ?? w.images[0]
  const image = w.images.find((i) => i.id === view) ?? (w.video ? null : cover ?? null)
  const at = tab === 'text' || tab === 'files' ? tab : tab === 'general' && !w.images.length ? 'files' : 'images'
  const doRename = () => rename && void run('rename', () => (rename.kind === 'video' ? actions.renameVideo(w.id, rename.name.trim()) : rename.kind === 'image' ? actions.renameImage(w.id, rename.id, rename.name.trim()) : actions.renameFile(w.id, rename.id, rename.name.trim()))).then((ok) => ok && setRename(null))
  const show = (id: string | null) => {
    setView(id)
    document.getElementById('medya-goruntuleyici')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  const imageMenu = (i: StudioImage) => [
    { label: 'Dosyayı aç', icon: Download, onSelect: () => openUrl(i.publicUrl), disabled: !i.publicUrl },
    { label: 'Yeniden adlandır', icon: Pencil, onSelect: () => setRename({ kind: 'image', id: i.id, name: i.filename }) },
    !i.cover && { label: 'Kapak yap', icon: Star, onSelect: () => void run('cover', () => actions.cover(w.id, i.id)) },
    { label: 'Sil', icon: Trash2, danger: true, onSelect: () => setRemove({ label: i.filename, warn: 'Görsel kalıcı olarak silinecek.', run: () => actions.deleteImage(w.id, i.id) }) },
  ]
  const fileMenu = (f: StudioFileNode) => [
    { label: 'Dosyayı aç', icon: Download, onSelect: () => openUrl(f.publicUrl), disabled: !f.publicUrl },
    { label: 'Yeniden adlandır', icon: Pencil, onSelect: () => setRename({ kind: 'file', id: f.id, name: f.name }) },
    { label: 'Sil', icon: Trash2, danger: true, onSelect: () => setRemove({ label: f.name, warn: 'Dosya kalıcı olarak silinecek.', run: () => actions.deleteFile(w.id, f.id) }) },
  ]
  const v = w.video
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
      <StudioActions>
        <Button icon={Download} onClick={() => w.files.forEach((f) => openUrl(f.publicUrl))} className="max-sm:hidden">Tümünü indir</Button>
        <Button variant="primary" icon={Send} busy={busy === 'handoff'} onClick={() => void run('handoff', () => actions.handoff(w.id))}>Habere aktar</Button>
        <OverflowMenu
          label="Medya dosyası işlemleri"
          items={[
            { label: 'Tümünü indir', icon: Download, onSelect: () => w.files.forEach((f) => openUrl(f.publicUrl)) },
            { label: 'ZIP olarak indir', icon: FileArchive, onSelect: () => void run('zip', () => actions.zip(w.id)) },
            w.retention.mode === 'temporary' && { label: 'Kalıcı sakla', icon: Pin, onSelect: () => void run('keep', () => actions.keep(w.id)) },
            { label: 'Tümünü sil', icon: Trash2, danger: true, onSelect: () => setRemove({ label: w.title, warn: 'Bu içeriğin bütün dosyaları kalıcı olarak silinecek.', run: () => actions.removeWorkspace(w.id) }) },
          ]}
        />
      </StudioActions>

      <div className="min-w-0 space-y-6">
        <section id="medya-goruntuleyici" aria-label="Önizleme" className="st-panel overflow-hidden">
          <div className="st-media h-[min(56dvh,560px)] w-full max-sm:h-[240px]">
            {image ? (
              <Thumb key={image.id} src={image.publicUrl} icon={ImageIcon} alt={image.filename} fit="contain" className="h-full w-full" />
            ) : v?.publicUrl ? (
              <video key={v.publicUrl} src={v.publicUrl} poster={cover?.publicUrl} controls playsInline preload="metadata" className="h-full w-full" aria-label={v.filename} />
            ) : (
              <p className="flex items-center gap-2 text-[14px]">{v ? <Film className="h-5 w-5" aria-hidden="true" /> : <FileText className="h-5 w-5" aria-hidden="true" />}{v ? 'Video dosyası henüz hazır değil' : 'Bu içerikte görüntü yok'}</p>
            )}
          </div>
          {(v ? 1 : 0) + w.images.length > 1 ? (
            <div role="group" aria-label="Önizlenecek dosya" className="scrollbar-hide flex gap-2 overflow-x-auto p-3">
              {v ? <button type="button" aria-pressed={!image} aria-label={`${v.filename} videosunu göster`} onClick={() => show(null)} className="st-tile shrink-0"><Thumb src={cover?.publicUrl} icon={Film} className="h-14 w-[100px]"><span className="absolute inset-0 flex items-center justify-center bg-black/35"><Play className="h-5 w-5 fill-white text-white" aria-hidden="true" /></span></Thumb></button> : null}
              {w.images.map((i) => <button key={i.id} type="button" aria-pressed={image?.id === i.id} aria-label={`${i.filename} görselini göster`} onClick={() => show(i.id)} className="st-tile shrink-0"><Thumb src={i.publicUrl} icon={ImageIcon} className="h-14 w-[100px]" /></button>)}
            </div>
          ) : null}
        </section>

        <section aria-label="İçerik" className="st-panel">
          <Tabs<'images' | 'text' | 'files'> label="İçerik bölümleri" className="px-4" value={at} onChange={requestTab} options={[{ id: 'images', label: 'Görseller', count: w.images.length }, { id: 'files', label: 'Dosyalar', count: w.files.length }, { id: 'text', label: 'Metin' }]} />
          {pendingTab ? (
            <Note tone="warn" className="mx-4 mt-4"><p>Metinde kaydedilmemiş değişiklik var.</p><div className="mt-2 flex gap-2"><Button size="sm" variant="primary" onClick={onSaveAndGo}>Kaydet ve geç</Button><Button size="sm" onClick={onGoAnyway}>Kaydetmeden geç</Button></div></Note>
          ) : null}
          {at === 'images' ? (
            w.images.length ? (
              <div className="p-4">
                {sel.length ? (
                  <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-[rgb(var(--color-surface))] px-3 py-2">
                    <b className="mr-auto text-[14px]">{sel.length} görsel seçili</b>
                    <Button size="sm" icon={Download} onClick={() => w.images.filter((i) => sel.includes(i.id)).forEach((i) => openUrl(i.publicUrl))}>İndir</Button>
                    <Button size="sm" variant="danger" icon={Trash2} onClick={() => setRemove({ label: `${sel.length} görsel`, warn: 'Seçili görseller kalıcı olarak silinecek.', run: () => actions.deleteImages(w.id) })}>Sil</Button>
                    <Button size="sm" variant="ghost" onClick={() => actions.clearImages(w.id)}>Seçimi kaldır</Button>
                  </div>
                ) : null}
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4 max-sm:grid-cols-2 max-sm:gap-3">
                  {w.images.map((i) => (
                    <li key={i.id} data-interactive="" data-selected={sel.includes(i.id) || undefined} className="st-tile relative">
                      <button type="button" aria-label={`${i.filename} büyük göster`} onClick={() => show(i.id)} className="block w-full"><Thumb src={i.publicUrl} icon={ImageIcon} className="aspect-[4/3] w-full" /></button>
                      <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-[rgb(var(--color-card))] shadow"><input type="checkbox" className="st-check" checked={sel.includes(i.id)} onChange={() => actions.toggleImage(w.id, i.id)} aria-label={`${i.filename} seç`} /></span>
                      <div className="flex items-center gap-1 py-2 pl-3 pr-1">
                        <div className="min-w-0 flex-1"><p className="st-h3 truncate" title={i.filename}>{i.filename}</p><p className="st-meta truncate">{i.cover ? 'Kapak · ' : ''}{i.width}×{i.height} · {i.sizeLabel}</p></div>
                        <OverflowMenu label={`${i.filename} işlemleri`} items={imageMenu(i)} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : <EmptyState compact icon={Images} title="Bu içerikte görsel yok" />
          ) : at === 'files' ? (
            w.files.length ? (
              <ul className="divide-y divide-[rgb(var(--border-subtle))]">
                {w.files.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 py-2 pl-4 pr-2" style={{ paddingLeft: 16 + f.depth * 20 }}>
                    <FileText className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
                    <span className="st-h3 min-w-0 flex-1 truncate">{f.name}</span>
                    <span className="st-meta w-20 max-md:hidden">{f.type}</span>
                    <span className="st-meta w-20 text-right tabular-nums">{f.sizeLabel}</span>
                    <span className="st-meta w-24 text-right max-md:hidden">{f.modifiedLabel}</span>
                    <OverflowMenu label={`${f.name} işlemleri`} items={fileMenu(f)} />
                  </li>
                ))}
              </ul>
            ) : <EmptyState compact icon={FileText} title="Dosya yok" />
          ) : <MetadataEditor original={w.originalText} edited={w.editedText} saved={w.savedText} onChange={(k: keyof WorkspaceText, value: string) => actions.patchText(w.id, k, value)} onSave={() => void run('text', () => actions.saveText(w.id))} />}
        </section>
      </div>

      <aside aria-label="Bilgiler" className="st-panel p-4 lg:sticky lg:top-0">
        <div className="flex flex-wrap gap-2"><Pill tone={STATUS_TONE[w.status]}>{statusLabel(w.status)}</Pill><Pill tone={w.retention.mode === 'saved' ? 'ok' : 'warn'} icon={w.retention.mode === 'saved' ? Check : undefined}>{w.retention.label}</Pill>{dirty ? <Pill tone="warn">Kaydedilmedi</Pill> : null}</div>
        <h2 className="st-h2 mt-3 break-words">{w.title}</h2>
        <div className="mt-2"><Facts rows={[['Kaynak', w.source], ['Alındığı tarih', w.importedLabel], ['Toplam boyut', w.sizeLabel], v && ['Video', v.filename], v && ['Çözünürlük', v.resolution], v && ['Süre', v.duration], v && ['Biçim', `${v.format}, ${v.sizeLabel}`]]} /></div>
        {v ? (
          <div className="mt-2 flex flex-wrap gap-2 border-t border-[rgb(var(--border-subtle))] pt-3">
            <Button size="sm" className="w-full" icon={Download} disabled={!v.publicUrl} onClick={() => openUrl(v.publicUrl)}>Videoyu aç</Button>
            <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setRename({ kind: 'video', id: 'video', name: v.filename })}>Yeniden adlandır</Button>
            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setRemove({ label: v.filename, warn: 'Video kalıcı olarak silinecek.', run: () => actions.deleteVideo(w.id) })}>Sil</Button>
          </div>
        ) : null}
        {/^https?:\/\//i.test(w.originalUrl) ? <a href={w.originalUrl} target="_blank" rel="noreferrer" className={cn('st-link mt-4')}><ExternalLink className="h-4 w-4" aria-hidden="true" /> Kaynağa git</a> : null}
        <Note className="mt-4">İndirmek yayın izni vermez. Habere aktarılan içerik incelenmek üzere taslak olur.</Note>
      </aside>

      <Drawer open={Boolean(rename)} onClose={() => setRename(null)} title="Yeniden adlandır" footer={<><Button onClick={() => setRename(null)}>Vazgeç</Button><Button variant="primary" busy={busy === 'rename'} disabled={!rename?.name.trim()} onClick={doRename}>Kaydet</Button></>}>
        <Field label="Dosya adı"><input className="st-input" value={rename?.name ?? ''} onChange={(e) => setRename((r) => (r ? { ...r, name: e.target.value } : r))} onKeyDown={(e) => e.key === 'Enter' && rename?.name.trim() && doRename()} /></Field>
      </Drawer>
      <Drawer open={Boolean(remove)} onClose={() => setRemove(null)} title="Silmeyi onayla" footer={<><Button onClick={() => setRemove(null)}>Vazgeç</Button><Button variant="primary" icon={Trash2} busy={busy === 'remove'} onClick={() => remove && void run('remove', remove.run).then((ok) => ok && setRemove(null))}>Kalıcı olarak sil</Button></>}>
        {remove ? <><Note tone="warn">{remove.warn} Geri alınamaz.</Note><p className="st-text mt-4 break-words font-semibold">{remove.label}</p></> : null}
      </Drawer>
    </div>
  )
}

const FIELDS: Array<{ key: keyof WorkspaceText; label: string; rows?: number; readOnly?: boolean }> = [
  { key: 'title', label: 'Başlık' },
  { key: 'description', label: 'Açıklama', rows: 5 },
  { key: 'caption', label: 'Paylaşım metni', rows: 3 },
  { key: 'tags', label: 'Etiketler' },
  { key: 'notes', label: 'Notlar', rows: 3 },
  { key: 'source', label: 'Kaynak' },
  { key: 'originalUrl', label: 'Özgün adres', readOnly: true },
]
/** MetadataEditor'ün V2 görünümü; kaydedilmemiş değişiklik uyarısı MetadataEditor'dedir. */
export function TextV2({ original, edited, dirty, onChange, onSave }: { original: WorkspaceText; edited: WorkspaceText; dirty: boolean; onChange: (k: keyof WorkspaceText, v: string) => void; onSave: () => void }) {
  const [compare, setCompare] = useState(false)
  return (
    <div className="p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <Field key={f.key} label={f.label} className={cn((f.rows || f.key === 'title' || f.readOnly) && 'sm:col-span-2')} hint={compare && !f.readOnly ? `İlk hâli: ${original[f.key] || 'boş'}` : undefined}>
            {f.rows ? <textarea rows={f.rows} className="st-input" value={edited[f.key]} onChange={(e) => onChange(f.key, e.target.value)} /> : <input className="st-input read-only:bg-[rgb(var(--color-surface))]" readOnly={f.readOnly} value={edited[f.key]} onChange={(e) => onChange(f.key, e.target.value)} />}
          </Field>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={!dirty} onClick={onSave}>Metni kaydet</Button>
        <Button variant="ghost" aria-pressed={compare} onClick={() => setCompare((x) => !x)}>{compare ? 'İlk hâlini gizle' : 'İlk hâliyle karşılaştır'}</Button>
        <span role="status" className="st-meta">{dirty ? 'Kaydedilmemiş değişiklik var' : 'Kaydedildi'}</span>
      </div>
    </div>
  )
}
