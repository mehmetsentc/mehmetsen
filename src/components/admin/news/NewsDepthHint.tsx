'use client'

import { AlertTriangle } from 'lucide-react'
import { articleDepth } from '@/lib/news/newsProblems'

/** Bilgisi az haber uyarısı: yayını durdurmaz, eksikleri söyler; editör araştırıp «İçerik»e ekler. */
export function NewsDepthHint({ title, summary, content }: { title: string; summary: string; content: string }) {
  const d = articleDepth({ title, summary, content })
  if (!d || d.level !== 'dusuk') return null
  return (
    <div role="status" data-testid="news-depth-hint" className="mt-2 flex gap-2 rounded-lg border border-amber-500 px-3 py-2 text-xs text-[rgb(var(--color-text))]">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden />
      <div className="space-y-0.5">
        <p className="font-bold">Haber bilgi puanı: {d.score}/100 · düşük</p>
        <p>Haberde yeterli bilgi yok; yapay zekâ olmayan bilgiyi uydurmaz. Araştırıp «Haber metni» alanına ekleyin.</p>
        {d.missing.length ? <p className="text-[rgb(var(--color-muted))]">Bulunamayan: {d.missing.join(', ')}</p> : null}
      </div>
    </div>
  )
}
