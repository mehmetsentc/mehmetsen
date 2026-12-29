'use client'

/** Kayıtlı bir kaynağın kazıma ayarları (görsel sayısı, video) — kaynak listesinde «Ayarlar». */
import { useEffect, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { ScrapeSettingsFields, type ScrapeForm } from './ScrapeSettingsFields'

export function SourceScrapeSettingsPanel({ sourceId, onClose }: { sourceId: string; onClose: () => void }) {
  const [v, setV] = useState<ScrapeForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    void (async () => {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const r = await fetch(`/api/admin/crawler/sources/settings?id=${encodeURIComponent(sourceId)}`, { headers: { Authorization: `Bearer ${token}` } })
      const j = (await r.json().catch(() => ({}))) as { settings?: ScrapeForm }
      setV(j.settings ?? { images: 3, video: false })
    })()
  }, [sourceId])
  const save = async () => {
    if (!v) return
    setSaving(true)
    const token = (await auth.currentUser?.getIdToken()) ?? ''
    const r = await fetch('/api/admin/crawler/sources/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ id: sourceId, ...v }) })
    setSaving(false)
    setMsg(r.ok ? 'Kaydedildi — bundan sonra yazılan haberlerde geçerli' : 'Kaydedilemedi')
  }
  if (!v) return <p className="flex items-center gap-2 p-3 text-xs"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Ayarlar yükleniyor…</p>
  return (
    <div className="max-w-xl space-y-2 p-3">
      <ScrapeSettingsFields value={v} onChange={setV} />
      <div className="flex items-center gap-2">
        <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-1 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Kaydet
        </button>
        <button type="button" onClick={onClose} className="text-xs text-[rgb(var(--color-muted))] underline">Kapat</button>
        {msg ? <span className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</span> : null}
      </div>
    </div>
  )
}
