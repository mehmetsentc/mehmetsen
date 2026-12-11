'use client'

/**
 * HABER MEDYASI DÜZENLEYİCİ (9 Ara 2026) — «Haberi Düzenle» penceresinden çıkmadan haberin videosunu
 * şekillendirir: haberin videosu ve fotoğrafları sırayla zaman çizelgesinde açılır (KurguEditor):
 * kes / böl / kısalt, kırp ve döndür, en-boy oranı, fotoğraflar arası geçiş efekti, yazı, müzik.
 * «Dışa aktar → Habere uygula» videoyu habere koyar (orijinal yedekte, geri alınabilir).
 * Pencere kapanınca uygulanan video formdaki «Video» alanına da yazılır; böylece «Kaydet» eski
 * videoyu geri yazmaz.
 */
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Clapperboard, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { reelsCall } from './social/reelsApi'
import type { EditProject } from '@/lib/edit/editProject'

const KurguEditor = dynamic(() => import('./video/KurguEditor').then((m) => m.KurguEditor), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 text-sm font-semibold text-white">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Düzenleyici açılıyor…
    </div>
  ),
})

const API = '/api/admin/video/projects'

export function NewsMediaEditorButton({
  postId,
  videoUrl,
  mediaCount,
  onVideoUrlChange,
}: {
  postId: string
  videoUrl: string
  /** formdaki görsel + video sayısı (0 ise düğme pasif) */
  mediaCount: number
  onVideoUrlChange: (url: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<{ id: string; appliedAtOpen: string | null; originalVideo: string | null } | null>(null)

  const start = async () => {
    if (busy) return
    setBusy(true)
    const r = await reelsCall<{ project: EditProject }>('POST', API, { fromNewsMedia: postId })
    setBusy(false)
    if (!r.ok) return void toast.error(r.error)
    const p = r.data.project
    const orig = p.assets.find((a) => a.kind === 'video' && a.source === 'news')?.url ?? null
    setOpen({ id: p.id, appliedAtOpen: p.newsApplied?.url ?? null, originalVideo: orig })
  }

  const close = async () => {
    const o = open
    setOpen(null)
    if (!o) return
    // «Habere uygula» / «Geri al» sunucuda haberi değiştirdi: formdaki video alanı da aynı olsun
    const r = await reelsCall<{ project: EditProject }>('GET', `${API}/${o.id}`)
    if (!r.ok) return
    const applied = r.data.project.newsApplied?.url ?? null
    if (applied && applied !== videoUrl) {
      onVideoUrlChange(applied)
      toast.success('Düzenlenen video habere uygulandı')
    } else if (!applied && o.appliedAtOpen && videoUrl === o.appliedAtOpen) {
      onVideoUrlChange(o.originalVideo ?? '')
      toast.success('Haberin orijinal videosu geri yüklendi')
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void start()}
        disabled={busy || mediaCount < 1}
        className="mb-1 flex w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 py-2.5 text-sm font-bold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        title="Haberin videosu ve fotoğrafları zaman çizelgesinde açılır: kes, kısalt, kırp, boyut, fotoğraflar arası geçiş. «Habere uygula» ile haberin videosu olur (orijinal yedekte kalır)."
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}
        Haber videosunu düzenle — kes, kırp, boyut, geçiş
      </button>
      <p className="mb-3 text-center text-[10px] text-[rgb(var(--color-muted))]">
        Kayıtlı görsel ve videolar açılır; yeni eklediklerinizi önce «Kaydet» ile kaydedin.
      </p>
      {open && typeof document !== 'undefined'
        ? createPortal(
            // portal olayları React ağacında düzenleme penceresine kabarcıklanır: arka plan tıklaması pencereyi kapatmasın
            <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <KurguEditor projectId={open.id} onExit={() => void close()} />
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
