'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Newspaper } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PROVIDERS, type PostAction } from '@/lib/social/providers/registry'
import { customerPublishPlatforms } from '@/lib/social/providers/platforms'
import { POST_STATES, type PostHistoryEntry, type PostRow, type PostState } from '@/lib/social/studio/postTypes'
import type { PublicMedia } from '@/lib/social/studio/media'
import type { StudioAccount } from '@/lib/social/studio/view'
import { useResource, useWorkspace } from './StudioProvider'
import { btn, btnPrimary, card, Dialog, Empty, fmtDate, input, Loading, Notice, PageHead, Pill, ProviderMark, providerName, TwoStep, type Tone } from './ui'

const STATE: Record<PostState, [Tone, string]> = {
  draft: ['off', 'Taslak'],
  pending: ['warn', 'Onay bekliyor'],
  approved: ['ok', 'Onaylandı'],
  rejected: ['bad', 'Reddedildi'],
  scheduled: ['warn', 'Zamanlandı'],
  queued: ['off', 'Sırada'],
  publishing: ['warn', 'Yayınlanıyor'],
  published: ['ok', 'Yayınlandı'],
  failed: ['bad', 'Yayınlanamadı'],
  uncertain: ['warn', 'Sonuç belirsiz'],
  cancelled: ['off', 'İptal edildi'],
  removed: ['off', 'Silindi'],
}
const HISTORY: Record<string, string> = { publishing: 'Gönderiliyor', succeeded: 'Platform kabul etti', failed: 'Başarısız', uncertain: 'Belirsiz' }
type Detail = { post: PostRow; media: PublicMedia[]; attempts: number; history: PostHistoryEntry[]; actions: Record<PostAction, string | null>; people: Record<string, string> }
type Selected = Pick<PostRow, 'contentId' | 'accountId'>

export function PostCenter() {
  const { ws } = useWorkspace()
  const [state, setState] = useState('')
  const [platform, setPlatform] = useState('')
  const [account, setAccount] = useState('')
  const [cursors, setCursors] = useState<string[]>([])
  const [selected, setSelected] = useState<Selected | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const accounts = useResource<{ accounts: StudioAccount[] }>('/accounts?limit=100')
  const q = new URLSearchParams(Object.entries({ state, platform, account, cursor: cursors[cursors.length - 1] ?? '' }).filter(([, v]) => v))
  const r = useResource<{ posts: PostRow[]; nextCursor: string | null }>(`/posts${q.size ? `?${q}` : ''}`)
  const filter = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    set(e.target.value)
    setCursors([])
  }
  const filtered = !!(state || platform || account)

  return (
    <>
      <PageHead title="Gönderi Merkezi" actions={<Link className={btn} href="/social-studio/queue">Yayın Kuyruğu’nu aç</Link>}>
        Her satır, bir içeriğin bir hesaptaki gönderisidir. Saatler {ws.timezone} dilimindedir.
      </PageHead>
      {notice ? <Notice tone="ok" onClose={() => setNotice(null)}>{notice}</Notice> : null}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-semibold">Durum
          <select className={cn(input, 'mt-1 font-normal')} value={state} onChange={filter(setState)}>
            <option value="">Tümü</option>
            {POST_STATES.map((s) => <option key={s} value={s}>{STATE[s][1]}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Platform
          <select className={cn(input, 'mt-1 font-normal')} value={platform} onChange={filter(setPlatform)}>
            <option value="">Tümü</option>
            {customerPublishPlatforms(ws.tiktokOpen).map((p) => <option key={p} value={p}>{PROVIDERS[p].name}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Hesap
          <select className={cn(input, 'mt-1 font-normal')} value={account} onChange={filter(setAccount)}>
            <option value="">Tümü</option>
            {accounts.data?.accounts.map((a) => <option key={a.id} value={a.id}>{providerName(a.platform)}: {a.displayName}</option>)}
          </select>
        </label>
      </div>
      {r.error ? <Notice tone="bad">{r.error}</Notice> : null}
      {r.loading ? <Loading label="Gönderiler yükleniyor" /> : null}
      {r.data && r.data.posts.length === 0 ? (
        <Empty icon={Newspaper} title={filtered ? 'Bu süzgece uyan gönderi yok' : 'Henüz gönderi yok'}>{r.data.nextCursor ? 'Aramaya devam etmek için Sonraki düğmesini kullanın.' : filtered ? 'Süzgeci değiştirip yeniden bakın.' : 'İçerik oluşturduğunuzda gönderiler burada listelenir.'}</Empty>
      ) : null}
      {r.data?.posts.length ? (
        <ul aria-label="Gönderiler" className={cn(card, 'divide-y divide-[rgb(var(--color-border))]')}>
          {r.data.posts.map((p) => (
            <li key={`${p.contentId}:${p.accountId}`} className="grid items-center gap-x-4 gap-y-2 px-4 py-3 text-sm sm:grid-cols-[minmax(150px,220px)_minmax(0,1fr)_auto]">
              <span className="flex min-w-0 items-center gap-2">
                {p.platform ? <ProviderMark id={p.platform} /> : null}
                <span className="truncate font-semibold">{p.label ?? 'Hesap seçilmedi'}</span>
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 break-words">{p.text || p.link || 'Metinsiz içerik'}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[rgb(var(--text-secondary))]">
                  <Pill tone={STATE[p.state][0]}>{STATE[p.state][1]}</Pill>
                  <span>{fmtDate(p.state === 'scheduled' ? p.scheduledAt : p.at, ws.timezone)}</span>
                  {p.mediaIds.length ? <span>Medyalı</span> : null}
                  {p.edited ? <span>Düzenlendi</span> : null}
                </span>
              </span>
              <button type="button" className={btn} aria-label={`Ayrıntı: ${p.label ?? 'hesapsız'}, ${p.text.slice(0, 40)}`} onClick={() => setSelected({ contentId: p.contentId, accountId: p.accountId })}>Ayrıntı</button>
            </li>
          ))}
        </ul>
      ) : null}
      {cursors.length || r.data?.nextCursor ? (
        <div className="mt-4 flex justify-between">
          <button className={btn} disabled={!cursors.length} onClick={() => setCursors((v) => v.slice(0, -1))}>Önceki</button>
          <button className={btn} disabled={!r.data?.nextCursor} onClick={() => setCursors((v) => [...v, r.data!.nextCursor!])}>Sonraki</button>
        </div>
      ) : null}
      {selected ? <PostDialog key={`${selected.contentId}:${selected.accountId}`} sel={selected} onClose={() => setSelected(null)} onDone={(text) => { setSelected(null); setNotice(text); r.reload() }} /> : null}
    </>
  )
}

function Preview({ m }: { m: PublicMedia }) {
  const { call } = useWorkspace()
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void call<{ url: string }>(`/media/${m.id}`).then((r) => live && r.ok && setUrl(r.data.url))
    return () => void (live = false)
  }, [m.id, call])
  if (!url) return <p className="text-sm text-[rgb(var(--text-secondary))]">{m.fileName}</p>
  return m.contentType.startsWith('video/') ? (
    <video src={url} controls className="max-h-[36dvh] w-full rounded-lg bg-black" />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- kısa süreli özel adres; görsel iyileştirici önbelleğine girmemeli
    <img src={url} alt={m.fileName} referrerPolicy="no-referrer" className="max-h-[36dvh] rounded-lg" />
  )
}

function PostDialog({ sel, onClose, onDone }: { sel: Selected; onClose(): void; onDone(text: string): void }) {
  const { ws, can, call } = useWorkspace()
  const d = useResource<Detail>(`/content/${encodeURIComponent(sel.contentId)}${sel.accountId ? `?account=${encodeURIComponent(sel.accountId)}` : ''}`)
  const [draft, setDraft] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const p = d.data?.post
  const who = (uid: string | null | undefined) => (uid ? (d.data?.people[uid] ?? (uid === 'system' ? 'Sistem' : 'Ekip üyesi')) : '—')
  const time = (ms: number | null) => fmtDate(ms, ws.timezone)

  async function run(action: 'edit_post' | 'remove_post', done: string) {
    setBusy(true)
    setError(null)
    const r = await call(`/content/${encodeURIComponent(sel.contentId)}`, { method: 'POST', body: { action, accountId: sel.accountId, ...(action === 'edit_post' ? { text: draft } : {}) } })
    setBusy(false)
    if (r.ok) return onDone(done)
    setError(r.error)
    setArmed(false)
    d.reload()
  }

  const facts: Array<[string, React.ReactNode]> = p
    ? [
        ['Durum', <Pill key="s" tone={STATE[p.state][0]}>{STATE[p.state][1]}</Pill>],
        ['Platform', p.platform ? providerName(p.platform) : '—'],
        ['Hesap', p.label ?? 'Seçilmedi'],
        [p.state === 'scheduled' ? 'Yayın saati' : p.state === 'published' ? 'Yayınlanma' : 'Son değişiklik', time(p.state === 'scheduled' ? p.scheduledAt : p.at)],
        ['Oluşturan', `${who(p.createdBy)}, ${time(p.createdAt)}`],
        ['Onaylayan', p.approvedBy ? `${who(p.approvedBy)}, ${time(p.approvedAt)}` : 'Onay kaydı yok'],
        ...(p.externalPostId ? [['Platform gönderi kimliği', <span key="i" className="break-all font-mono text-xs">{p.externalPostId}</span>] as [string, React.ReactNode]] : []),
        ...(p.permalink ? [['Bağlantı', <a key="l" href={p.permalink} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Gönderiyi aç</a>] as [string, React.ReactNode]] : []),
        ...(p.edited ? [['Düzenleyen', `${who(p.edited.by)}, ${time(p.edited.at)}`] as [string, React.ReactNode]] : []),
        ...(p.removed ? [['Silen', `${who(p.removed.by)}, ${time(p.removed.at)}`] as [string, React.ReactNode]] : []),
      ]
    : []

  return (
    <Dialog title="Gönderi ayrıntısı" onClose={onClose}>
      {error ? <Notice tone="bad" onClose={() => setError(null)}>{error}</Notice> : null}
      {d.error ? <Notice tone="bad">{d.error}</Notice> : null}
      {d.loading ? <Loading /> : null}
      {p && d.data ? (
        <div className="grid gap-4 text-sm">
          {d.data.media[0] ? <Preview m={d.data.media[0]} /> : p.mediaIds.length ? <p className="text-[rgb(var(--text-secondary))]">Dosya bu alandan silinmiş.</p> : null}
          {draft === null ? (
            <p className="whitespace-pre-wrap break-words leading-relaxed">{p.text || 'Metinsiz içerik'}</p>
          ) : (
            <div>
              <label htmlFor="post-edit" className="font-semibold">Yeni metin</label>
              <textarea id="post-edit" rows={6} maxLength={5000} value={draft} onChange={(e) => setDraft(e.target.value)} className={cn(input, 'mt-1 h-auto py-2 leading-relaxed')} />
              <p className="mt-1 text-[rgb(var(--text-secondary))]">Değişiklik yayındaki gönderiye hemen uygulanır.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={btnPrimary} disabled={busy || !draft.trim() || draft.trim() === p.text} onClick={() => void run('edit_post', 'Gönderi platformda güncellendi.')}>{busy ? 'Güncelleniyor' : 'Platformda güncelle'}</button>
                <button type="button" className={btn} disabled={busy} onClick={() => setDraft(null)}>Vazgeç</button>
              </div>
            </div>
          )}
          {p.link ? <p className="break-all text-[rgb(var(--text-secondary))]">{p.link}</p> : null}
          {p.message ? (
            <p className="rounded-[10px] bg-[rgb(var(--color-surface))] p-3">
              {p.message} {p.category === 'ACCOUNT' ? <Link href="/social-studio/accounts" className="font-semibold underline">Hesap Merkezi’ni aç</Link> : null}
            </p>
          ) : null}
          <dl className="grid grid-cols-[minmax(110px,auto)_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-[rgb(var(--color-border))] pt-4">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-[rgb(var(--text-secondary))]">{k}</dt>
                <dd className="min-w-0">{v}</dd>
              </div>
            ))}
          </dl>
          {d.data.history.length ? (
            <section>
              <h3 className="font-semibold">Yayın geçmişi ({d.data.attempts} deneme)</h3>
              <ul className="mt-1 grid gap-1 text-[rgb(var(--text-secondary))]">
                {d.data.history.map((h, i) => <li key={i}>{time(h.at)}: {HISTORY[h.status] ?? h.status}, {who(h.by)}</li>)}
              </ul>
            </section>
          ) : null}
          {p.state === 'published' && can('content:publish') && draft === null ? (
            <div className="grid gap-3 border-t border-[rgb(var(--color-border))] pt-4">
              {d.data.actions.edit ? <p className="text-[rgb(var(--text-secondary))]">Düzenleme: {d.data.actions.edit}</p> : <div><button type="button" className={btn} onClick={() => setDraft(p.text)}>Metni düzenle</button></div>}
              {d.data.actions.remove ? (
                <p className="text-[rgb(var(--text-secondary))]">Silme: {d.data.actions.remove}</p>
              ) : (
                <div><TwoStep label="Platformdan sil" confirm="Evet, platformdan sil" note={`Gönderi ${providerName(p.platform!)} hesabından kalıcı olarak silinir. Geri alınamaz.`} busy={busy} armed={armed} onArm={() => setArmed(true)} onCancel={() => setArmed(false)} onConfirm={() => void run('remove_post', 'Gönderi platformdan silindi.')} /></div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </Dialog>
  )
}
