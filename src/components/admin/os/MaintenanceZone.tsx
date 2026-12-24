'use client'

/**
 * Bakım işlemleri bölümü (23 Ara 2026).
 *
 * Varsayılan kayıtları toplu yazan ya da otomasyonu açan işlemler günlük iş değildir. Sayfa başında ana düğme
 * olarak durmaz; sayfanın sonunda, ne yaptığı yazılı ve iki adımlı (sor → onayla) bir bölümde toplanır.
 * Tarayıcı onay penceresi kullanılmaz. Yetki denetimi sayfada ve sunucudadır; bu bileşen yalnız görünümdür.
 */
import { useId, useState } from 'react'

export interface MaintenanceAction {
  id: string
  label: string
  /** Ne yazar, neyi değiştirir (tek cümle). */
  description: string
  /** Onay sorusu. */
  question: string
  run: () => void | Promise<void>
}

export function MaintenanceZone({ title, intro, actions, busy }: { title: string; intro?: string; actions: MaintenanceAction[]; busy: boolean }) {
  const heading = useId()
  const [asking, setAsking] = useState<string | null>(null)
  return (
    <section aria-labelledby={heading} data-danger-zone className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/[0.06] p-4">
      <h3 id={heading} className="text-sm font-bold">{title}</h3>
      {intro ? <p className="mt-1 max-w-3xl text-[13px] leading-5 text-[rgb(var(--color-muted))]">{intro}</p> : null}
      <ul className="mt-3 divide-y divide-amber-500/20">
        {actions.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <div className="min-w-0 max-w-3xl flex-1 basis-64">
              <p className="text-[13px] font-semibold">{a.label}</p>
              <p className="text-xs leading-5 text-[rgb(var(--color-muted))]">{a.description}</p>
            </div>
            {asking === a.id ? (
              <div role="group" aria-label={`${a.label} onayı`} className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-semibold">{a.question}</span>
                <button type="button" disabled={busy} onClick={() => { setAsking(null); void a.run() }} className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                  Evet, uygula
                </button>
                <button type="button" onClick={() => setAsking(null)} className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-semibold">Vazgeç</button>
              </div>
            ) : (
              <button type="button" disabled={busy} aria-label={`${a.label}…`} onClick={() => setAsking(a.id)} className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-xs font-semibold disabled:opacity-50">
                {busy ? 'Çalışıyor…' : 'Uygula…'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
