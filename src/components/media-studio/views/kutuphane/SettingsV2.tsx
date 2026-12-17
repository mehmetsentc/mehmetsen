'use client'

/** AYARLAR — içe aktarma varsayılanları. Kaydetme SettingsScreen'dedir. */
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import Link from 'next/link'
import { AudioLines, ChevronRight } from 'lucide-react'
import type { StudioSettingsPreview, StudioQuota } from '@/media-studio/types'
import { StudioActions } from '../../shell/StudioActions'
import { Button, Field, Progress, Toggle } from '../../ui'

function Section({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-8 gap-y-4 px-4 py-6 sm:px-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div><h2 className="st-h2">{title}</h2><p className="st-meta mt-1">{text}</p></div>
      <div className="grid min-w-0 content-start gap-4 sm:grid-cols-2">{children}</div>
    </section>
  )
}
export function SettingsV2({ draft, setDraft, quota, dirty, busy, onSave }: { draft: StudioSettingsPreview; setDraft: Dispatch<SetStateAction<StudioSettingsPreview>>; quota: StudioQuota; dirty: boolean; busy: boolean; onSave: () => void }) {
  const set = (p: Partial<StudioSettingsPreview>) => setDraft((d) => ({ ...d, ...p }))
  const num = (label: string, key: 'concurrentDownloads' | 'temporaryHours' | 'zipRetentionHours', max: number, hint: string) => (
    <Field label={label} hint={hint}><input type="number" min={1} max={max} className="st-input" value={draft[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} /></Field>
  )
  return (
    <form id="medya-ayarlari" className="max-w-[1040px] space-y-6" onSubmit={(e) => (e.preventDefault(), onSave())}>
      <StudioActions><Button type="submit" form="medya-ayarlari" variant="primary" busy={busy} disabled={!dirty}>Kaydet</Button></StudioActions>
      <div className="st-panel divide-y divide-[rgb(var(--border-subtle))]">
        <Section title="İndirme" text="Bağlantıdan dosya alırken kullanılır.">
          {num('Aynı anda indirme', 'concurrentDownloads', 3, 'En çok 3')}
          <Field label="Tercih edilen kalite" hint="Dosya kaynaktaki hâliyle iner."><input className="st-input" value={draft.defaultQuality} onChange={(e) => set({ defaultQuality: e.target.value })} /></Field>
          <Toggle className="sm:col-span-2" label="Başarısız indirmeyi kendiliğinden yeniden dene" checked={draft.autoRetry} onChange={(v) => set({ autoRetry: v })} />
        </Section>
        <Section title="Alınacak dosyalar" text="İnceleme sonucunda seçili gelir.">
          <div className="space-y-2 sm:col-span-2">
            <Toggle label="Video" checked={draft.includeVideo} onChange={(v) => set({ includeVideo: v })} />
            <Toggle label="Görseller" checked={draft.includeImages} onChange={(v) => set({ includeImages: v })} />
            <Toggle label="Bilgi dosyası" checked={draft.includeMetadata} onChange={(v) => set({ includeMetadata: v })} />
          </div>
        </Section>
        <Section title="Saklama" text="Süresi dolan geçici dosyalar silinir.">
          {num('Geçici dosyalar (saat)', 'temporaryHours', 168, 'En çok 168 saat')}
          {num('ZIP dosyaları (saat)', 'zipRetentionHours', 168, 'En çok 168 saat')}
          <div className="sm:col-span-2"><div className="mb-2 flex justify-between text-[13px]"><span className="font-semibold">Kullanılan alan</span><span className="tabular-nums text-[rgb(var(--color-muted))]">{quota.usedLabel} / {quota.capLabel}</span></div><Progress value={quota.usedRatio * 100} label="Kullanılan depolama" /></div>
        </Section>
      </div>
      <Link href="/admin/media-studio/reels/ayarlar" prefetch={false} className="st-panel flex items-center gap-4 p-4 hover:border-[rgb(var(--border-strong))] sm:px-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[rgb(var(--color-surface))] text-[rgb(var(--text-secondary))]"><AudioLines className="h-[22px] w-[22px]" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><span className="st-h3 block">Seslendirme Stüdyosu</span><span className="st-meta block">Ses, müzik, sunucu ve kategori önerileri</span></span>
        <ChevronRight className="h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
      </Link>
    </form>
  )
}
