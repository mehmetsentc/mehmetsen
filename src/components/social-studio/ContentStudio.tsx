'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ListChecks } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ContentStatus, TestTargetResult, WorkspaceContent } from '@/lib/social/studio/content'
import type { PublicMedia } from '@/lib/social/studio/media'
import type { StudioAccount } from '@/lib/social/studio/view'
import { useResource, useWorkspace } from './StudioProvider'
import { btn, btnPrimary, card, Empty, fmtDate, input, Loading, Notice, PageHead, Pill, ProviderMark, providerName, type Tone } from './ui'

const STATUS: Record<ContentStatus, [Tone, string]> = {
  draft: ['off', 'Taslak'],
  submitted: ['warn', 'Onay bekliyor'],
  approved: ['ok', 'Onaylandı'],
  rejected: ['bad', 'Reddedildi'],
  test_published: ['ok', 'Deneme tamamlandı'],
}

export function ContentComposer() {
  const { can, call } = useWorkspace()
  const accounts = useResource<{ accounts: StudioAccount[]; nextCursor: string | null }>('/accounts?limit=100&status=active')
  const media = useResource<{ media: PublicMedia[] }>('/media')
  const [text, setText] = useState('')
  const [targets, setTargets] = useState<string[]>([])
  const [files, setFiles] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const toggle = (set: React.Dispatch<React.SetStateAction<string[]>>, id: string) => set((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await call('/content', { method: 'POST', body: { text, accountIds: targets, mediaIds: files } })
    setBusy(false)
    if (!r.ok) return setNotice({ ok: false, text: r.error })
    setText('')
    setTargets([])
    setFiles([])
    setNotice({ ok: true, text: 'Taslak kaydedildi.' })
  }

  return (
    <>
      <PageHead title="İçerik Oluştur">Metni yazın, medya ve hedef hesapları seçin. Kaydedilen taslak Yayın Kuyruğu’nda ilerler.</PageHead>
      {notice ? (
        <Notice tone={notice.ok ? 'ok' : 'bad'} onClose={() => setNotice(null)}>
          {notice.text} {notice.ok ? <Link href="/social-studio/queue" className="font-semibold underline">Yayın Kuyruğu’nu aç</Link> : null}
        </Notice>
      ) : null}
      <form onSubmit={(e) => void save(e)} className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className={cn(card, 'p-5')}>
          <label htmlFor="content-text" className="text-sm font-semibold">Metin</label>
          <textarea id="content-text" rows={9} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} className={cn(input, 'mt-2 h-auto py-2 leading-relaxed')} />
          <p className="mt-1 text-right text-xs tabular-nums text-[rgb(var(--text-secondary))]">{text.length} / 5.000</p>
          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">Medya</legend>
            {media.loading ? <Loading /> : null}
            {media.data?.media.length === 0 ? <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">Henüz dosya yok. {can('media:upload') ? <Link className="underline" href="/social-studio/creative">Kreatif Stüdyo’dan yükleyin</Link> : null}</p> : null}
            <div className="mt-2 grid gap-1">
              {media.data?.media.map((m) => (
                <label key={m.id} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm hover:bg-[rgb(var(--color-surface))]">
                  <input type="checkbox" className="h-4 w-4" checked={files.includes(m.id)} onChange={() => toggle(setFiles, m.id)} />
                  <span className="min-w-0 flex-1 truncate">{m.fileName}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className={cn(card, 'p-5')}>
          <fieldset>
            <legend className="text-sm font-semibold">Hedef hesaplar</legend>
            {accounts.loading ? <Loading /> : null}
            {accounts.data?.accounts.length === 0 ? <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">Etkin hesap yok.</p> : null}
            <div className="mt-2 grid max-h-[340px] gap-1 overflow-y-auto">
              {accounts.data?.accounts.map((a) => (
                <label key={a.id} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm hover:bg-[rgb(var(--color-surface))]">
                  <input type="checkbox" className="h-4 w-4" checked={targets.includes(a.id)} onChange={() => toggle(setTargets, a.id)} />
                  <ProviderMark id={a.platform} />
                  <span className="min-w-0 flex-1 truncate">{a.displayName}</span>
                  {!a.publishReady ? <span className="text-xs text-amber-900">Hazır değil</span> : null}
                </label>
              ))}
            </div>
            {accounts.data?.nextCursor ? <p className="mt-2 text-xs text-[rgb(var(--text-secondary))]">İlk 100 etkin hesap gösteriliyor.</p> : null}
          </fieldset>
          <button type="submit" className={cn(btnPrimary, 'mt-5 w-full')} disabled={busy || (!text.trim() && files.length === 0)}>
            {busy ? 'Kaydediliyor' : 'Taslağı kaydet'}
          </button>
        </div>
      </form>
    </>
  )
}

export function ContentQueue() {
  const { ws, can, call } = useWorkspace()
  const r = useResource<{ content: WorkspaceContent[] }>('/content')
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  async function act(id: string, action: 'submit' | 'approve' | 'reject' | 'test_publish', done: string) {
    setBusy(id)
    const res = await call<{ results?: TestTargetResult[] }>(`/content/${encodeURIComponent(id)}`, { method: 'POST', body: { action } })
    setBusy(null)
    const failed = res.ok ? (res.data.results ?? []).filter((x) => !x.ok).length : 0
    setNotice(res.ok ? (failed ? { ok: false, text: `${failed} hedef denemeyi geçemedi. Nedenleri aşağıda.` } : { ok: true, text: done }) : { ok: false, text: res.error })
    r.reload()
  }

  return (
    <>
      <PageHead title="Yayın Kuyruğu" actions={can('content:draft') ? <Link className={btnPrimary} href="/social-studio/create">İçerik oluştur</Link> : null}>
        {ws.isTest ? 'Deneme yayını hedefleri ve kuralları denetler; hiçbir platforma gönderilmez.' : 'Platforma yayın henüz açık değil. İçerik hazırlama ve onay kullanılabilir.'}
      </PageHead>
      {notice ? <Notice tone={notice.ok ? 'ok' : 'bad'} onClose={() => setNotice(null)}>{notice.text}</Notice> : null}
      {r.error ? <Notice tone="bad">{r.error}</Notice> : null}
      {r.loading ? <Loading label="İçerikler yükleniyor" /> : null}
      {r.data?.content.length === 0 ? <Empty icon={ListChecks} title="Kuyruk boş">Hazırlanan içerikler, onayları ve deneme sonuçları burada görünür.</Empty> : null}
      <ul className="grid gap-3">
        {r.data?.content.map((c) => {
          const [tone, label] = STATUS[c.status]
          const off = busy !== null
          return (
            <li key={c.id} className={cn(card, 'p-5')}>
              <div className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
                <Pill tone={tone}>{label}</Pill>
                <span>{fmtDate(c.updatedAt)}</span>
                <span>{c.accountIds.length} hesap, {c.mediaIds.length} medya</span>
              </div>
              <p className="mt-3 max-w-[75ch] whitespace-pre-wrap break-words text-sm leading-relaxed">{c.text || 'Metinsiz içerik'}</p>
              {c.test ? (
                <div className="mt-4 rounded-[10px] bg-[rgb(var(--color-surface))] p-3 text-sm">
                  <p className="font-semibold">Deneme — platforma gönderilmedi. {fmtDate(c.test.at)}</p>
                  <ul className="mt-2 grid gap-1.5">
                    {c.test.results.map((t) => (
                      <li key={t.accountId} className="flex flex-wrap items-center gap-2">
                        <Pill tone={t.ok ? 'ok' : 'bad'}>{t.ok ? 'Uygun' : 'Uygun değil'}</Pill>
                        <span>{providerName(t.platform)} {t.label}</span>
                        {t.reason ? <span className="text-[rgb(var(--text-secondary))]">{t.reason}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                {can('content:draft') && (c.status === 'draft' || c.status === 'rejected') ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'submit', 'Onaya gönderildi.')}>Onaya gönder</button> : null}
                {can('content:approve') && c.status === 'submitted' ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'approve', 'Onaylandı.')}>Onayla</button> : null}
                {can('content:approve') && c.status === 'submitted' ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'reject', 'Reddedildi.')}>Reddet</button> : null}
                {ws.isTest && can('content:publish') && c.accountIds.length > 0 ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'test_publish', 'Deneme tamamlandı. Platforma gönderilmedi.')}>Deneme yayını</button> : null}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
