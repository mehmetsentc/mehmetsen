'use client'

import { useState } from 'react'
import type { WorkspaceTab } from '@/media-studio/types'
import { WORKSPACE_TABS } from '@/media-studio/types'
import { findWorkspace, isWorkspaceDirty } from '@/media-studio/session'
import { useStudioActions } from './studioActions'
import { useStudio } from '@/media-studio/useStudio'
import { focusRing } from './styles'
import { MediaThumb } from './MediaThumb'
import { EmptyState } from './EmptyState'
import { FileManager } from './FileManager'
import { ImageManager } from './ImageManager'
import { MetadataEditor } from './MetadataEditor'
import { StudioSkeleton } from './StudioSkeleton'
import { useStudioReveal } from './useStudioReveal'
import { VideoPanel } from './VideoPanel'
import { WorkspaceHeader } from './WorkspaceHeader'
import { FileX2 } from 'lucide-react'
import Link from 'next/link'
import { useStudioShell } from './shell/StudioShellContext'
import { EmptyState as EmptyStateV2, Skeleton, btn } from './ui'
import { useStudioLinks } from './studioLinks'
import { WorkspaceV2 } from './views/kutuphane/WorkspaceV2'

export function WorkspaceScreen({ id, initialTab = 'general' }: { id: string; initialTab?: WorkspaceTab }) {
  const session = useStudio()
  const actions = useStudioActions()
  const ready = useStudioReveal()
  const workspace = findWorkspace(session, id)
  const [tab, setTab] = useState<WorkspaceTab>(initialTab)
  const [pendingTab, setPendingTab] = useState<WorkspaceTab | null>(null)

  const { active: shell } = useStudioShell()
  const links = useStudioLinks()
  if (shell && !workspace) {
    return ready && session.library.length ? (
      <div className="st-panel"><EmptyStateV2 icon={FileX2} title="Dosya bulunamadı" text="Silinmiş ya da saklama süresi dolmuş olabilir." action={<Link prefetch={false} href={links.href('/admin/media-studio/library')} className={btn('secondary')}>İndirilenlere dön</Link>} /></div>
    ) : (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"><Skeleton className="h-[420px]" /><Skeleton className="h-[320px]" /></div>
    )
  }
  if (!ready && !shell) return <StudioSkeleton rows={2} />
  if (!workspace) {
    return (
      <EmptyState
        title="Çalışma alanı bulunamadı."
        body="Bu kayıt önizleme verisinde yok."
        actionHref="/admin/media-studio/library"
        actionLabel="Kütüphaneye dön"
      />
    )
  }

  const dirty = isWorkspaceDirty(workspace)
  const requestTab = (next: WorkspaceTab) => {
    if (tab === 'text' && dirty && next !== 'text') {
      setPendingTab(next)
      return
    }
    setTab(next)
  }
  if (shell) {
    const go = () => {
      if (pendingTab) setTab(pendingTab)
      setPendingTab(null)
    }
    return <WorkspaceV2 workspace={workspace} tab={tab} requestTab={requestTab} pendingTab={pendingTab} dirty={dirty} onSaveAndGo={() => (void actions.saveText(workspace.id), go())} onGoAnyway={go} />
  }

  return (
    <div className="space-y-5 pb-10">
      <WorkspaceHeader
        workspace={workspace}
        onEdit={() => requestTab('text')}
        onDownloadAll={() => workspace.files.forEach((file) => openStored(file.publicUrl))}
        onZip={() => void actions.zip(workspace.id)}
        onHandoff={() => void actions.handoff(workspace.id)}
        onDelete={() => void actions.removeWorkspace(workspace.id)}
        onKeep={() => void actions.keep(workspace.id)}
      />
      <div className="flex gap-5 overflow-x-auto border-b border-[rgb(var(--color-border))]" role="tablist" aria-label="Çalışma alanı">
        {WORKSPACE_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`shrink-0 border-b-2 pb-2 text-sm font-medium ${focusRing} ${
              tab === item.id
                ? 'border-[rgb(var(--color-text))] text-[rgb(var(--color-text))]'
                : 'border-transparent text-[rgb(var(--color-muted))]'
            }`}
            onClick={() => requestTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {pendingTab ? (
        <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 text-sm">
          <p className="font-medium text-[rgb(var(--color-text))]">Kaydedilmemiş değişiklikler var.</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="rounded-xl bg-[rgb(var(--color-brand))] px-3 py-2 font-semibold text-white"
              onClick={() => {
                void actions.saveText(workspace.id)
                setTab(pendingTab)
                setPendingTab(null)
              }}
            >
              Kaydet
            </button>
            <button
              type="button"
              className="rounded-xl border border-[rgb(var(--color-border))] px-3 py-2"
              onClick={() => {
                setTab(pendingTab)
                setPendingTab(null)
              }}
            >
              Yine de geç
            </button>
          </div>
        </div>
      ) : null}
      {tab === 'general' ? (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,360px)]">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[rgb(var(--color-text))]">Görseller</h3>
              <button type="button" className="text-sm font-medium text-[rgb(var(--color-text))]" onClick={() => requestTab('images')}>
                Tümü
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {workspace.images.slice(0, 6).map((image) => (
                <button key={image.id} type="button" className="block" onClick={() => requestTab('images')} aria-label={image.filename}>
                  <MediaThumb hue={image.hue} className="aspect-[4/3] w-full rounded-lg" label="" />
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-[rgb(var(--color-text))]/75">
              {workspace.video ? `${workspace.video.resolution} · ${workspace.video.format}` : 'Video yok'} · {workspace.images.length} görsel · {workspace.files.length} dosya
            </p>
          </section>
          <section className="rounded-2xl bg-[rgb(var(--color-surface))] p-4">
            <h3 className="text-sm font-semibold text-[rgb(var(--color-text))]">Metin</h3>
            <p className="mt-2 line-clamp-4 text-sm leading-6 text-[rgb(var(--color-text))]">{workspace.editedText.description}</p>
            <button type="button" className="mt-4 text-sm font-semibold text-[rgb(var(--color-text))]" onClick={() => requestTab('text')}>
              Metni aç
            </button>
          </section>
        </div>
      ) : null}
      {tab === 'video' ? (
        <VideoPanel
          video={workspace.video}
          hue={workspace.thumbHue}
          onDownload={() => openStored(workspace.video?.publicUrl)}
          onRename={(filename) => void actions.renameVideo(workspace.id, filename)}
          onDelete={() => void actions.deleteVideo(workspace.id)}
        />
      ) : null}
      {tab === 'images' ? (
        <ImageManager
          images={workspace.images}
          selectedIds={session.imageSelection[workspace.id] ?? []}
          onToggle={(imageId) => actions.toggleImage(workspace.id, imageId)}
          onClear={() => actions.clearImages(workspace.id)}
          onDeleteSelected={() => void actions.deleteImages(workspace.id)}
          onDownloadSelected={() => {
            const ids = new Set(session.imageSelection[workspace.id] ?? [])
            workspace.images.filter((image) => ids.has(image.id)).forEach((image) => openStored(image.publicUrl))
          }}
          onDownloadOne={(imageId) => openStored(workspace.images.find((image) => image.id === imageId)?.publicUrl)}
          onRename={(imageId, filename) => void actions.renameImage(workspace.id, imageId, filename)}
          onCover={(imageId) => void actions.cover(workspace.id, imageId)}
          onDeleteOne={(imageId) => void actions.deleteImage(workspace.id, imageId)}
        />
      ) : null}
      {tab === 'text' ? (
        <MetadataEditor
          original={workspace.originalText}
          edited={workspace.editedText}
          saved={workspace.savedText}
          onChange={(key, value) => actions.patchText(workspace.id, key, value)}
          onSave={() => void actions.saveText(workspace.id)}
        />
      ) : null}
      {tab === 'files' ? (
        <FileManager
          files={workspace.files}
          onDownload={(fileId) => openStored(workspace.files.find((file) => file.id === fileId)?.publicUrl)}
          onRename={(fileId, name) => void actions.renameFile(workspace.id, fileId, name)}
          onDelete={(fileId) => void actions.deleteFile(workspace.id, fileId)}
        />
      ) : null}
    </div>
  )
}

function openStored(url?: string) {
  if (!url) return
  window.open(url, '_blank', 'noopener,noreferrer')
}

