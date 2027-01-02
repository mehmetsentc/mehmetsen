'use client'

/** Ham haberi tek tuşla seçilen dile çevirir (okuma / kontrol için; kayıt değişmez). */
import { useState } from 'react'
import { Languages, Loader2 } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'

const LANGS: Array<[string, string]> = [['tr', 'Türkçe'], ['en', 'İngilizce'], ['de', 'Almanca'], ['fr', 'Fransızca'], ['es', 'İspanyolca'], ['ar', 'Arapça'], ['ru', 'Rusça'], ['it', 'İtalyanca']]

export function RawTranslateBox({ articleId }: { articleId: string }) {
  const [lang, setLang] = useState('tr')
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<{ title: string; description: string; body: string } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const go = async () => {
    setBusy(true)
    setErr(null)
    const token = (await auth.currentUser?.getIdToken()) ?? ''
    const r = await fetch('/api/admin/crawler/articles/translate', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ id: articleId, lang }) })
    const j = (await r.json().catch(() => ({}))) as { title?: string; description?: string; body?: string; error?: string }
    setBusy(false)
    if (!r.ok) return setErr(j.error ?? 'Çeviri yapılamadı')
    setOut({ title: j.title ?? '', description: j.description ?? '', body: j.body ?? '' })
  }
  return (
    <div className="mt-3 rounded-lg border border-[rgb(var(--color-border))] p-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Languages className="h-4 w-4 text-[rgb(var(--color-muted))]" />
        <select value={lang} onChange={(e) => setLang(e.target.value)} className="rounded-md border border-[rgb(var(--color-border))] bg-transparent px-2 py-1 text-xs max-lg:min-h-11 max-lg:flex-1 max-lg:rounded-[10px] max-lg:px-3 max-lg:text-[16px]" aria-label="Çeviri dili">
          {LANGS.map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
        <button type="button" disabled={busy} onClick={() => void go()} className="inline-flex items-center gap-1 rounded-md bg-[rgb(var(--color-brand))] px-2.5 py-1 text-xs font-bold text-white disabled:opacity-40 max-lg:min-h-11 max-lg:rounded-[10px] max-lg:px-4 max-lg:text-[14px]">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Çevir
        </button>
        {out ? (
          <button type="button" onClick={() => setOut(null)} className="text-xs text-[rgb(var(--color-muted))] underline max-lg:min-h-11 max-lg:text-[14px]">Orijinali göster</button>
        ) : null}
      </div>
      {err ? <p className="mt-1 text-xs text-red-600">{err}</p> : null}
      {out ? (
        <div className="mt-2 space-y-1.5">
          <p className="font-bold">{out.title}</p>
          {out.description ? <p>{out.description}</p> : null}
          <p className="max-h-64 overflow-auto whitespace-pre-wrap text-[rgb(var(--color-muted))]">{out.body}</p>
        </div>
      ) : null}
    </div>
  )
}
